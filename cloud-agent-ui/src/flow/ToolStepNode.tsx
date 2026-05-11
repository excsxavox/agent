import { memo, useId } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import type { AgentJobResponse, StepUiStatus, WorkflowToolType } from "@/types";
import { labelStepStatus } from "@/labels";
import { WORKFLOW_SOURCE_HANDLE, WORKFLOW_TARGET_HANDLE } from "@/types";

export type ToolStepNodePatch = Partial<{
  titulo: string;
  descripcion: string;
  toolTasksText: string;
  toolLinkUrl: string;
  toolLinkLabel: string;
}>;

export type ToolStepNodeData = {
  toolType: WorkflowToolType | "";
  titulo: string;
  descripcion: string;
  toolTasksText: string;
  toolLinkUrl: string;
  toolLinkLabel: string;
  indexLabel: number;
  status: StepUiStatus | "idle_edit";
  job: AgentJobResponse | null;
  disabled: boolean;
  onPatch: (patch: ToolStepNodePatch) => void;
  onRemove: () => void;
  canRemove: boolean;
  isLinked: boolean;
};

function statusClass(s: ToolStepNodeData["status"]): string {
  if (s === "idle_edit") return "tool-node--edit";
  return `tool-node--${s}`;
}

function UnmemoToolStepNode({ data, selected }: NodeProps<Node<ToolStepNodeData>>) {
  const toolBoardHintId = `tn-board-hint-${useId().replace(/:/g, "")}`;
  const toolForeachHintId = `tn-foreach-hint-${useId().replace(/:/g, "")}`;
  const toolSummaryHintId = `tn-summary-hint-${useId().replace(/:/g, "")}`;
  const toolOpenspecHintId = `tn-openspec-hint-${useId().replace(/:/g, "")}`;
  const d = data;
  const {
    toolType,
    titulo,
    descripcion,
    toolLinkUrl,
    toolLinkLabel,
    indexLabel,
    status,
    disabled,
    onPatch,
    onRemove,
    canRemove,
    isLinked,
  } = d;

  const showStatus = status !== "idle_edit";
  const statusLabel = showStatus ? labelStepStatus(status) : "";

  const isBoard = toolType === "taskBoard";
  const isForeach = toolType === "foreach";
  const isSummary = toolType === "summary";
  const isOpenspecPrep = toolType === "openspecPrep";

  return (
    <div className="tool-step-root">
      <div
        className={`tool-node ${statusClass(status)}${isLinked ? "" : " tool-node--unlink"}${selected ? " tool-node--selected" : ""}`}
        aria-label={`Herramienta ${indexLabel}, ${titulo.trim() || "sin título"}`}
      >
        <div className="tool-node__body">
          <div className="tool-node__head">
            <span className="tool-node__badge" aria-hidden>
              {isBoard ? "☰" : isForeach ? "↻" : isSummary ? "¶" : isOpenspecPrep ? "◎" : "🔗"}
            </span>
            <span className="tool-node__head-title">
              {isBoard
                ? "Bloc de tareas"
                : isForeach
                  ? "Foreach"
                  : isSummary
                    ? "Resumen"
                    : isOpenspecPrep
                      ? "OpenSpec"
                      : "Enlace"}
            </span>
            {isBoard ? (
              <span
                className="tool-node__hint-wrap nodrag nopan"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="tool-node__hint-btn nodrag nopan"
                  aria-label="Cómo funciona el bloc de tareas"
                  aria-describedby={toolBoardHintId}
                >
                  ?
                </button>
                <span id={toolBoardHintId} className="tool-node__hint-tip" role="tooltip">
                  <span className="tool-node__hint-tip-title">Herramienta IA entre agentes</span>
                  <span className="tool-node__hint-tip-body">
                    Sigue siendo un <strong>nodo herramienta</strong> (no está en el catálogo de agentes). Al{" "}
                    <strong>ejecutar</strong>, se lanza un paso Cursor con rol de normalizador: toma la salida del{" "}
                    <strong>agente anterior</strong> (p. ej. arquitecto) y genera una <strong>lista numerada</strong> de
                    tareas concretas para los siguientes pasos (back, front, etc.).
                  </span>
                </span>
              </span>
            ) : null}
            {isSummary ? (
              <span
                className="tool-node__hint-wrap nodrag nopan"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="tool-node__hint-btn nodrag nopan"
                  aria-label="Cómo funciona Resumen"
                  aria-describedby={toolSummaryHintId}
                >
                  ?
                </button>
                <span id={toolSummaryHintId} className="tool-node__hint-tip" role="tooltip">
                  <span className="tool-node__hint-tip-title">Resumen visible en ejecución</span>
                  <span className="tool-node__hint-tip-body">
                    Al <strong>ejecutar</strong>, se llama a la API (como el bloc) con un rol de resumen: condensa el{" "}
                    <strong>contexto acumulado</strong> en un texto corto en Markdown. Lo verás en la línea de tiempo de{" "}
                    <strong>Ejecutar</strong> y los agentes siguientes lo reciben como contexto.
                  </span>
                </span>
              </span>
            ) : null}
            {isOpenspecPrep ? (
              <span
                className="tool-node__hint-wrap nodrag nopan"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="tool-node__hint-btn nodrag nopan"
                  aria-label="Cómo funciona OpenSpec — Estado y arranque"
                  aria-describedby={toolOpenspecHintId}
                >
                  ?
                </button>
                <span id={toolOpenspecHintId} className="tool-node__hint-tip" role="tooltip">
                  <span className="tool-node__hint-tip-title">Antes del resto del flujo</span>
                  <span className="tool-node__hint-tip-body">
                    Al <strong>ejecutar</strong>, la API audita el proyecto actual y{" "}
                    <code className="tool-node__hint-code">openspec/</code> (specs y changes), puede hacer commits mínimos
                    y deja un informe en Markdown. Si en Diseño configuraste <strong>repos separados</strong> para front y
                    back, se lanzan <strong>dos</strong> trabajos Cursor (uno por repo); si es un solo repo, uno solo.
                    Los agentes siguientes reciben el bloque combinado (ideal como <strong>primer</strong> paso).
                  </span>
                </span>
              </span>
            ) : null}
            {isForeach ? (
              <span
                className="tool-node__hint-wrap nodrag nopan"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="tool-node__hint-btn nodrag nopan"
                  aria-label="Cómo funciona Foreach"
                  aria-describedby={toolForeachHintId}
                >
                  ?
                </button>
                <span id={toolForeachHintId} className="tool-node__hint-tip" role="tooltip">
                  <span className="tool-node__hint-tip-title">Repite agentes por cada tarea</span>
                  <span className="tool-node__hint-tip-body">
                    Sigue siendo <strong>herramienta</strong> (no catálogo). En ejecución lee el contexto (p. ej. lista del
                    bloc), detecta ítems numerados o con viñeta, y ejecuta <strong>una vez por ítem</strong> todos los{" "}
                    <strong>agentes conectados después</strong> en el orden del flujo. Sin herramientas en ese tramo: solo
                    agentes.
                  </span>
                </span>
              </span>
            ) : null}
            <span className="tool-node__head-tail">
              {showStatus ? <span className="tool-node__pill">{statusLabel}</span> : null}
              {!disabled && canRemove ? (
                <button
                  type="button"
                  className="tool-node__remove"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove();
                  }}
                  aria-label="Quitar herramienta del flujo"
                >
                  ×
                </button>
              ) : null}
            </span>
          </div>

          <div className="tool-node__fields nodrag nopan" onPointerDown={(e) => e.stopPropagation()}>
            <label className="tool-node__label">Título</label>
            <input
              type="text"
              className="tool-node__input"
              value={titulo}
              onChange={(e) => onPatch({ titulo: e.target.value })}
              disabled={disabled}
              placeholder="Ej.: Sprint 1 · APIs"
              maxLength={120}
            />

            {isBoard || isForeach || isSummary || isOpenspecPrep ? null : (
              <>
                <label className="tool-node__label">Etiqueta</label>
                <input
                  type="text"
                  className="tool-node__input"
                  value={toolLinkLabel}
                  onChange={(e) => onPatch({ toolLinkLabel: e.target.value })}
                  disabled={disabled}
                  placeholder="Docs, Figma, Jira…"
                  maxLength={80}
                />
                <label className="tool-node__label">URL</label>
                <input
                  type="url"
                  className="tool-node__input"
                  value={toolLinkUrl}
                  onChange={(e) => onPatch({ toolLinkUrl: e.target.value })}
                  disabled={disabled}
                  placeholder="https://…"
                />
              </>
            )}

            {!isBoard && !isForeach && !isSummary && !isOpenspecPrep ? (
              <>
                <label className="tool-node__label tool-node__label--muted">Nota breve (opcional)</label>
                <textarea
                  className="tool-node__textarea tool-node__textarea--small"
                  value={descripcion}
                  onChange={(e) => onPatch({ descripcion: e.target.value })}
                  disabled={disabled}
                  rows={2}
                  maxLength={200}
                />
              </>
            ) : null}
          </div>

          <div className="tool-node__footer">
            {isLinked ? (
              <span className="tool-node__badge-ok">En el flujo</span>
            ) : (
              <span className="tool-node__badge-warn">Sin conectar</span>
            )}
          </div>
        </div>
        <Handle
          type="target"
          position={Position.Top}
          id={WORKFLOW_TARGET_HANDLE}
          isConnectable={!disabled}
          className="flow-handle flow-handle--in"
        />
        <Handle
          type="source"
          position={Position.Bottom}
          id={WORKFLOW_SOURCE_HANDLE}
          isConnectable={!disabled}
          className="flow-handle flow-handle--out"
        />
      </div>
    </div>
  );
}

export const ToolStepNode = memo(UnmemoToolStepNode);
