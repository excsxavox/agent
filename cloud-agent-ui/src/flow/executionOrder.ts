import {
  type WorkflowEdge,
  type WorkflowStepDraft,
  WORKFLOW_SOURCE_HANDLE,
  WORKFLOW_TARGET_HANDLE,
} from "@/types";

/**
 * Cadena implícita: orden del array `steps` (creación / orden en el editor), no la posición en el canvas.
 * Así mover nodos no altera el flujo ni la ejecución.
 */
export function implicitChainEdges(steps: WorkflowStepDraft[]): WorkflowEdge[] {
  const out: WorkflowEdge[] = [];
  for (let i = 0; i < steps.length - 1; i++) {
    const a = steps[i];
    const b = steps[i + 1];
    out.push({
      id: `e-${a.id}-${b.id}`,
      source: a.id,
      target: b.id,
      sourceHandle: WORKFLOW_SOURCE_HANDLE,
      targetHandle: WORKFLOW_TARGET_HANDLE,
    });
  }
  return out;
}

/** Desempate estable al ordenar topológicamente (no usar coordenadas del lienzo). */
function stepArrayIndex(steps: WorkflowStepDraft[], id: string): number {
  const i = steps.findIndex((s) => s.id === id);
  return i >= 0 ? i : 9999;
}

/**
 * Aristas visibles: `undefined` = cadena implícita en el orden del array `steps`;
 * array (puede ser `[]`) = grafo explícito guardado (p. ej. tras borrar enlaces con la ×).
 */
export function resolveWorkflowEdges(
  steps: WorkflowStepDraft[],
  workflowEdges: WorkflowEdge[] | undefined
): WorkflowEdge[] {
  const ids = new Set(steps.map((s) => s.id));
  if (workflowEdges === undefined) {
    return implicitChainEdges(steps);
  }
  return workflowEdges
    .filter((e) => ids.has(e.source) && ids.has(e.target))
    .map((e) => ({
      ...e,
      sourceHandle: e.sourceHandle ?? WORKFLOW_SOURCE_HANDLE,
      targetHandle: e.targetHandle ?? WORKFLOW_TARGET_HANDLE,
    }));
}

/**
 * Orden de ejecución: orden topológico del grafo definido por aristas.
 * Si hay ciclo o grafo incompleto, se mantiene el orden del array `steps`.
 */
export function getExecutionOrder(
  steps: WorkflowStepDraft[],
  workflowEdges: WorkflowEdge[] | undefined
): WorkflowStepDraft[] {
  if (steps.length <= 1) return [...steps];

  const edges = resolveWorkflowEdges(steps, workflowEdges);
  const stepMap = new Map(steps.map((s) => [s.id, s] as const));
  const ids = steps.map((s) => s.id);

  const outgoing = new Map<string, string[]>();
  const indegree = new Map<string, number>();
  for (const id of ids) {
    outgoing.set(id, []);
    indegree.set(id, 0);
  }
  for (const e of edges) {
    if (!outgoing.has(e.source) || !outgoing.has(e.target)) continue;
    outgoing.get(e.source)!.push(e.target);
    indegree.set(e.target, (indegree.get(e.target) ?? 0) + 1);
  }

  const queue = ids.filter((id) => indegree.get(id) === 0);
  queue.sort((a, b) => stepArrayIndex(steps, a) - stepArrayIndex(steps, b));

  const resultIds: string[] = [];
  while (queue.length > 0) {
    queue.sort((a, b) => stepArrayIndex(steps, a) - stepArrayIndex(steps, b));
    const u = queue.shift()!;
    resultIds.push(u);
    for (const v of outgoing.get(u) ?? []) {
      const next = (indegree.get(v) ?? 0) - 1;
      indegree.set(v, next);
      if (next === 0) queue.push(v);
    }
  }

  if (resultIds.length !== ids.length) {
    return [...steps];
  }

  return resultIds.map((id) => stepMap.get(id)!);
}

export function sanitizeWorkflowEdges(
  steps: WorkflowStepDraft[],
  edges: WorkflowEdge[] | undefined
): WorkflowEdge[] | undefined {
  if (edges === undefined) return undefined;
  const ids = new Set(steps.map((s) => s.id));
  return edges.filter((e) => ids.has(e.source) && ids.has(e.target));
}
