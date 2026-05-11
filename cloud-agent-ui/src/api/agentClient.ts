import type { AgentJobResponse, RunAgentRequest } from "@/types";
import { mockAgent } from "./mockAgent";

const base = import.meta.env.VITE_API_URL?.replace(/\/$/, "") ?? "";
const useMock = import.meta.env.VITE_USE_MOCK === "true";

/** Reintentos si Cursor responde límite de Cloud Agents simultáneos (plan). */
const CURSOR_LIMIT_MAX_ATTEMPTS = 8;
const CURSOR_LIMIT_BACKOFF_MS = [15000, 25000, 40000, 55000, 70000, 85000, 100000] as const;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function extractRunErrorMessage(data: unknown, httpStatus: number): string {
  if (data && typeof data === "object" && "error" in data) {
    const e = (data as { error: unknown }).error;
    if (typeof e === "string" && e.trim()) return e.trim();
  }
  return `Error ${httpStatus}`;
}

/** Respuesta 400 típica: "Upgrade to Ultra… reached the limit… simultaneously". */
function isCursorConcurrentAgentLimitError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes("cloud agents") &&
    (m.includes("simultaneously") || m.includes("reached the limit") || m.includes("upgrade to ultra"))
  );
}

function url(path: string): string {
  if (path.startsWith("http")) return path;
  return `${base}${path}`;
}

async function parseJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error("La respuesta del servidor no es JSON válido.");
  }
}

/** Parseo seguro: no lanza (p. ej. HTML de proxy en errores HTTP). */
function tryParseJson(text: string): unknown | null {
  const t = text.trim();
  if (!t) return null;
  try {
    return JSON.parse(t) as unknown;
  } catch {
    return null;
  }
}

function asJob(data: unknown): AgentJobResponse {
  if (!data || typeof data !== "object") {
    throw new Error("Respuesta inválida del servidor.");
  }
  const o = data as Record<string, unknown>;
  const id = typeof o.id === "string" ? o.id : "";
  const status = typeof o.status === "string" ? o.status : "failed";
  if (!id) throw new Error("El servidor no devolvió un id de agente.");
  const cursorUrl =
    o.cursorUrl === null || o.cursorUrl === undefined
      ? null
      : typeof o.cursorUrl === "string"
        ? o.cursorUrl
        : null;
  const prUrl =
    o.prUrl === null || o.prUrl === undefined
      ? null
      : typeof o.prUrl === "string"
        ? o.prUrl
        : null;
  const errorMessage =
    o.errorMessage === null || o.errorMessage === undefined
      ? null
      : typeof o.errorMessage === "string"
        ? o.errorMessage
        : null;
  const summary =
    o.summary === null || o.summary === undefined
      ? null
      : typeof o.summary === "string"
        ? o.summary
        : null;
  return {
    id,
    status: status as AgentJobResponse["status"],
    cursorUrl,
    prUrl,
    summary,
    errorMessage,
  };
}

export async function runAgent(body: RunAgentRequest): Promise<AgentJobResponse> {
  if (useMock) {
    await new Promise((r) => setTimeout(r, 600));
    return mockAgent.run(body);
  }

  let lastMessage = "";

  for (let attempt = 0; attempt < CURSOR_LIMIT_MAX_ATTEMPTS; attempt++) {
    const res = await fetch(url("/api/cloud-agent/run"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await parseJson(res);

    if (res.ok) {
      return asJob(data);
    }

    lastMessage = extractRunErrorMessage(data, res.status);
    const retryable =
      res.status === 400 &&
      isCursorConcurrentAgentLimitError(lastMessage) &&
      attempt < CURSOR_LIMIT_MAX_ATTEMPTS - 1;

    if (retryable) {
      const waitMs = CURSOR_LIMIT_BACKOFF_MS[attempt] ?? 120_000;
      await sleep(waitMs);
      continue;
    }

    if (isCursorConcurrentAgentLimitError(lastMessage)) {
      throw new Error(
        `${lastMessage}\n\nTras varios reintentos el cupo sigue lleno: usa «Detener agentes en Cursor» en Ejecución (lista y cancela agentes activos en tu cuenta), cierra sesiones en el dashboard de Cursor, espera 1–2 minutos y reintenta; o sube de plan (Ultra).`
      );
    }
    throw new Error(lastMessage);
  }

  throw new Error(lastMessage || "Error al lanzar el agente.");
}

export type StopActiveAgentsResult = {
  scanned: number;
  activeCount: number;
  stoppedIds: string[];
  failures: { id: string; message: string }[];
};

/**
 * Lista agentes en Cursor (GET /v0/agents) y pide detener los activos vía el backend.
 * Libera cupo cuando el plan limita Cloud Agents simultáneos.
 */
export async function stopActiveRemoteAgents(): Promise<StopActiveAgentsResult> {
  if (useMock) {
    return { scanned: 0, activeCount: 0, stoppedIds: [], failures: [] };
  }
  const res = await fetch(url("/api/cloud-agent/agents/stop-active"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  const data = await parseJson(res);
  if (!res.ok) {
    const msg = extractRunErrorMessage(data, res.status);
    throw new Error(msg);
  }
  if (!data || typeof data !== "object") {
    throw new Error("Respuesta inválida al detener agentes.");
  }
  const o = data as Record<string, unknown>;
  const scanned = typeof o.scanned === "number" ? o.scanned : 0;
  const activeCount = typeof o.activeCount === "number" ? o.activeCount : 0;
  const stoppedIds = Array.isArray(o.stoppedIds)
    ? o.stoppedIds.filter((x): x is string => typeof x === "string")
    : [];
  const failures = Array.isArray(o.failures)
    ? o.failures
        .filter((x): x is Record<string, unknown> => x !== null && typeof x === "object")
        .map((f) => ({
          id: typeof f.id === "string" ? f.id : "",
          message: typeof f.message === "string" ? f.message : "",
        }))
        .filter((f) => f.id)
    : [];
  return { scanned, activeCount, stoppedIds, failures };
}

/** Pide al backend cancelar el Cloud Agent en Cursor (`POST .../jobs/:id/stop`). */
export async function requestStopAgent(jobId: string): Promise<void> {
  if (useMock) return;
  try {
    await fetch(url(`/api/cloud-agent/jobs/${encodeURIComponent(jobId)}/stop`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    /* red o API caída: el abort local igual detiene el polling */
  }
}

export async function fetchJobStatus(jobId: string): Promise<AgentJobResponse> {
  if (useMock) {
    await new Promise((r) => setTimeout(r, 400));
    return mockAgent.getJob(jobId);
  }
  const res = await fetch(url(`/api/cloud-agent/jobs/${encodeURIComponent(jobId)}`));
  const raw = await res.text();
  const data = tryParseJson(raw);
  if (!res.ok) {
    const msg =
      data && typeof data === "object" && "error" in data && typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Error ${res.status}`;
    throw new Error(msg);
  }
  if (!data || typeof data !== "object") {
    throw new Error("La respuesta del servidor no es JSON válido.");
  }
  return asJob(data);
}

/** Texto del asistente tras un agente completado (para el prompt del siguiente agente). */
export async function fetchAgentConversation(jobId: string): Promise<string> {
  if (useMock) {
    await new Promise((r) => setTimeout(r, 200));
    return mockAgent.getConversationText(jobId);
  }
  const res = await fetch(url(`/api/cloud-agent/jobs/${encodeURIComponent(jobId)}/conversation`));
  const text = await res.text();
  const data = tryParseJson(text);
  if (!res.ok) {
    return "";
  }
  if (data && typeof data === "object" && typeof (data as { text: unknown }).text === "string") {
    return (data as { text: string }).text;
  }
  return "";
}
