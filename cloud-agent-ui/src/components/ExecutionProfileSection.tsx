import type {
  WorkflowArchitectureStyle,
  WorkflowSharedOptions,
  WorkflowTechStackId,
  ProjectExecutionProfile,
} from "@/types";
import {
  ARCHITECTURE_STYLE_OPTIONS,
  TECH_STACK_OPTIONS,
} from "@/workflow/workflowStepContext";

export type ExecutionProfileSlice = Pick<
  WorkflowSharedOptions,
  "projectExecutionProfile" | "executionArchitectureStyle" | "executionTechStack" | "executionProfileNotes"
>;

type Props = {
  value: ExecutionProfileSlice;
  onChange: (next: ExecutionProfileSlice) => void;
  disabled?: boolean;
};

const LEAD =
  "Define cómo interpretar arquitectura y tecnología en esta corrida. Los nodos pueden ir sin stack ni estilo fijo: aquí eliges el perfil del proyecto y, si quieres, valores por defecto para todo el flujo.";

export function ExecutionProfileSection({ value, onChange, disabled }: Props) {
  const id = "run-exec-profile";

  return (
    <fieldset className="fieldset execution-profile-section" disabled={disabled}>
      <legend className="legend">Perfil de ejecución · arquitectura y stack</legend>
      <p className="field-hint execution-profile-section__lead muted small">{LEAD}</p>

      <div className="field">
        <label htmlFor={`${id}-profile`}>Tipo de proyecto</label>
        <select
          id={`${id}-profile`}
          className="input"
          value={value.projectExecutionProfile}
          onChange={(e) =>
            onChange({
              ...value,
              projectExecutionProfile: e.target.value as ProjectExecutionProfile,
            })
          }
        >
          <option value="">— Sin fijar (los nodos y el spec deciden) —</option>
          <option value="greenfield">Desde cero · proyecto nuevo</option>
          <option value="brownfield">Proyecto existente · priorizar openspec/ y código real</option>
          <option value="migration">Migración · origen (legado) y destino (nueva versión)</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor={`${id}-arch`}>
          Arquitectura por defecto <span className="optional">(si el nodo Arquitecto va vacío)</span>
        </label>
        <select
          id={`${id}-arch`}
          className="input"
          value={value.executionArchitectureStyle}
          onChange={(e) =>
            onChange({
              ...value,
              executionArchitectureStyle: e.target.value as WorkflowArchitectureStyle,
            })
          }
        >
          {ARCHITECTURE_STYLE_OPTIONS.map((o) => (
            <option key={o.id || "none"} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor={`${id}-tech`}>
          Stack por defecto <span className="optional">(si Front/Back/QA/Datos van vacíos)</span>
        </label>
        <select
          id={`${id}-tech`}
          className="input"
          value={value.executionTechStack}
          onChange={(e) =>
            onChange({
              ...value,
              executionTechStack: e.target.value as WorkflowTechStackId,
            })
          }
        >
          {TECH_STACK_OPTIONS.map((o) => (
            <option key={o.id || "none"} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor={`${id}-notes`}>Notas para esta ejecución</label>
        <textarea
          id={`${id}-notes`}
          className="input execution-profile-section__notes"
          rows={3}
          value={value.executionProfileNotes}
          onChange={(e) => onChange({ ...value, executionProfileNotes: e.target.value })}
          placeholder="Ej. monorepo pnpm; API en Nest bajo apps/api; no introducir frameworks nuevos…"
          autoComplete="off"
        />
      </div>
    </fieldset>
  );
}
