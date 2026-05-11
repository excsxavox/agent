import { type FormEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { CatalogSkillIcon } from "@/components/CatalogSkillIcon";
import { loadAgentLibrary, saveAgentLibrary } from "@/storage/agentLibrary";
import {
  loadCustomNodeTypes,
  makeCustomSkillId,
  saveCustomNodeTypes,
} from "@/storage/customNodeTypes";
import type {
  AgentNodeIconId,
  WorkflowArchitectureStyle,
  WorkflowStepDraft,
  WorkflowStepSkillId,
  WorkflowTechStackId,
} from "@/types";
import { defaultPromptForSkill, defaultRulesForSkill } from "@/workflow/agentRoleDefaults";
import { emptyStepAt } from "@/workflow/initialSteps";
import {
  AGENT_ICON_PICKER_OPTIONS,
  WORKFLOW_SKILL_OPTIONS,
  resolveStepNodeIconId,
  workflowSkillLabel,
} from "@/workflow/stepSkills";
import { ARCHITECTURE_STYLE_OPTIONS, TECH_STACK_OPTIONS } from "@/workflow/workflowStepContext";

function agentListSubline(s: WorkflowStepDraft): string {
  const parts: string[] = [];
  if (s.skillId === "architect" && s.architectureStyle) {
    const o = ARCHITECTURE_STYLE_OPTIONS.find((x) => x.id === s.architectureStyle);
    if (o?.label) parts.push(o.label);
  }
  if (
    (s.skillId === "frontend" || s.skillId === "backend" || s.skillId === "qa" || s.skillId === "data") &&
    s.techStack
  ) {
    const o = TECH_STACK_OPTIONS.find((x) => x.id === s.techStack);
    if (o?.label) parts.push(o.label);
  }
  return parts.join(" · ");
}

function skillIconWrapClass(iconId: AgentNodeIconId): string {
  if (iconId === "consultant") return "agents-list__icon-wrap--consultant";
  if (iconId === "analyst") return "agents-list__icon-wrap--analyst";
  if (iconId === "architect") return "agents-list__icon-wrap--architect";
  if (iconId === "openspec") return "agents-list__icon-wrap--openspec";
  if (iconId === "backend") return "agents-list__icon-wrap--backend";
  if (iconId === "data") return "agents-list__icon-wrap--data";
  if (iconId === "frontend") return "agents-list__icon-wrap--frontend";
  if (iconId === "admin") return "agents-list__icon-wrap--admin";
  if (iconId === "qa") return "agents-list__icon-wrap--qa";
  if (iconId === "devops") return "agents-list__icon-wrap--devops";
  if (iconId === "mobile") return "agents-list__icon-wrap--mobile";
  if (iconId === "security") return "agents-list__icon-wrap--security";
  return "agents-list__icon-wrap--none";
}

function IconFloppy() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M5 3h10.2L19 6.8V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <path d="M7 3v5h8V3" />
      <path d="M7 15h10v6H7z" />
    </svg>
  );
}

function IconSearch() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" strokeLinecap="round" />
    </svg>
  );
}

function IconLogoGrid() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="3" width="8" height="8" rx="1.5" fill="currentColor" opacity="0.95" />
      <rect x="13" y="3" width="8" height="8" rx="1.5" fill="currentColor" opacity="0.75" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" fill="currentColor" opacity="0.75" />
      <rect x="13" y="13" width="8" height="8" rx="1.5" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

function IconPlus() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M12 5v14M5 12h14" strokeLinecap="round" />
    </svg>
  );
}

export default function AgentConfigPage() {
  const initial = loadAgentLibrary();
  const [library, setLibrary] = useState(initial);
  const formId = useId();
  const customTypeDialogRef = useRef<HTMLDialogElement>(null);
  const [newTypeLabel, setNewTypeLabel] = useState("");
  const [customNodeTypes, setCustomNodeTypes] = useState(() => loadCustomNodeTypes());
  const [catalogQuery, setCatalogQuery] = useState("");
  const [saveAck, setSaveAck] = useState(false);
  const [libraryCollapsed, setLibraryCollapsed] = useState(false);

  const [activeStepId, setActiveStepId] = useState<string | null>(library[0]?.id ?? null);
  const activeStep = useMemo(
    () => library.find((s) => s.id === activeStepId) ?? library[0] ?? null,
    [library, activeStepId],
  );

  useEffect(() => {
    const onTypes = () => setCustomNodeTypes(loadCustomNodeTypes());
    globalThis.addEventListener("custom-node-types-updated", onTypes);
    return () => globalThis.removeEventListener("custom-node-types-updated", onTypes);
  }, []);

  const skillSelectOptions = useMemo(
    () => [
      ...WORKFLOW_SKILL_OPTIONS,
      ...customNodeTypes.map((t) => ({ id: t.id as WorkflowStepSkillId, label: t.label })),
    ],
    [customNodeTypes],
  );

  const filteredLibrary = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    if (!q) return library;
    return library.filter((s) => {
      const t = s.titulo.trim().toLowerCase();
      const skill = workflowSkillLabel(s.skillId).toLowerCase();
      const sub = agentListSubline(s).toLowerCase();
      return t.includes(q) || skill.includes(q) || sub.includes(q);
    });
  }, [library, catalogQuery]);

  useEffect(() => {
    const t = globalThis.setTimeout(() => saveAgentLibrary(library), 400);
    return () => globalThis.clearTimeout(t);
  }, [library]);

  useEffect(() => {
    if (!library.length) {
      setActiveStepId(null);
      return;
    }
    if (!activeStepId || !library.some((s) => s.id === activeStepId)) {
      setActiveStepId(library[0].id);
    }
  }, [library, activeStepId]);

  useEffect(() => {
    if (!saveAck) return;
    const t = globalThis.setTimeout(() => setSaveAck(false), 2200);
    return () => globalThis.clearTimeout(t);
  }, [saveAck]);

  function patchActiveStep(patch: Partial<WorkflowStepDraft>) {
    if (!activeStep) return;
    setLibrary((prev) => prev.map((s) => (s.id === activeStep.id ? { ...s, ...patch } : s)));
  }

  function applySkillDefaults(skillId: WorkflowStepSkillId) {
    const current = activeStep;
    if (!current) return;
    const patch: Partial<WorkflowStepDraft> = { skillId, nodeIconId: "" };
    if (!current.titulo.trim()) {
      patch.titulo = skillId ? workflowSkillLabel(skillId) : "";
    }
    if (!(current.prompt ?? "").trim()) {
      patch.prompt = defaultPromptForSkill(skillId);
    }
    if (!(current.rulesText ?? "").trim()) {
      patch.rulesText = defaultRulesForSkill(skillId);
    }
    if (skillId !== "architect") patch.architectureStyle = "";
    if (skillId !== "frontend" && skillId !== "backend" && skillId !== "qa" && skillId !== "data") {
      patch.techStack = "";
    }
    patchActiveStep(patch);
  }

  function addStep() {
    setLibrary((prev) => {
      const next = [...prev, emptyStepAt({ x: 0, y: prev.length * 48 })];
      setActiveStepId(next.at(-1)?.id ?? null);
      return next;
    });
  }

  function removeFromLibrary(id: string) {
    if (
      !globalThis.confirm(
        "¿Quitar este agente de la biblioteca? Los flujos en el lienzo o guardados no se modifican.",
      )
    ) {
      return;
    }
    setLibrary((prev) => prev.filter((s) => s.id !== id));
    if (activeStepId === id) {
      setActiveStepId(null);
    }
  }

  const handleSaveNow = useCallback(() => {
    saveAgentLibrary(library);
    setSaveAck(true);
  }, [library]);

  const openCustomTypeDialog = useCallback(() => {
    setNewTypeLabel("");
    customTypeDialogRef.current?.showModal();
  }, []);

  const closeCustomTypeDialog = useCallback(() => {
    customTypeDialogRef.current?.close();
  }, []);

  function handleCreateCustomNodeType(e: FormEvent) {
    e.preventDefault();
    const label = newTypeLabel.trim();
    if (label.length < 2) return;
    const current = loadCustomNodeTypes();
    const id = makeCustomSkillId(label, current) as WorkflowStepSkillId;
    const next = [...current, { id, label, createdAt: new Date().toISOString() }];
    saveCustomNodeTypes(next);
    setCustomNodeTypes(next);
    applySkillDefaults(id);
    closeCustomTypeDialog();
  }

  const libraryAside = (
    <aside
      className={`agents-split__list agents-lib${libraryCollapsed ? " agents-lib--collapsed" : ""}`}
      aria-label="Biblioteca de agentes"
    >
      <div className="agents-lib__brand">
        <span className="agents-lib__brand-mark" aria-hidden>
          <IconLogoGrid />
        </span>
        <div className="agents-lib__brand-text">
          <span className="agents-lib__brand-title">Agente Cursor</span>
          <span className="agents-lib__brand-sub">Flow Builder</span>
        </div>
      </div>

      <div className="agents-lib__section-head">
        <div className="agents-lib__section-head-text">
          <div className="agents-lib__title-row">
            <h2 className="agents-lib__title">Biblioteca</h2>
            <span className="agents-lib__badge" aria-live="polite">
              {library.length} {library.length === 1 ? "Agente" : "Agentes"}
            </span>
          </div>
          <p className="agents-lib__desc">
            Plantillas reutilizables: desarrollo, consultoría, análisis u otros roles (también tipos personalizados).
          </p>
        </div>
        <button
          type="button"
          className="agents-lib__collapse"
          aria-expanded={!libraryCollapsed}
          aria-label={libraryCollapsed ? "Expandir biblioteca" : "Contraer biblioteca"}
          onClick={() => setLibraryCollapsed((c) => !c)}
        >
          <svg
            className={`agents-lib__chevron${libraryCollapsed ? " agents-lib__chevron--collapsed" : ""}`}
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
      </div>

      <div className="agents-lib__collapsible">
        <div className="agents-lib__search-wrap">
          <span className="agents-lib__search-icon" aria-hidden>
            <IconSearch />
          </span>
          <input
            type="search"
            className="agents-lib__search"
            placeholder="Buscar agente…"
            value={catalogQuery}
            onChange={(e) => setCatalogQuery(e.target.value)}
            autoComplete="off"
            aria-label="Buscar en la biblioteca"
          />
        </div>
        <button type="button" className="agents-lib__add" onClick={addStep}>
          <span className="agents-lib__add-icon">
            <IconPlus />
          </span>
          Añadir agente
        </button>
        <h3 className="agents-lib__subhead">Tus agentes</h3>
      </div>
      <ul className={`agents-list${libraryCollapsed ? " agents-list--collapsed" : ""}`}>
        {filteredLibrary.map((s) => {
          const selected = activeStepId === s.id;
          const sub = agentListSubline(s);
          const subtitle = sub ? `${sub} · ${workflowSkillLabel(s.skillId)}` : workflowSkillLabel(s.skillId);
          const listIconId = resolveStepNodeIconId(s);
          return (
            <li key={s.id} className="agents-list__li">
              <div className="agents-list__card-shell">
                <button
                  type="button"
                  className="agents-list__remove"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeFromLibrary(s.id);
                  }}
                  aria-label={`Quitar ${s.titulo.trim() || "agente"} de la biblioteca`}
                >
                  ×
                </button>
                <button
                  type="button"
                  className={`agents-list__item${selected ? " agents-list__item--selected" : ""}`}
                  onClick={() => setActiveStepId(s.id)}
                  aria-current={selected ? true : undefined}
                >
                  <span
                    className={`agents-list__icon-wrap ${skillIconWrapClass(listIconId)}${
                      selected ? " agents-list__icon-wrap--active" : ""
                    }`}
                    aria-hidden
                  >
                    <CatalogSkillIcon iconId={listIconId} />
                  </span>
                  <span className="agents-list__body">
                    <span className="agents-list__name">{s.titulo.trim() || "Sin título"}</span>
                    <span
                      className={`agents-list__subtitle${selected ? " agents-list__subtitle--active" : ""}`}
                    >
                      {subtitle}
                    </span>
                  </span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {library.length > 0 && filteredLibrary.length === 0 ? (
        <p className="agents-lib__empty-hint muted small agents-lib__collapsible">Ningún agente coincide con la búsqueda.</p>
      ) : null}
    </aside>
  );

  return (
    <>
    <div className="agents-page agents-page--split agents-page--v2">
      <div
        className={`agents-split agents-split--v2${libraryCollapsed ? " agents-split--lib-collapsed" : ""}`}
      >
        {libraryAside}

        {library.length === 0 ? (
          <section className="agents-split__main-empty" aria-label="Estado vacío">
            <p className="muted">
              No hay agentes aún. Usa <strong>+ Añadir agente</strong> en la biblioteca para crear plantillas reutilizables.
            </p>
          </section>
        ) : !activeStep ? (
          <>
            <section className="agents-split__identity agents-identity" aria-label="Identidad del agente">
              <p className="muted">Selecciona un agente en la lista.</p>
            </section>
            <section className="agents-split__context agents-context-v2" aria-label="Contexto del agente">
              <p className="muted">Selecciona un agente para editar su contexto.</p>
            </section>
          </>
        ) : (
          <>
            <section className="agents-split__identity agents-identity" aria-label="Identidad del agente">
              <div className="agents-identity__head-row">
                <div>
                  <p className="agents-identity__kicker">Identidad del agente</p>
                  <h3 className="agents-identity__title">Configuración base</h3>
                </div>
                <button type="button" className="agents-identity__save" onClick={handleSaveNow}>
                  <span className="agents-identity__save-icon" aria-hidden>
                    <IconFloppy />
                  </span>
                  Guardar cambios
                </button>
              </div>
              {saveAck ? (
                <p className="agents-identity__save-ack muted small" role="status">
                  Cambios guardados en la biblioteca.
                </p>
              ) : null}
              <div className="agents-identity__shell">
                <div className="field">
                  <label className="agents-field-label" htmlFor={`${formId}-title`}>
                    Título del agente
                  </label>
                  <input
                    id={`${formId}-title`}
                    type="text"
                    className="input agents-input-v2"
                    value={activeStep.titulo}
                    onChange={(e) => patchActiveStep({ titulo: e.target.value })}
                    placeholder="Nombre en biblioteca y lienzo"
                    maxLength={120}
                  />
                </div>
                <div className="agents-identity__grid2">
                  <div className="field agents-field--node-type">
                    <label className="agents-field-label" htmlFor={`${formId}-type`}>
                      Tipo de nodo (skill)
                    </label>
                    <div className="agents-node-type-row">
                      <select
                        id={`${formId}-type`}
                        className="input input--select agents-input-v2 agents-node-type-row__select"
                        value={activeStep.skillId}
                        onChange={(e) => applySkillDefaults(e.target.value as WorkflowStepSkillId)}
                      >
                        {skillSelectOptions.map((o) => (
                          <option key={o.id || "none"} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn--secondary btn--small agents-node-type-row__new"
                        onClick={openCustomTypeDialog}
                        aria-label="Crear nuevo tipo de nodo"
                      >
                        <span className="agents-node-type-row__new-icon" aria-hidden>
                          <IconPlus />
                        </span>
                      </button>
                    </div>
                  </div>
                  <div className="field">
                    <label className="agents-field-label" htmlFor={`${formId}-role`}>
                      Nombre de rol <span className="agents-field-optional">Opcional</span>
                    </label>
                    <input
                      id={`${formId}-role`}
                      type="text"
                      className="input agents-input-v2"
                      value={activeStep.roleName}
                      onChange={(e) => patchActiveStep({ roleName: e.target.value })}
                      placeholder={`Ej. ${workflowSkillLabel(activeStep.skillId)}`}
                      maxLength={120}
                    />
                  </div>
                </div>
                <div className="field">
                  <label className="agents-field-label" htmlFor={`${formId}-descripcion`}>
                    Descripción breve
                  </label>
                  <textarea
                    id={`${formId}-descripcion`}
                    className="input input--multiline agents-input-v2"
                    rows={3}
                    value={activeStep.descripcion}
                    onChange={(e) => patchActiveStep({ descripcion: e.target.value })}
                    placeholder="Texto bajo el título en el nodo (solo lectura en Diseño)."
                    maxLength={400}
                  />
                  <p className="field-hint">
                    Si está vacío, en Diseño puede usarse el texto por defecto de la plantilla del catálogo.
                  </p>
                </div>
              </div>
              <div
                className="agents-identity__icon-panel"
                role="group"
                aria-labelledby={`${formId}-icon-heading`}
              >
                <p id={`${formId}-icon-heading`} className="agents-field-label">
                  Icono del agente
                </p>
                <div className="agents-identity__icon-rows">
                  {[
                    AGENT_ICON_PICKER_OPTIONS.slice(0, 5),
                    AGENT_ICON_PICKER_OPTIONS.slice(5),
                  ].map((row, rowIdx) => (
                    <div key={rowIdx} className="agents-identity__icon-row" role="presentation">
                      {row.map((o) => {
                        const tileIcon: AgentNodeIconId = o.id === "" ? "" : o.id;
                        const selected = activeStep.nodeIconId === o.id;
                        return (
                          <button
                            key={`${rowIdx}-${o.id || "auto"}`}
                            type="button"
                            className={`agents-identity__icon-tile${selected ? " agents-identity__icon-tile--selected" : ""}`}
                            onClick={() => patchActiveStep({ nodeIconId: o.id })}
                            aria-pressed={selected}
                            aria-label={`Icono: ${o.label}`}
                          >
                            <span
                              className={`agents-identity__icon-tile-wrap ${skillIconWrapClass(tileIcon)}`}
                              aria-hidden
                            >
                              <CatalogSkillIcon iconId={tileIcon} size={20} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="agents-split__context agents-context-v2" aria-label="Contexto del agente">
              <div className="agents-context-v2__head">
                <p className="agents-context-v2__kicker">Contexto del agente</p>
                <h3 className="agents-context-v2__title">Prompt y reglas por rol</h3>
              </div>
              <div
                className="agents-context-v2__fieldset"
                role="group"
                aria-labelledby={`${formId}-context-box`}
              >
                <div className="agents-context-v2__fieldset-body">
                  {activeStep.skillId === "architect" ? (
                    <div className="field agents-context__field--fixed">
                      <label className="agents-field-label" htmlFor={`${formId}-arch`}>
                        Estilo de arquitectura
                      </label>
                      <select
                        id={`${formId}-arch`}
                        className="input input--select agents-input-v2"
                        value={activeStep.architectureStyle}
                        onChange={(e) =>
                          patchActiveStep({ architectureStyle: e.target.value as WorkflowArchitectureStyle })
                        }
                      >
                        {ARCHITECTURE_STYLE_OPTIONS.map((o) => (
                          <option key={o.id || "none"} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      <p className="field-hint muted small agents-context__field-hint">
                        Opcional: «sin estilo fijo» en el nodo si quieres fijarlo solo en Ejecución del flujo → Perfil de ejecución.
                      </p>
                    </div>
                  ) : null}
                  {activeStep.skillId === "frontend" ||
                  activeStep.skillId === "backend" ||
                  activeStep.skillId === "qa" ||
                  activeStep.skillId === "data" ? (
                    <div className="field agents-context__field--fixed">
                      <label className="agents-field-label" htmlFor={`${formId}-stack`}>
                        {activeStep.skillId === "qa"
                          ? "Stack bajo prueba"
                          : activeStep.skillId === "data"
                            ? "Motor / familia de datos"
                            : "Stack / tecnologías"}
                      </label>
                      <select
                        id={`${formId}-stack`}
                        className="input input--select agents-input-v2"
                        value={activeStep.techStack}
                        onChange={(e) =>
                          patchActiveStep({ techStack: e.target.value as WorkflowTechStackId })
                        }
                      >
                        {TECH_STACK_OPTIONS.map((o) => (
                          <option key={o.id || "none"} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      <p className="field-hint muted small agents-context__field-hint">
                        Opcional: selector vacío · en ejecución puede aplicarse el stack por defecto del perfil del flujo.
                      </p>
                    </div>
                  ) : null}
                  <div className="field agents-context__prompt-field">
                    <div className="agents-context-v2__prompt-row">
                      <label id={`${formId}-context-box`} className="agents-field-label" htmlFor={`${formId}-prompt`}>
                        Prompt base (qué debe hacer este agente)
                      </label>
                      <div className="agents-context-v2__restore-group">
                        <button
                          type="button"
                          className="agents-context-v2__restore"
                          onClick={() =>
                            patchActiveStep({
                              prompt: defaultPromptForSkill(activeStep.skillId),
                              rulesText: defaultRulesForSkill(activeStep.skillId),
                            })
                          }
                        >
                          Plantilla completa del rol
                        </button>
                        <button
                          type="button"
                          className="agents-context-v2__restore"
                          onClick={() => patchActiveStep({ prompt: defaultPromptForSkill(activeStep.skillId) })}
                        >
                          Solo prompt
                        </button>
                      </div>
                    </div>
                    <div className="agents-context__textarea-grow">
                      <textarea
                        id={`${formId}-prompt`}
                        className="input input--multiline agents-context__textarea agents-input-v2"
                        value={activeStep.prompt}
                        onChange={(e) => patchActiveStep({ prompt: e.target.value })}
                        placeholder="Instrucciones concretas del encargo: alcance, entregables y criterios para este rol…"
                        rows={12}
                      />
                    </div>
                    <p className="field-hint">
                      Se combina en la API con el bloque de sistema del rol, las reglas de abajo y el requerimiento global
                      del flujo. Requerido en cada paso del lienzo para ejecutar.
                    </p>
                  </div>
                  <div className="field agents-context__prompt-field">
                    <div className="agents-context-v2__prompt-row">
                      <label className="agents-field-label" htmlFor={`${formId}-rules`}>
                        Reglas editables
                      </label>
                      <button
                        type="button"
                        className="agents-context-v2__restore"
                        onClick={() => patchActiveStep({ rulesText: defaultRulesForSkill(activeStep.skillId) })}
                      >
                        Plantilla de reglas
                      </button>
                    </div>
                    <div className="agents-context__textarea-grow">
                      <textarea
                        id={`${formId}-rules`}
                        className="input input--multiline agents-context__textarea agents-input-v2"
                        value={activeStep.rulesText ?? ""}
                        onChange={(e) => patchActiveStep({ rulesText: e.target.value })}
                        placeholder="Límites de tono, seguridad, formato de salida…"
                        rows={10}
                      />
                    </div>
                    <p className="field-hint">
                      Van en el prompt final bajo «Reglas y restricciones». Si las dejas vacías, en ejecución se usan las
                      reglas por defecto del rol.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </div>

    <dialog
      ref={customTypeDialogRef}
      className="design-save-dialog"
      aria-labelledby={`${formId}-custom-type-title`}
      onClose={() => setNewTypeLabel("")}
    >
      <form className="design-save-dialog__form" onSubmit={handleCreateCustomNodeType}>
        <h2 id={`${formId}-custom-type-title`} className="design-save-dialog__title">
          Nuevo tipo de nodo
        </h2>
        <p className="muted small agents-custom-type-dialog__lead">
          El nombre se muestra en el desplegable y en la API como rol si no indicas «Nombre de rol». Se guarda en este
          navegador.
        </p>
        <div className="field">
          <label htmlFor={`${formId}-custom-type-name`}>Nombre del tipo</label>
          <input
            id={`${formId}-custom-type-name`}
            type="text"
            className="input"
            value={newTypeLabel}
            onChange={(e) => setNewTypeLabel(e.target.value)}
            placeholder="Ej.: Data engineer, Legal, Soporte L2…"
            maxLength={80}
            autoComplete="off"
            autoFocus
          />
        </div>
        <div className="design-save-dialog__actions">
          <button type="button" className="btn btn--ghost btn--small" onClick={closeCustomTypeDialog}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary btn--small" disabled={newTypeLabel.trim().length < 2}>
            Crear y aplicar
          </button>
        </div>
      </form>
    </dialog>
    </>
  );
}
