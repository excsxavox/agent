import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { resetDesignDraftForNewWorkflow, saveDesignDraft } from "@/storage/designDraft";
import { createDemoDesignDraft, createMigrationSpecFlowDraft } from "@/storage/demoWorkflow";
import { deleteSavedFlow, listSavedFlows, type SavedFlowRecord } from "@/storage/savedFlows";

function formatWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString("es", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export default function FlowsPage() {
  const navigate = useNavigate();
  const [list, setList] = useState<SavedFlowRecord[]>(() => listSavedFlows());
  const [searchQuery, setSearchQuery] = useState("");

  const refresh = () => setList(listSavedFlows());

  const filteredFlows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((rec) => rec.name.toLowerCase().includes(q));
  }, [list, searchQuery]);

  const listCountLabel =
    list.length === 0
      ? ""
      : filteredFlows.length === list.length
        ? `${list.length} ${list.length === 1 ? "flujo" : "flujos"}`
        : `${filteredFlows.length} de ${list.length}`;

  function handleLoad(rec: SavedFlowRecord) {
    saveDesignDraft(rec.draft);
    navigate("/design");
  }

  function handleDelete(id: string, flowName: string) {
    if (!globalThis.confirm(`¿Eliminar el flujo «${flowName}»? No se puede deshacer.`)) return;
    deleteSavedFlow(id);
    refresh();
  }

  function handleNewWorkflow() {
    if (
      !globalThis.confirm(
        "¿Crear un flujo nuevo? Se reemplaza el borrador actual del lienzo (no afecta a flujos ya guardados en esta lista).",
      )
    ) {
      return;
    }
    resetDesignDraftForNewWorkflow();
    navigate("/design");
  }

  function handleLoadDemoFlow() {
    if (
      !globalThis.confirm(
        "Se cargará en Diseño el flujo de prueba «Pipeline completo» (9 nodos: OpenSpec; cadena hasta arquitectura; resumen; bloc; foreach; Backend→Frontend por tarea) y se sustituirá el borrador actual de la sesión.",
      )
    ) {
      return;
    }
    saveDesignDraft(createDemoDesignDraft());
    navigate("/design");
  }

  function handleLoadMigrationDemoFlow() {
    if (
      !globalThis.confirm(
        "Se cargará «Migración + OpenSpec» con Foreach por archivo (analista lista 1…n → Bloc → Foreach → Frontend) y se sustituirá el borrador actual.",
      )
    ) {
      return;
    }
    saveDesignDraft(createMigrationSpecFlowDraft());
    navigate("/design");
  }

  return (
    <div className="flows-page flows-page--full">
      <section className="card flows-page__list">
        <div className="flows-page__list-head">
          <div className="flows-page__list-head-left">
            <h2 className="card__title flows-page__list-title">Flujos guardados</h2>
            {listCountLabel ? (
              <span className="flows-page__list-badge muted small">{listCountLabel}</span>
            ) : null}
          </div>
          <div className="flows-page__list-head-right">
            <button type="button" className="btn btn--secondary btn--small" onClick={handleNewWorkflow}>
              Nuevo flujo
            </button>
            <button type="button" className="btn btn--secondary btn--small" onClick={handleLoadDemoFlow}>
              Cargar flujo de prueba
            </button>
            <button type="button" className="btn btn--secondary btn--small" onClick={handleLoadMigrationDemoFlow}>
              Migración OpenSpec
            </button>
          </div>
        </div>

        <p className="muted small flows-page__intro">
          Para guardar un flujo nuevo usa <strong>Guardar flujo</strong> en <strong>Diseño</strong>.
        </p>

        {list.length === 0 ? (
          <p className="muted flows-page__list-empty">
            Aún no hay flujos guardados. Ve a <strong>Diseño</strong>, monta el lienzo y pulsa <strong>Guardar flujo</strong>.
          </p>
        ) : (
          <>
            <div className="flows-page__list-toolbar">
              <input
                type="search"
                className="input flows-page__search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nombre del flujo…"
                aria-label="Buscar por nombre del flujo"
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            {filteredFlows.length === 0 ? (
              <p className="muted flows-page__list-empty">
                Ningún flujo coincide con «{searchQuery.trim()}».{" "}
                <button type="button" className="btn btn--link flows-page__clear-search" onClick={() => setSearchQuery("")}>
                  Limpiar búsqueda
                </button>
              </p>
            ) : (
              <ul className="flows-page__items" aria-label="Lista de flujos guardados">
                {filteredFlows.map((rec) => (
                  <li key={rec.id} className="flows-page__item">
                    <div className="flows-page__item-main">
                      <span className="flows-page__item-name">{rec.name}</span>
                      <span className="flows-page__item-meta muted small">
                        <time dateTime={rec.updatedAt}>{formatWhen(rec.updatedAt)}</time>
                        <span className="flows-page__item-dot" aria-hidden>
                          ·
                        </span>
                        <span>
                          {rec.draft.steps.length} {rec.draft.steps.length === 1 ? "agente" : "agentes"}
                        </span>
                      </span>
                    </div>
                    <div className="flows-page__item-actions">
                      <button type="button" className="btn btn--primary btn--small" onClick={() => handleLoad(rec)}>
                        Cargar en diseño
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--small flows-page__item-delete"
                        onClick={() => handleDelete(rec.id, rec.name)}
                      >
                        Eliminar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}
