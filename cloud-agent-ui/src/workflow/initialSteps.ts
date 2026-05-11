import type { WorkflowStepDraft, WorkflowToolType } from "@/types";
import { nextStepPosition } from "@/flow/sortSteps";

export function newWorkflowStepId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `s-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function stepId(): string {
  return newWorkflowStepId();
}

export function emptyStepAt(position: { x: number; y: number }): WorkflowStepDraft {
  return {
    id: stepId(),
    nodeKind: "agent",
    titulo: "",
    descripcion: "",
    prompt: "",
    rulesText: "",
    skillId: "",
    nodeIconId: "",
    roleName: "",
    architectureStyle: "",
    techStack: "",
    position,
  };
}

export function emptyToolStepAt(position: { x: number; y: number }, toolType: WorkflowToolType): WorkflowStepDraft {
  const isBoard = toolType === "taskBoard";
  const isForeach = toolType === "foreach";
  const isSummary = toolType === "summary";
  const isOpenspecPrep = toolType === "openspecPrep";
  return {
    id: stepId(),
    nodeKind: "tool",
    toolType,
    toolTasksText: "",
    toolLinkUrl: "",
    toolLinkLabel: "",
    titulo: isBoard
      ? "Bloc de tareas"
      : isForeach
        ? "Foreach"
        : isSummary
          ? "Resumen"
          : isOpenspecPrep
            ? "OpenSpec — Estado y arranque"
            : "Enlace",
    descripcion: isBoard
      ? ""
      : isForeach
        ? ""
        : isSummary
          ? "IA genera un resumen ejecutivo del contexto para ver en ejecución y pasar a los siguientes agentes."
          : isOpenspecPrep
            ? "Audita o crea openspec/ y deja un informe de estado antes del resto del flujo (API Cursor)."
            : "URL compartida con los agentes siguientes.",
    prompt: "",
    rulesText: "",
    skillId: "",
    nodeIconId: "",
    roleName: "",
    architectureStyle: "",
    techStack: "",
    position,
  };
}

/** Lienzo vacío: el usuario elige el primer nodo desde el modal en Diseño. */
export function createInitialSteps(): WorkflowStepDraft[] {
  return [];
}

export { nextStepPosition };
