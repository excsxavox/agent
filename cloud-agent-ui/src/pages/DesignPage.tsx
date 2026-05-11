import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { WorkflowEditor } from "@/components/WorkflowEditor";
import {
  ensureStepPrompts,
  loadDesignDraft,
  saveDesignDraft,
  saveExecutionPlan,
} from "@/storage/designDraft";
import { createDemoDesignDraft, createMigrationSpecFlowDraft } from "@/storage/demoWorkflow";
import { saveFlowAs } from "@/storage/savedFlows";
import { getExecutionOrder } from "@/flow/executionOrder";
import {
  stepReadyForRunWithLibrary,
  stepRunBlockReasonWithLibrary,
} from "@/flow/resolveNodeDescripcion";
import { loadAgentLibrary } from "@/storage/agentLibrary";
import type { WorkflowEdge } from "@/types";

export default function DesignPage() {
  const initial = loadDesignDraft();
  const [steps, setSteps] = useState(initial.steps);
  const [options, setOptions] = useState(initial.options);
  const [workflowEdges, setWorkflowEdges] = useState<WorkflowEdge[] | undefined>(initial.workflowEdges);
  const navigate = useNavigate();
  const saveDialogRef = useRef<HTMLDialogElement>(null);
  const [saveFlowName, setSaveFlowName] = useState("");
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [runBlockedNotice, setRunBlockedNotice] = useState<string | null>(null);
  const [draftFlushPending, setDraftFlushPending] = useState(false);
  const lastSerializedDraftRef = useRef<string | null>(null);

  useEffect(() => {
    const serialized = JSON.stringify({ steps, options, workflowEdges });
    if (lastSerializedDraftRef.current === null) {
      lastSerializedDraftRef.current = serialized;
    } else if (lastSerializedDraftRef.current !== serialized) {
      setDraftFlushPending(true);
    }
    const t = window.setTimeout(() => {
      saveDesignDraft({ steps, options, workflowEdges });
      lastSerializedDraftRef.current = JSON.stringify({ steps, options, workflowEdges });
      setDraftFlushPending(false);
    }, 400);
    return () => window.clearTimeout(t);
  }, [steps, options, workflowEdges]);

  const openSaveFlowDialog = useCallback(() => {
    setSaveFlowName("");
    saveDialogRef.current?.showModal();
  }, []);

  const closeSaveFlowDialog = useCallback(() => {
    saveDialogRef.current?.close();
  }, []);

  const handleSaveFlowSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const name = saveFlowName.trim();
      if (!name) return;
      const draft = { steps, options, workflowEdges };
      saveDesignDraft(draft);
      const rec = saveFlowAs(name, draft);
      if (rec) {
        setSaveNotice(`Guardado: «${rec.name}». Lo ves en Flujos guardados.`);
        window.setTimeout(() => setSaveNotice(null), 6000);
      }
      closeSaveFlowDialog();
    },
    [steps, options, workflowEdges, saveFlowName, closeSaveFlowDialog],
  );

  const handleLoadDemoFlow = useCallback(() => {
    if (steps.length > 0) {
      if (
        !globalThis.confirm(
          "¿Reemplazar el borrador del lienzo por el flujo de prueba «Pipeline completo» (9 nodos: OpenSpec; consultor → arquitecto; resumen; bloc; foreach; Backend + Frontend por tarea)? Si no lo habías guardado con «Guardar flujo», ese trabajo solo estaba en el lienzo.",
        )
      ) {
        return;
      }
    }
    const d = createDemoDesignDraft();
    setSteps(d.steps);
    setOptions(d.options);
    setWorkflowEdges(d.workflowEdges);
    saveDesignDraft(d);
  }, [steps.length]);

  const handleLoadMigrationFlow = useCallback(() => {
    if (steps.length > 0) {
      if (
        !globalThis.confirm(
          "¿Reemplazar por «Migración + OpenSpec» con Foreach (lista numerada de archivos → Bloc → un Frontend por archivo)? 9 nodos; shell primero en la lista. URLs origen/destino en Ejecución.",
        )
      ) {
        return;
      }
    }
    const d = createMigrationSpecFlowDraft();
    setSteps(d.steps);
    setOptions(d.options);
    setWorkflowEdges(d.workflowEdges);
    saveDesignDraft(d);
  }, [steps.length]);

  const handleGoToRun = useCallback(() => {
    const lib = loadAgentLibrary();
    const ready = ensureStepPrompts(steps, lib);
    const ordered = getExecutionOrder(ready, workflowEdges);
    const bad = ordered.find((s) => !stepReadyForRunWithLibrary(s, lib));
    if (bad) {
      const label = (bad.titulo ?? "").trim() || "Sin título";
      setRunBlockedNotice(`${stepRunBlockReasonWithLibrary(bad, lib) || "Revisa este paso."} («${label}»).`);
      window.setTimeout(() => setRunBlockedNotice(null), 10000);
      return;
    }
    setRunBlockedNotice(null);
    setSteps(ready);
    saveExecutionPlan({ steps: ready, options, workflowEdges });
    saveDesignDraft({ steps: ready, options, workflowEdges });
    navigate("/run", {
      state: {
        steps: ready,
        options,
        workflowEdges,
        runOnceKey: `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
      },
    });
  }, [navigate, steps, options, workflowEdges]);

  return (
    <>
      {saveNotice ? (
        <p className="design-save-notice muted small" role="status">
          {saveNotice}
        </p>
      ) : null}
      {runBlockedNotice ? (
        <p className="design-save-notice design-save-notice--warn muted small" role="alert">
          {runBlockedNotice}
        </p>
      ) : null}
      <WorkflowEditor
        disabled={false}
        steps={steps}
        onStepsChange={setSteps}
        workflowEdges={workflowEdges}
        onWorkflowEdgesChange={setWorkflowEdges}
        timelineSteps={[]}
        options={options}
        onOptionsChange={setOptions}
        onRun={handleGoToRun}
        runButtonLabel="Ejecutar flujo"
        onSaveFlow={openSaveFlowDialog}
        onLoadDemoFlow={handleLoadDemoFlow}
        onLoadMigrationDemoFlow={handleLoadMigrationFlow}
        actionsUnsaved={draftFlushPending}
      />
      <dialog ref={saveDialogRef} className="design-save-dialog" onClose={() => setSaveFlowName("")}>
        <form className="design-save-dialog__form" onSubmit={handleSaveFlowSubmit}>
          <h2 className="design-save-dialog__title">Guardar flujo</h2>
          <div className="field">
            <label htmlFor="design-save-flow-name">Nombre</label>
            <input
              id="design-save-flow-name"
              type="text"
              className="input"
              value={saveFlowName}
              onChange={(e) => setSaveFlowName(e.target.value)}
              placeholder="Ej.: Hexagonal + Go + React"
              maxLength={120}
              autoComplete="off"
              autoFocus
            />
          </div>
          <div className="design-save-dialog__actions">
            <button type="button" className="btn btn--ghost btn--small" onClick={closeSaveFlowDialog}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--primary btn--small" disabled={!saveFlowName.trim()}>
              Guardar
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
