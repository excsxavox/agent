import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type PrGateLink = {
  label: string;
  prUrl: string | null;
  cursorUrl: string | null;
};

export type PrGatePayload = {
  stepTitle: string;
  workflowBranch: string;
  links: PrGateLink[];
};

type Props = {
  open: boolean;
  payload: PrGatePayload | null;
  onConfirm: () => void;
};

export function PrGateModal({ open, payload, onConfirm }: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [ack, setAck] = useState(false);

  useEffect(() => {
    if (open) setAck(false);
  }, [open, payload?.stepTitle]);

  useLayoutEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && payload) {
      if (!el.open) el.showModal();
    } else if (el.open) {
      el.close();
    }
  }, [open, payload]);

  if (!open || !payload) return null;

  const hasAnyPr = payload.links.some((l) => Boolean(l.prUrl?.trim()));
  const canContinue = ack;

  const body = (
    <dialog ref={dialogRef} className="pr-gate-dialog" aria-labelledby={titleId} onCancel={(e) => e.preventDefault()}>
      <div className="pr-gate-dialog__inner">
        <h2 id={titleId} className="pr-gate-dialog__title">
          Pull request requerido
        </h2>
        <p className="muted small pr-gate-dialog__intro">
          El paso <strong>{payload.stepTitle}</strong> pidió crear/actualizar PR en la rama de trabajo{" "}
          <code className="pr-gate-dialog__mono">{payload.workflowBranch}</code>. Revisa el PR (o el job en Cursor) y
          confirma antes de seguir con el flujo.
        </p>

        <ul className="pr-gate-dialog__links">
          {payload.links.map((l, idx) => (
            <li key={`${l.label}-${idx}`} className="pr-gate-dialog__link-row">
              <span className="pr-gate-dialog__link-label">{l.label}</span>
              <div className="pr-gate-dialog__link-actions">
                {l.prUrl?.trim() ? (
                  <a
                    className="btn btn--primary btn--small"
                    href={l.prUrl.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Abrir PR
                  </a>
                ) : null}
                {l.cursorUrl?.trim() ? (
                  <a
                    className="btn btn--secondary btn--small"
                    href={l.cursorUrl.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Abrir en Cursor
                  </a>
                ) : null}
                {!l.prUrl?.trim() && !l.cursorUrl?.trim() ? (
                  <span className="muted small">Sin enlace en la respuesta de la API.</span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>

        {!hasAnyPr ? (
          <p className="pr-gate-dialog__warn small" role="status">
            No se recibió URL de PR. Abre el job en Cursor, crea o revisa el PR manualmente y confirma abajo cuando
            esté listo.
          </p>
        ) : null}

        <label className="pr-gate-dialog__check">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          <span>Confirmo que el PR está creado o actualizado y listo para continuar</span>
        </label>

        <div className="pr-gate-dialog__footer">
          <button type="button" className="btn btn--primary" disabled={!canContinue} onClick={() => onConfirm()}>
            Continuar ejecución
          </button>
        </div>
      </div>
    </dialog>
  );

  return createPortal(body, document.body);
}
