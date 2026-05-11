import { useCallback, useEffect, useMemo, useState, type SetStateAction } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { RunAgentsPanel, RunConfigSummary, RunLivePanel } from "@/components/ExecutionMonitor";
import { PrGateModal } from "@/components/PrGateModal";
import { useWorkflowExecution } from "@/hooks/useWorkflowExecution";
import { WorkflowFlowCanvas } from "@/flow/WorkflowFlowCanvas";
import {
  ensureStepPrompts,
  loadExecutionPlan,
  normalizeWorkflowOptions,
  type DesignDraft,
} from "@/storage/designDraft";
import { loadAgentLibrary } from "@/storage/agentLibrary";
import { getExecutionOrder } from "@/flow/executionOrder";
import { labelWorkflowPhase } from "@/labels";
import type { WorkflowEdge, WorkflowSharedOptions, WorkflowStepDraft } from "@/types";
import { normalizeAgentNodeIconId, normalizeWorkflowStepSkillId } from "@/workflow/stepSkills";
import { normalizeArchitectureStyle, normalizeTechStackId } from "@/workflow/workflowStepContext";
import { normalizeNodeKind, normalizeToolType } from "@/workflow/workflowTool";
import { stopActiveRemoteAgents } from "@/api/agentClient";
import { prepareRequirementAttachments } from "@/requirement/processRequirementAttachments";
import { ExecutionProfileSection } from "@/components/ExecutionProfileSection";
import { GitConnectionSection } from "@/components/GitConnectionSection";

type RunLocationState = {
  steps?: WorkflowStepDraft[];
  options?: WorkflowSharedOptions;
  workflowEdges?: WorkflowEdge[];
  runOnceKey?: string;
};

type RunExecPanelStep = "requerimiento" | "flujo";

export default function RunPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const plan: DesignDraft | null = useMemo(() => {
    const lib = loadAgentLibrary();
    const withPrompts = (d: DesignDraft | null): DesignDraft | null => {
      if (!d?.steps?.length) return d;
      return { ...d, steps: ensureStepPrompts(d.steps, lib) };
    };
    const n = location.state as RunLocationState | null;
    if (n?.steps?.length && n?.options) {
      const steps = n.steps.map((s) => {
        const { rol: _omitRol, architectureNotes: _omitArchNotes, ...rest } = s as WorkflowStepDraft & {
          rol?: string;
          architectureNotes?: string;
        };
        return {
          ...rest,
          nodeKind: normalizeNodeKind((s as { nodeKind?: unknown }).nodeKind),
          toolType: normalizeToolType((s as { toolType?: unknown }).toolType),
          toolTasksText:
            typeof (s as { toolTasksText?: unknown }).toolTasksText === "string"
              ? (s as { toolTasksText: string }).toolTasksText
              : "",
          toolLinkUrl:
            typeof (s as { toolLinkUrl?: unknown }).toolLinkUrl === "string"
              ? (s as { toolLinkUrl: string }).toolLinkUrl
              : "",
          toolLinkLabel:
            typeof (s as { toolLinkLabel?: unknown }).toolLinkLabel === "string"
              ? (s as { toolLinkLabel: string }).toolLinkLabel
              : "",
          descripcion:
            typeof (s as { descripcion?: unknown }).descripcion === "string"
              ? (s as { descripcion: string }).descripcion
              : "",
          rulesText:
            typeof (s as { rulesText?: unknown }).rulesText === "string"
              ? (s as { rulesText: string }).rulesText
              : "",
          skillId: normalizeWorkflowStepSkillId(s.skillId),
          nodeIconId: normalizeAgentNodeIconId((s as { nodeIconId?: unknown }).nodeIconId),
          architectureStyle: normalizeArchitectureStyle(s.architectureStyle),
          techStack: normalizeTechStackId(s.techStack),
        };
      });
      return withPrompts({
        steps,
        options: normalizeWorkflowOptions(n.options as Partial<WorkflowSharedOptions>),
        workflowEdges: n.workflowEdges,
      });
    }
    return withPrompts(loadExecutionPlan());
  }, [location.state, location.key]);

  const ordered = useMemo(
    () => (plan ? getExecutionOrder(plan.steps, plan.workflowEdges) : []),
    [plan]
  );

  const [runPatch, setRunPatch] = useState<Partial<WorkflowSharedOptions>>({});

  useEffect(() => {
    if (!plan?.options) return;
    const o = plan.options;
    setRunPatch({
      projectExecutionProfile: o.projectExecutionProfile ?? "",
      executionArchitectureStyle: normalizeArchitectureStyle(o.executionArchitectureStyle),
      executionTechStack: normalizeTechStackId(o.executionTechStack),
      executionProfileNotes: o.executionProfileNotes ?? "",
      gitProvider: o.gitProvider,
      gitRepoLayout: o.gitRepoLayout,
      gitRepositoryUrl: o.gitRepositoryUrl,
      gitAccessToken: o.gitAccessToken,
      gitRepositoryUrlFrontend: o.gitRepositoryUrlFrontend,
      gitAccessTokenFrontend: o.gitAccessTokenFrontend,
      gitRepositoryUrlBackend: o.gitRepositoryUrlBackend,
      gitAccessTokenBackend: o.gitAccessTokenBackend,
      gitMigrationSourceUrl: o.gitMigrationSourceUrl ?? "",
      gitMigrationTargetUrl: o.gitMigrationTargetUrl ?? "",
      gitMigrationSourceToken: o.gitMigrationSourceToken ?? "",
      gitMigrationTargetToken: o.gitMigrationTargetToken ?? "",
    });
  }, [plan, location.key]);

  const mergedOptions = useMemo(() => {
    if (!plan?.options) return normalizeWorkflowOptions({});
    return normalizeWorkflowOptions({ ...plan.options, ...runPatch });
  }, [plan?.options, runPatch]);

  const patchRun = useCallback((next: Partial<WorkflowSharedOptions>) => {
    setRunPatch((prev) => ({
      ...prev,
      ...next,
      ...(next.projectExecutionProfile === "migration" ? { gitRepoLayout: "single" as const } : {}),
    }));
  }, []);

  const [globalRequirement, setGlobalRequirement] = useState("");
  const [attachmentFiles, setAttachmentFiles] = useState<File[]>([]);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [attachmentWarnings, setAttachmentWarnings] = useState<string | null>(null);
  const [runExecPanelStep, setRunExecPanelStep] = useState<RunExecPanelStep>("requerimiento");
  const [remoteCleanupBusy, setRemoteCleanupBusy] = useState(false);
  const [remoteCleanupMessage, setRemoteCleanupMessage] = useState<string | null>(null);
  const {
    phase,
    timelineSteps,
    globalError,
    runContext,
    jobWaitPhase,
    prGatePayload,
    startExecution,
    resetExecution,
    stopExecutionByUser,
    acknowledgePrGate,
  } = useWorkflowExecution();

  const [agentLibTick, setAgentLibTick] = useState(0);
  useEffect(() => {
    const onLib = () => setAgentLibTick((n) => n + 1);
    globalThis.addEventListener("agent-library-updated", onLib);
    return () => globalThis.removeEventListener("agent-library-updated", onLib);
  }, []);
  const agentLibrary = useMemo(() => loadAgentLibrary(), [agentLibTick]);

  const noopSteps = useCallback(
    (_next: WorkflowStepDraft[] | ((prev: WorkflowStepDraft[]) => WorkflowStepDraft[])) => {},
    []
  );
  const noopEdges = useCallback((_next: SetStateAction<WorkflowEdge[] | undefined>) => {}, []);

  if (!plan?.steps?.length) {
    return <Navigate to="/design" replace />;
  }

  const busy = phase === "ejecutando";
  const migrationIncomplete =
    mergedOptions.projectExecutionProfile === "migration" &&
    (!mergedOptions.gitMigrationSourceUrl?.trim() || !mergedOptions.gitMigrationTargetUrl?.trim());
  const canSubmit =
    (globalRequirement.trim().length > 0 || attachmentFiles.length > 0) &&
    !busy &&
    !attachmentBusy &&
    !migrationIncomplete;
  const hasRun = timelineSteps.length > 0;
  const showExecutionCanvas = busy || hasRun;

  function handleBackToDesign() {
    navigate("/design");
  }

  function handleRepeat() {
    resetExecution();
    setRunExecPanelStep("requerimiento");
    setAttachmentFiles([]);
    setAttachmentWarnings(null);
  }

  function addAttachmentFiles(list: FileList | File[]) {
    const next = [...attachmentFiles];
    for (const f of list) {
      next.push(f);
    }
    setAttachmentFiles(next);
    setAttachmentWarnings(null);
  }

  function removeAttachmentAt(index: number) {
    setAttachmentFiles((prev) => prev.filter((_, i) => i !== index));
    setAttachmentWarnings(null);
  }

  async function handleExecute() {
    if (!canSubmit || !plan) return;
    setAttachmentWarnings(null);
    setAttachmentBusy(true);
    try {
      const prep = await prepareRequirementAttachments(attachmentFiles);
      const hasContent =
        globalRequirement.trim().length > 0 ||
        prep.images.length > 0 ||
        prep.documentAppendix.trim().length > 0;
      if (!hasContent) {
        setAttachmentWarnings(
          prep.errors.join(" ") || "No quedó texto ni adjuntos válidos tras procesar los archivos."
        );
        return;
      }
      if (prep.errors.length) {
        setAttachmentWarnings(prep.errors.join(" "));
      }
      setRunExecPanelStep("flujo");
      void startExecution(ordered, mergedOptions, globalRequirement.trim(), {
        promptImages: prep.images,
        documentAppendix: prep.documentAppendix,
      });
    } catch (e) {
      setAttachmentWarnings(e instanceof Error ? e.message : String(e));
    } finally {
      setAttachmentBusy(false);
    }
  }

  function handleStopRemoteAgents() {
    setRemoteCleanupBusy(true);
    setRemoteCleanupMessage(null);
    void stopActiveRemoteAgents()
      .then((r) => {
        const bits = [
          `Listados ${r.scanned} agente(s) en tu cuenta; ${r.activeCount} activo(s); ${r.stoppedIds.length} cancelado(s).`,
        ];
        if (r.failures.length) {
          bits.push(`${r.failures.length} error(es) al cancelar (revisa la consola de la API).`);
        }
        setRemoteCleanupMessage(bits.join(" "));
      })
      .catch((e: unknown) => {
        setRemoteCleanupMessage(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        setRemoteCleanupBusy(false);
      });
  }

  return (
    <div className="run-page">
      <PrGateModal open={Boolean(prGatePayload)} payload={prGatePayload} onConfirm={acknowledgePrGate} />
      <header className="run-page__header">
        <div className="run-page__header-start">
          <button type="button" className="btn btn--ghost run-page__back" onClick={handleBackToDesign} disabled={busy}>
            <IconArrowLeft className="run-page__back-icon" />
            Volver al diseño
          </button>
        </div>
        <h1 className="run-page__title">Ejecución del flujo</h1>
        <div className="run-page__header-end">
          <button
            type="button"
            className="btn btn--secondary run-page__remote-cleanup"
            disabled={remoteCleanupBusy}
            title="Pide a la API de Cursor el listado de Cloud Agents y cancela los que siguen en curso (CREATING/RUNNING, etc.). Útil si ves el error de límite simultáneo."
            onClick={handleStopRemoteAgents}
          >
            {remoteCleanupBusy ? "Cancelando en Cursor…" : "Detener agentes en Cursor"}
          </button>
          <span className="run-page__phase-pill" aria-live="polite">
            Fase: {labelWorkflowPhase(phase)}
          </span>
          {busy ? (
            <button
              type="button"
              className="btn btn--ghost run-page__stop"
              onClick={() => stopExecutionByUser()}
            >
              Detener ejecución
            </button>
          ) : null}
          {hasRun && !busy ? (
            <button type="button" className="btn btn--primary run-page__clear" onClick={handleRepeat}>
              <IconTrash className="run-page__clear-icon" aria-hidden />
              Limpiar resultados
            </button>
          ) : null}
        </div>
      </header>
      {remoteCleanupMessage ? (
        <p className="run-page__cleanup-banner muted small" role="status" aria-live="polite">
          {remoteCleanupMessage}
        </p>
      ) : null}

      <section
        className="card run-requirement-card"
        aria-labelledby={
          showExecutionCanvas && runExecPanelStep === "flujo" ? "run-flujo-title" : "run-req-title"
        }
      >
        {showExecutionCanvas ? (
          <div className="run-req-steps" role="tablist" aria-label="Pasos de ejecución">
            <button
              type="button"
              role="tab"
              id="run-req-tab-req"
              aria-selected={runExecPanelStep === "requerimiento"}
              aria-controls="run-req-panel-req"
              className={`run-req-steps__btn${runExecPanelStep === "requerimiento" ? " run-req-steps__btn--active" : ""}`}
              onClick={() => setRunExecPanelStep("requerimiento")}
            >
              <span className="run-req-steps__num" aria-hidden>
                1
              </span>
              Requerimiento
            </button>
            <button
              type="button"
              role="tab"
              id="run-req-tab-flujo"
              aria-selected={runExecPanelStep === "flujo"}
              aria-controls="run-req-panel-flujo"
              className={`run-req-steps__btn${runExecPanelStep === "flujo" ? " run-req-steps__btn--active" : ""}`}
              onClick={() => setRunExecPanelStep("flujo")}
            >
              <span className="run-req-steps__num" aria-hidden>
                2
              </span>
              Flujo en el lienzo
            </button>
          </div>
        ) : null}

        {!showExecutionCanvas || runExecPanelStep === "requerimiento" ? (
          <div
            id="run-req-panel-req"
            role="tabpanel"
            aria-labelledby={showExecutionCanvas ? "run-req-tab-req" : "run-req-title"}
          >
            <h2 id="run-req-title" className="run-panel__title">
              Requerimiento para los agentes
            </h2>
            <p className="run-panel__hint muted small">
              Objetivo global del encargo: qué debe lograr el flujo (producto, informe, decisión, cambio en repo, etc.).
              Este texto va al inicio del prompt de <strong>cada</strong> agente, junto con el prompt del nodo y el
              contexto entre pasos. Puedes adjuntar <strong>imágenes</strong> (PNG, JPEG, WebP, GIF; máx. 5 y 5 MB cada
              una) para que Cursor las envíe al modelo, y <strong>documentos</strong> PDF o texto (.txt, .md): el texto
              se añade al requerimiento; los PDF se leen en el navegador (hasta ~40 páginas).
            </p>
            <div className="run-profile-git-grid">
              <ExecutionProfileSection
                disabled={busy || attachmentBusy}
                value={{
                  projectExecutionProfile: mergedOptions.projectExecutionProfile,
                  executionArchitectureStyle: mergedOptions.executionArchitectureStyle,
                  executionTechStack: mergedOptions.executionTechStack,
                  executionProfileNotes: mergedOptions.executionProfileNotes,
                }}
                onChange={(slice) => patchRun(slice)}
              />
              <GitConnectionSection
                disabled={busy || attachmentBusy}
                value={{
                  gitProvider: mergedOptions.gitProvider,
                  gitRepoLayout: mergedOptions.gitRepoLayout,
                  gitRepositoryUrl: mergedOptions.gitRepositoryUrl,
                  gitAccessToken: mergedOptions.gitAccessToken,
                  gitRepositoryUrlFrontend: mergedOptions.gitRepositoryUrlFrontend,
                  gitAccessTokenFrontend: mergedOptions.gitAccessTokenFrontend,
                  gitRepositoryUrlBackend: mergedOptions.gitRepositoryUrlBackend,
                  gitAccessTokenBackend: mergedOptions.gitAccessTokenBackend,
                  projectExecutionProfile: mergedOptions.projectExecutionProfile,
                  gitMigrationSourceUrl: mergedOptions.gitMigrationSourceUrl,
                  gitMigrationTargetUrl: mergedOptions.gitMigrationTargetUrl,
                  gitMigrationSourceToken: mergedOptions.gitMigrationSourceToken,
                  gitMigrationTargetToken: mergedOptions.gitMigrationTargetToken,
                }}
                onChange={(slice) => patchRun(slice)}
              />
            </div>
            <label className="run-requirement-label" htmlFor="global-workflow-requirement">
              Requerimiento
            </label>
            <textarea
              id="global-workflow-requirement"
              className="input run-requirement-textarea"
              rows={6}
              value={globalRequirement}
              onChange={(e) => setGlobalRequirement(e.target.value)}
              disabled={busy || attachmentBusy}
              placeholder="Ej. técnico: implementar facturación REST en el repo siguiendo hexagonal. Ej. negocio: preparar informe de opciones de herramienta X para dirección, con riesgos y coste…"
            />
            <div className="run-requirement-files">
              <span className="run-requirement-files__label" id="run-req-files-heading">
                Archivos adjuntos
              </span>
              <label
                className="run-requirement-files__drop"
                htmlFor="run-req-file-input"
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (busy || attachmentBusy) return;
                  addAttachmentFiles(e.dataTransfer.files);
                }}
              >
                <input
                  id="run-req-file-input"
                  type="file"
                  className="run-requirement-files__input"
                  multiple
                  accept="image/png,image/jpeg,image/gif,image/webp,.pdf,.txt,.md"
                  disabled={busy || attachmentBusy}
                  aria-labelledby="run-req-files-heading"
                  onChange={(e) => {
                    const fl = e.target.files;
                    if (fl?.length) addAttachmentFiles(fl);
                    e.target.value = "";
                  }}
                />
                <span className="muted small">
                  Arrastra aquí o haz clic para elegir imágenes, PDF o .txt / .md.
                </span>
              </label>
              {attachmentFiles.length > 0 ? (
                <ul className="run-requirement-files__list" aria-label="Archivos seleccionados">
                  {attachmentFiles.map((f, idx) => (
                    <li key={`${f.name}-${idx}-${f.size}`} className="run-requirement-files__pill">
                      <span className="run-requirement-files__pill-name" title={f.name}>
                        {f.name}
                      </span>
                      <button
                        type="button"
                        className="run-requirement-files__pill-remove"
                        onClick={() => removeAttachmentAt(idx)}
                        disabled={busy || attachmentBusy}
                        aria-label={`Quitar ${f.name}`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {attachmentWarnings ? (
                <p className="run-requirement-files__warn small" role="status">
                  {attachmentWarnings}
                </p>
              ) : null}
            </div>
            <div className="run-requirement-actions">
              <button
                type="button"
                className="btn btn--primary run-page__execute"
                onClick={() => void handleExecute()}
                disabled={!canSubmit}
              >
                {attachmentBusy ? "Preparando adjuntos…" : busy ? "Ejecutando…" : "Ejecutar flujo"}
              </button>
              {!globalRequirement.trim() && attachmentFiles.length === 0 ? (
                <span className="muted small">Escribe un requerimiento o añade archivos para habilitar la ejecución.</span>
              ) : null}
              {migrationIncomplete ? (
                <p className="run-requirement-files__warn small" role="status">
                  Migración: indica la URL del repo <strong>origen</strong> y la del <strong>destino</strong> (nueva
                  versión).
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <div
            id="run-req-panel-flujo"
            role="tabpanel"
            aria-labelledby="run-req-tab-flujo"
            className="run-requirement-canvas-wrap run-requirement-canvas-wrap--solo"
          >
            <h2 id="run-flujo-title" className="run-panel__title run-requirement-canvas__title">
              Flujo en el lienzo
            </h2>
            <p className="run-requirement-canvas__hint muted small">
              Vista de solo lectura: el progreso de cada agente se refleja en los nodos y en las aristas animadas.
            </p>
            <section className="run-requirement-canvas" aria-labelledby="run-flujo-title">
              <WorkflowFlowCanvas
                steps={plan.steps}
                onStepsChange={noopSteps}
                workflowEdges={plan.workflowEdges}
                onWorkflowEdgesChange={noopEdges}
                timelineSteps={timelineSteps}
                disabled
                agentLibrary={agentLibrary}
              />
            </section>
          </div>
        )}
      </section>

      <div className="run-page__grid">
        <div className="run-page__col run-page__col--left">
          <RunConfigSummary options={mergedOptions} runSession={runContext} />
          <RunAgentsPanel tasks={ordered} />
        </div>
        <div className="run-page__col run-page__col--right">
          <RunLivePanel
            phase={phase}
            globalError={globalError}
            timelineSteps={timelineSteps}
            busy={busy}
            runSession={runContext}
            jobWaitPhase={jobWaitPhase}
          />
        </div>
      </div>
    </div>
  );
}

function IconArrowLeft({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconTrash({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14zM10 11v6M14 11v6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
