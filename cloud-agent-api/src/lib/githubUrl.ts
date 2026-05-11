/** Normaliza URL de clon a HTTPS de github.com sin `.git` final. */
export function normalizeGithubHttps(url: string): string {
  let t = url.trim().replace(/\/$/, "");
  if (t.startsWith("git@github.com:")) {
    const rest = t.replace("git@github.com:", "").replace(/\.git$/i, "");
    return `https://github.com/${rest}`;
  }
  if (/^https:\/\/github\.com\/.+/i.test(t)) {
    t = t.replace(/\.git$/i, "");
  }
  return t;
}

export function parseGithubOwnerRepo(repoHttps: string): { owner: string; repo: string } | null {
  const m = repoHttps.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/?$/i);
  if (!m) return null;
  return { owner: m[1], repo: m[2] };
}
