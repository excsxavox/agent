import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { CatalogSkillIcon } from "@/components/CatalogSkillIcon";
import {
  type AgentJobResponse,
  type AgentNodeIconId,
  type StepUiStatus,
  type WorkflowArchitectureStyle,
  type WorkflowStepSkillId,
  type WorkflowTechStackId,
  WORKFLOW_SOURCE_HANDLE,
  WORKFLOW_TARGET_HANDLE,
} from "@/types";
import { labelStepStatus } from "@/labels";
import { roleFromWorkflowSkillId } from "@/workflow/stepSkills";
import { ARCHITECTURE_STYLE_OPTIONS, TECH_STACK_OPTIONS } from "@/workflow/workflowStepContext";

/** Reservado por compatibilidad con el canvas; el nodo ya no envía parches desde la UI. */
export type AgentStepNodePatch = {
  titulo?: string;
  prompt?: string;
  skillId?: WorkflowStepSkillId;
  architectureStyle?: WorkflowArchitectureStyle;
  techStack?: WorkflowTechStackId;
};

export type AgentStepNodeData = {
  titulo: string;
  descripcion: string;
  roleName: string;
  skillId: WorkflowStepSkillId;
  /** Icono / cabecera visual (puede diferir de `skillId` si el usuario eligió otro). */
  displayIconId: AgentNodeIconId;
  architectureStyle: WorkflowArchitectureStyle;
  techStack: WorkflowTechStackId;
  indexLabel: number;
  /** idle_edit = diseño; resto = durante/después de ejecución */
  status: StepUiStatus | "idle_edit";
  job: AgentJobResponse | null;
  disabled: boolean;
  onPatch: (patch: AgentStepNodePatch) => void;
  onRemove: () => void;
  canRemove: boolean;
  /** Hay al menos una arista (entrante o saliente) en el grafo resuelto */
  isLinked: boolean;
};

function statusClass(s: AgentStepNodeData["status"]): string {
  if (s === "idle_edit") return "agent-node--edit";
  return `agent-node--${s}`;
}

function compactSecondaryLine(
  skillId: WorkflowStepSkillId,
  architectureStyle: WorkflowArchitectureStyle,
  techStack: WorkflowTechStackId
): string {
  const parts: string[] = [];
  if (skillId === "architect" && architectureStyle) {
    const o = ARCHITECTURE_STYLE_OPTIONS.find((x) => x.id === architectureStyle);
    if (o?.label) parts.push(o.label);
  }
  if ((skillId === "frontend" || skillId === "backend" || skillId === "qa" || skillId === "data") && techStack) {
    const o = TECH_STACK_OPTIONS.find((x) => x.id === techStack);
    if (o?.label) parts.push(o.label);
  }
  return parts.join(" · ");
}

function isExtraCanvasIcon(vis: AgentNodeIconId): vis is "devops" | "mobile" | "security" {
  return vis === "devops" || vis === "mobile" || vis === "security";
}

function canvasNodeHeadTitleClass(icon: AgentNodeIconId): string {
  switch (icon) {
    case "architect":
      return "agent-node__arch-title";
    case "frontend":
      return "agent-node__fe-title";
    case "backend":
      return "agent-node__be-title";
    case "data":
      return "agent-node__data-title";
    case "qa":
      return "agent-node__qa-title";
    case "admin":
      return "agent-node__adm-title";
    case "consultant":
      return "agent-node__biz-title agent-node__biz-title--consultant";
    case "analyst":
      return "agent-node__biz-title agent-node__biz-title--analyst";
    case "openspec":
      return "agent-node__biz-title agent-node__biz-title--openspec";
    case "devops":
      return "agent-node__xicon-title agent-node__xicon-title--devops";
    case "mobile":
      return "agent-node__xicon-title agent-node__xicon-title--mobile";
    case "security":
      return "agent-node__xicon-title agent-node__xicon-title--security";
    default:
      return "agent-node__head-title-generic";
  }
}

function UnmemoAgentStepNode({ data, selected }: NodeProps<Node<AgentStepNodeData>>) {
  const d = data;
  const {
    titulo,
    descripcion,
    roleName,
    skillId,
    displayIconId,
    architectureStyle,
    techStack,
    indexLabel,
    status,
    job,
    disabled,
    onRemove,
    canRemove,
    isLinked,
  } = d;

  const vis = displayIconId;
  const showStatus = status !== "idle_edit";
  const statusLabel = showStatus ? labelStepStatus(status) : "";
  const secondary = compactSecondaryLine(skillId, architectureStyle, techStack);

  const roleBadge =
    roleFromWorkflowSkillId(skillId, roleName)?.trim() || `Paso ${indexLabel}`;

  const isArchitect = vis === "architect";
  const isFrontend = vis === "frontend";
  const isBackend = vis === "backend";
  const isData = vis === "data";
  const isQa = vis === "qa";
  const isAdmin = vis === "admin";
  const isBizSkill = vis === "consultant" || vis === "analyst" || vis === "openspec";
  const isXtra = isExtraCanvasIcon(vis);

  const headTitle = (
    <span className={canvasNodeHeadTitleClass(vis)} title={titulo.trim() || undefined}>
      {titulo.trim() || "Sin título"}
    </span>
  );

  return (
    <div className="agent-step-root">
      <div
        className={`agent-node agent-node--canvas-lite${isFrontend ? " agent-node--skill-frontend" : ""}${isBackend ? " agent-node--skill-backend" : ""}${isData ? " agent-node--skill-data" : ""}${isQa ? " agent-node--skill-qa" : ""}${isAdmin ? " agent-node--skill-admin" : ""}${isBizSkill ? ` agent-node--skill-biz agent-node--skill-biz-${vis}` : ""}${isXtra ? ` agent-node--skill-xtra agent-node--skill-xtra-${vis}` : ""}${isLinked ? "" : " agent-node--unlink"} ${statusClass(status)} ${selected ? "agent-node--selected" : ""}`}
        aria-label={`${roleBadge}, ${titulo.trim() || "sin título"}`}
      >
        <div className="agent-node__body">
          <div
            className={`agent-node__head${isArchitect ? " agent-node__head--architect" : ""}${isFrontend ? " agent-node__head--frontend" : ""}${isBackend ? " agent-node__head--backend" : ""}${isData ? " agent-node__head--data" : ""}${isQa ? " agent-node__head--qa" : ""}${isAdmin ? " agent-node__head--admin" : ""}${isBizSkill ? ` agent-node__head--biz agent-node__head--biz-${vis}` : ""}${isXtra ? ` agent-node__head--xtra agent-node__head--xtra-${vis}` : ""}`}
          >
            {isArchitect ? (
              <>
                <span className="agent-node__arch-icon-wrap" aria-hidden>
                  <svg className="agent-node__arch-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <polygon
                      points="12,4.5 18.5,8.25 18.5,15.75 12,19.5 5.5,15.75 5.5,8.25"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.35"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                {headTitle}
                <span className="agent-node__head-tail">
                  {showStatus ? <span className="agent-node__pill">{statusLabel}</span> : null}
                  <span className="agent-node__arch-status-dot" aria-hidden />
                  {!disabled ? (
                    <button
                      type="button"
                      className="agent-node__remove"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                      }}
                      disabled={!canRemove}
                      aria-label="Eliminar agente"
                    >
                      ×
                    </button>
                  ) : null}
                </span>
              </>
            ) : isFrontend ? (
              <>
                <span className="agent-node__fe-icon-wrap" aria-hidden>
                  <svg className="agent-node__fe-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path
                      d="M9.5 7.5 5 12l4.5 4.5M14.5 7.5 19 12l-4.5 4.5"
                      stroke="currentColor"
                      strokeWidth="1.35"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                {headTitle}
                <span className="agent-node__head-tail">
                  {showStatus ? <span className="agent-node__pill">{statusLabel}</span> : null}
                  <span className="agent-node__fe-status-dot" aria-hidden />
                  {!disabled ? (
                    <button
                      type="button"
                      className="agent-node__remove agent-node__remove--fe"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                      }}
                      disabled={!canRemove}
                      aria-label="Eliminar agente"
                    >
                      ×
                    </button>
                  ) : null}
                </span>
              </>
            ) : isBackend ? (
              <>
                <span className="agent-node__be-icon-wrap" aria-hidden>
                  <svg className="agent-node__be-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <rect
                      x="3"
                      y="4.5"
                      width="18"
                      height="11.5"
                      rx="1.75"
                      stroke="currentColor"
                      strokeWidth="1.35"
                    />
                    <path
                      d="M9 20.25h6M12 16v4.25"
                      stroke="currentColor"
                      strokeWidth="1.35"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                {headTitle}
                <span className="agent-node__head-tail">
                  {showStatus ? <span className="agent-node__pill">{statusLabel}</span> : null}
                  <span className="agent-node__be-status-dot" aria-hidden />
                  {!disabled ? (
                    <button
                      type="button"
                      className="agent-node__remove agent-node__remove--be"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                      }}
                      disabled={!canRemove}
                      aria-label="Eliminar agente"
                    >
                      ×
                    </button>
                  ) : null}
                </span>
              </>
            ) : isData ? (
              <>
                <span className="agent-node__data-icon-wrap" aria-hidden>
                  <svg className="agent-node__data-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <ellipse cx="12" cy="6.5" rx="7" ry="2.75" stroke="currentColor" strokeWidth="1.35" />
                    <path
                      d="M5 6.5v5.5c0 1.4 3.14 2.5 7 2.5s7-1.1 7-2.5V6.5"
                      stroke="currentColor"
                      strokeWidth="1.35"
                    />
                    <path
                      d="M5 12v5.5c0 1.4 3.14 2.5 7 2.5s7-1.1 7-2.5V12"
                      stroke="currentColor"
                      strokeWidth="1.35"
                    />
                  </svg>
                </span>
                {headTitle}
                <span className="agent-node__head-tail">
                  {showStatus ? <span className="agent-node__pill">{statusLabel}</span> : null}
                  <span className="agent-node__data-status-dot" aria-hidden />
                  {!disabled ? (
                    <button
                      type="button"
                      className="agent-node__remove agent-node__remove--data"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                      }}
                      disabled={!canRemove}
                      aria-label="Eliminar agente"
                    >
                      ×
                    </button>
                  ) : null}
                </span>
              </>
            ) : isQa ? (
              <>
                <span className="agent-node__qa-icon-wrap" aria-hidden>
                  <svg className="agent-node__qa-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path
                      d="M7.5 12.5 10.5 15.5 17.5 8.5"
                      stroke="currentColor"
                      strokeWidth="1.85"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                {headTitle}
                <span className="agent-node__head-tail">
                  {showStatus ? <span className="agent-node__pill">{statusLabel}</span> : null}
                  <span className="agent-node__qa-status-dot" aria-hidden />
                  {!disabled ? (
                    <button
                      type="button"
                      className="agent-node__remove agent-node__remove--qa"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                      }}
                      disabled={!canRemove}
                      aria-label="Eliminar agente"
                    >
                      ×
                    </button>
                  ) : null}
                </span>
              </>
            ) : isAdmin ? (
              <>
                <span className="agent-node__adm-icon-wrap" aria-hidden>
                  <svg className="agent-node__adm-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path
                      d="M12 3l7 4v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V7l7-4z"
                      stroke="currentColor"
                      strokeWidth="1.35"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                {headTitle}
                <span className="agent-node__head-tail">
                  {showStatus ? <span className="agent-node__pill">{statusLabel}</span> : null}
                  <span className="agent-node__adm-status-dot" aria-hidden />
                  {!disabled ? (
                    <button
                      type="button"
                      className="agent-node__remove agent-node__remove--adm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                      }}
                      disabled={!canRemove}
                      aria-label="Eliminar agente"
                    >
                      ×
                    </button>
                  ) : null}
                </span>
              </>
            ) : isBizSkill ? (
              <>
                <span className={`agent-node__biz-icon-wrap agent-node__biz-icon-wrap--${vis}`} aria-hidden>
                  <CatalogSkillIcon iconId={vis} size={18} />
                </span>
                {headTitle}
                <span className="agent-node__head-tail">
                  {showStatus ? <span className="agent-node__pill">{statusLabel}</span> : null}
                  <span className={`agent-node__biz-dot agent-node__biz-dot--${vis}`} aria-hidden />
                  {!disabled ? (
                    <button
                      type="button"
                      className="agent-node__remove agent-node__remove--biz"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                      }}
                      disabled={!canRemove}
                      aria-label="Eliminar agente"
                    >
                      ×
                    </button>
                  ) : null}
                </span>
              </>
            ) : isXtra ? (
              <>
                <span className={`agent-node__xicon-wrap agent-node__xicon-wrap--${vis}`} aria-hidden>
                  <CatalogSkillIcon iconId={vis} size={18} />
                </span>
                {headTitle}
                <span className="agent-node__head-tail">
                  {showStatus ? <span className="agent-node__pill">{statusLabel}</span> : null}
                  <span className={`agent-node__xicon-dot agent-node__xicon-dot--${vis}`} aria-hidden />
                  {!disabled ? (
                    <button
                      type="button"
                      className="agent-node__remove agent-node__remove--xtra"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                      }}
                      disabled={!canRemove}
                      aria-label="Eliminar agente"
                    >
                      ×
                    </button>
                  ) : null}
                </span>
              </>
            ) : (
              <>
                <span className="agent-node__icon-only-wrap" aria-hidden>
                  <CatalogSkillIcon iconId={vis} size={18} />
                </span>
                {headTitle}
                <span className="agent-node__head-tail">
                  {showStatus ? <span className="agent-node__pill">{statusLabel}</span> : null}
                  {!disabled ? (
                    <button
                      type="button"
                      className="agent-node__remove"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                      }}
                      disabled={!canRemove}
                      aria-label="Eliminar agente"
                    >
                      ×
                    </button>
                  ) : null}
                </span>
              </>
            )}
          </div>

          <div className="agent-node__compact-summary nodrag nopan" onPointerDown={(e) => e.stopPropagation()}>
            {secondary ? (
              <p className="agent-node__compact-meta" title={secondary}>
                {secondary}
              </p>
            ) : null}
            {descripcion.trim() ? (
              <p className="agent-node__descripcion">{descripcion.trim()}</p>
            ) : null}
          </div>

          <div
            className="agent-node__activo-row"
            title="Indica si este nodo tiene flechas a otros en el lienzo. El estado de ejecución (pendiente, en curso…) se muestra arriba cuando corres el flujo en la página Ejecutar."
          >
            {isLinked ? (
              <span className="agent-node__badge-activo">Conectado</span>
            ) : (
              <span className="agent-node__badge-inactivo">Sin conectar</span>
            )}
          </div>

          {job?.cursorUrl ? (
            <div className="agent-node__links">
              <a href={job.cursorUrl} target="_blank" rel="noopener noreferrer" onPointerDown={(e) => e.stopPropagation()}>
                Cursor
              </a>
              {job.prUrl ? (
                <a href={job.prUrl} target="_blank" rel="noopener noreferrer" onPointerDown={(e) => e.stopPropagation()}>
                  PR
                </a>
              ) : null}
            </div>
          ) : null}
          {job?.errorMessage ? <p className="agent-node__err">{job.errorMessage}</p> : null}
        </div>
        <Handle
          type="target"
          position={Position.Top}
          id={WORKFLOW_TARGET_HANDLE}
          isConnectable={!disabled}
          title="Entrada (conectar aquí)"
          className="flow-handle flow-handle--in"
        />
        <Handle
          type="source"
          position={Position.Bottom}
          id={WORKFLOW_SOURCE_HANDLE}
          isConnectable={!disabled}
          title="Salida (arrastrar hacia otro agente)"
          className="flow-handle flow-handle--out"
        />
      </div>
    </div>
  );
}

export const AgentStepNode = memo(UnmemoAgentStepNode);
