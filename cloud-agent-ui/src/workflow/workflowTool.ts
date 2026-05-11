import type { WorkflowNodeKind, WorkflowStepDraft, WorkflowToolType } from "@/types";

export function normalizeNodeKind(v: unknown): WorkflowNodeKind {
  return v === "tool" ? "tool" : "agent";
}

export function normalizeToolType(v: unknown): WorkflowToolType | "" {
  if (v === "taskBoard" || v === "link" || v === "foreach" || v === "summary" || v === "openspecPrep") return v;
  return "";
}

export function isToolStep(s: WorkflowStepDraft): boolean {
  return (s.nodeKind ?? "agent") === "tool";
}

/** ¿El paso tiene contenido mínimo para ejecutar el flujo? */
export function stepReadyForRun(s: WorkflowStepDraft): boolean {
  if (isToolStep(s)) {
    const tt = s.toolType ?? "";
    if (tt === "link") {
      return Boolean((s.toolLinkUrl ?? "").trim());
    }
    if (tt === "taskBoard") {
      /* Marcador de flujo: las tareas las produce el agente anterior en tiempo de ejecución. */
      return true;
    }
    if (tt === "summary") {
      /* Igual que el bloc: el prompt lo arma la ejecución con el contexto de agentes previos. */
      return true;
    }
    if (tt === "openspecPrep") {
      return true;
    }
    if (tt === "foreach") {
      return true;
    }
    return false;
  }
  return Boolean((s.prompt ?? "").trim() || (s.descripcion ?? "").trim());
}

/** Motivo en español si `stepReadyForRun` es falso; útil para UX del botón Ejecutar. */
export function stepRunBlockReason(s: WorkflowStepDraft): string {
  if (stepReadyForRun(s)) return "";
  if (isToolStep(s)) {
    const tt = s.toolType ?? "";
    if (tt === "link") {
      return "El nodo Enlace necesita una URL.";
    }
    if (!tt) {
      return "Herramienta sin tipo válido; elimínala y vuelve a añadir una herramienta desde la barra superior.";
    }
    return "Esta herramienta no cumple los requisitos para ejecutar.";
  }
  return "Falta prompt o descripción.";
}

/**
 * Texto inyectado para los agentes siguientes.
 * @param priorAgentContext Salida acumulada de agentes anteriores (Cursor); obligatorio para `taskBoard`.
 */
export function formatToolContextBlock(s: WorkflowStepDraft, priorAgentContext = ""): string {
  const tt = s.toolType ?? "";
  const title = (s.titulo ?? "").trim() || "Herramienta";
  if (tt === "taskBoard") {
    const body = priorAgentContext.trim();
    if (!body) return "";
    return (
      `--- Bloc de tareas del flujo («${title}») — lista normalizada por herramienta IA a partir del agente anterior ---\n` +
      `Los agentes siguientes deben ejecutar y priorizar estas tareas en el orden y alcance que correspondan a su rol, sin contradecir el requerimiento global.\n\n` +
      body
    );
  }
  if (tt === "link") {
    const url = (s.toolLinkUrl ?? "").trim();
    if (!url) return "";
    const lab = (s.toolLinkLabel ?? "").trim() || "Enlace";
    return `--- Referencia de enlace («${title}») ---\n${lab}: ${url}`;
  }
  if (tt === "summary") {
    const body = priorAgentContext.trim();
    if (!body) return "";
    return (
      `--- Resumen del flujo («${title}») — generado por herramienta IA a partir del contexto previo ---\n` +
      `Vista ejecutiva para orientar a los agentes siguientes; respeta además el requerimiento global del workflow.\n\n` +
      body
    );
  }
  if (tt === "openspecPrep") {
    const body = priorAgentContext.trim();
    if (!body) return "";
    return (
      `--- OpenSpec — estado y arranque («${title}») — informe / acciones de la herramienta IA ---\n` +
      `Usa este bloque como verdad de trabajo sobre la carpeta \`openspec/\` antes de asumir que no existe o está vacío.\n\n` +
      body
    );
  }
  return "";
}
