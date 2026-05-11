import type { Edge, Node } from "@xyflow/react";
import {
  type WorkflowEdge,
  type WorkflowStepDraft,
  type WorkflowStepState,
  WORKFLOW_SOURCE_HANDLE,
  WORKFLOW_TARGET_HANDLE,
} from "@/types";
import { normalizeWorkflowStepSkillId, resolveStepNodeIconId } from "@/workflow/stepSkills";
import { isToolStep } from "@/workflow/workflowTool";
import { rfLog } from "./flowDebug";
import type { AgentStepNodeData } from "./AgentStepNode";
import type { ToolStepNodeData } from "./ToolStepNode";
import { getExecutionOrder, resolveWorkflowEdges } from "./executionOrder";
import { flowEdgeStrokeUrl } from "./edgeGradient";
import { resolveNodeDescripcion } from "./resolveNodeDescripcion";
import { safePosition } from "./sortSteps";

function timelineMap(timeline: WorkflowStepState[]): Map<string, WorkflowStepState> {
  return new Map(timeline.map((t) => [t.draftId, t]));
}

export function buildAgentNodes(
  steps: WorkflowStepDraft[],
  timeline: WorkflowStepState[],
  disabled: boolean,
  onPatch: (id: string, patch: Partial<WorkflowStepDraft>) => void,
  onRemove: (id: string) => void,
  workflowEdges: WorkflowEdge[] | undefined,
  agentLibrary: WorkflowStepDraft[] = []
): Node[] {
  const tmap = timelineMap(timeline);
  const execOrder = getExecutionOrder(steps, workflowEdges);
  const execRank = new Map(execOrder.map((s, i) => [s.id, i + 1]));

  const resolvedEdges = resolveWorkflowEdges(steps, workflowEdges);
  const linkedIds = new Set<string>();
  for (const e of resolvedEdges) {
    linkedIds.add(e.source);
    linkedIds.add(e.target);
  }

  return steps.map((s) => {
    const t = tmap.get(s.id);
    const status = t?.stepStatus ?? ("idle_edit" as const);
    const pos = safePosition(s);

    if (isToolStep(s)) {
      return {
        id: s.id,
        type: "toolStep",
        position: pos,
        connectable: !disabled,
        dragHandle: ".tool-node__head",
        data: {
          toolType: s.toolType ?? "",
          titulo: s.titulo,
          descripcion: s.descripcion ?? "",
          toolTasksText: s.toolTasksText ?? "",
          toolLinkUrl: s.toolLinkUrl ?? "",
          toolLinkLabel: s.toolLinkLabel ?? "",
          indexLabel: execRank.get(s.id) ?? 1,
          status,
          job: t?.job ?? null,
          disabled,
          onPatch: (patch) => onPatch(s.id, patch),
          onRemove: () => onRemove(s.id),
          canRemove: steps.length > 1,
          isLinked: steps.length === 1 || linkedIds.has(s.id),
        } satisfies ToolStepNodeData,
      };
    }

    const skillId = normalizeWorkflowStepSkillId(s.skillId);
    return {
      id: s.id,
      type: "agentStep",
      position: pos,
      /* Sin tamaño fijo: el alto real del contenido (~220px) no coincide con 300px y las aristas
         quedaban ancladas al borde inferior “virtual”, separadas del asa visible. */
      connectable: !disabled,
      dragHandle: ".agent-node__head",
      data: {
        titulo: s.titulo,
        descripcion: resolveNodeDescripcion(s, agentLibrary),
        roleName: s.roleName ?? "",
        skillId,
        displayIconId: resolveStepNodeIconId({ skillId, nodeIconId: s.nodeIconId }),
        architectureStyle: s.architectureStyle ?? "",
        techStack: s.techStack ?? "",
        indexLabel: execRank.get(s.id) ?? 1,
        status,
        job: t?.job ?? null,
        disabled,
        onPatch: (patch) => onPatch(s.id, patch),
        onRemove: () => onRemove(s.id),
        canRemove: steps.length > 1,
        /* Un solo nodo no tiene aristas pero sí entra en la ejecución; evita mostrar «sin conectar» por error. */
        isLinked: steps.length === 1 || linkedIds.has(s.id),
      } satisfies AgentStepNodeData,
    };
  });
}

export type BuildAgentEdgesOptions = {
  disabled?: boolean;
  onDeleteEdgeId?: (edgeId: string) => void;
};

export function buildAgentEdges(
  steps: WorkflowStepDraft[],
  workflowEdges: WorkflowEdge[] | undefined,
  animatedTargetId: string | null,
  options?: BuildAgentEdgesOptions
): Edge[] {
  const list = resolveWorkflowEdges(steps, workflowEdges);
  rfLog("buildAgentEdges", {
    stepCount: steps.length,
    edgeMode: workflowEdges === undefined ? "implicit" : "explicit",
    storedEdgeCount: workflowEdges?.length ?? 0,
    resolvedCount: list.length,
  });
  const canDelete = !options?.disabled && Boolean(options?.onDeleteEdgeId);

  return list.map((e: WorkflowEdge) => {
    const anim = animatedTargetId === e.target;
    const onDel = options?.onDeleteEdgeId;
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? WORKFLOW_SOURCE_HANDLE,
      targetHandle: e.targetHandle ?? WORKFLOW_TARGET_HANDLE,
      type: "deletableSmoothstep" as const,
      animated: anim,
      className: `flow-edge-neon${anim ? " flow-edge-neon--pulse" : ""}`,
      style: {
        stroke: flowEdgeStrokeUrl,
        strokeWidth: anim ? 2.25 : 1.5,
      },
      data: {
        onDelete: canDelete && onDel ? () => onDel(e.id) : undefined,
      },
    };
  });
}
