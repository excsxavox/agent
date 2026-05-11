import type { WorkflowStepDraft } from "@/types";
import { WORKFLOW_CATALOG, normalizeWorkflowStepSkillId } from "@/workflow/stepSkills";
import { isToolStep, stepReadyForRun, stepRunBlockReason } from "@/workflow/workflowTool";

/**
 * Texto mostrado bajo el título en el nodo: prioridad biblioteca (Agentes) → borrador del paso → plantilla del catálogo.
 */
export function resolveNodeDescripcion(step: WorkflowStepDraft, agentLibrary: WorkflowStepDraft[]): string {
  const skillId = normalizeWorkflowStepSkillId(step.skillId);
  const titulo = step.titulo.trim();
  const catDefault = skillId ? (WORKFLOW_CATALOG.find((c) => c.id === skillId)?.defaultDescripcion ?? "") : "";

  if (skillId) {
    const byTitle = agentLibrary.find(
      (a) =>
        normalizeWorkflowStepSkillId(a.skillId) === skillId && titulo !== "" && a.titulo.trim() === titulo,
    );
    const bySkill = agentLibrary.find((a) => normalizeWorkflowStepSkillId(a.skillId) === skillId);
    const fromLib = byTitle?.descripcion?.trim() || bySkill?.descripcion?.trim() || "";
    if (fromLib) return fromLib;
  }

  return step.descripcion?.trim() || catDefault;
}

/**
 * Texto de instrucción que realmente puede ejecutarse: paso → misma resolución que el lienzo (biblioteca / catálogo).
 */
export function effectiveAgentInstructionText(
  step: WorkflowStepDraft,
  agentLibrary: WorkflowStepDraft[]
): string {
  const p = (step.prompt ?? "").trim();
  if (p) return p;
  const d = (step.descripcion ?? "").trim();
  if (d) return d;
  return resolveNodeDescripcion(step, agentLibrary).trim();
}

export function stepReadyForRunWithLibrary(
  step: WorkflowStepDraft,
  agentLibrary: WorkflowStepDraft[]
): boolean {
  if (isToolStep(step)) return stepReadyForRun(step);
  return Boolean(effectiveAgentInstructionText(step, agentLibrary));
}

export function stepRunBlockReasonWithLibrary(
  step: WorkflowStepDraft,
  agentLibrary: WorkflowStepDraft[]
): string {
  if (stepReadyForRunWithLibrary(step, agentLibrary)) return "";
  if (isToolStep(step)) return stepRunBlockReason(step);
  return "Falta prompt o descripción en el paso (el lienzo puede mostrar texto de «Agentes», pero hace falta que coincida o rellenar el paso).";
}
