import type { WorkflowSharedOptions, WorkflowStepDraft } from "@/types";
import { normalizeWorkflowStepSkillId } from "@/workflow/stepSkills";
import { isToolStep } from "@/workflow/workflowTool";

function migrationSingleClone(
  options: WorkflowSharedOptions
): { repositoryUrl: string; gitAccessToken: string } {
  const targetUrl =
    (options.gitMigrationTargetUrl ?? "").trim() || (options.gitRepositoryUrl ?? "").trim();
  const targetTok =
    (options.gitMigrationTargetToken ?? "").trim() || (options.gitAccessToken ?? "").trim();
  return { repositoryUrl: targetUrl, gitAccessToken: targetTok };
}

/** Destinos Git para el nodo herramienta OpenSpec (uno o dos clones según layout). */
export type OpenspecGitTarget = {
  label: string;
  repositoryUrl: string;
  gitAccessToken: string;
};

/**
 * Repos en los que debe ejecutarse **OpenSpec — Estado y arranque**: un solo clone en modo repo
 * único; en modo `split`, dos invocaciones si backend y frontend apuntan a remotos distintos.
 */
export function listGitTargetsForOpenspecPrep(options: WorkflowSharedOptions): OpenspecGitTarget[] {
  if (options.projectExecutionProfile === "migration") {
    const m = migrationSingleClone(options);
    return [
      {
        label: "Repositorio destino (migración)",
        repositoryUrl: m.repositoryUrl,
        gitAccessToken: m.gitAccessToken,
      },
    ];
  }

  const sharedUrl = (options.gitRepositoryUrl ?? "").trim();
  const sharedTok = (options.gitAccessToken ?? "").trim();
  const feUrl = (options.gitRepositoryUrlFrontend ?? "").trim();
  const feTok = (options.gitAccessTokenFrontend ?? "").trim();
  const beUrl = (options.gitRepositoryUrlBackend ?? "").trim();
  const beTok = (options.gitAccessTokenBackend ?? "").trim();

  if (options.gitRepoLayout !== "split") {
    return [{ label: "Repositorio del flujo", repositoryUrl: sharedUrl, gitAccessToken: sharedTok }];
  }

  const backUrl = (beUrl || sharedUrl).trim();
  const frontUrl = (feUrl || sharedUrl).trim();
  const backTok = (beTok || sharedTok).trim();
  const frontTok = (feTok || sharedTok).trim();

  if (!backUrl && !frontUrl) {
    return [{ label: "Repositorio del flujo", repositoryUrl: "", gitAccessToken: sharedTok }];
  }

  if (backUrl && frontUrl && backUrl !== frontUrl) {
    return [
      { label: "Backend", repositoryUrl: backUrl, gitAccessToken: backTok },
      { label: "Frontend", repositoryUrl: frontUrl, gitAccessToken: frontTok },
    ];
  }

  const url = backUrl || frontUrl;
  let label = "Repositorio del flujo";
  let tok: string;
  if (backUrl && frontUrl && backUrl === frontUrl) {
    label = "Repositorio (mismo remoto para front y back)";
    tok = backTok || frontTok || sharedTok;
  } else if (backUrl && !frontUrl) {
    label = "Backend";
    tok = backTok || sharedTok;
  } else {
    label = "Frontend";
    tok = frontTok || sharedTok;
  }

  return [{ label, repositoryUrl: url, gitAccessToken: tok }];
}

/**
 * Remotos donde debe ejecutarse **OpenSpec — Estado y arranque** antes del agente **Backend** o **Frontend**:
 * los mismos que usará ese paso (`resolveGitForWorkflowStep`), cruzados con la lista global de OpenSpec.
 * Así cada tarea (p. ej. cada vuelta de `foreach`) refuerza `openspec/` en el clone correcto.
 */
export function listOpenspecPrepTargetsForAgentStep(
  stepDraft: WorkflowStepDraft,
  options: WorkflowSharedOptions
): OpenspecGitTarget[] {
  const sid = normalizeWorkflowStepSkillId(stepDraft.skillId);
  if (sid !== "backend" && sid !== "frontend") return [];

  const resolved = resolveGitForWorkflowStep(stepDraft, options);
  const url = resolved.repositoryUrl.trim();
  if (!url) return [];

  const candidates = listGitTargetsForOpenspecPrep(options);
  const matches = candidates.filter((t) => (t.repositoryUrl ?? "").trim() === url);
  if (matches.length > 0) return matches;

  return [
    {
      label: sid === "frontend" ? "Frontend" : "Backend",
      repositoryUrl: url,
      gitAccessToken: resolved.gitAccessToken.trim(),
    },
  ];
}

/**
 * Resuelve URL y PAT según `gitRepoLayout`: en `split`, **Frontend** / **Backend** usan sus URLs; el resto usa
 * `gitRepositoryUrl` si está definido, si no el remoto/PAT de **backend** (la UI solo pide front y back).
 */
export function resolveGitForWorkflowStep(
  stepDraft: WorkflowStepDraft,
  options: WorkflowSharedOptions
): { repositoryUrl: string; gitAccessToken: string } {
  if (options.projectExecutionProfile === "migration") {
    return migrationSingleClone(options);
  }

  const sharedUrl = (options.gitRepositoryUrl ?? "").trim();
  const sharedTok = (options.gitAccessToken ?? "").trim();
  const feUrl = (options.gitRepositoryUrlFrontend ?? "").trim();
  const feTok = (options.gitAccessTokenFrontend ?? "").trim();
  const beUrl = (options.gitRepositoryUrlBackend ?? "").trim();
  const beTok = (options.gitAccessTokenBackend ?? "").trim();

  if (options.gitRepoLayout !== "split") {
    return { repositoryUrl: sharedUrl, gitAccessToken: sharedTok };
  }

  if (!isToolStep(stepDraft)) {
    const sid = normalizeWorkflowStepSkillId(stepDraft.skillId);
    if (sid === "frontend") {
      return {
        repositoryUrl: feUrl || sharedUrl,
        gitAccessToken: feTok || sharedTok,
      };
    }
    if (sid === "backend") {
      return {
        repositoryUrl: beUrl || sharedUrl,
        gitAccessToken: beTok || sharedTok,
      };
    }
  }

  if (sharedUrl) {
    return { repositoryUrl: sharedUrl, gitAccessToken: sharedTok };
  }
  return {
    repositoryUrl: beUrl,
    gitAccessToken: beTok || sharedTok,
  };
}
