import {
  FormEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { createPortal } from "react-dom";
import type {
  WorkflowEdge,
  WorkflowStepDraft,
  WorkflowSharedOptions,
  WorkflowStepSkillId,
  WorkflowStepState,
  WorkflowToolType,
} from "@/types";
import { loadAgentLibrary } from "@/storage/agentLibrary";
import { getExecutionOrder } from "@/flow/executionOrder";
import {
  stepReadyForRunWithLibrary,
  stepRunBlockReasonWithLibrary,
} from "@/flow/resolveNodeDescripcion";
import { ensureStepPrompts } from "@/storage/designDraft";
import { defaultPromptForSkill, defaultRulesForSkill } from "@/workflow/agentRoleDefaults";
import { emptyStepAt, emptyToolStepAt, newWorkflowStepId, nextStepPosition } from "@/workflow/initialSteps";
import { CatalogSkillIcon } from "@/components/CatalogSkillIcon";
import {
  WORKFLOW_CATALOG,
  isCustomWorkflowSkillId,
  resolveStepNodeIconId,
  workflowSkillLabel,
} from "@/workflow/stepSkills";
import { WorkflowFlowCanvas } from "@/flow/WorkflowFlowCanvas";

type Props = {
  disabled: boolean;
  steps: WorkflowStepDraft[];
  onStepsChange: (steps: WorkflowStepDraft[] | ((prev: WorkflowStepDraft[]) => WorkflowStepDraft[])) => void;
  workflowEdges: WorkflowEdge[] | undefined;
  onWorkflowEdgesChange: Dispatch<SetStateAction<WorkflowEdge[] | undefined>>;
  timelineSteps: WorkflowStepState[];
  options: WorkflowSharedOptions;
  onOptionsChange: (o: WorkflowSharedOptions) => void;
  onRun: () => void;
  /** Texto del botón que lleva a la pantalla de ejecución */
  runButtonLabel?: string;
  /** Abre el flujo de guardado (p. ej. diálogo con nombre) en Diseño */
  onSaveFlow?: () => void;
  /** Sustituye el lienzo por el flujo de demostración (p. ej. desde Diseño) */
  onLoadDemoFlow?: () => void;
  /** Plantilla migración + OpenSpec (prep → … → analista lista archivos → taskBoard → foreach → frontend → QA) */
  onLoadMigrationDemoFlow?: () => void;
  /** Cambios pendientes de volcar al borrador (p. ej. debounce de sesión) */
  actionsUnsaved?: boolean;
};

export { createInitialSteps } from "@/workflow/initialSteps";

export function WorkflowEditor({
  disabled,
  steps,
  onStepsChange,
  workflowEdges,
  onWorkflowEdgesChange,
  timelineSteps,
  options,
  onOptionsChange,
  onRun,
  runButtonLabel = "Ejecución",
  onSaveFlow,
  onLoadDemoFlow,
  onLoadMigrationDemoFlow,
  actionsUnsaved = false,
}: Props) {
  const formId = useId();
  const formDomId = `workflow-form-${formId.replace(/:/g, "")}`;
  const starterDialogRef = useRef<HTMLDialogElement>(null);

  const [agentLibTick, setAgentLibTick] = useState(0);
  useEffect(() => {
    const onLib = () => setAgentLibTick((n) => n + 1);
    globalThis.addEventListener("agent-library-updated", onLib);
    return () => globalThis.removeEventListener("agent-library-updated", onLib);
  }, []);
  const agentLibrary = useMemo(() => loadAgentLibrary(), [agentLibTick]);

  const [catalogQuery, setCatalogQuery] = useState("");
  const filteredLibraryAgents = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    if (!q) return agentLibrary;
    return agentLibrary.filter((a) => {
      const titulo = (a.titulo ?? "").toLowerCase();
      const desc = (a.descripcion ?? "").toLowerCase();
      const prompt = (a.prompt ?? "").toLowerCase();
      const rules = (a.rulesText ?? "").toLowerCase();
      const skill = workflowSkillLabel(a.skillId).toLowerCase();
      return (
        titulo.includes(q) ||
        desc.includes(q) ||
        prompt.includes(q) ||
        rules.includes(q) ||
        skill.includes(q)
      );
    });
  }, [agentLibrary, catalogQuery]);

  const showStarterModal = steps.length === 0 && !disabled;

  useLayoutEffect(() => {
    const d = starterDialogRef.current;
    if (!d) return;
    if (showStarterModal) {
      if (!d.open) d.showModal();
    } else if (d.open) {
      d.close();
    }
  }, [showStarterModal]);

  function addStepWithSkill(skillId: WorkflowStepSkillId) {
    onStepsChange((prev) => {
      const pos = nextStepPosition(prev);
      const base = emptyStepAt(pos);
      const label = skillId ? workflowSkillLabel(skillId) : "";
      const cat = WORKFLOW_CATALOG.find((c) => c.id === skillId);
      return [
        ...prev,
        {
          ...base,
          skillId,
          titulo: label,
          roleName: "",
          descripcion: cat?.defaultDescripcion ?? "",
          prompt: defaultPromptForSkill(skillId),
          rulesText: defaultRulesForSkill(skillId),
          architectureStyle: skillId === "architect" ? base.architectureStyle : "",
          techStack:
            skillId === "frontend" || skillId === "backend" || skillId === "qa" || skillId === "data"
              ? base.techStack
              : "",
        },
      ];
    });
  }

  function addStepFromLibraryAgent(agent: WorkflowStepDraft) {
    onStepsChange((prev) => {
      const pos = nextStepPosition(prev);
      const skillId = agent.skillId;
      const titulo =
        (agent.titulo ?? "").trim() || (skillId ? workflowSkillLabel(skillId) : "") || "Agente";
      return [
        ...prev,
        {
          id: newWorkflowStepId(),
          nodeKind: "agent" as const,
          titulo,
          descripcion: agent.descripcion ?? "",
          prompt: agent.prompt ?? "",
          rulesText: agent.rulesText ?? "",
          skillId,
          nodeIconId: agent.nodeIconId ?? "",
          roleName: agent.roleName ?? "",
          architectureStyle: agent.architectureStyle ?? "",
          techStack: agent.techStack ?? "",
          position: pos,
        },
      ];
    });
  }

  function addToolStep(toolType: WorkflowToolType) {
    onStepsChange((prev) => {
      const pos = nextStepPosition(prev);
      return [...prev, emptyToolStepAt(pos, toolType)];
    });
  }

  function libraryAgentCardSubtitle(agent: WorkflowStepDraft): string {
    const d = (agent.descripcion ?? "").replace(/\s+/g, " ").trim();
    const skill = workflowSkillLabel(agent.skillId);
    const short = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max)}…`);
    if (d && skill) return short(`${skill} · ${d}`, 96);
    if (d) return short(d, 100);
    return skill || "Sin descripción";
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ready = ensureStepPrompts(steps, agentLibrary);
    const ordered = getExecutionOrder(ready, workflowEdges);
    if (!ordered.every((s) => stepReadyForRunWithLibrary(s, agentLibrary)) || disabled) return;
    onRun();
  }

  const stepsReadyForValidation = useMemo(
    () => ensureStepPrompts(steps, agentLibrary),
    [steps, agentLibrary],
  );
  const orderedForRun = useMemo(
    () => getExecutionOrder(stepsReadyForValidation, workflowEdges),
    [stepsReadyForValidation, workflowEdges],
  );
  const firstRunBlocker = useMemo(
    () => orderedForRun.find((s) => !stepReadyForRunWithLibrary(s, agentLibrary)),
    [orderedForRun, agentLibrary],
  );
  const canRun =
    steps.length > 0 &&
    orderedForRun.every((s) => stepReadyForRunWithLibrary(s, agentLibrary)) &&
    !disabled;
  const runBlockedHint =
    !canRun && !disabled && firstRunBlocker
      ? `${stepRunBlockReasonWithLibrary(firstRunBlocker, agentLibrary) || "Revisa este paso."} Nodo: «${(firstRunBlocker.titulo ?? "").trim() || "Sin título"}».`
      : !canRun && !disabled && steps.length === 0
        ? "Añade al menos un paso al flujo."
        : null;

  const starterDialog =
    typeof document !== "undefined"
      ? createPortal(
          <dialog
            ref={starterDialogRef}
            className="flow-starter-dialog"
            aria-labelledby={`${formId}-starter-title`}
            onCancel={(e) => {
              if (steps.length === 0) e.preventDefault();
            }}
          >
            <div className="flow-starter-dialog__inner">
              <h2 id={`${formId}-starter-title`} className="flow-starter-dialog__title">
                ¿Con qué quieres comenzar?
              </h2>
              <p className="flow-starter-dialog__lead muted small">
                Consultoría y análisis al inicio si el flujo es sobre decisiones o documentos; roles técnicos cuando
                toque implementar en repo. Siempre puedes mezclar pasos después desde el catálogo.
              </p>
              <ul className="flow-starter-dialog__list">
                {WORKFLOW_CATALOG.map((item) => (
                  <li key={item.id} className="flow-starter-dialog__li">
                    <button
                      type="button"
                      className={`flow-starter-dialog__card flow-starter-dialog__card--${item.id}`}
                      disabled={disabled}
                      onClick={() => addStepWithSkill(item.id)}
                    >
                      <span className="flow-starter-dialog__icon-wrap" aria-hidden>
                        <CatalogSkillIcon iconId={item.id} />
                      </span>
                      <span className="flow-starter-dialog__main">
                        <span className="flow-starter-dialog__card-title">{item.title}</span>
                        <span className="flow-starter-dialog__card-sub">{item.subtitle}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {onLoadDemoFlow || onLoadMigrationDemoFlow ? (
                <div className="flow-starter-dialog__demo">
                  {onLoadDemoFlow ? (
                    <>
                      <button
                        type="button"
                        className="btn btn--secondary flow-starter-dialog__demo-btn"
                        disabled={disabled}
                        onClick={() => onLoadDemoFlow()}
                      >
                        Cargar flujo de prueba completo
                      </button>
                      <p className="flow-starter-dialog__demo-hint muted small">
                        OpenSpec prep → consultor → analista → arquitecto → resumen → bloc → foreach (back→front).{" "}
                        <strong>9 nodos</strong>.
                      </p>
                    </>
                  ) : null}
                  {onLoadMigrationDemoFlow ? (
                    <>
                      <button
                        type="button"
                        className="btn btn--secondary flow-starter-dialog__demo-btn flow-starter-dialog__demo-btn--migration"
                        disabled={disabled}
                        onClick={() => onLoadMigrationDemoFlow()}
                      >
                        Cargar flujo migración + OpenSpec
                      </button>
                      <p className="flow-starter-dialog__demo-hint muted small">
                        Prep → OpenSpec → consultor → arquitecto → analista (**lista numerada de archivos legado**) → **Bloc** → **Foreach** → Frontend (×N por archivo) → QA. Sin datos ni backend.{" "}
                        <strong>9 nodos</strong>; Foreach repite Frontend tantas veces como archivos liste el bloc. Git en Ejecución.
                      </p>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>
          </dialog>,
          document.body
        )
      : null;

  return (
    <div className="card form--flow workflow-studio">
      <form
        id={formDomId}
        className="workflow-studio__sidebar form"
        onSubmit={handleSubmit}
        aria-labelledby={`${formId}-title`}
      >
        <h2 id={`${formId}-title`} className="card__title">
          Flujo de agentes
        </h2>
        <p className="muted small workflow-studio__intro">
          Lienzo único para código o solo consultoría. <strong>Conexión Git</strong> y perfil de ejecución se configuran en
          la pantalla <strong>Ejecución del flujo</strong> antes de lanzar.
        </p>

        <fieldset className="fieldset fieldset--compact fieldset--branches" disabled={disabled}>
          <legend className="legend">Ramas y PR</legend>

          <div className="field field--branches-base">
            <label htmlFor={`${formId}-base`}>Rama base</label>
            <input
              id={`${formId}-base`}
              type="text"
              value={options.baseRef}
              onChange={(e) => {
                const baseRef = e.target.value;
                const t = baseRef.trim().toLowerCase();
                const next: WorkflowSharedOptions = { ...options, baseRef };
                if (t && t !== "main" && options.createMainIfMissing) {
                  next.createMainIfMissing = false;
                }
                onOptionsChange(next);
              }}
              className="input"
              autoComplete="off"
              placeholder="main · vacío = default del repo"
            />
            <p className="field-hint field-hint--branches">Vacío: el servidor usa la rama por defecto del repo (o main).</p>
          </div>

          <div className="fieldset-branches__checks">
            {(options.gitProvider === "github" || options.gitProvider === "") &&
            (!options.baseRef.trim() || options.baseRef.trim().toLowerCase() === "main") ? (
              <div className="branch-check">
                <div className="branch-check__row">
                  <input
                    id={`${formId}-create-main`}
                    type="checkbox"
                    checked={options.createMainIfMissing}
                    onChange={(e) => onOptionsChange({ ...options, createMainIfMissing: e.target.checked })}
                    className="checkbox branch-check__input"
                  />
                  <label htmlFor={`${formId}-create-main`} className="branch-check__label">
                    Crear rama <code className="branch-check__code">main</code> en GitHub si no existe
                  </label>
                </div>
                <p className="branch-check__hint">
                  Misma punta que la rama por defecto del repo. Requiere GitHub y PAT con escritura.
                </p>
              </div>
            ) : null}

            <div className="branch-check">
              <div className="branch-check__row">
                <input
                  id={`${formId}-pr`}
                  type="checkbox"
                  checked={options.autoCreatePr}
                  onChange={(e) => onOptionsChange({ ...options, autoCreatePr: e.target.checked })}
                  className="checkbox branch-check__input"
                />
                <label htmlFor={`${formId}-pr`} className="branch-check__label">
                  Crear PR hacia la rama base (recomendado)
                </label>
              </div>
              <p className="branch-check__hint">
                Con la rama de trabajo fija (abajo o auto al ejecutar), Cursor puede abrir PRs. Tras{" "}
                <strong>OpenSpec</strong>, <strong>Backend</strong> y <strong>Frontend</strong> la ejecución muestra un
                modal para abrir el PR / Cursor y confirmar antes de seguir (OpenSpec también pide PR en la API). El
                resto de agentes usan esta casilla solo en la petición a Cursor, sin modal.
              </p>
            </div>
          </div>

          <div className="field field--branches-dest">
            <label htmlFor={`${formId}-branch`}>
              Rama de trabajo <span className="optional">(opcional)</span>
            </label>
            <input
              id={`${formId}-branch`}
              type="text"
              value={options.branchName ?? ""}
              onChange={(e) =>
                onOptionsChange({
                  ...options,
                  branchName: e.target.value.trim() ? e.target.value.trim() : null,
                })
              }
              placeholder="cursor/mi-workflow"
              className="input"
              autoComplete="off"
            />
            <p className="field-hint field-hint--branches">
              Vacío: al ejecutar se genera <code className="branch-check__code">cursor/wf-…</code> única por corrida.
              Todos los agentes (incl. Foreach) commitan en esa misma rama para evitar ramas sueltas por tarea.
            </p>
          </div>
        </fieldset>
      </form>

      <div className="workflow-studio__canvas-col">
        <div className="workflow-studio__canvas-body">
          <div className="workflow-studio__canvas-main">
            <div className="flow-tools-bar" aria-label="Herramientas del lienzo">
              <div className="flow-tools-bar__lead">
                <h3 className="flow-tools-bar__title">Herramientas</h3>
              </div>
              <div className="flow-tools-bar__actions">
                <button
                  type="button"
                  className="flow-tools-bar__btn flow-tools-bar__btn--openspec"
                  disabled={disabled}
                  title="Audita o crea openspec/ y deja informe de estado (ideal al inicio del flujo)"
                  onClick={() => addToolStep("openspecPrep")}
                >
                  <span className="flow-tools-bar__btn-icon" aria-hidden>
                    ◎
                  </span>
                  <span className="flow-tools-bar__btn-text">
                    <span className="flow-tools-bar__btn-title">OpenSpec</span>
                  </span>
                  <span className="flow-tools-bar__btn-plus" aria-hidden>
                    +
                  </span>
                </button>
                <button
                  type="button"
                  className="flow-tools-bar__btn flow-tools-bar__btn--board"
                  disabled={disabled}
                  title="IA normaliza lista del paso anterior"
                  onClick={() => addToolStep("taskBoard")}
                >
                  <span className="flow-tools-bar__btn-icon" aria-hidden>
                    ☰
                  </span>
                  <span className="flow-tools-bar__btn-text">
                    <span className="flow-tools-bar__btn-title">Bloc de tareas</span>
                  </span>
                  <span className="flow-tools-bar__btn-plus" aria-hidden>
                    +
                  </span>
                </button>
                <button
                  type="button"
                  className="flow-tools-bar__btn flow-tools-bar__btn--foreach"
                  disabled={disabled}
                  title="Una vuelta por tarea del contexto"
                  onClick={() => addToolStep("foreach")}
                >
                  <span className="flow-tools-bar__btn-icon" aria-hidden>
                    ↻
                  </span>
                  <span className="flow-tools-bar__btn-text">
                    <span className="flow-tools-bar__btn-title">Foreach</span>
                  </span>
                  <span className="flow-tools-bar__btn-plus" aria-hidden>
                    +
                  </span>
                </button>
                <button
                  type="button"
                  className="flow-tools-bar__btn flow-tools-bar__btn--summary"
                  disabled={disabled}
                  title="IA condensa el contexto para ver y compartir"
                  onClick={() => addToolStep("summary")}
                >
                  <span className="flow-tools-bar__btn-icon" aria-hidden>
                    ¶
                  </span>
                  <span className="flow-tools-bar__btn-text">
                    <span className="flow-tools-bar__btn-title">Resumen</span>
                  </span>
                  <span className="flow-tools-bar__btn-plus" aria-hidden>
                    +
                  </span>
                </button>
                <button
                  type="button"
                  className="flow-tools-bar__btn flow-tools-bar__btn--link"
                  disabled={disabled}
                  title="URL de referencia para los agentes siguientes"
                  onClick={() => addToolStep("link")}
                >
                  <span className="flow-tools-bar__btn-icon" aria-hidden>
                    🔗
                  </span>
                  <span className="flow-tools-bar__btn-text">
                    <span className="flow-tools-bar__btn-title">Enlace</span>
                  </span>
                  <span className="flow-tools-bar__btn-plus" aria-hidden>
                    +
                  </span>
                </button>
              </div>
            </div>
            <WorkflowFlowCanvas
              steps={steps}
              onStepsChange={onStepsChange}
              workflowEdges={workflowEdges}
              onWorkflowEdgesChange={onWorkflowEdgesChange}
              timelineSteps={timelineSteps}
              disabled={disabled}
              agentLibrary={agentLibrary}
            />
          </div>
          <aside className="agents-add-panel" aria-label="Biblioteca y acciones del flujo">
            <div className="agents-add-panel__lead">
              <section className="agents-add-panel__acciones" aria-labelledby={`${formId}-acciones-title`}>
                <div className="agents-add-panel__acciones-head">
                  <h2 id={`${formId}-acciones-title`} className="agents-add-panel__acciones-title">
                    Acciones
                  </h2>
                  {actionsUnsaved ? (
                    <span className="agents-add-panel__unsaved">
                      <span className="agents-add-panel__unsaved-dot" aria-hidden />
                      Sin guardar
                    </span>
                  ) : null}
                </div>
                <div className="agents-add-panel__actions">
                  {onSaveFlow ? (
                    <button
                      type="button"
                      className="agents-add-panel__btn-save"
                      disabled={disabled}
                      onClick={onSaveFlow}
                    >
                      <span className="agents-add-panel__btn-save-icon" aria-hidden>
                        <IconFloppy />
                      </span>
                      Guardar flujo
                    </button>
                  ) : null}
                  {onLoadDemoFlow ? (
                    <button
                      type="button"
                      className="agents-add-panel__btn-demo btn btn--secondary btn--small"
                      disabled={disabled}
                      onClick={() => onLoadDemoFlow()}
                    >
                      Flujo de prueba
                    </button>
                  ) : null}
                  {onLoadMigrationDemoFlow ? (
                    <button
                      type="button"
                      className="agents-add-panel__btn-demo agents-add-panel__btn-migration btn btn--secondary btn--small"
                      disabled={disabled}
                      onClick={() => onLoadMigrationDemoFlow()}
                      title="Migración con OpenSpec (lineal)"
                    >
                      Migración OpenSpec
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    form={formDomId}
                    className="agents-add-panel__btn-run"
                    disabled={!canRun}
                    title={runBlockedHint ?? undefined}
                  >
                    <span className="agents-add-panel__btn-run-icon" aria-hidden>
                      <IconPlay />
                    </span>
                    {runButtonLabel}
                  </button>
                  {runBlockedHint ? (
                    <p className="agents-add-panel__run-blocked muted small" role="status">
                      {runBlockedHint}
                    </p>
                  ) : null}
                </div>
              </section>

              <div className="agents-add-panel__stats" aria-label="Estadísticas del flujo">
                <div className="agents-add-panel__stat">
                  <span className="agents-add-panel__stat-value">{steps.length}</span>
                  <span className="agents-add-panel__stat-label">Nodos</span>
                </div>
                <div className="agents-add-panel__stat">
                  <span className="agents-add-panel__stat-value agents-add-panel__stat-value--biblioteca">
                    {agentLibrary.length}
                  </span>
                  <span className="agents-add-panel__stat-label">En biblioteca</span>
                </div>
              </div>
            </div>

            <div className="agents-add-panel__catalog-bar">
              <h3 className="agents-add-panel__heading">Biblioteca</h3>
              <span className="agents-add-panel__eyebrow">Añadir al flujo</span>
            </div>
            <div className="agents-add-panel__search-wrap">
              <span className="agents-add-panel__search-icon" aria-hidden>
                <IconSearch />
              </span>
              <input
                type="search"
                className="agents-add-panel__search"
                placeholder="Buscar agente…"
                value={catalogQuery}
                onChange={(e) => setCatalogQuery(e.target.value)}
                autoComplete="off"
                aria-label="Buscar en tu biblioteca"
              />
            </div>
            <p className="agents-add-panel__hint muted small">
              Cada tarjeta añade al lienzo una <strong>copia</strong> del agente (título, prompt y rol). Crea y edita
              agentes en la pestaña <strong>Agentes</strong>.
            </p>
            {filteredLibraryAgents.length > 0 ? (
              <section className="agents-add-panel__library-scroll" aria-label="Agentes de tu biblioteca">
                <ul className="agents-add-panel__list">
                  {filteredLibraryAgents.map((agent) => {
                    const iconId = resolveStepNodeIconId({
                      skillId: agent.skillId,
                      nodeIconId: agent.nodeIconId,
                    });
                    const cardMod =
                      !agent.skillId || isCustomWorkflowSkillId(agent.skillId) ? "library" : agent.skillId;
                    return (
                      <li key={agent.id} className="agents-add-panel__li">
                        <button
                          type="button"
                          className={`agents-add-panel__card agents-add-panel__card--${cardMod}`}
                          disabled={disabled}
                          onClick={() => addStepFromLibraryAgent(agent)}
                        >
                          <span className="agents-add-panel__card-icon-wrap" aria-hidden>
                            <CatalogSkillIcon iconId={iconId} />
                          </span>
                          <span className="agents-add-panel__card-main">
                            <span className="agents-add-panel__card-title">
                              {(agent.titulo ?? "").trim() || workflowSkillLabel(agent.skillId) || "Agente"}
                            </span>
                            <span className="agents-add-panel__card-sub">{libraryAgentCardSubtitle(agent)}</span>
                          </span>
                          <span className="agents-add-panel__card-plus" aria-hidden>
                            +
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : (
              <p className="agents-add-panel__empty muted small">
                {agentLibrary.length === 0
                  ? "No hay agentes en tu biblioteca. Crea y guarda agentes en la pestaña Agentes."
                  : "Ningún agente coincide con la búsqueda."}
              </p>
            )}
          </aside>
        </div>
      </div>

      {starterDialog}
    </div>
  );
}

function IconFloppy() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M5 3h10.2L19 6.8V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <path d="M7 3v5h8V3" />
      <path d="M7 15h10v6H7z" />
    </svg>
  );
}

function IconPlay() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5v14l11-7L8 5z" />
    </svg>
  );
}

function IconSearch() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" strokeLinecap="round" />
    </svg>
  );
}
