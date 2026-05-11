import type { HistoryEntry } from "@/types";
import { labelHistoryStatus } from "@/labels";

type Props = {
  items: HistoryEntry[];
};

export function HistoryList({ items }: Props) {
  if (items.length === 0) {
    return (
      <section className="card">
        <h2 className="card__title">Historial reciente</h2>
        <p className="muted">Aún no hay envíos guardados en este navegador.</p>
      </section>
    );
  }

  return (
    <section className="card">
      <h2 className="card__title">Historial reciente</h2>
      <p className="card__hint">Últimos envíos en este dispositivo (localStorage).</p>
      <ul className="history-list">
        {items.map((h) => (
          <li key={h.id} className="history-item">
            <time dateTime={h.at} className="history-time">
              {new Date(h.at).toLocaleString()}
            </time>
            <p className="history-prompt">
              {h.kind === "workflow" && h.stepsTotal != null && (
                <span className="history-badge">{h.stepsTotal} agentes</span>
              )}{" "}
              {h.promptSummary}
            </p>
            {h.executionId ? (
              <p className="history-meta mono small" title={h.executionId}>
                ID {h.executionId}
              </p>
            ) : null}
            {h.workflowBranch ? (
              <p className="history-meta small">
                Rama <span className="mono">{h.workflowBranch}</span>
                {h.baseRef ? (
                  <>
                    {" "}
                    → base <span className="mono">{h.baseRef}</span>
                  </>
                ) : null}
              </p>
            ) : null}
            {h.stepJobs?.length ? (
              <p className="history-meta small muted">
                {h.stepJobs.length} job(s) Cursor
                {h.stepJobs.some((j) => !j.ok) ? " · con errores" : ""}
              </p>
            ) : null}
            <span className="history-status">{labelHistoryStatus(h.finalStatus)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
