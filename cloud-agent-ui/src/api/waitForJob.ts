import { fetchJobStatus } from "./agentClient";
import type { AgentJobResponse } from "@/types";

const DEFAULT_MS = 2800;

/** Tras el primer `completed`, pausa breve antes de la verificación de “slot libre”. */
const DEFAULT_SETTLE_AFTER_COMPLETED_MS =
  import.meta.env.VITE_USE_MOCK === "true" ? 0 : 8000;

/** Lecturas seguidas con `completed` (sin volver a running/creating) = agente inactivo en la API. */
const DEFAULT_CLOUD_INACTIVE_CONSECUTIVE = 3;
const DEFAULT_CLOUD_INACTIVE_POLL_MS = 4000;
const DEFAULT_CLOUD_INACTIVE_MAX_POLLS = 45;

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const t = setTimeout(resolve, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export type JobWaitUiPhase =
  | "polling_terminal"
  | "post_complete_settle"
  | "verifying_cloud_inactive"
  | null;

export type WaitForJobOptions = {
  intervalMs?: number;
  signal?: AbortSignal;
  /**
   * Tras ver `completed`, ms de espera antes de la verificación de liberación del cupo.
   * `0` desactiva. Por defecto ~8s en producción.
   */
  settleAfterCompletedMs?: number;
  /**
   * Tras `completed`, exige N consultas seguidas con `completed` (si aparece running/creating, el contador se reinicia).
   * Desactivar con `requireCloudInactiveGate: false` o con mock.
   */
  cloudInactiveConsecutiveReads?: number;
  cloudInactivePollMs?: number;
  cloudInactiveMaxPolls?: number;
  requireCloudInactiveGate?: boolean;
  /** Para mostrar en UI en qué fase va la espera (siguiente nodo no arranca hasta `null`). */
  onPhaseChange?: (phase: JobWaitUiPhase) => void;
};

/**
 * Consulta el estado hasta `completed` / `failed`.
 * Tras `completed`: margen + varias lecturas consecutivas `completed` = “Cloud ya no trata este job como activo”
 * antes de resolver (útil antes de lanzar el siguiente nodo, p. ej. QA).
 * Si `signal` se aborta, lanza `AbortError`.
 */
export async function waitForJobTerminal(
  jobId: string,
  onProgress: (job: AgentJobResponse) => void,
  options?: number | WaitForJobOptions
): Promise<AgentJobResponse> {
  const opts: WaitForJobOptions =
    typeof options === "number" ? { intervalMs: options } : (options ?? {});
  const intervalMs = opts.intervalMs ?? DEFAULT_MS;
  const signal = opts.signal;
  const settleMs =
    opts.settleAfterCompletedMs !== undefined
      ? opts.settleAfterCompletedMs
      : DEFAULT_SETTLE_AFTER_COMPLETED_MS;
  const onPhase = opts.onPhaseChange;
  const useInactiveGate =
    import.meta.env.VITE_USE_MOCK !== "true" && opts.requireCloudInactiveGate !== false;
  const consecutiveNeed =
    opts.cloudInactiveConsecutiveReads ?? DEFAULT_CLOUD_INACTIVE_CONSECUTIVE;
  const inactivePollMs = opts.cloudInactivePollMs ?? DEFAULT_CLOUD_INACTIVE_POLL_MS;
  const inactiveMaxPolls = opts.cloudInactiveMaxPolls ?? DEFAULT_CLOUD_INACTIVE_MAX_POLLS;

  const finish = (job: AgentJobResponse): AgentJobResponse => {
    onPhase?.(null);
    return job;
  };

  onPhase?.("polling_terminal");

  for (;;) {
    if (signal?.aborted) {
      onPhase?.(null);
      throw new DOMException("Aborted", "AbortError");
    }
    const job = await fetchJobStatus(jobId);
    onProgress(job);
    if (job.status === "failed") {
      return finish(job);
    }
    if (job.status === "completed") {
      onPhase?.("post_complete_settle");
      if (settleMs > 0) {
        await sleep(settleMs, signal);
      }

      if (!useInactiveGate) {
        const verified = await fetchJobStatus(jobId);
        onProgress(verified);
        if (verified.status === "failed") {
          return finish(verified);
        }
        if (verified.status === "completed") {
          return finish(verified);
        }
        await sleep(intervalMs, signal);
        continue;
      }

      onPhase?.("verifying_cloud_inactive");
      let streak = 0;
      let last: AgentJobResponse = job;

      for (let p = 0; p < inactiveMaxPolls; p++) {
        if (signal?.aborted) {
          onPhase?.(null);
          throw new DOMException("Aborted", "AbortError");
        }
        const j = await fetchJobStatus(jobId);
        onProgress(j);
        last = j;

        if (j.status === "failed") {
          return finish(j);
        }
        if (j.status === "completed") {
          streak++;
          if (streak >= consecutiveNeed) {
            return finish(j);
          }
        } else {
          streak = 0;
        }
        await sleep(inactivePollMs, signal);
      }

      return finish(last);
    }
    await sleep(intervalMs, signal);
  }
}
