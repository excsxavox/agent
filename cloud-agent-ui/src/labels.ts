import type { JobWaitUiPhase } from "@/api/waitForJob";
import type { AgentApiStatus, StepUiStatus, WorkflowUiPhase } from "@/types";

const apiStatusEs: Record<AgentApiStatus, string> = {
  idle: "Inactivo",
  creating: "Creando agente",
  running: "En ejecución",
  completed: "Terminado",
  failed: "Error",
};

const workflowPhaseEs: Record<WorkflowUiPhase, string> = {
  idle: "Listo",
  ejecutando: "Flujo en ejecución…",
  finalizado: "Flujo completado",
  error: "Flujo detenido por error",
};

const stepStatusEs: Record<StepUiStatus, string> = {
  pendiente: "Pendiente",
  en_curso: "En curso",
  hecho: "Hecho",
  error: "Error",
};

export function labelApiStatus(s: AgentApiStatus): string {
  return apiStatusEs[s] ?? s;
}

export function labelWorkflowPhase(p: WorkflowUiPhase): string {
  return workflowPhaseEs[p] ?? p;
}

export function labelStepStatus(s: StepUiStatus): string {
  return stepStatusEs[s] ?? s;
}

export function labelHistoryStatus(s: AgentApiStatus | "unknown"): string {
  if (s === "unknown") return "Desconocido";
  return labelApiStatus(s);
}

/** Fase de espera antes de pasar al siguiente nodo (liberación del job en Cursor). */
export function labelJobWaitPhase(p: JobWaitUiPhase): string {
  if (p === null) return "";
  const m: Record<Exclude<JobWaitUiPhase, null>, string> = {
    polling_terminal: "Esperando a que el agente termine en Cursor…",
    post_complete_settle: "Terminado en API; margen de cierre antes del siguiente paso…",
    verifying_cloud_inactive: "Verificando que el agente ya no está activo en la nube (cupo libre)…",
  };
  return m[p] ?? "";
}
