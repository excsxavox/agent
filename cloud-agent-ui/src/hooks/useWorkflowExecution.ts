import { useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { fetchAgentConversation, requestStopAgent, runAgent } from "@/api/agentClient";
import { waitForJobTerminal, type JobWaitUiPhase } from "@/api/waitForJob";
import { localHistory } from "@/history/localHistory";
import type {
  AgentJobResponse,
  RunAgentRequest,
  WorkflowRequirementExtras,
  WorkflowRunContext,
  WorkflowSharedOptions,
  WorkflowStepDraft,
  WorkflowStepState,
  WorkflowUiPhase,
} from "@/types";
import { defaultRulesForSkill } from "@/workflow/agentRoleDefaults";
import {
  buildAgentStepPrompt,
  normalizeWorkflowStepSkillId,
  roleFromWorkflowSkillId,
  workflowSkillLabel,
} from "@/workflow/stepSkills";
import { buildStepConstraintsBlock } from "@/workflow/workflowStepContext";
import {
  buildTaskBoardNormalizerPrompt,
  TASK_BOARD_NORMALIZER_ROLE,
} from "@/workflow/taskBoardNormalizer";
import type { OpenspecGitTarget } from "@/workflow/resolveGitForStep";
import {
  listGitTargetsForOpenspecPrep,
  listOpenspecPrepTargetsForAgentStep,
  resolveGitForWorkflowStep,
} from "@/workflow/resolveGitForStep";
import { buildOpenspecPrepToolPrompt, OPENSPEC_PREP_TOOL_ROLE } from "@/workflow/openspecPrepTool";
import { buildSummaryToolPrompt, SUMMARY_TOOL_ROLE } from "@/workflow/summaryTool";
import { buildForeachIterationBlock, parseForeachTasksFromContext } from "@/workflow/foreachTasks";
import { formatToolContextBlock, isToolStep } from "@/workflow/workflowTool";
import type { PrGateLink, PrGatePayload } from "@/components/PrGateModal";

const MAX_PRIOR_CONTEXT_CHARS = 24_000;

function summarizeWorkflow(
  ordered: WorkflowStepDraft[],
  globalRequirement: string,
  max = 80
): string {
  const g = globalRequirement.replace(/\s+/g, " ").trim();
  const gShort = g.length <= 48 ? g : `${g.slice(0, 48)}…`;
  const first = ordered[0]?.prompt.replace(/\s+/g, " ").trim() ?? "";
  const head = first.length <= max ? first : `${first.slice(0, max)}…`;
  const base = ordered.length > 1 ? `Flujo (${ordered.length} agentes): ${head}` : head;
  return gShort ? `[Req.] ${gShort} · ${base}` : base;
}

function newExecutionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `exec-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Tras un job `completed`, pide cierre en Cursor (DELETE) y una pausa para liberar cupo antes del siguiente `POST /run`. */
async function dismissCompletedRemoteAgent(jobId: string): Promise<void> {
  await requestStopAgent(jobId);
  if (import.meta.env.VITE_USE_MOCK !== "true") {
    await new Promise((r) => setTimeout(r, 2500));
  }
}

export function useWorkflowExecution() {
  const [phase, setPhase] = useState<WorkflowUiPhase>("idle");
  const [timelineSteps, setTimelineSteps] = useState<WorkflowStepState[]>([]);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [runContext, setRunContext] = useState<WorkflowRunContext | null>(null);
  const [jobWaitPhase, setJobWaitPhase] = useState<JobWaitUiPhase>(null);
  const [prGatePayload, setPrGatePayload] = useState<PrGatePayload | null>(null);
  const abortRunRef = useRef<AbortController | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  const prGateResolveRef = useRef<(() => void) | null>(null);

  const acknowledgePrGate = useCallback(() => {
    prGateResolveRef.current?.();
    prGateResolveRef.current = null;
    setPrGatePayload(null);
  }, []);

  const resetExecution = useCallback(() => {
    const jid = activeJobIdRef.current;
    if (jid) void requestStopAgent(jid);
    prGateResolveRef.current?.();
    prGateResolveRef.current = null;
    setPrGatePayload(null);
    abortRunRef.current?.abort();
    abortRunRef.current = null;
    activeJobIdRef.current = null;
    setPhase("idle");
    setGlobalError(null);
    setTimelineSteps([]);
    setRunContext(null);
    setJobWaitPhase(null);
  }, []);

  /** Detiene el polling y pide cancelar el job actual en Cursor (libera cupo de agentes simultáneos). */
  const stopExecutionByUser = useCallback(() => {
    const jid = activeJobIdRef.current;
    if (jid) void requestStopAgent(jid);
    prGateResolveRef.current?.();
    prGateResolveRef.current = null;
    setPrGatePayload(null);
    abortRunRef.current?.abort();
  }, []);

  const startExecution = useCallback(
    async (
      ordered: WorkflowStepDraft[],
      options: WorkflowSharedOptions,
      globalRequirement: string,
      requirementExtras?: WorkflowRequirementExtras | null
    ) => {
      const userText = globalRequirement.trim();
      const appendix = requirementExtras?.documentAppendix?.trim() ?? "";
      const imgs = requirementExtras?.promptImages?.slice(0, 5) ?? [];
      let req = [userText, appendix].filter(Boolean).join("\n\n");
      if (!req.trim() && imgs.length > 0) {
        req =
          "Hay una o más imágenes adjuntas al prompt de este agente (visión). Interprétalas en el contexto del repositorio y del resto de instrucciones.";
      }
      if (!req.trim()) {
        setGlobalError("Indica un requerimiento por texto o adjunta documentos o imágenes.");
        return;
      }

      setPhase("ejecutando");
      setGlobalError(null);
      setJobWaitPhase(null);

      const globalBlock =
        "--- Requerimiento global del workflow (aplica a cada agente; los nodos no dependen entre sí salvo que el propio texto lo indique; respétalo junto con cualquier contexto opcional que venga después) ---\n\n" +
        req;

      const imagePayload: Pick<RunAgentRequest, "promptImages"> =
        imgs.length > 0 ? { promptImages: imgs } : {};

      const initialTimeline: WorkflowStepState[] = ordered.map((s) => ({
        draftId: s.id,
        titulo: s.titulo,
        prompt: s.prompt,
        rulesText: isToolStep(s)
          ? ""
          : (s.rulesText ?? "").trim() || defaultRulesForSkill(normalizeWorkflowStepSkillId(s.skillId)),
        skillId: normalizeWorkflowStepSkillId(s.skillId),
        nodeKind: s.nodeKind ?? "agent",
        toolType: s.toolType ?? "",
        toolTasksText: s.toolTasksText,
        toolLinkUrl: s.toolLinkUrl,
        toolLinkLabel: s.toolLinkLabel,
        stepStatus: "pendiente",
        job: null,
      }));
      setTimelineSteps(initialTimeline);

      abortRunRef.current?.abort();
      const ac = new AbortController();
      abortRunRef.current = ac;
      const runSignal = ac.signal;

      const wfId = `wf-${Date.now()}`;
      const executionId = newExecutionId();
      const workflowBranch =
        options.branchName?.trim() ||
        `cursor/wf-${executionId.replace(/-/g, "").slice(0, 14)}`;

      setRunContext({
        executionId,
        workflowBranch,
        historyListId: wfId,
      });

      localHistory.prepend({
        id: wfId,
        executionId,
        at: new Date().toISOString(),
        promptSummary: summarizeWorkflow(ordered, req),
        finalStatus: "unknown",
        kind: "workflow",
        stepsTotal: ordered.length,
        workflowBranch,
        baseRef: options.baseRef.trim() || undefined,
        autoCreatePr: options.autoCreatePr,
        stepJobs: [],
      });

      const baseBodyCore: Omit<RunAgentRequest, "prompt" | "role" | "repositoryUrl" | "gitAccessToken"> = {
        baseRef: options.baseRef.trim(),
        createMainIfMissing: options.createMainIfMissing,
        autoCreatePr: options.autoCreatePr,
        branchName: workflowBranch,
        gitProvider: options.gitProvider ? options.gitProvider : null,
      };

      const gitPayloadForStep = (stepDraft: WorkflowStepDraft) => {
        const g = resolveGitForWorkflowStep(stepDraft, options);
        return {
          repositoryUrl: g.repositoryUrl.trim() || null,
          gitAccessToken: g.gitAccessToken.trim() || null,
        };
      };

      /** OpenSpec debe disparar PR en API; Backend/Front no (commits en la misma rama sin otro PR desde aquí). */
      const autoCreatePrForAgentSkill = (skill: string): boolean => {
        if (skill === "backend" || skill === "frontend") return false;
        return options.autoCreatePr;
      };

      /** Pausa el flujo hasta que el usuario confirme en el modal (PR / Cursor). */
      const waitPrUserConfirmation = (payload: PrGatePayload) =>
        new Promise<void>((resolve) => {
          if (runSignal.aborted) {
            resolve();
            return;
          }
          prGateResolveRef.current = resolve;
          flushSync(() => {
            setPrGatePayload(payload);
          });
        });

      const recordStepJob = (draftId: string, titulo: string, jobId: string, ok: boolean) => {
        localHistory.appendStepJob(wfId, {
          draftId,
          titulo: titulo.trim() || "Sin título",
          jobId,
          ok,
        });
      };

      const handleAbortedRun = () => {
        activeJobIdRef.current = null;
        setJobWaitPhase(null);
        setTimelineSteps((prev) =>
          prev.map((p) =>
            p.stepStatus === "en_curso" ? { ...p, stepStatus: "error", job: p.job } : p
          )
        );
        setPhase("error");
        setGlobalError(
          "Ejecución detenida. Se envió cancelación del job actual a Cursor para liberar cupo; revisa en el dashboard de Cursor otros agentes aún activos o el límite de tu plan."
        );
        localHistory.updateStatus(wfId, "failed");
      };

      /** Pausa entre lanzamientos para reducir choques con el límite de agentes simultáneos de Cursor. */
      let cloudAgentLaunchIndex = 0;
      const runAgentSpaced = async (body: RunAgentRequest) => {
        if (cloudAgentLaunchIndex > 0) {
          await new Promise((r) => setTimeout(r, 6000));
        }
        cloudAgentLaunchIndex++;
        return runAgent(body);
      };

      type OpenspecPrepPassesResult =
        | {
            ok: true;
            combinedMarkdown: string;
            jobIds: string[];
            prLinks: PrGateLink[];
            /** `null` solo si `targets` estaba vacío (no debería ocurrir en el nodo herramienta OpenSpec). */
            lastJob: AgentJobResponse | null;
          }
        | { ok: false };

      const runOpenspecPrepPassesOnTargets = async (
        targets: OpenspecGitTarget[],
        timelineIdx: number,
        nodeTitle: string,
        priorContext: string,
        draftId: string,
        stepTitulo: string,
        recordEachSuccessfulPass: boolean
      ): Promise<OpenspecPrepPassesResult> => {
        const passTotal = targets.length;
        if (passTotal === 0) {
          return {
            ok: true,
            combinedMarkdown: "",
            jobIds: [],
            prLinks: [],
            lastJob: null,
          };
        }

        let combinedOsMarkdown = "";
        const openspecPrLinks: PrGateLink[] = [];
        const openspecJobIds: string[] = [];
        let lastFinalOs: AgentJobResponse | null = null;

        for (let ti = 0; ti < passTotal; ti++) {
          const target = targets[ti]!;
          const openspecPrompt = buildOpenspecPrepToolPrompt({
            priorContext,
            globalRequirementPlain: req,
            nodeTitle,
            gitPass: {
              label: target.label,
              repositoryUrl: target.repositoryUrl,
              passIndex: ti + 1,
              passTotal,
            },
            migrationFromLegacy:
              options.projectExecutionProfile === "migration"
                ? {
                    sourceRepoUrl: options.gitMigrationSourceUrl ?? "",
                    targetRepoUrl: options.gitMigrationTargetUrl ?? "",
                  }
                : null,
          });

          const runOpenspecBody: RunAgentRequest = {
            ...baseBodyCore,
            autoCreatePr: true,
            ...imagePayload,
            repositoryUrl: target.repositoryUrl.trim() || null,
            gitAccessToken: target.gitAccessToken.trim() || null,
            prompt: openspecPrompt,
            role: OPENSPEC_PREP_TOOL_ROLE,
          };

          const startedOs = await runAgentSpaced(runOpenspecBody);
          setTimelineSteps((prev) =>
            prev.map((p, j) => (j === timelineIdx ? { ...p, job: startedOs } : p))
          );

          activeJobIdRef.current = startedOs.id;
          let finalOs: AgentJobResponse;
          try {
            finalOs = await waitForJobTerminal(
              startedOs.id,
              (job) => {
                setTimelineSteps((prev) =>
                  prev.map((p, j) => (j === timelineIdx ? { ...p, job } : p))
                );
              },
              { signal: runSignal, onPhaseChange: setJobWaitPhase }
            );
          } catch (e) {
            if (runSignal.aborted || (e instanceof DOMException && e.name === "AbortError")) {
              handleAbortedRun();
              return { ok: false };
            }
            throw e;
          } finally {
            activeJobIdRef.current = null;
          }

          if (finalOs.status === "failed") {
            const jobLabel =
              passTotal > 1 ? `${stepTitulo} [OpenSpec · ${target.label}]` : stepTitulo;
            recordStepJob(draftId, jobLabel, finalOs.id, false);
            setTimelineSteps((prev) =>
              prev.map((p, j) =>
                j === timelineIdx ? { ...p, stepStatus: "error", job: finalOs } : p
              )
            );
            setPhase("error");
            setGlobalError(
              finalOs.errorMessage ??
                (passTotal > 1
                  ? `OpenSpec falló en el repositorio «${target.label}» (${ti + 1}/${passTotal}).`
                  : "La herramienta OpenSpec (estado y arranque) devolvió error en la API.")
            );
            localHistory.updateStatus(wfId, "failed");
            return { ok: false };
          }

          if (recordEachSuccessfulPass) {
            const jobLabelOk =
              passTotal > 1 ? `${stepTitulo} [OpenSpec · ${target.label}]` : stepTitulo;
            recordStepJob(draftId, jobLabelOk, finalOs.id, true);
          }

          await new Promise((r) => setTimeout(r, 800));
          let osText = (await fetchAgentConversation(finalOs.id)).trim();
          if (!osText) {
            osText = "(No se obtuvo texto del informe OpenSpec; revisa el job en Cursor.)";
          }
          if (osText.length > MAX_PRIOR_CONTEXT_CHARS) {
            osText = `${osText.slice(0, MAX_PRIOR_CONTEXT_CHARS)}\n\n[…truncado]`;
          }

          const header =
            passTotal > 1
              ? `### OpenSpec — ${target.label}\n_Remoto: \`${target.repositoryUrl || "—"}\` · pasada ${ti + 1}/${passTotal}_\n\n`
              : "";
          combinedOsMarkdown += (ti > 0 ? "\n\n" : "") + header + osText;
          lastFinalOs = finalOs;
          openspecPrLinks.push({
            label: passTotal > 1 ? `OpenSpec · ${target.label}` : "OpenSpec",
            prUrl: finalOs.prUrl,
            cursorUrl: finalOs.cursorUrl,
          });
          openspecJobIds.push(finalOs.id);
        }

        return {
          ok: true,
          combinedMarkdown: combinedOsMarkdown,
          jobIds: openspecJobIds,
          prLinks: openspecPrLinks,
          lastJob: lastFinalOs,
        };
      };

      try {
        let carriedFromPrior = "";

        const executeAgentStep = async (
          stepDraft: WorkflowStepDraft,
          timelineIdx: number
        ): Promise<boolean> => {
          setTimelineSteps((prev) =>
            prev.map((p, j) => ({
              ...p,
              stepStatus:
                j < timelineIdx ? "hecho" : j === timelineIdx ? "en_curso" : "pendiente",
            }))
          );

          const skillId = normalizeWorkflowStepSkillId(stepDraft.skillId);
          const effectiveRules = (stepDraft.rulesText ?? "").trim() || defaultRulesForSkill(skillId);
          const constraints = buildStepConstraintsBlock(stepDraft, options);

          let warmupJobIds: string[] = [];
          let warmupPrLinks: PrGateLink[] = [];
          let combinedOpenSpecWarmupMd = "";

          const warmupTargets =
            skillId === "backend" || skillId === "frontend"
              ? listOpenspecPrepTargetsForAgentStep(stepDraft, options)
              : [];

          if (warmupTargets.length > 0) {
            const osWarm = await runOpenspecPrepPassesOnTargets(
              warmupTargets,
              timelineIdx,
              (stepDraft.titulo ?? "").trim(),
              carriedFromPrior.trim(),
              stepDraft.id,
              (stepDraft.titulo ?? "").trim() || workflowSkillLabel(skillId) || skillId || "Agente",
              false
            );
            if (!osWarm.ok) return false;
            warmupJobIds = osWarm.jobIds;
            warmupPrLinks = osWarm.prLinks;
            combinedOpenSpecWarmupMd = osWarm.combinedMarkdown;
          }

          const userParts: string[] = [];
          if (globalBlock) userParts.push(globalBlock);
          if (carriedFromPrior.trim()) {
            userParts.push(
              "--- Contexto opcional del flujo (solo si hubo pasos previos en esta ejecución: respuestas en Cursor y bloques de herramientas; refuerza decisiones coherentes cuando aplique; no invalida que este paso pueda bastarse con el requerimiento global) ---\n\n" +
                carriedFromPrior.trim()
            );
          }
          if (combinedOpenSpecWarmupMd.trim()) {
            userParts.push(
              `--- OpenSpec — Estado y arranque (antes de ${workflowSkillLabel(skillId) || skillId}) ---\n\n` +
                combinedOpenSpecWarmupMd.trim()
            );
          }
          if (constraints.trim()) userParts.push(constraints.trim());
          userParts.push(stepDraft.prompt.trim());
          const combinedUser = userParts.join("\n\n");

          const agentBody: RunAgentRequest = {
            ...baseBodyCore,
            autoCreatePr: autoCreatePrForAgentSkill(skillId),
            ...gitPayloadForStep(stepDraft),
            ...imagePayload,
            prompt: buildAgentStepPrompt(skillId, combinedUser, effectiveRules),
            role: roleFromWorkflowSkillId(skillId, stepDraft.roleName),
          };

          /* Refuerzo antes de QA: el margen principal es waitForJobTerminal tras el paso anterior. */
          if (skillId === "qa") {
            await new Promise((r) => setTimeout(r, 8000));
          }

          const started = await runAgentSpaced(agentBody);

          setTimelineSteps((prev) =>
            prev.map((p, j) => (j === timelineIdx ? { ...p, job: started } : p))
          );

          activeJobIdRef.current = started.id;
          let final: AgentJobResponse;
          try {
            final = await waitForJobTerminal(
              started.id,
              (job) => {
                setTimelineSteps((prev) =>
                  prev.map((p, j) => (j === timelineIdx ? { ...p, job } : p))
                );
              },
              { signal: runSignal, onPhaseChange: setJobWaitPhase }
            );
          } catch (e) {
            if (runSignal.aborted || (e instanceof DOMException && e.name === "AbortError")) {
              handleAbortedRun();
              return false;
            }
            throw e;
          } finally {
            activeJobIdRef.current = null;
          }

          if (final.status === "failed") {
            recordStepJob(stepDraft.id, stepDraft.titulo, final.id, false);
            setTimelineSteps((prev) =>
              prev.map((p, j) =>
                j === timelineIdx ? { ...p, stepStatus: "error", job: final } : p
              )
            );
            setPhase("error");
            setGlobalError(final.errorMessage ?? "El agente devolvió error en esta ejecución.");
            localHistory.updateStatus(wfId, "failed");
            return false;
          }

          recordStepJob(stepDraft.id, stepDraft.titulo, final.id, true);

          setTimelineSteps((prev) =>
            prev.map((p, j) =>
              j === timelineIdx ? { ...p, stepStatus: "hecho", job: final } : p
            )
          );

          if (final.status === "completed" && timelineIdx < ordered.length - 1) {
            await new Promise((r) => setTimeout(r, 2000));
            let nextCtx = (await fetchAgentConversation(final.id)).trim();
            if (combinedOpenSpecWarmupMd.trim()) {
              const osPre =
                "### OpenSpec — Estado y arranque (ejecución previa a este paso)\n\n" +
                combinedOpenSpecWarmupMd.trim();
              nextCtx = nextCtx.trim() ? `${osPre}\n\n${nextCtx.trim()}` : osPre;
            }
            if (nextCtx.length > MAX_PRIOR_CONTEXT_CHARS) {
              nextCtx = `${nextCtx.slice(0, MAX_PRIOR_CONTEXT_CHARS)}\n\n[…truncado]`;
            }
            carriedFromPrior = carriedFromPrior.trim()
              ? `${carriedFromPrior.trim()}\n\n${nextCtx}`
              : nextCtx;
          } else {
            carriedFromPrior = "";
          }
          if ((skillId === "backend" || skillId === "frontend") && !runSignal.aborted) {
            const prLinksForGate: PrGateLink[] = [
              ...warmupPrLinks,
              {
                label: workflowSkillLabel(skillId) || skillId,
                prUrl: final.prUrl,
                cursorUrl: final.cursorUrl,
              },
            ];
            await waitPrUserConfirmation({
              stepTitle:
                (stepDraft.titulo ?? "").trim() ||
                workflowSkillLabel(skillId) ||
                skillId ||
                "Agente",
              workflowBranch,
              links: prLinksForGate,
            });
          }
          for (const jid of warmupJobIds) {
            await dismissCompletedRemoteAgent(jid);
          }
          await dismissCompletedRemoteAgent(final.id);
          return true;
        };

        let i = 0;
        while (i < ordered.length) {
          setTimelineSteps((prev) =>
            prev.map((p, j) => ({
              ...p,
              stepStatus: j < i ? "hecho" : j === i ? "en_curso" : "pendiente",
            }))
          );

          const stepDraft = ordered[i]!;
          if (isToolStep(stepDraft)) {
            const tt = stepDraft.toolType ?? "";

            if (tt === "foreach") {
              const body = ordered.slice(i + 1);
              if (body.some((s) => isToolStep(s))) {
                setPhase("error");
                setGlobalError(
                  "Foreach: los pasos posteriores en el orden de ejecución deben ser solo agentes (sin otros nodos herramienta en ese tramo)."
                );
                setTimelineSteps((prev) =>
                  prev.map((p, j) =>
                    j === i ? { ...p, stepStatus: "error", job: null } : p
                  )
                );
                localHistory.updateStatus(wfId, "failed");
                return;
              }

              const baseSnapshot = carriedFromPrior.trim();
              let tasks = parseForeachTasksFromContext(baseSnapshot);
              if (tasks.length === 0) {
                tasks = [
                  "Ejecutar el alcance del contexto anterior (no se detectaron ítems de lista numeradas o con viñeta).",
                ];
              }
              const previewNote = `${tasks.length} tarea(s); ${body.length} agente(s) por vuelta.`;

              if (body.length === 0) {
                setTimelineSteps((prev) =>
                  prev.map((p, j) =>
                    j === i
                      ? {
                          ...p,
                          stepStatus: "hecho",
                          job: null,
                          toolResolvedPreview:
                            "Foreach: conecta al menos un agente después en el grafo.",
                        }
                      : p
                  )
                );
                await new Promise((r) => setTimeout(r, 120));
                i += 1;
                continue;
              }

              setTimelineSteps((prev) =>
                prev.map((p, j) =>
                  j === i ? { ...p, stepStatus: "hecho", job: null } : p
                )
              );

              for (let k = 0; k < tasks.length; k++) {
                if (k > 0) {
                  const bodyIds = new Set(body.map((b) => b.id));
                  setTimelineSteps((prev) =>
                    prev.map((p) =>
                      bodyIds.has(p.draftId) ? { ...p, stepStatus: "pendiente", job: null } : p
                    )
                  );
                }
                const inject = buildForeachIterationBlock(k + 1, tasks.length, tasks[k]!);
                carriedFromPrior = baseSnapshot ? `${baseSnapshot}\n\n${inject}` : inject;

                for (let bi = 0; bi < body.length; bi++) {
                  const bodyDraft = body[bi]!;
                  const gIdx = i + 1 + bi;
                  const ok = await executeAgentStep(bodyDraft, gIdx);
                  if (!ok) return;
                }
              }

              setTimelineSteps((prev) =>
                prev.map((p, j) =>
                  j === i ? { ...p, toolResolvedPreview: previewNote } : p
                )
              );
              await new Promise((r) => setTimeout(r, 120));
              i += 1 + body.length;
              continue;
            }

            if (tt === "taskBoard") {
              const prior = carriedFromPrior.trim();
              if (!prior) {
                setTimelineSteps((prev) =>
                  prev.map((p, j) =>
                    j === i
                      ? { ...p, stepStatus: "hecho", job: null, toolResolvedPreview: undefined }
                      : p
                  )
                );
                await new Promise((r) => setTimeout(r, 120));
                i += 1;
                continue;
              }

              const normalizerPrompt = buildTaskBoardNormalizerPrompt({
                priorAgentOutput: prior,
                globalRequirementPlain: req,
                nodeTitle: stepDraft.titulo ?? "",
              });

              const runBoardBody: RunAgentRequest = {
                ...baseBodyCore,
                ...gitPayloadForStep(stepDraft),
                ...imagePayload,
                prompt: normalizerPrompt,
                role: TASK_BOARD_NORMALIZER_ROLE,
              };

              const startedBoard = await runAgentSpaced(runBoardBody);
              setTimelineSteps((prev) =>
                prev.map((p, j) => (j === i ? { ...p, job: startedBoard } : p))
              );

              activeJobIdRef.current = startedBoard.id;
              let finalBoard: AgentJobResponse;
              try {
                finalBoard = await waitForJobTerminal(
                  startedBoard.id,
                  (job) => {
                    setTimelineSteps((prev) =>
                      prev.map((p, j) => (j === i ? { ...p, job } : p))
                    );
                  },
                  { signal: runSignal, onPhaseChange: setJobWaitPhase }
                );
              } catch (e) {
                if (runSignal.aborted || (e instanceof DOMException && e.name === "AbortError")) {
                  handleAbortedRun();
                  return;
                }
                throw e;
              } finally {
                activeJobIdRef.current = null;
              }

              if (finalBoard.status === "failed") {
                recordStepJob(stepDraft.id, stepDraft.titulo, finalBoard.id, false);
                setTimelineSteps((prev) =>
                  prev.map((p, j) =>
                    j === i ? { ...p, stepStatus: "error", job: finalBoard } : p
                  )
                );
                setPhase("error");
                setGlobalError(
                  finalBoard.errorMessage ??
                    "El normalizador de tareas (bloc) devolvió error en la API."
                );
                localHistory.updateStatus(wfId, "failed");
                return;
              }

              recordStepJob(stepDraft.id, stepDraft.titulo, finalBoard.id, true);

              await new Promise((r) => setTimeout(r, 800));
              let normalized = (await fetchAgentConversation(finalBoard.id)).trim();
              if (!normalized) {
                normalized = prior;
              }
              if (normalized.length > MAX_PRIOR_CONTEXT_CHARS) {
                normalized = `${normalized.slice(0, MAX_PRIOR_CONTEXT_CHARS)}\n\n[…truncado]`;
              }

              const toolBlock = formatToolContextBlock(stepDraft, normalized);
              let boardPreview: string | undefined;
              if (toolBlock.trim()) {
                carriedFromPrior = toolBlock.trim();
                boardPreview =
                  toolBlock.length > 8000 ? `${toolBlock.slice(0, 8000)}\n\n[…truncado]` : toolBlock;
              } else {
                carriedFromPrior = "";
              }

              setTimelineSteps((prev) =>
                prev.map((p, j) =>
                  j === i
                    ? {
                        ...p,
                        stepStatus: "hecho",
                        job: finalBoard,
                        toolResolvedPreview: boardPreview,
                      }
                    : p
                )
              );
              await dismissCompletedRemoteAgent(finalBoard.id);
              await new Promise((r) => setTimeout(r, 400));
              i += 1;
              continue;
            }

            if (tt === "openspecPrep") {
              const prior = carriedFromPrior.trim();
              const openspecTargets = listGitTargetsForOpenspecPrep(options);
              const osPrep = await runOpenspecPrepPassesOnTargets(
                openspecTargets,
                i,
                (stepDraft.titulo ?? "").trim(),
                prior,
                stepDraft.id,
                (stepDraft.titulo ?? "").trim() || "OpenSpec — Estado y arranque",
                true
              );
              if (!osPrep.ok) return;

              const combinedOsMarkdown = osPrep.combinedMarkdown;
              const openspecJobIds = osPrep.jobIds;
              const openspecPrLinks = osPrep.prLinks;
              const lastFinalOs = osPrep.lastJob;

              if (!runSignal.aborted) {
                await waitPrUserConfirmation({
                  stepTitle: (stepDraft.titulo ?? "").trim() || "OpenSpec — Estado y arranque",
                  workflowBranch,
                  links: openspecPrLinks,
                });
              }
              for (const jid of openspecJobIds) {
                await dismissCompletedRemoteAgent(jid);
              }

              const osBlock = formatToolContextBlock(stepDraft, combinedOsMarkdown.trim());
              let osPreview: string | undefined;
              if (osBlock.trim()) {
                carriedFromPrior = osBlock.trim();
                osPreview = osBlock.length > 8000 ? `${osBlock.slice(0, 8000)}\n\n[…truncado]` : osBlock;
              } else {
                carriedFromPrior = "";
              }

              setTimelineSteps((prev) =>
                prev.map((p, j) =>
                  j === i
                    ? {
                        ...p,
                        stepStatus: "hecho",
                        job: lastFinalOs,
                        toolResolvedPreview: osPreview,
                      }
                    : p
                )
              );
              await new Promise((r) => setTimeout(r, 400));
              i += 1;
              continue;
            }

            if (tt === "summary") {
              const prior = carriedFromPrior.trim();
              if (!prior) {
                setTimelineSteps((prev) =>
                  prev.map((p, j) =>
                    j === i
                      ? { ...p, stepStatus: "hecho", job: null, toolResolvedPreview: undefined }
                      : p
                  )
                );
                await new Promise((r) => setTimeout(r, 120));
                i += 1;
                continue;
              }

              const summaryPrompt = buildSummaryToolPrompt({
                priorContext: prior,
                globalRequirementPlain: req,
                nodeTitle: stepDraft.titulo ?? "",
              });

              const runSummaryBody: RunAgentRequest = {
                ...baseBodyCore,
                ...gitPayloadForStep(stepDraft),
                ...imagePayload,
                prompt: summaryPrompt,
                role: SUMMARY_TOOL_ROLE,
              };

              const startedSummary = await runAgentSpaced(runSummaryBody);
              setTimelineSteps((prev) =>
                prev.map((p, j) => (j === i ? { ...p, job: startedSummary } : p))
              );

              activeJobIdRef.current = startedSummary.id;
              let finalSummary: AgentJobResponse;
              try {
                finalSummary = await waitForJobTerminal(
                  startedSummary.id,
                  (job) => {
                    setTimelineSteps((prev) =>
                      prev.map((p, j) => (j === i ? { ...p, job } : p))
                    );
                  },
                  { signal: runSignal, onPhaseChange: setJobWaitPhase }
                );
              } catch (e) {
                if (runSignal.aborted || (e instanceof DOMException && e.name === "AbortError")) {
                  handleAbortedRun();
                  return;
                }
                throw e;
              } finally {
                activeJobIdRef.current = null;
              }

              if (finalSummary.status === "failed") {
                recordStepJob(stepDraft.id, stepDraft.titulo, finalSummary.id, false);
                setTimelineSteps((prev) =>
                  prev.map((p, j) =>
                    j === i ? { ...p, stepStatus: "error", job: finalSummary } : p
                  )
                );
                setPhase("error");
                setGlobalError(
                  finalSummary.errorMessage ??
                    "La herramienta Resumen devolvió error en la API."
                );
                localHistory.updateStatus(wfId, "failed");
                return;
              }

              recordStepJob(stepDraft.id, stepDraft.titulo, finalSummary.id, true);

              await new Promise((r) => setTimeout(r, 800));
              let summaryText = (await fetchAgentConversation(finalSummary.id)).trim();
              if (!summaryText) {
                summaryText = "(No se obtuvo texto de resumen; revisa el job en Cursor.)";
              }
              if (summaryText.length > MAX_PRIOR_CONTEXT_CHARS) {
                summaryText = `${summaryText.slice(0, MAX_PRIOR_CONTEXT_CHARS)}\n\n[…truncado]`;
              }

              const summaryBlock = formatToolContextBlock(stepDraft, summaryText);
              let summaryPreview: string | undefined;
              if (summaryBlock.trim()) {
                carriedFromPrior = summaryBlock.trim();
                summaryPreview =
                  summaryBlock.length > 8000 ? `${summaryBlock.slice(0, 8000)}\n\n[…truncado]` : summaryBlock;
              } else {
                carriedFromPrior = "";
              }

              setTimelineSteps((prev) =>
                prev.map((p, j) =>
                  j === i
                    ? {
                        ...p,
                        stepStatus: "hecho",
                        job: finalSummary,
                        toolResolvedPreview: summaryPreview,
                      }
                    : p
                )
              );
              await dismissCompletedRemoteAgent(finalSummary.id);
              await new Promise((r) => setTimeout(r, 400));
              i += 1;
              continue;
            }

            const toolBlock = formatToolContextBlock(stepDraft);
            if (toolBlock.trim()) {
              carriedFromPrior = carriedFromPrior.trim()
                ? `${carriedFromPrior.trim()}\n\n${toolBlock.trim()}`
                : toolBlock.trim();
            }

            setTimelineSteps((prev) =>
              prev.map((p, j) =>
                j === i ? { ...p, stepStatus: "hecho", job: null, toolResolvedPreview: undefined } : p
              )
            );
            await new Promise((r) => setTimeout(r, 120));
            i += 1;
            continue;
          }

          const ok = await executeAgentStep(stepDraft, i);
          if (!ok) return;
          i += 1;
        }

        setPhase("finalizado");
        localHistory.updateStatus(wfId, "completed");
      } catch (e) {
        setJobWaitPhase(null);
        setPhase("error");
        setGlobalError(e instanceof Error ? e.message : "Error al ejecutar el workflow");
        setTimelineSteps((prev) =>
          prev.map((p) =>
            p.stepStatus === "en_curso" ? { ...p, stepStatus: "error" } : p
          )
        );
        localHistory.updateStatus(wfId, "failed");
      } finally {
        abortRunRef.current = null;
        activeJobIdRef.current = null;
        if (prGateResolveRef.current) {
          prGateResolveRef.current();
          prGateResolveRef.current = null;
          setPrGatePayload(null);
        }
      }
    },
    []
  );

  return {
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
  };
}
