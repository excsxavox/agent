import type { DesignDraft } from "./designDraft";
import type { WorkflowEdge, WorkflowStepDraft } from "@/types";
import { WORKFLOW_SOURCE_HANDLE, WORKFLOW_TARGET_HANDLE } from "@/types";
import { sanitizeWorkflowEdges } from "@/flow/executionOrder";
import { newWorkflowStepId } from "@/workflow/initialSteps";
import { createOpenspecPrepToolStep } from "@/workflow/openspecPrepTool";
import { normalizeWorkflowStepSkillId } from "@/workflow/stepSkills";
import { SDD_TARGET_REPO_PROMPT_SNIPPET } from "@/workflow/targetRepoSdd";
import { isToolStep } from "@/workflow/workflowTool";

/** Misma separación horizontal que la demo del pipeline (al insertar un nodo). */
export const LEGACY_PIPELINE_COL_GAP = 240;

export function createDataModelAgentStep(position: { x: number; y: number }): WorkflowStepDraft {
  return {
    id: newWorkflowStepId(),
    nodeKind: "agent",
    titulo: "Modelo de datos — Persistencia",
    descripcion: "Relacional vs no relacional, entidades, relaciones e índices antes del backend.",
    prompt: `Define el modelo de persistencia del producto en el repositorio, alineado con el arquitecto y el requerimiento global:
- **Decisión:** ¿SQL relacional, documental (p. ej. Mongo), clave-valor, grafo, híbrido u otro? Justifica en pocas frases.
- **Entidades/agregados:** nombres, atributos clave, PK/FK o equivalentes, cardinalidades (1:1, 1:N, N:M).
- **Reglas:** unicidad, borrado lógico, auditoría si aplica.
- **Índices** para los accesos que anticipes desde API o informes.
- **Diagrama** Mermaid \`erDiagram\` o, si no es relacional, esquema de colecciones/lista estructurada.
Si no hay persistencia en el alcance, indica **N/A** con motivo.

${SDD_TARGET_REPO_PROMPT_SNIPPET}`,
    rulesText: "",
    skillId: "data",
    nodeIconId: "",
    roleName: "",
    architectureStyle: "",
    techStack: "postgres",
    position,
  };
}

/**
 * Flujos guardados antes del skill `data`: arquitecto → «Resumen» sin nodo intermedio.
 * **No** se llama desde `materializeDesignDraft` (el flujo base ya no inserta modelo de datos).
 * Conservada por si en el futuro se reactiva una migración o herramientas internas.
 */
export function ensureLegacyPipelineIncludesDataStep(draft: DesignDraft): { draft: DesignDraft; changed: boolean } {
  if (draft.steps.some((s) => s.skillId === "data")) {
    return { draft, changed: false };
  }

  const archIdx = draft.steps.findIndex(
    (s, i) =>
      s.skillId === "architect" &&
      draft.steps[i + 1]?.nodeKind === "tool" &&
      draft.steps[i + 1]?.toolType === "summary",
  );
  if (archIdx < 0) {
    return { draft, changed: false };
  }

  const architect = draft.steps[archIdx]!;
  const summaryStep = draft.steps[archIdx + 1]!;
  const COL_GAP = LEGACY_PIPELINE_COL_GAP;

  const newSteps = draft.steps.map((s) => ({ ...s, position: { ...s.position } }));
  for (let j = archIdx + 1; j < newSteps.length; j++) {
    const p = newSteps[j]!.position;
    newSteps[j] = { ...newSteps[j]!, position: { x: p.x + COL_GAP, y: p.y } };
  }

  const dataStep = createDataModelAgentStep({
    x: architect.position.x + COL_GAP,
    y: architect.position.y,
  });

  newSteps.splice(archIdx + 1, 0, dataStep);

  let workflowEdges: WorkflowEdge[] | undefined = draft.workflowEdges;
  const edges = draft.workflowEdges;
  if (edges !== undefined && edges.length > 0) {
    const archId = architect.id;
    const sumId = summaryStep.id;
    const dataId = dataStep.id;
    const hasDirect = edges.some((e) => e.source === archId && e.target === sumId);
    if (hasDirect) {
      const patched = edges
        .filter((e) => !(e.source === archId && e.target === sumId))
        .concat([
          {
            id: `e-${archId}-${dataId}`,
            source: archId,
            target: dataId,
            sourceHandle: WORKFLOW_SOURCE_HANDLE,
            targetHandle: WORKFLOW_TARGET_HANDLE,
          },
          {
            id: `e-${dataId}-${sumId}`,
            source: dataId,
            target: sumId,
            sourceHandle: WORKFLOW_SOURCE_HANDLE,
            targetHandle: WORKFLOW_TARGET_HANDLE,
          },
        ]);
      workflowEdges = sanitizeWorkflowEdges(newSteps, patched);
    }
  }

  return {
    draft: {
      steps: newSteps,
      options: draft.options,
      workflowEdges,
    },
    changed: true,
  };
}

/**
 * Flujos «base» antiguos (cadena implícita): consultor → analista → arquitecto al inicio **sin** herramienta OpenSpec.
 * Inserta el nodo «OpenSpec — Estado y arranque» al principio. Solo si no hay aristas explícitas (`workflowEdges`).
 */
export function ensureLegacyPipelineIncludesOpenspecPrep(draft: DesignDraft): { draft: DesignDraft; changed: boolean } {
  if (draft.steps.some((s) => isToolStep(s) && s.toolType === "openspecPrep")) {
    return { draft, changed: false };
  }
  if (draft.workflowEdges !== undefined) {
    return { draft, changed: false };
  }
  const s0 = draft.steps[0];
  const s1 = draft.steps[1];
  const s2 = draft.steps[2];
  if (!s0 || !s1 || !s2) {
    return { draft, changed: false };
  }
  if (isToolStep(s0) || isToolStep(s1) || isToolStep(s2)) {
    return { draft, changed: false };
  }
  const c0 = normalizeWorkflowStepSkillId(s0.skillId);
  const c1 = normalizeWorkflowStepSkillId(s1.skillId);
  const c2 = normalizeWorkflowStepSkillId(s2.skillId);
  if (c0 !== "consultant" || c1 !== "analyst" || c2 !== "architect") {
    return { draft, changed: false };
  }

  const COL_GAP = LEGACY_PIPELINE_COL_GAP;
  const first = s0;
  const newSteps = draft.steps.map((s) => ({ ...s, position: { ...s.position } }));
  for (let j = 0; j < newSteps.length; j++) {
    const p = newSteps[j]!.position;
    newSteps[j] = { ...newSteps[j]!, position: { x: p.x + COL_GAP, y: p.y } };
  }
  const prep = createOpenspecPrepToolStep({
    x: first.position.x,
    y: first.position.y,
  });
  newSteps.unshift(prep);

  return {
    draft: {
      steps: newSteps,
      options: draft.options,
      workflowEdges: draft.workflowEdges,
    },
    changed: true,
  };
}
