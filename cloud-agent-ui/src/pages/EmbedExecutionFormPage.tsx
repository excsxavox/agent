import { useCallback, useState } from "react";
import { ExecutionProfileSection } from "@/components/ExecutionProfileSection";
import { GitConnectionSection } from "@/components/GitConnectionSection";
import { normalizeWorkflowOptions } from "@/storage/designDraft";
import type { WorkflowSharedOptions } from "@/types";

/**
 * Vista pensada para incrustarse en un `<iframe>` (p. ej. documentación o dashboard).
 * Reutiliza los mismos bloques que la pantalla Ejecución: perfil, Git y requerimiento.
 * Abrir en el dev server: /embed/execution-form
 */
export default function EmbedExecutionFormPage() {
  const [opts, setOpts] = useState<WorkflowSharedOptions>(() => normalizeWorkflowOptions({}));
  const [requirement, setRequirement] = useState("");

  const patch = useCallback((next: Partial<WorkflowSharedOptions>) => {
    setOpts((prev) => normalizeWorkflowOptions({ ...prev, ...next }));
  }, []);

  return (
    <div className="run-page embed-execution-page">
      <main className="embed-execution-page__inner">
        <section className="card run-requirement-card" aria-labelledby="embed-req-title">
          <h2 id="embed-req-title" className="run-panel__title">
            Requerimiento para los agentes
          </h2>
          <p className="run-panel__hint muted small">
            Objetivo global del encargo: qué debe lograr el flujo (producto, informe, decisión, cambio en repo, etc.).
            Este texto va al inicio del prompt de <strong>cada</strong> agente, junto con el prompt del nodo y el
            contexto entre pasos. Puedes adjuntar <strong>imágenes</strong> (PNG, JPEG, WebP, GIF; máx. 5 y 5 MB cada
            una) para que Cursor las envíe al modelo, y <strong>documentos</strong> PDF o texto (.txt, .md): el texto se
            añade al requerimiento; los PDF se leen en el navegador (hasta ~40 páginas).
          </p>

          <div className="run-profile-git-grid">
            <ExecutionProfileSection
              disabled={false}
              value={{
                projectExecutionProfile: opts.projectExecutionProfile,
                executionArchitectureStyle: opts.executionArchitectureStyle,
                executionTechStack: opts.executionTechStack,
                executionProfileNotes: opts.executionProfileNotes,
              }}
              onChange={(slice) =>
                patch({
                  ...slice,
                  ...(slice.projectExecutionProfile === "migration" ? { gitRepoLayout: "single" as const } : {}),
                })
              }
            />

            <GitConnectionSection
              disabled={false}
              value={{
                gitProvider: opts.gitProvider,
                gitRepoLayout: opts.gitRepoLayout,
                gitRepositoryUrl: opts.gitRepositoryUrl,
                gitAccessToken: opts.gitAccessToken,
                gitRepositoryUrlFrontend: opts.gitRepositoryUrlFrontend,
                gitAccessTokenFrontend: opts.gitAccessTokenFrontend,
                gitRepositoryUrlBackend: opts.gitRepositoryUrlBackend,
                gitAccessTokenBackend: opts.gitAccessTokenBackend,
                projectExecutionProfile: opts.projectExecutionProfile,
                gitMigrationSourceUrl: opts.gitMigrationSourceUrl,
                gitMigrationTargetUrl: opts.gitMigrationTargetUrl,
                gitMigrationSourceToken: opts.gitMigrationSourceToken,
                gitMigrationTargetToken: opts.gitMigrationTargetToken,
              }}
              onChange={(slice) => patch(slice)}
            />
          </div>

          <label className="run-requirement-label" htmlFor="embed-global-requirement">
            Requerimiento
          </label>
          <textarea
            id="embed-global-requirement"
            className="input run-requirement-textarea"
            rows={6}
            value={requirement}
            onChange={(e) => setRequirement(e.target.value)}
            placeholder="Ej. técnico: implementar facturación REST en el repo siguiendo hexagonal. Ej. negocio: preparar informe de opciones…"
          />

          <p className="muted small embed-execution-page__note">
            Vista embebible · los valores no se ejecutan desde aquí; usa <strong>Ejecución del flujo</strong> en la app
            para lanzar agentes.
          </p>
        </section>
      </main>
    </div>
  );
}
