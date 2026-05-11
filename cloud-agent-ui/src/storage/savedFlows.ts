import type { DesignDraft } from "./designDraft";
import { materializeDesignDraft } from "./designDraft";

const STORAGE_KEY = "cloud-agent-saved-flows-v1";
const MAX_FLOWS = 80;

export type SavedFlowRecord = {
  id: string;
  name: string;
  updatedAt: string;
  draft: DesignDraft;
};

function readRaw(): SavedFlowRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const filtered = arr.filter((x): x is SavedFlowRecord => {
      return (
        x !== null &&
        typeof x === "object" &&
        typeof (x as SavedFlowRecord).id === "string" &&
        typeof (x as SavedFlowRecord).name === "string" &&
        typeof (x as SavedFlowRecord).updatedAt === "string" &&
        (x as SavedFlowRecord).draft !== null &&
        typeof (x as SavedFlowRecord).draft === "object"
      );
    });
    let anyPersist = false;
    const list = filtered.map((rec) => {
      const withoutLegacy = materializeDesignDraft(rec.draft as Partial<DesignDraft>, {
        skipLegacyDataMigration: true,
      });
      const draft = materializeDesignDraft(rec.draft as Partial<DesignDraft>);
      if (draft.steps.length !== withoutLegacy.steps.length) {
        anyPersist = true;
      }
      return { ...rec, draft };
    });
    if (anyPersist) {
      writeAll(list);
    }
    return list;
  } catch {
    return [];
  }
}

function writeAll(list: SavedFlowRecord[]): void {
  try {
    const trimmed = list.slice(-MAX_FLOWS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    /* quota */
  }
}

export function listSavedFlows(): SavedFlowRecord[] {
  return readRaw().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getSavedFlow(id: string): SavedFlowRecord | null {
  return readRaw().find((x) => x.id === id) ?? null;
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `flow-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

/** Guarda una copia normalizada del borrador con nombre visible. */
export function saveFlowAs(name: string, draft: DesignDraft): SavedFlowRecord | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const normalized = materializeDesignDraft(draft);
  const rec: SavedFlowRecord = {
    id: newId(),
    name: trimmed,
    updatedAt: new Date().toISOString(),
    draft: normalized,
  };
  const list = readRaw();
  list.push(rec);
  writeAll(list);
  return rec;
}

/** Sustituye el borrador de un flujo ya guardado (mismo id y nombre). */
export function overwriteSavedFlow(id: string, draft: DesignDraft): boolean {
  const list = readRaw();
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return false;
  list[i] = {
    ...list[i],
    draft: materializeDesignDraft(draft),
    updatedAt: new Date().toISOString(),
  };
  writeAll(list);
  return true;
}

export function deleteSavedFlow(id: string): void {
  writeAll(readRaw().filter((x) => x.id !== id));
}
