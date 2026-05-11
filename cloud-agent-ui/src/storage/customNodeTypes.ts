const KEY = "cloud-agent-custom-node-types-v1";

export type CustomNodeTypeRecord = {
  id: string;
  label: string;
  createdAt: string;
};

let cache: CustomNodeTypeRecord[] | null = null;

function readRaw(): unknown {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Normaliza texto a slug para `custom:slug` (minúsculas, guiones, sin caracteres raros). */
export function slugifyNodeTypeLabel(s: string): string {
  const t = s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return t || "tipo";
}

export function makeCustomSkillId(label: string, existing: CustomNodeTypeRecord[]): string {
  const used = new Set(existing.map((e) => e.id));
  const base = slugifyNodeTypeLabel(label);
  let slug = base;
  let n = 0;
  while (used.has(`custom:${slug}`)) {
    n += 1;
    slug = `${base}-${n}`;
  }
  return `custom:${slug}`;
}

export function loadCustomNodeTypes(): CustomNodeTypeRecord[] {
  if (cache) return cache;
  const raw = readRaw();
  if (!Array.isArray(raw)) {
    cache = [];
    return cache;
  }
  const out: CustomNodeTypeRecord[] = [];
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const id = typeof o.id === "string" ? o.id : "";
    const lab = typeof o.label === "string" ? o.label : "";
    const createdAt = typeof o.createdAt === "string" ? o.createdAt : new Date().toISOString();
    if (!/^custom:[a-z0-9-]{1,64}$/.test(id) || !lab.trim()) continue;
    out.push({ id, label: lab.trim(), createdAt });
  }
  cache = out;
  return cache;
}

export function saveCustomNodeTypes(next: CustomNodeTypeRecord[]): void {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    globalThis.dispatchEvent(new Event("custom-node-types-updated"));
  } catch {
    /* quota */
  }
}
