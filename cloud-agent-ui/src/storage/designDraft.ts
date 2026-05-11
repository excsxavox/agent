import type {
  ProjectExecutionProfile,
  WorkflowEdge,
  WorkflowSharedOptions,
  WorkflowStepDraft,
} from "@/types";

type OptionsInput = Partial<WorkflowSharedOptions>;
import { sanitizeWorkflowEdges } from "@/flow/executionOrder";
import { ensureLegacyPipelineIncludesOpenspecPrep } from "./legacyPipelineDataMigration";
import { resolveNodeDescripcion } from "@/flow/resolveNodeDescripcion";
import { createInitialSteps } from "@/workflow/initialSteps";
import { normalizeAgentNodeIconId, normalizeWorkflowStepSkillId } from "@/workflow/stepSkills";
import { normalizeArchitectureStyle, normalizeTechStackId } from "@/workflow/workflowStepContext";
import { normalizeNodeKind, normalizeToolType } from "@/workflow/workflowTool";

const KEY = "cloud-agent-design-draft";

const defaultOptions = (): WorkflowSharedOptions => ({
  baseRef: "main",
  createMainIfMissing: false,
  autoCreatePr: true,
  branchName: null,
  gitProvider: "github",
  gitRepoLayout: "single",
  gitRepositoryUrl: "",
  gitAccessToken: "",
  gitRepositoryUrlFrontend: "",
  gitAccessTokenFrontend: "",
  gitRepositoryUrlBackend: "",
  gitAccessTokenBackend: "",
  projectExecutionProfile: "" as ProjectExecutionProfile,
  gitMigrationSourceUrl: "",
  gitMigrationTargetUrl: "",
  gitMigrationSourceToken: "",
  gitMigrationTargetToken: "",
  executionArchitectureStyle: "",
  executionTechStack: "",
  executionProfileNotes: "",
});

function normalizeProjectExecutionProfile(v: unknown): ProjectExecutionProfile {
  if (v === "greenfield" || v === "brownfield" || v === "migration") return v;
  return "";
}

/** Asegura campos nuevos al cargar JSON antiguo. */
export function normalizeWorkflowOptions(p: OptionsInput): WorkflowSharedOptions {
  const def = defaultOptions();
  const merged: WorkflowSharedOptions = {
    ...def,
    ...p,
    createMainIfMissing: p.createMainIfMissing === true,
  };
  return {
    ...merged,
    gitRepoLayout: merged.gitRepoLayout === "split" ? "split" : "single",
    gitRepositoryUrlFrontend:
      typeof p.gitRepositoryUrlFrontend === "string" ? p.gitRepositoryUrlFrontend : def.gitRepositoryUrlFrontend,
    gitAccessTokenFrontend:
      typeof p.gitAccessTokenFrontend === "string" ? p.gitAccessTokenFrontend : def.gitAccessTokenFrontend,
    gitRepositoryUrlBackend:
      typeof p.gitRepositoryUrlBackend === "string" ? p.gitRepositoryUrlBackend : def.gitRepositoryUrlBackend,
    gitAccessTokenBackend:
      typeof p.gitAccessTokenBackend === "string" ? p.gitAccessTokenBackend : def.gitAccessTokenBackend,
    projectExecutionProfile: normalizeProjectExecutionProfile(merged.projectExecutionProfile),
    gitMigrationSourceUrl:
      typeof merged.gitMigrationSourceUrl === "string" ? merged.gitMigrationSourceUrl.trim() : "",
    gitMigrationTargetUrl:
      typeof merged.gitMigrationTargetUrl === "string" ? merged.gitMigrationTargetUrl.trim() : "",
    gitMigrationSourceToken:
      typeof merged.gitMigrationSourceToken === "string" ? merged.gitMigrationSourceToken : "",
    gitMigrationTargetToken:
      typeof merged.gitMigrationTargetToken === "string" ? merged.gitMigrationTargetToken : "",
    executionArchitectureStyle: normalizeArchitectureStyle(merged.executionArchitectureStyle),
    executionTechStack: normalizeTechStackId(merged.executionTechStack),
    executionProfileNotes:
      typeof merged.executionProfileNotes === "string" ? merged.executionProfileNotes.trim() : "",
  };
}

export type DesignDraft = {
  steps: WorkflowStepDraft[];
  options: WorkflowSharedOptions;
  /**
   * `undefined`: cadena implícita en orden del array `steps`.
   * Array (puede estar vacío): solo esas conexiones.
   */
  workflowEdges?: WorkflowEdge[];
};

/**
 * Borradores antiguos guardaban un único paso vacío por defecto; el lienzo parecía “vacío” pero
 * el modal de primer nodo no se abría. Lo normalizamos a array vacío.
 */
/**
 * Las plantillas del catálogo rellenaban `descripcion` pero no `prompt`; la ejecución y el botón «Ejecutar»
 * exigen texto de prompt. Si falta, copiamos la descripción como borrador editable.
 */
export function ensureStepPrompt(step: WorkflowStepDraft, agentLibrary?: WorkflowStepDraft[]): WorkflowStepDraft {
  if ((step.nodeKind ?? "agent") === "tool") return step;
  const p = (step.prompt ?? "").trim();
  if (p) return step;
  const d = (step.descripcion ?? "").trim();
  if (d) return { ...step, prompt: d };
  const lib = agentLibrary ?? [];
  const resolved = resolveNodeDescripcion(step, lib).trim();
  if (resolved) return { ...step, prompt: resolved };
  return step;
}

export function ensureStepPrompts(steps: WorkflowStepDraft[], agentLibrary?: WorkflowStepDraft[]): WorkflowStepDraft[] {
  return steps.map((s) => ensureStepPrompt(s, agentLibrary));
}

function stripLegacyLoneBlankStep(steps: WorkflowStepDraft[]): WorkflowStepDraft[] {
  if (steps.length !== 1) return steps;
  const s = steps[0]!;
  const blank =
    s.skillId === "" &&
    !(s.prompt ?? "").trim() &&
    !(s.titulo ?? "").trim() &&
    !(s.descripcion ?? "").trim();
  return blank ? [] : steps;
}

export type MaterializeDesignDraftOptions = {
  /** Si true, no aplica migraciones legacy (p. ej. al reentrar tras insertar OpenSpec). */
  skipLegacyDataMigration?: boolean;
};

/** Normaliza un borrador (JSON parcial, flujo guardado o sessionStorage). */
export function materializeDesignDraft(
  p: Partial<DesignDraft> | null | undefined,
  opts?: MaterializeDesignDraftOptions,
): DesignDraft {
  if (!p?.steps || !Array.isArray(p.steps) || !p.options) {
    return { steps: createInitialSteps(), options: defaultOptions() };
  }
  const workflowEdges = Array.isArray(p.workflowEdges) ? p.workflowEdges : undefined;
  const steps = (p.steps as WorkflowStepDraft[]).map((s) => {
    const { rol: _omitRol, architectureNotes: _omitArchNotes, ...rest } = s as WorkflowStepDraft & {
      rol?: string;
      architectureNotes?: string;
    };
    return ensureStepPrompt({
      ...rest,
      nodeKind: normalizeNodeKind((s as { nodeKind?: unknown }).nodeKind),
      toolType: normalizeToolType((s as { toolType?: unknown }).toolType),
      toolTasksText:
        typeof (s as { toolTasksText?: unknown }).toolTasksText === "string"
          ? (s as { toolTasksText: string }).toolTasksText
          : "",
      toolLinkUrl:
        typeof (s as { toolLinkUrl?: unknown }).toolLinkUrl === "string" ? (s as { toolLinkUrl: string }).toolLinkUrl : "",
      toolLinkLabel:
        typeof (s as { toolLinkLabel?: unknown }).toolLinkLabel === "string"
          ? (s as { toolLinkLabel: string }).toolLinkLabel
          : "",
      descripcion:
        typeof (s as { descripcion?: unknown }).descripcion === "string"
          ? (s as { descripcion: string }).descripcion
          : "",
      rulesText:
        typeof (s as { rulesText?: unknown }).rulesText === "string" ? (s as { rulesText: string }).rulesText : "",
      skillId: normalizeWorkflowStepSkillId(s.skillId),
      nodeIconId: normalizeAgentNodeIconId((s as { nodeIconId?: unknown }).nodeIconId),
      roleName: typeof (s as { roleName?: unknown }).roleName === "string" ? (s as { roleName: string }).roleName : "",
      architectureStyle: normalizeArchitectureStyle(s.architectureStyle),
      techStack: normalizeTechStackId(s.techStack),
    } as WorkflowStepDraft);
  });
  const finalSteps = stripLegacyLoneBlankStep(steps);
  const result: DesignDraft = {
    steps: finalSteps,
    options: normalizeWorkflowOptions(p.options as OptionsInput),
    workflowEdges:
      finalSteps.length === 0
        ? undefined
        : workflowEdges
          ? sanitizeWorkflowEdges(finalSteps, workflowEdges as WorkflowEdge[])
          : undefined,
  };

  if (opts?.skipLegacyDataMigration) {
    return result;
  }

  let merged: DesignDraft = result;
  const openspecResult = ensureLegacyPipelineIncludesOpenspecPrep(merged);
  if (openspecResult.changed) merged = openspecResult.draft;

  if (openspecResult.changed) {
    return materializeDesignDraft(
      {
        steps: merged.steps,
        options: merged.options,
        workflowEdges: merged.workflowEdges,
      },
      { skipLegacyDataMigration: true },
    );
  }

  return result;
}

export function loadDesignDraft(): DesignDraft {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) {
      return { steps: createInitialSteps(), options: defaultOptions() };
    }
    const p = JSON.parse(raw) as Partial<DesignDraft>;
    return materializeDesignDraft(p);
  } catch {
    return { steps: createInitialSteps(), options: defaultOptions() };
  }
}

export function saveDesignDraft(draft: DesignDraft) {
  try {
    const workflowEdges = sanitizeWorkflowEdges(draft.steps, draft.workflowEdges);
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ ...draft, workflowEdges })
    );
  } catch {
    /* ignore quota */
  }
}

/** Sustituye el borrador de sesión por uno nuevo (lienzo vacío y opciones/Git por defecto). */
export function resetDesignDraftForNewWorkflow(): void {
  saveDesignDraft({
    steps: createInitialSteps(),
    options: defaultOptions(),
    workflowEdges: undefined,
  });
}

export const EXECUTION_PLAN_KEY = "cloud-agent-execution-plan";

export function saveExecutionPlan(draft: DesignDraft) {
  try {
    const workflowEdges = sanitizeWorkflowEdges(draft.steps, draft.workflowEdges);
    sessionStorage.setItem(
      EXECUTION_PLAN_KEY,
      JSON.stringify({ ...draft, workflowEdges })
    );
  } catch {
    /* ignore */
  }
}

export function loadExecutionPlan(): DesignDraft | null {
  try {
    const raw = sessionStorage.getItem(EXECUTION_PLAN_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<DesignDraft>;
    const d = materializeDesignDraft(p);
    if (!d.steps.length) return null;
    return d;
  } catch {
    return null;
  }
}
