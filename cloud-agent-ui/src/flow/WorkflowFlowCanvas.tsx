import {
  useCallback,
  useMemo,
  type CSSProperties,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  Background,
  BackgroundVariant,
  ConnectionLineType,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  applyEdgeChanges,
  type Connection,
  type Edge,
  type EdgeChange,
  type NodeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import {
  type WorkflowEdge,
  type WorkflowStepDraft,
  type WorkflowStepState,
  WORKFLOW_SOURCE_HANDLE,
  WORKFLOW_TARGET_HANDLE,
} from "@/types";
import { implicitChainEdges, resolveWorkflowEdges } from "./executionOrder";
import { rfLog } from "./flowDebug";
import { agentFlowEdgeTypes } from "./edgeTypes";
import { agentFlowNodeTypes } from "./nodeTypes";
import { buildAgentEdges, buildAgentNodes } from "./stepsToGraph";
import { FitViewOnce } from "./FitViewOnce";
import { FlowEdgeGradientDefs, flowEdgeStrokeUrl } from "./edgeGradient";
import { NeonConnectionLine } from "./NeonConnectionLine";

type Props = {
  steps: WorkflowStepDraft[];
  onStepsChange: (next: WorkflowStepDraft[] | ((prev: WorkflowStepDraft[]) => WorkflowStepDraft[])) => void;
  /** `undefined`: cadena implícita en el orden del array de pasos (no por coordenadas). */
  workflowEdges: WorkflowEdge[] | undefined;
  onWorkflowEdgesChange: Dispatch<SetStateAction<WorkflowEdge[] | undefined>>;
  timelineSteps: WorkflowStepState[];
  disabled: boolean;
  /** Biblioteca Agentes: descripciones mostradas en nodos (solo lectura en el lienzo). */
  agentLibrary: WorkflowStepDraft[];
};

export function WorkflowFlowCanvas({
  steps,
  onStepsChange,
  workflowEdges,
  onWorkflowEdgesChange,
  timelineSteps,
  disabled,
  agentLibrary,
}: Props) {

  const runningId = useMemo(() => {
    const t = timelineSteps.find((x) => x.stepStatus === "en_curso");
    return t?.draftId ?? null;
  }, [timelineSteps]);

  const onPatch = useCallback(
    (id: string, patch: Partial<WorkflowStepDraft>) => {
      onStepsChange((prev) =>
        prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
      );
    },
    [onStepsChange]
  );

  const onRemove = useCallback(
    (id: string) => {
      onStepsChange((prev) => prev.filter((s) => s.id !== id));
    },
    [onStepsChange]
  );

  const removeWorkflowEdgeById = useCallback(
    (edgeId: string) => {
      onWorkflowEdgesChange((prev) => {
        const base = resolveWorkflowEdges(steps, prev);
        return base.filter((e) => e.id !== edgeId);
      });
    },
    [onWorkflowEdgesChange, steps]
  );

  const nodes = useMemo(
    () =>
      buildAgentNodes(steps, timelineSteps, disabled, onPatch, onRemove, workflowEdges, agentLibrary),
    [steps, timelineSteps, disabled, onPatch, onRemove, workflowEdges, agentLibrary]
  );

  const edges = useMemo(
    () =>
      buildAgentEdges(steps, workflowEdges, runningId, {
        disabled,
        onDeleteEdgeId: removeWorkflowEdgeById,
      }),
    [steps, workflowEdges, runningId, disabled, removeWorkflowEdgeById]
  );

  const onConnect = useCallback(
    (params: Connection) => {
      rfLog("onConnect", params);
      if (!params.source || !params.target || params.source === params.target) {
        rfLog("onConnect(aborted)", "missing source/target or self-loop");
        return;
      }
      onWorkflowEdgesChange((prev) => {
        const useImplicit = prev === undefined;
        const base = useImplicit ? implicitChainEdges(steps) : [...prev];
        const filtered = base.filter(
          (e) => steps.some((s) => s.id === e.source) && steps.some((s) => s.id === e.target)
        );
        if (filtered.some((e) => e.source === params.source && e.target === params.target)) {
          rfLog("onConnect(duplicate edge)");
          return useImplicit ? undefined : filtered;
        }
        filtered.push({
          id: `e-${params.source}-${params.target}`,
          source: params.source,
          target: params.target,
          sourceHandle: params.sourceHandle ?? WORKFLOW_SOURCE_HANDLE,
          targetHandle: params.targetHandle ?? WORKFLOW_TARGET_HANDLE,
        });
        rfLog("onConnect(new state)", filtered);
        return filtered;
      });
    },
    [onWorkflowEdgesChange, steps]
  );

  const onConnectStart = useCallback(
    (_event: unknown, params: { nodeId: string | null; handleId: string | null; handleType: string | null }) => {
      rfLog("onConnectStart", params);
    },
    []
  );

  const onConnectEnd = useCallback((_event: unknown, connectionState: { isValid: boolean | null }) => {
    rfLog("onConnectEnd", connectionState);
  }, []);

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      rfLog("onEdgesChange", changes);
      onWorkflowEdgesChange((prev) => {
        const base = resolveWorkflowEdges(steps, prev);
        const asRF: Edge[] = base.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle ?? WORKFLOW_SOURCE_HANDLE,
          targetHandle: e.targetHandle ?? WORKFLOW_TARGET_HANDLE,
          type: "deletableSmoothstep",
        }));
        const next = applyEdgeChanges(changes, asRF);
        const mapped = next.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle ?? WORKFLOW_SOURCE_HANDLE,
          targetHandle: e.targetHandle ?? WORKFLOW_TARGET_HANDLE,
        }));
        rfLog("onEdgesChange(result)", { prev: base.length, next: mapped.length, mapped });
        return mapped;
      });
    },
    [onWorkflowEdgesChange, steps]
  );

  /**
   * Solo persistir movimientos reales. Si aplicamos applyNodeChanges + map en cada cambio
   * (p. ej. `dimensions` que RF emite al medir nodos), se crea un array `steps` nuevo cada vez,
   * re-render infinito, aristas parpadean y los logs explotan.
   */
  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const positions = new Map<string, { x: number; y: number }>();
      for (const c of changes) {
        if (c.type === "position" && "id" in c && "position" in c && c.position) {
          positions.set(c.id, c.position);
        }
      }
      if (positions.size === 0) return;

      onStepsChange((prev) => {
        let changed = false;
        const next = prev.map((s) => {
          const p = positions.get(s.id);
          if (!p) return s;
          if (p.x === s.position.x && p.y === s.position.y) return s;
          changed = true;
          return { ...s, position: p };
        });
        return changed ? next : prev;
      });
    },
    [onStepsChange]
  );

  const connectionLineStyle = useMemo(
    () =>
      ({
        stroke: flowEdgeStrokeUrl,
        strokeWidth: 1.5,
      }) as CSSProperties,
    []
  );

  const defaultEdgeOptions = useMemo(
    () => ({
      type: "deletableSmoothstep" as const,
      className: "flow-edge-neon",
      style: { stroke: flowEdgeStrokeUrl, strokeWidth: 1.5 },
    }),
    []
  );

  return (
    <div className="flow-wrap" data-disabled={disabled}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onConnectStart={onConnectStart}
        onConnectEnd={onConnectEnd}
        nodeTypes={agentFlowNodeTypes}
        edgeTypes={agentFlowEdgeTypes}
        nodesDraggable={!disabled}
        nodesConnectable={!disabled}
        edgesReconnectable={false}
        edgesFocusable={!disabled}
        elementsSelectable={!disabled}
        deleteKeyCode={disabled ? null : "Backspace"}
        connectionMode={ConnectionMode.Loose}
        connectOnClick
        connectionRadius={56}
        connectionLineType={ConnectionLineType.SmoothStep}
        connectionLineComponent={NeonConnectionLine}
        connectionLineStyle={connectionLineStyle}
        defaultEdgeOptions={defaultEdgeOptions}
        isValidConnection={() => true}
        selectNodesOnDrag={false}
        nodeDragThreshold={8}
        panOnDrag
        panActivationKeyCode="Space"
        panOnScroll
        zoomOnScroll
        colorMode="dark"
        minZoom={0.35}
        maxZoom={1.25}
        proOptions={{ hideAttribution: true }}
      >
        <FlowEdgeGradientDefs />
        <FitViewOnce />
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#334155" />
        <Controls showInteractive={false} className="flow-controls" />
        <MiniMap
          className="flow-minimap"
          nodeStrokeWidth={2}
          maskColor="rgba(15, 20, 25, 0.85)"
          pannable
          zoomable
        />
      </ReactFlow>
    </div>
  );
}
