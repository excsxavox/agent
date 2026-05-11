import type { AgentJobResponse, AgentApiStatus, RunAgentRequest } from "@/types";

type MockRecord = {
  request: RunAgentRequest;
  pollCount: number;
  failed?: boolean;
  lastStatus?: AgentApiStatus;
};

const store = new Map<string, MockRecord>();

function nextStatus(rec: MockRecord): AgentApiStatus {
  if (rec.failed) return "failed";
  if (rec.pollCount === 0) return "creating";
  if (rec.pollCount === 1) return "running";
  return "completed";
}

export const mockAgent = {
  run(body: RunAgentRequest): AgentJobResponse {
    const id = `mock-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    store.set(id, { request: body, pollCount: 0 });
    return {
      id,
      status: "creating",
      cursorUrl: null,
      prUrl: null,
      summary: null,
    };
  },

  getJob(id: string): AgentJobResponse {
    const rec = store.get(id);
    if (!rec) {
      return {
        id,
        status: "failed",
        cursorUrl: null,
        prUrl: null,
        summary: null,
        errorMessage: "Trabajo mock no encontrado (¿reiniciaste la página?).",
      };
    }
    rec.pollCount += 1;
    const status = nextStatus(rec);
    const baseCursor = `https://cursor.com/agents/${encodeURIComponent(id)}`;
    const cursorUrl =
      status === "creating" ? null : baseCursor;
    const prUrl =
      status === "completed" && rec.request.autoCreatePr
        ? `https://github.com/example/repo/compare/main...${encodeURIComponent(rec.request.branchName || "cursor/agent-task")}?expand=1`
        : null;
    if (status === "failed" && rec.failed) {
      rec.lastStatus = "failed";
      return {
        id,
        status: "failed",
        cursorUrl,
        prUrl: null,
        summary: null,
        errorMessage: "Error simulado en el agente (modo mock).",
      };
    }
    const summary =
      status === "completed"
        ? "Mock: estructura sugerida domain/, application/, infrastructure/ (hexagonal)."
        : null;
    rec.lastStatus = status;
    return { id, status, cursorUrl, prUrl, summary, errorMessage: null };
  },

  getConversationText(id: string): string {
    const rec = store.get(id);
    if (!rec || rec.lastStatus !== "completed") return "";
    if (
      (typeof rec.request.role === "string" && rec.request.role.includes("Normalizador")) ||
      rec.request.prompt.includes("Normalizador de tareas del flujo")
    ) {
      return (
        "## Tareas normalizadas (mock)\n\n" +
        "1. Alinear modelo de dominio y contratos con el diseño recibido.\n" +
        "2. Implementar capa de persistencia y APIs con validación.\n" +
        "3. Integrar cliente: vistas, estados y consumo de endpoints.\n" +
        "4. Añadir pruebas mínimas de regresión para flujos críticos.\n"
      );
    }
    const p = rec.request.prompt;
    const head = p.length > 500 ? `${p.slice(0, 500)}…` : p;
    return (
      `[Salida simulada del agente anterior — en producción esto viene de GET /v0/agents/.../conversation]\n\n` +
      `Estructura de carpetas propuesta (ejemplo mock):\n\n` +
      `src/\n  domain/\n  application/\n  infrastructure/\n  api/\n\n` +
      `Implementa el código siguiendo exactamente este árbol.\n\n` +
      `--- Prompt enviado en ese agente (extracto) ---\n${head}`
    );
  },
};
