import { useId, useState } from "react";
import type { GitProviderValue, WorkflowSharedOptions } from "@/types";

const GIT_PROVIDERS: { value: GitProviderValue; label: string }[] = [
  { value: "github", label: "GitHub" },
  { value: "gitlab", label: "GitLab" },
  { value: "bitbucket", label: "Bitbucket" },
  { value: "azure_devops", label: "Azure DevOps" },
  { value: "other", label: "Otro" },
];

export type GitConnectionSlice = Pick<
  WorkflowSharedOptions,
  | "gitProvider"
  | "gitRepoLayout"
  | "gitRepositoryUrl"
  | "gitAccessToken"
  | "gitRepositoryUrlFrontend"
  | "gitAccessTokenFrontend"
  | "gitRepositoryUrlBackend"
  | "gitAccessTokenBackend"
  | "projectExecutionProfile"
  | "gitMigrationSourceUrl"
  | "gitMigrationTargetUrl"
  | "gitMigrationSourceToken"
  | "gitMigrationTargetToken"
>;

type Props = {
  value: GitConnectionSlice;
  onChange: (next: Partial<GitConnectionSlice>) => void;
  disabled?: boolean;
};

export function GitConnectionSection({ value, onChange, disabled }: Props) {
  const uid = useId().replace(/:/g, "");
  const formId = `git-exec-${uid}`;
  const formDomId = `${formId}-tabs`;
  const [gitSplitTab, setGitSplitTab] = useState<"frontend" | "backend">("backend");

  const isMigration = value.projectExecutionProfile === "migration";

  return (
    <fieldset className="fieldset fieldset--compact git-connection-section" disabled={disabled}>
      <legend className="legend">Conexión Git</legend>
      <p className="muted small fieldset__note">
        Opcional. Van a la API por agente; el PAT no se guarda en el navegador.
      </p>

      <div className="field">
        <label htmlFor={`${formId}-git-provider`}>Proveedor</label>
        <select
          id={`${formId}-git-provider`}
          className="input input--select"
          value={value.gitProvider}
          onChange={(e) =>
            onChange({
              gitProvider: e.target.value as GitProviderValue | "",
            })
          }
        >
          <option value="">— Seleccionar —</option>
          {GIT_PROVIDERS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {isMigration ? (
        <>
          <p className="muted small field-hint git-connection-section__migration-hint">
            <strong>Migración:</strong> indica el remoto <strong>origen</strong> (proyecto actual o legado) y el{" "}
            <strong>destino</strong> (nueva versión / repo donde Cursor clonará y commiteará). Front/back separados no
            aplica en este modo.
          </p>
          <div className="field">
            <label htmlFor={`${formId}-mig-src`}>URL del repo origen (legado)</label>
            <input
              id={`${formId}-mig-src`}
              type="url"
              inputMode="url"
              className="input"
              value={value.gitMigrationSourceUrl}
              onChange={(e) => onChange({ gitMigrationSourceUrl: e.target.value })}
              placeholder="https://github.com/org/proyecto-legacy.git"
              autoComplete="off"
            />
          </div>
          <div className="field">
            <label htmlFor={`${formId}-mig-src-token`}>
              PAT origen <span className="optional">(opcional)</span>
            </label>
            <input
              id={`${formId}-mig-src-token`}
              type="password"
              className="input"
              value={value.gitMigrationSourceToken}
              onChange={(e) => onChange({ gitMigrationSourceToken: e.target.value })}
              placeholder="Solo si hace falta leer privado del origen"
              autoComplete="new-password"
              name={`git-mig-src-${formId}`}
            />
          </div>
          <div className="field">
            <label htmlFor={`${formId}-mig-dst`}>URL del repo destino (nueva versión)</label>
            <input
              id={`${formId}-mig-dst`}
              type="url"
              inputMode="url"
              className="input"
              value={value.gitMigrationTargetUrl}
              onChange={(e) => onChange({ gitMigrationTargetUrl: e.target.value })}
              placeholder="https://github.com/org/proyecto-v2.git"
              autoComplete="off"
            />
          </div>
          <div className="field">
            <label htmlFor={`${formId}-mig-dst-token`}>
              PAT destino <span className="optional">(opcional)</span>
            </label>
            <input
              id={`${formId}-mig-dst-token`}
              type="password"
              className="input"
              value={value.gitMigrationTargetToken}
              onChange={(e) => onChange({ gitMigrationTargetToken: e.target.value })}
              placeholder="ghp_… o gldt-…"
              autoComplete="new-password"
              name={`git-mig-dst-${formId}`}
            />
          </div>
        </>
      ) : (
        <>
          <div className="field git-repo-layout">
            <span className="field__legend-like" id={`${formId}-git-layout-label`}>
              Modo
            </span>
            <div
              className="git-repo-layout__options"
              role="radiogroup"
              aria-labelledby={`${formId}-git-layout-label`}
            >
              <label className="git-repo-layout__option">
                <input
                  type="radio"
                  name={`${formId}-git-layout`}
                  checked={value.gitRepoLayout !== "split"}
                  onChange={() => onChange({ gitRepoLayout: "single" })}
                />
                <span>Un solo repo</span>
              </label>
              <label className="git-repo-layout__option">
                <input
                  type="radio"
                  name={`${formId}-git-layout`}
                  checked={value.gitRepoLayout === "split"}
                  onChange={() => {
                    setGitSplitTab("backend");
                    onChange({ gitRepoLayout: "split" });
                  }}
                />
                <span>Front / Back separados (otros pasos → remoto de back)</span>
              </label>
            </div>
          </div>

          {value.gitRepoLayout === "split" ? (
            <div className="git-conn-tabs">
              <p className="muted small git-conn-tabs__intro">
                Consultor, herramientas y demás agentes (no Front/Back) usan el remoto y PAT de{" "}
                <strong>Backend</strong>.
              </p>
              <div className="git-conn-tabs__list" role="tablist" aria-label="Repos Git">
                {(
                  [
                    { id: "backend" as const, label: "Backend" },
                    { id: "frontend" as const, label: "Frontend" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    id={`${formDomId}-git-tab-${t.id}`}
                    className={`git-conn-tabs__tab${gitSplitTab === t.id ? " git-conn-tabs__tab--active" : ""}`}
                    aria-selected={gitSplitTab === t.id}
                    tabIndex={gitSplitTab === t.id ? 0 : -1}
                    onClick={() => setGitSplitTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {gitSplitTab === "frontend" ? (
                <div
                  className="git-conn-tabs__panel"
                  role="tabpanel"
                  id={`${formDomId}-git-panel-frontend`}
                  aria-labelledby={`${formDomId}-git-tab-frontend`}
                >
                  <div className="field">
                    <label htmlFor={`${formId}-repo-url-fe`}>URL Frontend</label>
                    <input
                      id={`${formId}-repo-url-fe`}
                      type="url"
                      inputMode="url"
                      className="input"
                      value={value.gitRepositoryUrlFrontend}
                      onChange={(e) => onChange({ gitRepositoryUrlFrontend: e.target.value })}
                      placeholder="https://github.com/org/app-web.git"
                      autoComplete="off"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`${formId}-git-token-fe`}>
                      PAT <span className="optional">(opcional)</span>
                    </label>
                    <input
                      id={`${formId}-git-token-fe`}
                      type="password"
                      className="input"
                      value={value.gitAccessTokenFrontend}
                      onChange={(e) => onChange({ gitAccessTokenFrontend: e.target.value })}
                      placeholder="Vacío → PAT back"
                      autoComplete="new-password"
                      name={`git-pat-fe-${formId}`}
                    />
                  </div>
                </div>
              ) : null}
              {gitSplitTab === "backend" ? (
                <div
                  className="git-conn-tabs__panel"
                  role="tabpanel"
                  id={`${formDomId}-git-panel-backend`}
                  aria-labelledby={`${formDomId}-git-tab-backend`}
                >
                  <div className="field">
                    <label htmlFor={`${formId}-repo-url-be`}>URL Backend</label>
                    <input
                      id={`${formId}-repo-url-be`}
                      type="url"
                      inputMode="url"
                      className="input"
                      value={value.gitRepositoryUrlBackend}
                      onChange={(e) => onChange({ gitRepositoryUrlBackend: e.target.value })}
                      placeholder="https://github.com/org/app-api.git"
                      autoComplete="off"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`${formId}-git-token-be`}>
                      PAT <span className="optional">(opcional)</span>
                    </label>
                    <input
                      id={`${formId}-git-token-be`}
                      type="password"
                      className="input"
                      value={value.gitAccessTokenBackend}
                      onChange={(e) => onChange({ gitAccessTokenBackend: e.target.value })}
                      placeholder="ghp_… o gldt-…"
                      autoComplete="new-password"
                      name={`git-pat-be-${formId}`}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <>
              <div className="field">
                <label htmlFor={`${formId}-repo-url`}>URL del repo</label>
                <input
                  id={`${formId}-repo-url`}
                  type="url"
                  inputMode="url"
                  className="input"
                  value={value.gitRepositoryUrl}
                  onChange={(e) => onChange({ gitRepositoryUrl: e.target.value })}
                  placeholder="https://github.com/org/repo.git"
                  autoComplete="off"
                />
              </div>
              <div className="field">
                <label htmlFor={`${formId}-git-token`}>
                  PAT <span className="optional">(opcional)</span>
                </label>
                <input
                  id={`${formId}-git-token`}
                  type="password"
                  className="input"
                  value={value.gitAccessToken}
                  onChange={(e) => onChange({ gitAccessToken: e.target.value })}
                  placeholder="ghp_… o gldt-…"
                  autoComplete="new-password"
                  name={`git-pat-${formId}`}
                />
              </div>
            </>
          )}
        </>
      )}
    </fieldset>
  );
}
