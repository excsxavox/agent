import type { AgentApiStatus, HistoryEntry, HistoryStepJob } from "@/types";

const KEY = "cloud-agent-ui-history";
const MAX = 20;

function load(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is HistoryEntry =>
        typeof x === "object" &&
        x !== null &&
        "id" in x &&
        typeof (x as HistoryEntry).id === "string"
    );
  } catch {
    return [];
  }
}

function save(items: HistoryEntry[]) {
  localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX)));
}

export const localHistory = {
  list(): HistoryEntry[] {
    return load();
  },

  prepend(entry: HistoryEntry) {
    const rest = load().filter((e) => e.id !== entry.id);
    save([entry, ...rest]);
  },

  updateStatus(id: string, finalStatus: AgentApiStatus | "unknown") {
    const items = load();
    const i = items.findIndex((e) => e.id === id);
    if (i === -1) return;
    items[i] = { ...items[i], finalStatus };
    save(items);
  },

  appendStepJob(listId: string, job: HistoryStepJob) {
    const items = load();
    const i = items.findIndex((e) => e.id === listId);
    if (i === -1) return;
    const entry = items[i]!;
    const stepJobs = [...(entry.stepJobs ?? []), job];
    items[i] = { ...entry, stepJobs };
    save(items);
  },
};
