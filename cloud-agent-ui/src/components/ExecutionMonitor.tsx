import type { JobWaitUiPhase } from "@/api/waitForJob";
import { labelApiStatus, labelJobWaitPhase, labelStepStatus, labelWorkflowPhase } from "@/labels";
import type {
  WorkflowRunContext,
  WorkflowSharedOptions,
  WorkflowStepDraft,
  WorkflowStepState,
  WorkflowUiPhase,
} from "@/types";
import { defaultRulesForSkill } from "@/workflow/agentRoleDefaults";
import { normalizeWorkflowStepSkillId, workflowSkillLabel } from "@/workflow/stepSkills";
import {
  ARCHITECTURE_STYLE_OPTIONS,
  TECH_STACK_OPTIONS,
} from "@/workflow/workflowStepContext";
import { isToolStep } from "@/workflow/workflowTool";

type AgentsProps = {
  tasks: WorkflowStepDraft[];
};

export function RunAgentsPanel({ tasks }: AgentsProps) {
  return (
    <section className="card run-panel run-agents-panel" aria-labelledby="run-tasks-title">
      <div className="run-agents-panel__head">
        <span className="run-agents-panel__icon" aria-hidden>
          <IconAgents />
        </span>
        <h2 id="run-tasks-title" className="run-agents-panel__title">
          Agentes del flujo
        </h2>
      </div>
      <p className="run-panel__hint muted small run-agents-panel__hint">
        Cada agente recibe el requerimiento global, el rol, bloque de sistema, reglas editables, restricciones del nodo
        (arquitectura/stack, perfil de ejecución y notas de la pantalla Ejecutar) y su prompt base, en el orden de
        ejecución.
      </p>
      <ol className="run-task-list">
        {tasks.map((s, i) => {
          const title = s.titulo.trim() || "Sin título";
          if (isToolStep(s)) {
            const tt = s.toolType ?? "";
            const sub =
              tt === "taskBoard"
                ? "Bloc de tareas · herramienta IA (normaliza salida del paso anterior)"
                : tt === "foreach"
                  ? "Foreach · repite agentes posteriores por cada tarea del contexto"
                  : tt === "summary"
                    ? "Resumen · herramienta IA (condensa el contexto para ver en ejecución)"
                    : tt === "openspecPrep"
                      ? "OpenSpec · repo(s) + openspec/ (1 o 2 llamadas API si front/back separados)"
                      : "Enlace · referencia compartida";
            return (
              <li key={s.id} className="run-task-list__item run-task-list__item--tool">
                <details className="run-task-details" {...(i === 0 ? { open: true } : {})}>
                  <summary className="run-task-details__summary">
                    <span className="run-task-details__badge run-task-details__badge--tool">{i + 1}</span>
                    <span className="run-task-details__head-text">
                      <span className="run-task-details__name">{title}</span>
                      <span className="run-task-details__sub">{sub}</span>
                    </span>
                    <span className="run-task-details__chevron" aria-hidden />
                  </summary>
                  <div className="run-task-details__body">
                    {tt === "taskBoard" ? (
                      <>
                        <p className="run-task-details__prompt-label">Contenido en ejecución</p>
                        <p className="muted small run-task-details__tool-note">
                          Nodo herramienta: al ejecutar llama a la API como un agente con rol de normalizador y genera la
                          lista a partir de la salida del paso anterior. Colócalo después del arquitecto (u otro que
                          deje el diseño por escrito).
                        </p>
                      </>
                    ) : tt === "foreach" ? (
                      <>
                        <p className="run-task-details__prompt-label">Comportamiento</p>
                        <p className="muted small run-task-details__tool-note">
                          Herramienta sin API propia: en ejecución parsea listas numeradas o con viñeta del contexto y
                          ejecuta <strong>en bucle</strong> los <strong>agentes</strong> conectados después (mismo orden
                          del flujo). No puede haber otros nodos herramienta en ese tramo.
                        </p>
                      </>
                    ) : tt === "summary" ? (
                      <>
                        <p className="run-task-details__prompt-label">Comportamiento</p>
                        <p className="muted small run-task-details__tool-note">
                          Colócalo después de uno o varios agentes. En ejecución llama a la API con un rol de resumen y
                          genera un texto corto en Markdown; lo verás en la línea de tiempo y lo reciben los agentes
                          posteriores como contexto.
                        </p>
                      </>
                    ) : tt === "openspecPrep" ? (
                      <>
                        <p className="run-task-details__prompt-label">Comportamiento</p>
                        <p className="muted small run-task-details__tool-note">
                          Colócalo al <strong>inicio</strong> del flujo (antes del consultor) para auditar o crear{" "}
                          <code>openspec/</code> (análisis del repo + specs) y dejar un informe Markdown; con repos
                          separados front/back ejecuta <strong>dos</strong> llamadas (una por remoto). Los pasos
                          siguientes reciben el bloque combinado.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="run-task-details__prompt-label">URL</p>
                        <p className="run-task-details__link-line">
                          <a href={(s.toolLinkUrl ?? "").trim() || undefined} target="_blank" rel="noreferrer">
                            {(s.toolLinkLabel ?? "").trim() || (s.toolLinkUrl ?? "").trim() || "—"}
                          </a>
                        </p>
                      </>
                    )}
                  </div>
                </details>
              </li>
            );
          }
          const sub =
            (s.descripcion ?? "").trim() ||
            (s.skillId ? workflowSkillLabel(s.skillId) : null);
          const skillNorm = normalizeWorkflowStepSkillId(s.skillId);
          const rulesEffective = (s.rulesText ?? "").trim() || defaultRulesForSkill(skillNorm);
          return (
            <li key={s.id} className="run-task-list__item">
              <details className="run-task-details" {...(i === 0 ? { open: true } : {})}>
                <summary className="run-task-details__summary">
                  <span className="run-task-details__badge">{i + 1}</span>
                  <span className="run-task-details__head-text">
                    <span className="run-task-details__name">{title}</span>
                    {sub ? <span className="run-task-details__sub">{sub}</span> : null}
                  </span>
                  <span className="run-task-details__chevron" aria-hidden />
                </summary>
                <div className="run-task-details__body">
                  <p className="run-task-details__prompt-label">Reglas (editables; si están vacías se usan las del rol)</p>
                  <pre className="run-task-details__prompt run-task-details__prompt--rules">{rulesEffective}</pre>
                  <p className="run-task-details__prompt-label">Prompt base del paso</p>
                  <pre className="run-task-details__prompt">{s.prompt}</pre>
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function IconAgents() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path
        d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RunAgentLog({ step }: { step: WorkflowStepState }) {
  const jobLine = step.job
    ? `> Job ${step.job.id} · ${labelApiStatus(step.job.status)}`
    : "> Enviando petición a la API…";

  const lines = ["> Invocando POST /api/cloud-agent/run…", jobLine, "> Esperando respuesta de Cursor…"];

  return (
    <div className="run-agent-log" aria-label="Registro del agente en ejecución">
      <div className="run-agent-log__head">
        <span className="run-agent-log__title">agent-log</span>
      </div>
      <pre className="run-agent-log__body">{lines.join("\n")}</pre>
    </div>
  );
}

type LiveProps = {
  phase: WorkflowUiPhase;
  globalError: string | null;
  timelineSteps: WorkflowStepState[];
  busy: boolean;
  runSession: WorkflowRunContext | null;
  jobWaitPhase: JobWaitUiPhase;
};

export function RunLivePanel({
  phase,
  globalError,
  timelineSteps,
  busy,
  runSession,
  jobWaitPhase,
}: LiveProps) {
  const activeIdx = timelineSteps.findIndex((s) => s.stepStatus === "en_curso");
  const active = activeIdx >= 0 ? timelineSteps[activeIdx] : undefined;
  const headerJobId = active?.job?.id ?? null;

  return (
    <section className="card run-panel run-live-panel" aria-labelledby="run-live-title">
      <div className="run-live-panel__head">
        <h2 id="run-live-title" className="run-panel__title run-live-panel__title">
          Ejecución en vivo
        </h2>
        {headerJobId ? (
          <span className="run-live-panel__job-id mono small" title="Identificador del trabajo en curso">
            Job {headerJobId}
          </span>
        ) : null}
      </div>

      {runSession && phase !== "idle" ? (
        <div className="run-live-session-strip muted small" aria-label="Identificador de la ejecución del flujo">
          <p className="run-live-session-strip__line">
            <strong>ID ejecución</strong>{" "}
            <span className="mono" title={runSession.executionId}>
              {runSession.executionId}
            </span>
          </p>
          <p className="run-live-session-strip__line">
            <strong>Rama de trabajo</strong>{" "}
            <span className="mono">{runSession.workflowBranch}</span> — todos los pasos que llaman a Cursor usan esta
            rama para acumular commits y orientar un único PR hacia la rama base.
          </p>
          <p className="run-live-session-strip__note">
            Cada paso del lienzo sigue siendo una llamada distinta a la API de Cursor (un job por paso). La rama fija evita
            ramas sueltas distintas por tarea; no es posible reutilizar literalmente el mismo agente remoto entre pasos.
          </p>
        </div>
      ) : null}

      <div className="run-live-api-row" aria-live="polite">
        <span className="run-live-api-row__label">Estado API</span>
        <span className="run-live-api-row__value">
          {busy ? (
            <>
              <span className="run-live-spinner" aria-hidden />
              <span>{labelApiStatus(active?.job?.status ?? "creating")}</span>
            </>
          ) : phase === "finalizado" ? (
            "Completado"
          ) : phase === "error" ? (
            "Error"
          ) : (
            "Listo"
          )}
        </span>
      </div>

      {busy && jobWaitPhase ? (
        <p className="run-live-wait-phase muted small" aria-live="polite">
          <strong>Siguiente paso:</strong> {labelJobWaitPhase(jobWaitPhase)}
        </p>
      ) : null}

      <p className="run-live-phase-strip muted small" aria-live="polite">
        {labelWorkflowPhase(phase)}
      </p>

      {globalError && phase !== "idle" ? (
        <div className="alert alert--error run-live-alert" role="alert">
          {globalError}
        </div>
      ) : null}

      {timelineSteps.length === 0 && phase === "idle" ? (
        <p className="muted small run-live-empty">Aún no hay ejecución en curso.</p>
      ) : (
        <ul className="timeline-list run-live-timeline">
          {timelineSteps.map((step, i) => {
            const tool = (step.nodeKind ?? "agent") === "tool";
            const board = step.toolType === "taskBoard";
            const foreach = step.toolType === "foreach";
            const summary = step.toolType === "summary";
            const openspecPrep = step.toolType === "openspecPrep";
            const toolUsesAgentApi = board || summary || openspecPrep;
            return (
              <li
                key={step.draftId}
                className={`timeline-item${tool ? " timeline-item--tool" : ""} ${step.stepStatus !== "pendiente" ? `timeline-item--${step.stepStatus}` : ""}`}
              >
                <div className="timeline-item__track" aria-hidden>
                  <span className="timeline-item__dot" />
                  {i < timelineSteps.length - 1 ? <span className="timeline-item__line" /> : null}
                </div>
                <div className="timeline-item__body">
                  <div className="timeline-item__header">
                    <span className="timeline-item__index">
                      {tool ? `Herramienta ${i + 1}` : `Agente ${i + 1}`}
                    </span>
                    <span className={`timeline-item__pill timeline-item__pill--${step.stepStatus}`}>
                      {labelStepStatus(step.stepStatus)}
                    </span>
                  </div>
                  <h3 className="timeline-item__title">{step.titulo.trim() || `${tool ? "Herramienta" : "Agente"} ${i + 1}`}</h3>
                  {tool ? (
                    <p className="muted small">
                      {board
                        ? "Bloc de tareas: normalizador IA vía API Cursor (mismo pipeline que agentes)"
                        : foreach
                          ? "Foreach: repite agentes posteriores por cada ítem de lista detectado en el contexto"
                          : summary
                            ? "Resumen: genera un texto ejecutivo del contexto (API Cursor); visible aquí abajo al terminar"
                            : openspecPrep
                              ? "OpenSpec: analiza el repo + openspec/; con front/back separados puede ser 2 llamadas API; informe visible abajo"
                              : "Enlace de referencia (solo contexto)"}
                    </p>
                  ) : step.skillId ? (
                    <p className="muted small">Tipo: {workflowSkillLabel(step.skillId)}</p>
                  ) : null}
                  {!tool && step.stepStatus === "en_curso" ? <RunAgentLog step={step} /> : null}
                  {tool && toolUsesAgentApi && step.stepStatus === "en_curso" && step.job ? (
                    <RunAgentLog step={step} />
                  ) : null}
                  {tool && step.stepStatus === "en_curso" && !(toolUsesAgentApi && step.job) ? (
                    <p className="muted small timeline-item__tool-hint">
                      {board
                        ? "Preparando normalización de tareas…"
                        : summary
                          ? "Generando resumen del contexto…"
                          : openspecPrep
                            ? "Auditando / preparando OpenSpec (uno o dos repos según configuración)…"
                            : foreach
                              ? "Aplicando bucle sobre tareas detectadas…"
                              : "Inyectando contexto en el flujo…"}
                    </p>
                  ) : null}
                  {tool && step.stepStatus !== "en_curso" ? (
                    board || summary || openspecPrep ? (
                      step.toolResolvedPreview ? (
                        <pre className="timeline-item__prompt timeline-item__prompt--tool">
                          {step.toolResolvedPreview}
                        </pre>
                      ) : (
                        <p className="muted small timeline-item__prompt">
                          {step.stepStatus === "hecho"
                            ? board
                              ? "No había salida de un agente anterior en el contexto (añade un agente antes de este nodo en el orden del flujo)."
                              : openspecPrep
                                ? "No se generó vista previa del informe OpenSpec."
                                : "No había contexto de agentes anteriores (coloca Resumen después de al menos un agente en el orden del flujo)."
                            : "—"}
                        </p>
                      )
                    ) : foreach ? (
                      step.toolResolvedPreview ? (
                        <p className="muted small timeline-item__prompt">{step.toolResolvedPreview}</p>
                      ) : step.stepStatus === "hecho" ? (
                        <p className="muted small timeline-item__prompt">Foreach completado.</p>
                      ) : (
                        <p className="muted small timeline-item__prompt">—</p>
                      )
                    ) : (
                      <p className="timeline-item__prompt">
                        <a href={(step.toolLinkUrl ?? "").trim() || undefined} target="_blank" rel="noreferrer">
                          {(step.toolLinkLabel ?? "").trim() || (step.toolLinkUrl ?? "").trim() || "—"}
                        </a>
                      </p>
                    )
                  ) : null}
                  {!tool && step.stepStatus !== "en_curso" ? <p className="timeline-item__prompt">{step.prompt}</p> : null}
                  {!tool && step.job && step.stepStatus !== "en_curso" ? (
                    <>
                      <div className="timeline-item__meta">
                        <span className="mono small muted">Job: {step.job.id}</span>
                        <span className="small muted"> · {labelApiStatus(step.job.status)}</span>
                        {(step.job.cursorUrl || step.job.prUrl) && (
                          <div className="timeline-links">
                            {step.job.cursorUrl ? (
                              <a href={step.job.cursorUrl} target="_blank" rel="noreferrer">
                                Abrir en Cursor
                              </a>
                            ) : null}
                            {step.job.prUrl ? (
                              <a href={step.job.prUrl} target="_blank" rel="noreferrer">
                                Pull request
                              </a>
                            ) : null}
                          </div>
                        )}
                      </div>
                      {(step.stepStatus === "error" || step.job.status === "failed") && (
                        <div className="alert alert--error timeline-item__job-error small" role="alert">
                          {step.job.errorMessage?.trim() ||
                            "Cursor marcó el agente como fallido sin mensaje en la API. Suele deberse a límite de contexto, timeout, conflicto en rama o error al ejecutar comandos en el sandbox. Abre el job en Cursor para ver el detalle."}
                        </div>
                      )}
                    </>
                  ) : null}
                  {tool && toolUsesAgentApi && step.job && step.stepStatus !== "en_curso" ? (
                    <>
                      <div className="timeline-item__meta">
                        <span className="mono small muted">
                          {board ? "Job normalizador: " : "Job resumen: "}
                          {step.job.id}
                        </span>
                        <span className="small muted"> · {labelApiStatus(step.job.status)}</span>
                        {step.job.cursorUrl ? (
                          <div className="timeline-links">
                            <a href={step.job.cursorUrl} target="_blank" rel="noreferrer">
                              Abrir en Cursor
                            </a>
                          </div>
                        ) : null}
                      </div>
                      {(step.stepStatus === "error" || step.job.status === "failed") && (
                        <div className="alert alert--error timeline-item__job-error small" role="alert">
                          {step.job.errorMessage?.trim() ||
                            "La herramienta (resumen o bloc) falló en Cursor. Abre el job para ver el motivo."}
                        </div>
                      )}
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const GIT_LABEL: Record<string, string> = {
  github: "GitHub",
  gitlab: "GitLab",
  bitbucket: "Bitbucket",
  azure_devops: "Azure DevOps",
  other: "Otro",
};

export function RunConfigSummary({
  options,
  runSession,
}: {
  options: WorkflowSharedOptions;
  runSession?: WorkflowRunContext | null;
}) {
  const provider = options.gitProvider ? GIT_LABEL[options.gitProvider] ?? options.gitProvider : "—";
  const isSplit = options.gitRepoLayout === "split";
  const hasTokenShared = Boolean(options.gitAccessToken.trim());
  const hasTokenFe = Boolean(options.gitAccessTokenFrontend.trim());
  const hasTokenBe = Boolean(options.gitAccessTokenBackend.trim());
  const repoUrl = options.gitRepositoryUrl.trim() || "—";
  const repoFe = options.gitRepositoryUrlFrontend.trim() || "—";
  const repoBe = options.gitRepositoryUrlBackend.trim() || "—";
  const migSrc = options.gitMigrationSourceUrl.trim() || "—";
  const migDst = options.gitMigrationTargetUrl.trim() || "—";
  const splitLegacyShared =
    isSplit && (Boolean(options.gitRepositoryUrl.trim()) || Boolean(options.gitAccessToken.trim()));
  const destBranch = (runSession?.workflowBranch ?? options.branchName?.trim()) || "—";
  const branchAuto =
    Boolean(runSession) && !options.branchName?.trim() && Boolean(runSession?.workflowBranch);

  const profileSummary =
    options.projectExecutionProfile === "brownfield"
      ? "Proyecto existente · priorizar spec y repo"
      : options.projectExecutionProfile === "greenfield"
        ? "Desde cero"
        : options.projectExecutionProfile === "migration"
          ? "Migración (origen → destino)"
          : "Sin fijar (nodos + spec)";
  const archDef =
    ARCHITECTURE_STYLE_OPTIONS.find((o) => o.id === options.executionArchitectureStyle)?.label ?? "—";
  const techDef = TECH_STACK_OPTIONS.find((o) => o.id === options.executionTechStack)?.label ?? "—";
  const notesTrim = options.executionProfileNotes.trim();
  const notesShort =
    notesTrim.length > 120 ? `${notesTrim.slice(0, 118)}…` : notesTrim || "—";

  return (
    <section className="card run-panel run-config-summary" aria-labelledby="run-config-title">
      <div className="run-config-summary__head">
        <span className="run-config-summary__icon" aria-hidden>
          <IconGear />
        </span>
        <h2 id="run-config-title" className="run-config-summary__title">
          Resumen de configuración
        </h2>
      </div>

      <ul className="run-config-tiles">
        <li className="run-config-tile run-config-tile--wide">
          <span className="run-config-tile__label">Perfil · arquitectura y stack</span>
          <dl className="run-config-repo-dl muted small">
            <dt>Tipo de proyecto</dt>
            <dd>{profileSummary}</dd>
            <dt>Arquitectura por defecto</dt>
            <dd>{archDef}</dd>
            <dt>Stack por defecto</dt>
            <dd>{techDef}</dd>
            <dt>Notas</dt>
            <dd className="run-config-tile__value--mono">{notesShort}</dd>
          </dl>
          <p className="run-config-tile__hint muted small">
            Valores vacíos en nodos usan estos defaults; en proyecto existente prevalece openspec/ y el código.
          </p>
        </li>

        <li className="run-config-tile">
          <span className="run-config-tile__label">Proveedor Git</span>
          <div className="run-config-tile__value">
            {options.gitProvider === "github" ? (
              <span className="run-config-tile__icon" aria-hidden>
                <IconGitHub />
              </span>
            ) : (
              <span className="run-config-tile__icon" aria-hidden>
                <IconGit />
              </span>
            )}
            <span>{provider}</span>
          </div>
        </li>

        <li className="run-config-tile">
          <span className="run-config-tile__label">Repos Git</span>
          <div className="run-config-tile__value">
            {options.projectExecutionProfile === "migration" ? (
              <dl className="run-config-repo-dl muted small">
                <dt>Modo</dt>
                <dd>Migración</dd>
                <dt>Origen (legado)</dt>
                <dd className="run-config-tile__value--mono">{migSrc}</dd>
                <dt>Destino (trabajo Cursor)</dt>
                <dd className="run-config-tile__value--mono">{migDst}</dd>
              </dl>
            ) : isSplit ? (
              <dl className="run-config-repo-dl muted small">
                <dt>Modo</dt>
                <dd>Front / back separados</dd>
                <dt>Backend</dt>
                <dd className="run-config-tile__value--mono">{repoBe}</dd>
                <dt>Frontend</dt>
                <dd className="run-config-tile__value--mono">{repoFe}</dd>
                {splitLegacyShared ? (
                  <>
                    <dt>Mono (legado)</dt>
                    <dd className="run-config-tile__value--mono">{repoUrl}</dd>
                  </>
                ) : null}
              </dl>
            ) : (
              <div className="run-config-tile__value--mono">Unificado: {repoUrl}</div>
            )}
          </div>
        </li>

        <li className="run-config-tile">
          <span className="run-config-tile__label">Token de acceso</span>
          <div
            className={`run-config-tile__value run-config-tile__value--token${isSplit ? " run-config-tile__value--token-stack" : ""}`}
          >
            {isSplit ? (
              <ul className="run-config-token-list muted small">
                <li>
                  <span className="run-config-token-list__k">Backend</span>{" "}
                  <span className="run-config-tile__mask">{hasTokenBe ? "••••••••" : "—"}</span>
                </li>
                <li>
                  <span className="run-config-token-list__k">Frontend</span>{" "}
                  <span className="run-config-tile__mask">{hasTokenFe ? "••••••••" : "—"}</span>
                </li>
                {splitLegacyShared ? (
                  <li>
                    <span className="run-config-token-list__k">Mono (legado)</span>{" "}
                    <span className="run-config-tile__mask">{hasTokenShared ? "••••••••" : "—"}</span>
                  </li>
                ) : null}
              </ul>
            ) : (
              <>
                <span className="run-config-tile__mask">{hasTokenShared ? "••••••••" : "—"}</span>
                {hasTokenShared ? (
                  <span className="run-config-badge" title="El valor no se muestra; solo se envía en la petición">
                    Configurado
                  </span>
                ) : null}
              </>
            )}
            {isSplit && (hasTokenFe || hasTokenBe || splitLegacyShared) ? (
              <span className="run-config-badge" title="Los valores no se muestran; solo se envían en la petición">
                Configurado
              </span>
            ) : null}
          </div>
        </li>

        <li className="run-config-tile">
          <span className="run-config-tile__label">Rama base</span>
          <div className="run-config-tile__value">
            <span className="run-config-tile__icon" aria-hidden>
              <IconBranch />
            </span>
            <span>{options.baseRef.trim() ? options.baseRef.trim() : "—"}</span>
          </div>
          {!options.baseRef.trim() ? (
            <p className="run-config-tile__hint muted small">Predeterminada del repositorio / Cursor</p>
          ) : null}
          {options.createMainIfMissing ? (
            <p className="run-config-tile__hint muted small">Crear main si falta: Sí (GitHub + PAT)</p>
          ) : null}
        </li>

        <li className="run-config-tile">
          <span className="run-config-tile__label">Crear PR automático</span>
          <div className="run-config-tile__value">
            <span className="run-config-tile__icon" aria-hidden>
              <IconPullRequest />
            </span>
            <span>{options.autoCreatePr ? "Sí" : "No"}</span>
          </div>
        </li>

        <li className="run-config-tile">
          <span className="run-config-tile__label">Rama de trabajo (PR)</span>
          <div className="run-config-tile__value">
            <span className="run-config-tile__icon" aria-hidden>
              <IconBranch />
            </span>
            <span className="run-config-tile__value--mono">{destBranch}</span>
          </div>
          {branchAuto ? (
            <p className="run-config-tile__hint muted small">
              Generada para esta ejecución (en Diseño dejaste «Rama destino» vacío). Todos los agentes comparten esta rama.
            </p>
          ) : null}
        </li>

        {runSession ? (
          <li className="run-config-tile run-config-tile--wide">
            <span className="run-config-tile__label">ID ejecución (auditoría)</span>
            <div className="run-config-tile__value run-config-tile__value--mono">{runSession.executionId}</div>
            <p className="run-config-tile__hint muted small">
              Se guarda en el historial del navegador junto con los job ids de Cursor.
            </p>
          </li>
        ) : null}
      </ul>
    </section>
  );
}

function IconGear() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <circle cx="12" cy="12" r="3.25" />
      <path
        d="M12 1v2.2M12 20.8V23M4.22 4.22l1.56 1.56M18.22 18.22l1.56 1.56M1 12h2.2M20.8 12H23M4.22 19.78l1.56-1.56M18.22 5.78l1.56-1.56"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconGitHub() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
    </svg>
  );
}

function IconGit() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <circle cx="6" cy="6" r="2.25" />
      <circle cx="18" cy="18" r="2.25" />
      <circle cx="18" cy="6" r="2.25" />
      <path d="M8.2 7.5l7.6 9M8.2 16.5l7.6-9" strokeLinecap="round" />
    </svg>
  );
}

function IconBranch() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <line x1="6" y1="3" x2="6" y2="15" strokeLinecap="round" />
      <path d="M6 9c0 2.5 2 4 6 4" strokeLinecap="round" />
      <circle cx="6" cy="3" r="2" fill="currentColor" />
      <circle cx="6" cy="15" r="2" fill="currentColor" />
      <circle cx="18" cy="13" r="2" fill="currentColor" />
    </svg>
  );
}

function IconPullRequest() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <circle cx="6" cy="6" r="2.25" />
      <circle cx="6" cy="18" r="2.25" />
      <path d="M6 8.25v7.5M16 8.25V6a2 2 0 10-4 0v10.5" strokeLinecap="round" />
      <circle cx="16" cy="18" r="2.25" />
    </svg>
  );
}
