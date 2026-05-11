import type { BuiltinWorkflowSkillId, WorkflowStepDraft } from "@/types";
import { ensureStepPrompt, loadDesignDraft } from "@/storage/designDraft";
import { defaultPromptForSkill, defaultRulesForSkill } from "@/workflow/agentRoleDefaults";
import {
  WORKFLOW_CATALOG,
  isCustomWorkflowSkillId,
  normalizeAgentNodeIconId,
  normalizeWorkflowStepSkillId,
  workflowSkillLabel,
} from "@/workflow/stepSkills";
import { normalizeArchitectureStyle, normalizeTechStackId } from "@/workflow/workflowStepContext";
import { newWorkflowStepId } from "@/workflow/initialSteps";

const KEY = "cloud-agent-agent-library-v1";
const MIGRATION_KEY = "cloud-agent-library-migrated-v1";
/** Una sola vez: rellenar reglas/prompts, corregir descripciones cruzadas y añadir roles que falten en la biblioteca. */
const HYDRATE_KEY = "cloud-agent-library-hydrate-v5";

const ARCHITECT_DEFAULT_DESC =
  WORKFLOW_CATALOG.find((c) => c.id === "architect")?.defaultDescripcion ?? "";

/** Orden sugerido: negocio → diseño → implementación → operación. */
const BUILTIN_SEED_ORDER: BuiltinWorkflowSkillId[] = [
  "consultant",
  "analyst",
  "architect",
  "openspec",
  "data",
  "backend",
  "frontend",
  "qa",
  "admin",
];

function readRaw(): unknown {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function normalizeLibraryAgent(p: Partial<WorkflowStepDraft> & { id?: string }): WorkflowStepDraft {
  const pos = p.position;
  return ensureStepPrompt({
    id: typeof p.id === "string" && p.id ? p.id : newWorkflowStepId(),
    nodeKind: "agent",
    titulo: typeof p.titulo === "string" ? p.titulo : "",
    descripcion: typeof p.descripcion === "string" ? p.descripcion : "",
    prompt: typeof p.prompt === "string" ? p.prompt : "",
    rulesText: typeof (p as { rulesText?: unknown }).rulesText === "string" ? (p as { rulesText: string }).rulesText : "",
    skillId: normalizeWorkflowStepSkillId(p.skillId),
    nodeIconId: normalizeAgentNodeIconId((p as { nodeIconId?: unknown }).nodeIconId),
    roleName: typeof p.roleName === "string" ? p.roleName : "",
    architectureStyle: normalizeArchitectureStyle(p.architectureStyle),
    techStack: normalizeTechStackId(p.techStack),
    position:
      pos && typeof pos.x === "number" && typeof pos.y === "number" ? { x: pos.x, y: pos.y } : { x: 0, y: 0 },
  });
}

function hydrateAgentStep(a: WorkflowStepDraft): WorkflowStepDraft {
  const skillId = normalizeWorkflowStepSkillId(a.skillId);
  let descripcion = typeof a.descripcion === "string" ? a.descripcion : "";
  let prompt = typeof a.prompt === "string" ? a.prompt : "";
  let rulesText = typeof a.rulesText === "string" ? a.rulesText : "";

  if (!rulesText.trim()) {
    rulesText = defaultRulesForSkill(skillId);
  }

  if (!skillId) {
    if (!prompt.trim()) {
      prompt = defaultPromptForSkill("");
    }
    return normalizeLibraryAgent({ ...a, descripcion, prompt, rulesText });
  }

  if (isCustomWorkflowSkillId(skillId)) {
    if (!descripcion.trim()) {
      descripcion = `Agente «${workflowSkillLabel(skillId)}»: define en el prompt el alcance concreto del encargo.`;
    }
    if (!prompt.trim()) {
      prompt = defaultPromptForSkill(skillId);
    }
    return normalizeLibraryAgent({ ...a, descripcion, prompt, rulesText });
  }

  const cat = WORKFLOW_CATALOG.find((c) => c.id === skillId);
  if (!cat) {
    return normalizeLibraryAgent({ ...a, descripcion, prompt, rulesText });
  }

  const wrongArchitectCopy =
    skillId !== "architect" &&
    ARCHITECT_DEFAULT_DESC.length > 0 &&
    (descripcion.trim() === ARCHITECT_DEFAULT_DESC.trim() || prompt.trim() === ARCHITECT_DEFAULT_DESC.trim());

  if (wrongArchitectCopy || !descripcion.trim()) {
    descripcion = cat.defaultDescripcion;
  }

  const onlyShortDuplicate =
    prompt.trim() === cat.defaultDescripcion.trim() && descripcion.trim() === cat.defaultDescripcion.trim();

  if (!prompt.trim() || wrongArchitectCopy || onlyShortDuplicate) {
    prompt = defaultPromptForSkill(skillId);
  }

  return normalizeLibraryAgent({ ...a, descripcion, prompt, rulesText });
}

function appendMissingBuiltinAgents(agents: WorkflowStepDraft[]): WorkflowStepDraft[] {
  const have = new Set(agents.map((x) => normalizeWorkflowStepSkillId(x.skillId)));
  const next = [...agents];
  let y = agents.length * 48;

  for (const id of BUILTIN_SEED_ORDER) {
    if (have.has(id)) continue;
    const cat = WORKFLOW_CATALOG.find((c) => c.id === id);
    if (!cat) continue;
    next.push(
      normalizeLibraryAgent({
        id: newWorkflowStepId(),
        titulo: workflowSkillLabel(id),
        descripcion: cat.defaultDescripcion,
        prompt: defaultPromptForSkill(id),
        rulesText: defaultRulesForSkill(id),
        skillId: id,
        nodeIconId: "",
        roleName: "",
        architectureStyle: id === "architect" ? "" : "",
        techStack: id === "data" ? "postgres" : "",
        position: { x: 0, y: y },
      }),
    );
    have.add(id);
    y += 48;
  }
  return next;
}

/**
 * Rellena reglas/prompts, corrige descripciones mezcladas entre roles y añade agentes integrados ausentes.
 * Se ejecuta una vez por navegador (clave `HYDRATE_KEY`).
 */
function runHydrationAndSeedOnce(): void {
  try {
    if (localStorage.getItem(HYDRATE_KEY)) return;
    const raw = readRaw();
    const base: unknown[] = Array.isArray(raw) ? raw : [];
    let list = base.map((x) => normalizeLibraryAgent(x as Partial<WorkflowStepDraft>));
    list = list.map(hydrateAgentStep);
    list = appendMissingBuiltinAgents(list);
    localStorage.setItem(KEY, JSON.stringify(list));
    localStorage.setItem(HYDRATE_KEY, "1");
  } catch {
    /* ignore */
  }
}

/**
 * Una sola vez: si la biblioteca está vacía y el borrador de diseño tiene pasos,
 * copia esos pasos a la biblioteca (nuevos ids). El lienzo no se modifica.
 */
function runMigrationOnce(): void {
  try {
    if (localStorage.getItem(MIGRATION_KEY)) return;
    const raw = readRaw();
    const existing = Array.isArray(raw) ? raw : [];
    if (existing.length > 0) {
      localStorage.setItem(MIGRATION_KEY, "1");
      return;
    }
    const draft = loadDesignDraft();
    if (draft.steps.length === 0) {
      localStorage.setItem(MIGRATION_KEY, "1");
      return;
    }
    const seeded = draft.steps.map((s) =>
      normalizeLibraryAgent({
        ...s,
        id: newWorkflowStepId(),
        position: { x: 0, y: 0 },
      }),
    );
    localStorage.setItem(KEY, JSON.stringify(seeded));
    localStorage.setItem(MIGRATION_KEY, "1");
  } catch {
    /* ignore */
  }
}

export function loadAgentLibrary(): WorkflowStepDraft[] {
  runMigrationOnce();
  runHydrationAndSeedOnce();
  const raw = readRaw();
  if (!Array.isArray(raw)) return [];
  let list = raw.map((x) => normalizeLibraryAgent(x as Partial<WorkflowStepDraft>));
  const nBefore = list.length;
  list = appendMissingBuiltinAgents(list);
  if (list.length !== nBefore) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      globalThis.dispatchEvent(new Event("agent-library-updated"));
    } catch {
      /* quota */
    }
  }
  return list;
}

export function saveAgentLibrary(agents: WorkflowStepDraft[]): void {
  try {
    const normalized = agents.map((a) => normalizeLibraryAgent(a));
    localStorage.setItem(KEY, JSON.stringify(normalized));
    globalThis.dispatchEvent(new Event("agent-library-updated"));
  } catch {
    /* quota */
  }
}
