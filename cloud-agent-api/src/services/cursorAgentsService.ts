import { config } from "../config.js";
import { normalizeGithubHttps, parseGithubOwnerRepo } from "../lib/githubUrl.js";
import { AppError } from "../lib/errors.js";
import type { RunAgentBody } from "../schemas/runAgentSchema.js";

/** Respuesta cruda de Cursor (campos relevantes). */
type CursorAgentResponse = {
  id: string;
  status: string;
  summary?: string;
  /** Algunas respuestas de Cursor exponen resultado aquí en lugar de summary. */
  result?: string;
  lastMessage?: { text?: string };
  target?: {
    url?: string;
    prUrl?: string | null;
    branchName?: string;
  } | null;
  error?: { message?: string } | string;
};

const MAX_CONVERSATION_CHARS = 24_000;
const CONVERSATION_FETCH_ATTEMPTS = 10;
const CONVERSATION_RETRY_MS = 2000;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Mensaje legible en respuestas de error de Cursor (`message`, `error` como string, u objeto anidado). */
function extractCursorApiErrorMessage(data: unknown, rawText: string, httpStatus: number): string {
  if (data && typeof data === "object") {
    const o = data as Record<string, unknown>;
    const msg = o.message;
    if (typeof msg === "string" && msg.trim()) return msg.trim();
    const err = o.error;
    if (typeof err === "string" && err.trim()) return err.trim();
    if (err && typeof err === "object" && err !== null && "message" in err) {
      const inner = (err as { message?: unknown }).message;
      if (typeof inner === "string" && inner.trim()) return inner.trim();
    }
  }
  const t = rawText.trim();
  if (t) return t;
  return `Cursor API ${httpStatus}`;
}

const CURSOR_DEBUG_BODY_MAX = 16_000;

/** Log de diagnóstico: activar con CURSOR_DEBUG_LOG=1 en .env */
function logCursorRawResponse(
  kind: string,
  agentId: string,
  attempt: number | null,
  httpStatus: number,
  ok: boolean,
  rawText: string
): void {
  if (!config.cursorDebugLog) return;
  const att = attempt !== null ? ` attempt=${attempt + 1}` : "";
  const preview =
    rawText.length > CURSOR_DEBUG_BODY_MAX
      ? `${rawText.slice(0, CURSOR_DEBUG_BODY_MAX)}\n… [truncado, total ${rawText.length} caracteres]`
      : rawText;
  // eslint-disable-next-line no-console -- diagnóstico explícito del operador
  console.log(
    `[CURSOR_DEBUG] ${kind} agentId=${agentId}${att} http=${httpStatus} ok=${ok} bodyChars=${rawText.length}`
  );
  // eslint-disable-next-line no-console
  console.log(preview || "(cuerpo vacío)");
}

function joinTextBits(bits: string[]): string | null {
  const j = bits.map((s) => s.trim()).filter(Boolean).join("\n").trim();
  return j || null;
}

/** Texto legible de un ítem de conversación (varía según versión de la API de Cursor). */
function extractMessageBody(m: unknown): string | null {
  if (!m || typeof m !== "object") return null;
  const o = m as Record<string, unknown>;
  if (typeof o.text === "string" && o.text.trim()) return o.text.trim();
  if (typeof o.body === "string" && o.body.trim()) return o.body.trim();
  if (typeof o.content === "string" && o.content.trim()) return o.content.trim();
  if (typeof o.output === "string" && o.output.trim()) return o.output.trim();
  if (typeof o.value === "string" && o.value.trim()) return o.value.trim();
  if (Array.isArray(o.parts)) {
    const bits: string[] = [];
    for (const item of o.parts) {
      if (item && typeof item === "object") {
        const it = item as Record<string, unknown>;
        if (typeof it.text === "string" && it.text.trim()) bits.push(it.text.trim());
      }
    }
    const p = joinTextBits(bits);
    if (p) return p;
  }
  if (Array.isArray(o.content)) {
    const bits: string[] = [];
    for (const item of o.content) {
      if (typeof item === "string" && item.trim()) bits.push(item.trim());
      else if (item && typeof item === "object") {
        const it = item as Record<string, unknown>;
        if (typeof it.text === "string" && it.text.trim()) bits.push(it.text.trim());
        else if (typeof it.content === "string" && it.content.trim()) bits.push(it.content.trim());
      }
    }
    const j = joinTextBits(bits);
    if (j) return j;
  }
  if (o.message && typeof o.message === "object") {
    return extractMessageBody(o.message);
  }
  return null;
}

function isAssistantLikeMessage(m: Record<string, unknown>): boolean {
  const t = String(m.type ?? "").toLowerCase();
  if (t === "assistant_message" || t === "assistant") return true;
  if (t.includes("assistant")) return true;
  if (String(m.role ?? "").toLowerCase() === "assistant") return true;
  return false;
}

function isToolNoiseMessage(m: Record<string, unknown>): boolean {
  const t = String(m.type ?? "").toLowerCase();
  if (t.includes("tool") || t.includes("function_call") || t === "system") return true;
  return false;
}

function normalizeConversationMessages(data: unknown): unknown[] {
  if (!data || typeof data !== "object") return [];
  const o = data as Record<string, unknown>;
  if (Array.isArray(o.messages)) return o.messages;
  if (Array.isArray(o.data)) return o.data;
  if (Array.isArray(o.conversation)) return o.conversation;
  return [];
}

/** Une solo mensajes tipados como asistente (sin heurísticas sobre otros tipos). */
function joinAssistantTextsFromConversationPayload(data: unknown): string {
  const msgs = normalizeConversationMessages(data);
  const asObjects = msgs.filter((m): m is Record<string, unknown> => m !== null && typeof m === "object");

  const assistantBodies = asObjects
    .filter((m) => isAssistantLikeMessage(m) && !isToolNoiseMessage(m))
    .map((m) => extractMessageBody(m))
    .filter((s): s is string => Boolean(s));

  return assistantBodies.join("\n\n---\n\n");
}

function authHeader(): string {
  const key = config.cursorApiKey;
  if (!key) {
    throw new AppError(503, "CURSOR_API_KEY no está configurada en el servidor", "NO_CURSOR_KEY");
  }
  const token = Buffer.from(`${key}:`, "utf8").toString("base64");
  return `Basic ${token}`;
}

function cursorApiHostname(): string {
  try {
    return new URL(config.cursorApiBase).hostname;
  } catch {
    return "API de Cursor";
  }
}

/** Convierte fallos de `fetch` (DNS, timeout, etc.) en error HTTP controlado para el cliente. */
function wrapCursorNetworkError(err: unknown): AppError {
  let code: string | undefined;
  if (err && typeof err === "object" && "cause" in err) {
    const c = (err as { cause?: unknown }).cause;
    if (c && typeof c === "object" && "code" in c) {
      const co = (c as { code?: unknown }).code;
      if (typeof co === "string") code = co;
    }
  }
  const host = cursorApiHostname();
  if (code === "ENOTFOUND") {
    return new AppError(
      503,
      `No se pudo resolver el host (${host}): sin DNS o sin internet. Revisa conexión, VPN y firewall; no es un límite de plan de Cursor.`,
      "CURSOR_DNS_ERROR"
    );
  }
  if (code === "ECONNREFUSED" || code === "ECONNRESET") {
    return new AppError(
      503,
      `No hay conexión estable con ${host} (${code}).`,
      "CURSOR_NETWORK_ERROR"
    );
  }
  if (code === "ETIMEDOUT" || code === "UND_ERR_CONNECT_TIMEOUT") {
    return new AppError(503, `Tiempo de espera al conectar con ${host}.`, "CURSOR_NETWORK_ERROR");
  }
  const msg = err instanceof Error ? err.message : "fetch failed";
  return new AppError(
    503,
    `Fallo de red hacia Cursor (${host}): ${msg}`,
    "CURSOR_NETWORK_ERROR"
  );
}

async function cursorFetch(path: string, init?: RequestInit): Promise<Response> {
  const url = `${config.cursorApiBase}${path}`;
  const method = (init?.method ?? "GET").toUpperCase();
  const extra = (init?.headers as Record<string, string>) ?? {};
  const headers: Record<string, string> = {
    Authorization: authHeader(),
    ...extra,
  };
  if (method !== "GET" && method !== "DELETE" && method !== "HEAD" && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  try {
    const res = await fetch(url, {
      ...init,
      headers,
    });
    return res;
  } catch (e) {
    throw wrapCursorNetworkError(e);
  }
}

function mapCursorStatusToUi(status: string): "creating" | "running" | "completed" | "failed" {
  const u = status.toUpperCase();
  if (u === "CREATING") return "creating";
  if (u === "RUNNING") return "running";
  if (u === "FINISHED") return "completed";
  if (u === "FAILED" || u === "ERROR" || u === "CANCELLED" || u === "STOPPED") return "failed";
  return "running";
}

export function toUiJob(agent: CursorAgentResponse): {
  id: string;
  status: ReturnType<typeof mapCursorStatusToUi>;
  cursorUrl: string | null;
  prUrl: string | null;
  summary: string | null;
  errorMessage: string | null;
} {
  const target = agent.target;
  const err =
    typeof agent.error === "string"
      ? agent.error
      : agent.error?.message ?? null;
  const a = agent as CursorAgentResponse & Record<string, unknown>;
  const summary =
    typeof a.summary === "string" && a.summary.trim() ? a.summary.trim() : null;
  return {
    id: agent.id,
    status: mapCursorStatusToUi(agent.status),
    cursorUrl: target?.url ?? null,
    prUrl: target?.prUrl ?? null,
    summary,
    errorMessage: err,
  };
}

function githubApiHeaders(token: string | undefined): HeadersInit {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const t = token?.trim();
  if (t) {
    h.Authorization = `Bearer ${t}`;
  }
  return h;
}

/** `default_branch` del repo (repos públicos sin token; privados suelen requerir PAT). */
async function githubDefaultBranchFromMeta(
  owner: string,
  repo: string,
  token: string | undefined
): Promise<string | null> {
  const res = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    { headers: githubApiHeaders(token) }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { default_branch?: unknown };
  return typeof data.default_branch === "string" ? data.default_branch : null;
}

async function githubBranchExists(
  owner: string,
  repo: string,
  branch: string,
  token: string | undefined
): Promise<boolean> {
  const res = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches/${encodeURIComponent(branch)}`,
    { headers: githubApiHeaders(token) }
  );
  return res.ok;
}

/** SHA del commit en la punta de `branch` (necesita PAT para repos privados). */
async function githubBranchTipSha(
  owner: string,
  repo: string,
  branch: string,
  token: string
): Promise<string | null> {
  const res = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches/${encodeURIComponent(branch)}`,
    { headers: githubApiHeaders(token) }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { commit?: { sha?: string } };
  return typeof data.commit?.sha === "string" ? data.commit.sha : null;
}

/** Crea `refs/heads/{branch}` apuntando a `sha`. */
async function githubCreateBranchRef(
  owner: string,
  repo: string,
  branch: string,
  sha: string,
  token: string
): Promise<void> {
  const res = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs`,
    {
      method: "POST",
      headers: {
        ...githubApiHeaders(token),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ref: `refs/heads/${branch}`, sha }),
    }
  );
  if (res.ok) return;
  const text = await res.text();
  if (res.status === 422 && /already exists/i.test(text)) {
    return;
  }
  let msg = text || `GitHub API ${res.status}`;
  try {
    const j = JSON.parse(text) as { message?: string };
    if (typeof j.message === "string") msg = j.message;
  } catch {
    /* keep msg */
  }
  throw new AppError(
    res.status >= 400 && res.status < 500 ? 400 : 502,
    `No se pudo crear la rama "${branch}" en GitHub: ${msg}`,
    "GITHUB_CREATE_BRANCH_FAILED"
  );
}

/**
 * Rama base cuando el usuario no la escribe: solo nombres cuya rama **existe** en GitHub.
 * (Antes se devolvía `default_branch` sin comprobar: repos nuevos pueden tener `main` en metadata pero sin ref → Cursor fallaba.)
 */
async function resolveGithubBaseRef(
  owner: string,
  repo: string,
  token: string | null | undefined
): Promise<string> {
  const t = token?.trim() || undefined;

  const fromMeta = await githubDefaultBranchFromMeta(owner, repo, t);
  if (fromMeta && (await githubBranchExists(owner, repo, fromMeta, t))) {
    return fromMeta;
  }

  for (const branch of ["master", "main", "develop"] as const) {
    if (await githubBranchExists(owner, repo, branch, t)) {
      return branch;
    }
  }

  throw new AppError(
    400,
    "No hay ninguna rama legible en el repositorio (main/master/develop) o el PAT no tiene acceso. " +
      "Haz al menos un commit en GitHub, crea la rama main, o escribe la rama base manualmente en la UI.",
    "NO_RESOLVABLE_BRANCH"
  );
}

/** Primera rama de `candidates` que exista en el remoto. */
async function pickFirstExistingBranch(
  owner: string,
  repo: string,
  candidates: string[],
  token: string
): Promise<string | null> {
  const seen = new Set<string>();
  for (const raw of candidates) {
    const b = raw.trim();
    if (!b) continue;
    const key = b.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (await githubBranchExists(owner, repo, b, token)) return b;
  }
  return null;
}

/** Crea `main` en GitHub apuntando al HEAD de la primera rama fuente disponible (idempotente si main ya existe). */
async function ensureGithubMainBranch(owner: string, repoName: string, pat: string): Promise<void> {
  if (await githubBranchExists(owner, repoName, "main", pat)) return;
  const metaDefault = await githubDefaultBranchFromMeta(owner, repoName, pat);
  const candidates = [...(metaDefault ? [metaDefault] : []), "master", "main", "develop"];
  const sourceBranch = await pickFirstExistingBranch(owner, repoName, candidates, pat);
  if (!sourceBranch) {
    throw new AppError(
      400,
      "No se pudo crear main: no hay ninguna rama con commits que podamos leer (o el PAT no tiene permiso). " +
        "Sube un primer commit en GitHub y vuelve a intentar.",
      "CREATE_MAIN_NO_SOURCE_BRANCH"
    );
  }
  const sha = await githubBranchTipSha(owner, repoName, sourceBranch, pat);
  if (!sha) {
    throw new AppError(
      400,
      "No se pudo leer el commit en la punta de la rama fuente; comprueba el PAT y que el repo no esté vacío.",
      "CREATE_MAIN_NO_SHA"
    );
  }
  await githubCreateBranchRef(owner, repoName, "main", sha, pat);
  if (!(await githubBranchExists(owner, repoName, "main", pat))) {
    throw new AppError(
      502,
      "GitHub no muestra la rama main tras crearla; revisa permisos del PAT (contenidos: lectura y escritura).",
      "CREATE_MAIN_VERIFY_FAILED"
    );
  }
}

function buildPromptText(body: RunAgentBody): string {
  const parts: string[] = [];
  if (body.gitProvider) {
    parts.push(`Proveedor Git indicado: ${body.gitProvider}.`);
  }
  if (body.role?.trim()) {
    parts.push(`Rol del agente: ${body.role.trim()}`);
  }
  parts.push(body.prompt.trim());
  return parts.join("\n\n");
}

export async function launchAgent(body: RunAgentBody) {
  const repo =
    body.repositoryUrl?.trim() || config.defaultRepositoryUrl;
  if (!repo) {
    throw new AppError(
      400,
      "Falta URL del repositorio: indícala en la UI o configura DEFAULT_REPOSITORY_URL en el servidor.",
      "MISSING_REPOSITORY"
    );
  }

  const repository = normalizeGithubHttps(repo);
  const gh = parseGithubOwnerRepo(repository);

  if (body.createMainIfMissing) {
    if (body.gitProvider && body.gitProvider !== "github") {
      throw new AppError(
        400,
        "Crear la rama main solo está disponible con repositorios GitHub.",
        "CREATE_MAIN_GITHUB_ONLY"
      );
    }
    if (!gh) {
      throw new AppError(
        400,
        "Crear la rama main requiere una URL de repositorio GitHub (https://github.com/…).",
        "CREATE_MAIN_NEED_GITHUB_URL"
      );
    }
    const pat = body.gitAccessToken?.trim();
    if (!pat) {
      throw new AppError(
        400,
        "Crear la rama main requiere Token / PAT con permiso de escritura en el repositorio (contenidos).",
        "NEED_PAT_FOR_CREATE_MAIN"
      );
    }
    const baseInput = body.baseRef.trim();
    if (baseInput && baseInput.toLowerCase() !== "main") {
      throw new AppError(
        400,
        'La opción «crear main» solo aplica cuando la rama base está vacía o es exactamente "main".',
        "CREATE_MAIN_BASE_CONFLICT"
      );
    }
  }

  let ref = body.baseRef.trim();
  if (body.createMainIfMissing && gh) {
    ref = "main";
  } else if (!ref) {
    if (gh) {
      ref = await resolveGithubBaseRef(gh.owner, gh.repo, body.gitAccessToken);
    } else {
      ref = "main";
    }
  }

  const pat = body.gitAccessToken?.trim();
  if (gh && pat && ref === "main") {
    const mainThere = await githubBranchExists(gh.owner, gh.repo, "main", pat);
    if (!mainThere) {
      if (body.createMainIfMissing) {
        await ensureGithubMainBranch(gh.owner, gh.repo, pat);
      } else {
        const alt = await pickFirstExistingBranch(gh.owner, gh.repo, ["master", "develop", "staging"], pat);
        if (alt) {
          ref = alt;
        } else {
          throw new AppError(
            400,
            "La rama main no existe en GitHub. Activa «Crear main si falta» (con PAT con escritura), " +
              "sube un commit a master/develop, o escribe la rama base en la UI.",
            "MAIN_MISSING"
          );
        }
      }
    }
  }

  const promptPayload: Record<string, unknown> = {
    text: buildPromptText(body),
  };
  if (body.promptImages?.length) {
    promptPayload.images = body.promptImages.map(({ data, dimension }) => ({
      data,
      dimension,
    }));
  }

  const payload: Record<string, unknown> = {
    prompt: promptPayload,
    source: { repository, ref },
    target: {
      autoCreatePr: body.autoCreatePr,
    },
  };
  if (config.cursorModel !== null) {
    payload.model = config.cursorModel;
  }

  if (body.branchName?.trim()) {
    (payload.target as Record<string, unknown>).branchName = body.branchName.trim();
  }

  const res = await cursorFetch("/v0/agents", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      throw new AppError(502, "Respuesta no JSON de Cursor API", "CURSOR_BAD_RESPONSE");
    }
  }

  if (!res.ok) {
    const msg = extractCursorApiErrorMessage(data, text, res.status);
    throw new AppError(res.status >= 400 && res.status < 500 ? 400 : 502, msg, "CURSOR_ERROR");
  }

  const agent = data as CursorAgentResponse;
  if (!agent?.id) {
    throw new AppError(502, "Cursor no devolvió id de agente", "CURSOR_NO_ID");
  }
  return toUiJob(agent);
}

export async function getAgentStatus(id: string) {
  const encoded = encodeURIComponent(id);
  const res = await cursorFetch(`/v0/agents/${encoded}`, { method: "GET" });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      throw new AppError(502, "Respuesta no JSON de Cursor API", "CURSOR_BAD_RESPONSE");
    }
  }

  if (!res.ok) {
    const msg = extractCursorApiErrorMessage(data, text, res.status);
    if (res.status === 404) {
      throw new AppError(404, "Agente no encontrado", "NOT_FOUND");
    }
    throw new AppError(502, msg, "CURSOR_ERROR");
  }

  return toUiJob(data as CursorAgentResponse);
}

const TERMINAL_AGENT_STATUSES = new Set([
  "FINISHED",
  "FAILED",
  "ERROR",
  "CANCELLED",
  "STOPPED",
  "COMPLETED",
]);

function isActiveCursorAgentStatus(status: string): boolean {
  const u = status.trim().toUpperCase();
  if (!u) return true;
  return !TERMINAL_AGENT_STATUSES.has(u);
}

function extractListNextCursor(data: Record<string, unknown>): string | undefined {
  for (const k of ["nextCursor", "next"]) {
    const v = data[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  const p = data.pagination;
  if (p && typeof p === "object") {
    const n = (p as Record<string, unknown>).next;
    if (typeof n === "string" && n.trim()) return n.trim();
  }
  return undefined;
}

function parseAgentsListPayload(data: unknown): { id: string; status: string }[] {
  if (!data || typeof data !== "object") return [];
  const o = data as Record<string, unknown>;
  let raw: unknown[] = [];
  if (Array.isArray(o.agents)) raw = o.agents;
  else if (Array.isArray(o.data)) raw = o.data;
  const out: { id: string; status: string }[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    const id = typeof a.id === "string" ? a.id : "";
    const status = typeof a.status === "string" ? a.status : "";
    if (id) out.push({ id, status });
  }
  return out;
}

/**
 * Una página de `GET /v0/agents` (documentación Cursor: limit máx. 100, cursor opcional).
 */
async function fetchCursorAgentsPage(
  limit: number,
  pageCursor: string | undefined
): Promise<{ items: { id: string; status: string }[]; nextCursor: string | undefined }> {
  const q = new URLSearchParams();
  q.set("limit", String(Math.min(100, Math.max(1, limit))));
  if (pageCursor?.trim()) q.set("cursor", pageCursor.trim());
  const res = await cursorFetch(`/v0/agents?${q.toString()}`, { method: "GET" });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      throw new AppError(502, "Listado de agentes: respuesta no JSON de Cursor", "CURSOR_BAD_RESPONSE");
    }
  }
  if (!res.ok) {
    const msg = extractCursorApiErrorMessage(data, text, res.status);
    throw new AppError(
      res.status >= 400 && res.status < 500 ? 400 : 502,
      msg,
      "CURSOR_ERROR"
    );
  }
  const obj = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  const items = parseAgentsListPayload(data);
  const nextCursor = extractListNextCursor(obj);
  return { items, nextCursor };
}

/** Recorre todas las páginas (tope de seguridad). */
async function listAllCursorAgents(): Promise<{ id: string; status: string }[]> {
  const merged: { id: string; status: string }[] = [];
  let cursor: string | undefined;
  const maxPages = 30;
  for (let page = 0; page < maxPages; page++) {
    const { items, nextCursor } = await fetchCursorAgentsPage(100, cursor);
    merged.push(...items);
    if (!nextCursor || items.length === 0) break;
    cursor = nextCursor;
  }
  return merged;
}

export type StopActiveAgentsSummary = {
  scanned: number;
  activeCount: number;
  stoppedIds: string[];
  failures: { id: string; message: string }[];
};

/**
 * Lista agentes en Cursor y pide detener los que no están en estado terminal (CREATING/RUNNING, etc.).
 * Útil cuando el plan limita agentes simultáneos y quedan sesiones colgadas.
 */
export async function stopActiveCursorAgents(): Promise<StopActiveAgentsSummary> {
  const all = await listAllCursorAgents();
  const active = all.filter((a) => isActiveCursorAgentStatus(a.status));
  const stoppedIds: string[] = [];
  const failures: { id: string; message: string }[] = [];

  for (const a of active) {
    const r = await requestAgentStop(a.id);
    if (r.ok) {
      stoppedIds.push(a.id);
    } else {
      failures.push({ id: a.id, message: r.message });
    }
    await sleep(120);
  }

  if (failures.length > 0) {
    // eslint-disable-next-line no-console -- operador necesita ver ids que no respondieron a DELETE/stop
    console.warn(
      `[cloud-agent-api] stop-active: ${failures.length} cancelación(es) con aviso:`,
      failures.map((f) => `${f.id}: ${f.message}`).join("; ")
    );
  }

  return {
    scanned: all.length,
    activeCount: active.length,
    stoppedIds,
    failures,
  };
}

/**
 * Pide a Cursor detener un Cloud Agent (`DELETE /v0/agents/:id` o fallback `POST .../stop`).
 * No lanza: el agente puede ya haber terminado (404) o la API variar según versión.
 */
export async function requestAgentStop(id: string): Promise<{
  ok: boolean;
  httpStatus: number;
  message: string;
}> {
  const encoded = encodeURIComponent(id);
  const del = await cursorFetch(`/v0/agents/${encoded}`, { method: "DELETE" });
  const text = await del.text();
  if (del.ok || del.status === 204 || del.status === 202) {
    return { ok: true, httpStatus: del.status, message: text || "ok" };
  }
  if (del.status === 404) {
    return { ok: true, httpStatus: 404, message: "not_found" };
  }
  if (del.status === 405) {
    const post = await cursorFetch(`/v0/agents/${encoded}/stop`, {
      method: "POST",
      body: "{}",
    });
    const t2 = await post.text();
    if (post.ok || post.status === 204 || post.status === 202) {
      return { ok: true, httpStatus: post.status, message: t2 || "stop" };
    }
    return {
      ok: false,
      httpStatus: post.status,
      message: t2 ? extractCursorApiErrorMessage(tryParseJsonUnknown(t2), t2, post.status) : `HTTP ${post.status}`,
    };
  }
  const data = tryParseJsonUnknown(text);
  return {
    ok: del.status < 500,
    httpStatus: del.status,
    message: extractCursorApiErrorMessage(data, text, del.status),
  };
}

function tryParseJsonUnknown(raw: string): unknown {
  const t = raw.trim();
  if (!t) return null;
  try {
    return JSON.parse(t) as unknown;
  } catch {
    return null;
  }
}

/**
 * Texto agregado de la conversación GET /v0/agents/:id/conversation.
 * Reintenta: a veces la conversación aún no está indexada en el instante en que el estado pasa a FINISHED.
 */
export async function getAgentConversationAssistantText(id: string): Promise<string> {
  const encoded = encodeURIComponent(id);
  let lastJoined = "";

  for (let attempt = 0; attempt < CONVERSATION_FETCH_ATTEMPTS; attempt++) {
    if (attempt > 0) {
      await sleep(CONVERSATION_RETRY_MS);
    }
    const res = await cursorFetch(`/v0/agents/${encoded}/conversation`, { method: "GET" });
    const text = await res.text();
    logCursorRawResponse("GET /v0/agents/:id/conversation", id, attempt, res.status, res.ok, text);
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text) as unknown;
      } catch {
        continue;
      }
    }

    if (!res.ok) {
      continue;
    }

    lastJoined = joinAssistantTextsFromConversationPayload(data).trim();
    if (config.cursorDebugLog) {
      // eslint-disable-next-line no-console
      console.log(
        `[CURSOR_DEBUG] texto asistente extraído tras parseo: ${lastJoined.length} caracteres (intento ${attempt + 1})`
      );
    }
    if (lastJoined.length > 0) {
      break;
    }
  }

  if (lastJoined.length <= MAX_CONVERSATION_CHARS) return lastJoined;
  return `${lastJoined.slice(0, MAX_CONVERSATION_CHARS)}\n\n[…truncado]`;
}
