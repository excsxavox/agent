import { normalizeGithubHttps, parseGithubOwnerRepo } from "../lib/githubUrl.js";

function headers(token: string): HeadersInit {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token.trim()}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

export type GithubVerifyResult =
  | {
      ok: true;
      repository: string;
      owner: string;
      repo: string;
      defaultBranch: string | null;
      branchChecked: string;
      branchExists: boolean;
      tipSha: string | null;
    }
  | {
      ok: false;
      repository: string;
      owner?: string;
      repo?: string;
      step: "parse_url" | "repo" | "branch";
      httpStatus: number | null;
      message: string;
      hints: string[];
    };

const HINTS_SSO =
  "Si la organización usa SSO en GitHub, autoriza el token en: GitHub → Settings → Applications → Authorized OAuth Apps / Fine-grained tokens.";
const HINTS_FG =
  "Token fine-grained: el repositorio debe estar en “Repository access” y permiso mínimo Contents: Read-only (o metadatos del repo).";
const HINTS_CLASSIC = "Token clásico: scope repo (acceso completo al repo privado).";

export async function verifyGithubTokenAccess(
  repositoryUrl: string,
  token: string,
  branchInput: string
): Promise<GithubVerifyResult> {
  const repository = normalizeGithubHttps(repositoryUrl);
  const gh = parseGithubOwnerRepo(repository);
  if (!gh) {
    return {
      ok: false,
      repository,
      step: "parse_url",
      httpStatus: null,
      message: "La URL no es un repositorio de github.com (HTTPS o git@github.com:…).",
      hints: ["Ejemplo: https://github.com/org/repo o https://github.com/org/repo.git"],
    };
  }

  const { owner, repo } = gh;
  const repoApi = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  const repoRes = await fetch(repoApi, { headers: headers(token) });

  if (repoRes.status === 404) {
    return {
      ok: false,
      repository,
      owner,
      repo,
      step: "repo",
      httpStatus: 404,
      message:
        "GitHub devolvió 404: el repo no existe, el nombre está mal escrito o el PAT no tiene acceso (repo privado / org).",
      hints: [HINTS_FG, HINTS_CLASSIC, HINTS_SSO, `Probado: ${owner}/${repo}`],
    };
  }

  if (repoRes.status === 401) {
    return {
      ok: false,
      repository,
      owner,
      repo,
      step: "repo",
      httpStatus: 401,
      message: "GitHub rechazó el token (401). Suele ser token revocado, caducado o mal copiado.",
      hints: ["Genera un PAT nuevo; no incluyas espacios ni comillas al pegar."],
    };
  }

  if (repoRes.status === 403) {
    const text = await repoRes.text();
    const isSso =
      text.includes("sso") ||
      text.includes("SAML") ||
      repoRes.headers.get("x-github-sso") != null;
    return {
      ok: false,
      repository,
      owner,
      repo,
      step: "repo",
      httpStatus: 403,
      message: isSso
        ? "GitHub 403: el token existe pero la organización exige SSO/SAML."
        : "GitHub 403: sin permiso para leer este repositorio o límite de API.",
      hints: isSso ? [HINTS_SSO, HINTS_FG] : [HINTS_FG, HINTS_CLASSIC],
    };
  }

  if (!repoRes.ok) {
    return {
      ok: false,
      repository,
      owner,
      repo,
      step: "repo",
      httpStatus: repoRes.status,
      message: `GitHub respondió ${repoRes.status} al leer el repositorio.`,
      hints: [HINTS_FG],
    };
  }

  const meta = (await repoRes.json()) as { default_branch?: unknown };
  const defaultBranch = typeof meta.default_branch === "string" ? meta.default_branch : null;

  const branchChecked = branchInput.trim() || defaultBranch || "main";

  const brRes = await fetch(`${repoApi}/branches/${encodeURIComponent(branchChecked)}`, {
    headers: headers(token),
  });

  if (!brRes.ok) {
    if (brRes.status === 404) {
      return {
        ok: false,
        repository,
        owner,
        repo,
        step: "branch",
        httpStatus: 404,
        message: `La rama "${branchChecked}" no existe en ${owner}/${repo}.`,
        hints: [
          defaultBranch ? `Rama por defecto del repo (según GitHub): ${defaultBranch}` : "No se pudo leer default_branch.",
        ],
      };
    }
    return {
      ok: false,
      repository,
      owner,
      repo,
      step: "branch",
      httpStatus: brRes.status,
      message: `GitHub respondió ${brRes.status} al leer la rama "${branchChecked}".`,
      hints: [],
    };
  }

  const br = (await brRes.json()) as { commit?: { sha?: string } };
  const tipSha = typeof br.commit?.sha === "string" ? br.commit.sha : null;

  return {
    ok: true,
    repository,
    owner,
    repo,
    defaultBranch,
    branchChecked,
    branchExists: true,
    tipSha,
  };
}
