/**
 * Skill de Cursor: `vercel-react-best-practices` (repo vercel-labs/agent-skills).
 * Instalación local en el IDE: `npx skills add https://github.com/vercel-labs/agent-skills --skill vercel-react-best-practices -y`
 * En Cloud Agent: el resumen se inyecta cuando el agente es **Desarrollador · Frontend**.
 */
import type { AgentNodeIconId, BuiltinWorkflowSkillId, WorkflowStepSkillId } from "@/types";
import { loadCustomNodeTypes } from "@/storage/customNodeTypes";

/** Resumen operativo alineado con skills/react-best-practices/SKILL.md (Vercel). */
const VERCEL_REACT_BEST_PRACTICES_PREAMBLE = `[Skill: vercel-react-best-practices — React / Next.js (Vercel Engineering)]
Aplica al escribir o refactorizar UI React (y Next si el proyecto lo usa):
• CRÍTICO — Evitar waterfalls: condiciones baratas antes de await; await solo en ramas necesarias; Promise.all (o equivalente) para trabajo independiente; en rutas/API iniciar promesas pronto y await tarde; Suspense donde encaje.
• CRÍTICO — Bundle: imports directos (evitar barrels que arrastren todo el módulo); code-splitting / dynamic import para piezas pesadas; diferir terceros (analytics, logging) tras hidratar; cargar módulos solo si la feature está activa.
• Alto — Servidor: paralelizar fetch; minimizar datos serializados al cliente; cache por request (p. ej. React.cache) o LRU entre requests si aplica; after() u operaciones no bloqueantes cuando corresponda.
• Medio — Cliente: deduplicar fetch (p. ej. SWR); listeners globales y passive donde aplique; localStorage versionado y mínimo.
• Medio — Re-renders: memo solo con sentido; estado derivado en render vs effects innecesarios; startTransition / useDeferredValue; refs para valores transitorios; no definir componentes dentro de componentes.
• Medio — Render: listas largas (content-visibility); JSX estático fuera del componente; hidratación sin parpadeos innecesarios; transiciones de carga razonables.
• Bajo–medio — JS: Map/Set para búsquedas repetidas; salidas tempranas; agrupar lecturas/escrituras DOM; deferir trabajo no crítico (requestIdleCallback cuando tenga sentido).`;

export const WORKFLOW_SKILL_OPTIONS: { id: WorkflowStepSkillId; label: string }[] = [
  { id: "", label: "Sin rol (solo prompt)" },
  { id: "consultant", label: "Consultoría / negocio" },
  { id: "analyst", label: "Análisis / investigación" },
  { id: "admin", label: "Administrador" },
  { id: "architect", label: "Arquitecto" },
  { id: "openspec", label: "OpenSpec" },
  { id: "data", label: "Modelo de datos · Persistencia" },
  { id: "backend", label: "Desarrollador · Backend" },
  { id: "frontend", label: "Desarrollador · Frontend" },
  { id: "qa", label: "QA / calidad" },
];

/** Catálogo visual en Diseño (título corto + subtítulo); el `id` sigue siendo el skill del paso. */
export const WORKFLOW_CATALOG: {
  id: BuiltinWorkflowSkillId;
  title: string;
  subtitle: string;
  /** Texto inicial de `descripcion` al añadir la plantilla al lienzo. */
  defaultDescripcion: string;
}[] = [
  {
    id: "consultant",
    title: "Consultoría",
    subtitle: "Estrategia, procesos y propuestas",
    defaultDescripcion:
      "Orienta al cliente u organización: objetivos, alcance, riesgos y plan de acción. Entregables claros (documento, decisión, checklist); indica si hace falta cambio en sistemas o solo recomendación.",
  },
  {
    id: "analyst",
    title: "Análisis",
    subtitle: "Investigación y síntesis",
    defaultDescripcion:
      "Investiga, contrasta fuentes y resume hallazgos. Separa hechos de supuestos; propone opciones con pros/contras y criterios de decisión (útiles aunque este sea el único nodo del flujo).",
  },
  {
    id: "architect",
    title: "Arquitecto",
    subtitle: "Estructura y patrones",
    defaultDescripcion: "Diseña la estructura del sistema y define patrones arquitectónicos.",
  },
  {
    id: "openspec",
    title: "OpenSpec",
    subtitle: "Especificación y deltas",
    defaultDescripcion:
      "Define la estructura SDD más limpia para el repo (dominios bajo openspec/specs/). Nodo autocontenido; mantiene proposal, tasks.md, deltas y autocorrección; tasks.md guía implementación en el repo cuando haya dev/front.",
  },
  {
    id: "data",
    title: "Modelo de datos",
    subtitle: "Persistencia y entidades",
    defaultDescripcion:
      "Define si la base es relacional, documental, clave-valor, grafo u híbrida; entidades, relaciones, índices y migraciones coherentes con el dominio.",
  },
  {
    id: "backend",
    title: "Backend",
    subtitle: "APIs y bases de datos",
    defaultDescripcion: "Implementa APIs, persistencia y lógica de servidor acordes al diseño.",
  },
  {
    id: "frontend",
    title: "Frontend",
    subtitle: "UI y experiencia cliente",
    defaultDescripcion:
      "Interfaz y consumo de APIs para usuarios finales; el spec y OpenSpec sirven para implementar, no como texto de producto en pantalla.",
  },
  {
    id: "qa",
    title: "QA Tester",
    subtitle: "Pruebas y validación",
    defaultDescripcion: "Define y ejecuta pruebas, valida criterios de calidad y regresiones.",
  },
  {
    id: "admin",
    title: "Administrador",
    subtitle: "Gestión y despliegues",
    defaultDescripcion: "Coordina despliegues, entornos y gobierno operativo del cambio.",
  },
];

export function isCustomWorkflowSkillId(id: WorkflowStepSkillId): id is `custom:${string}` {
  return typeof id === "string" && id.startsWith("custom:") && id.length > 8;
}

function isBuiltinWorkflowSkillId(id: WorkflowStepSkillId): id is BuiltinWorkflowSkillId {
  return (
    id === "consultant" ||
    id === "analyst" ||
    id === "admin" ||
    id === "architect" ||
    id === "openspec" ||
    id === "data" ||
    id === "frontend" ||
    id === "backend" ||
    id === "qa"
  );
}

export function normalizeWorkflowStepSkillId(v: unknown): WorkflowStepSkillId {
  if (
    v === "" ||
    v === "consultant" ||
    v === "analyst" ||
    v === "admin" ||
    v === "architect" ||
    v === "openspec" ||
    v === "data" ||
    v === "frontend" ||
    v === "backend" ||
    v === "qa"
  ) {
    return v;
  }
  if (typeof v === "string" && /^custom:[a-z0-9-]{1,64}$/.test(v)) {
    return v as WorkflowStepSkillId;
  }
  return "";
}

/** Iconos extra persistidos en `nodeIconId` (solo UI). */
export const AGENT_EXTRA_ICON_IDS = ["devops", "mobile", "security"] as const;

export function normalizeAgentNodeIconId(v: unknown): AgentNodeIconId {
  if (v === "devops" || v === "mobile" || v === "security") return v;
  return normalizeWorkflowStepSkillId(v);
}

/** Opciones del selector en Agentes (orden de cuadrícula). */
export const AGENT_ICON_PICKER_OPTIONS: { id: AgentNodeIconId; label: string }[] = [
  { id: "", label: "Automático" },
  { id: "consultant", label: "Consultoría" },
  { id: "analyst", label: "Análisis" },
  { id: "admin", label: "Admin" },
  { id: "architect", label: "Arquitecto" },
  { id: "openspec", label: "OpenSpec" },
  { id: "data", label: "Modelo de datos" },
  { id: "backend", label: "Backend" },
  { id: "frontend", label: "Frontend" },
  { id: "qa", label: "QA" },
  { id: "devops", label: "DevOps" },
  { id: "mobile", label: "Móvil" },
  { id: "security", label: "Seguridad" },
];

/** Icono mostrado en nodo/biblioteca: override `nodeIconId` o, si vacío, el skill del paso. */
export function resolveStepNodeIconId(step: {
  skillId: WorkflowStepSkillId;
  nodeIconId?: AgentNodeIconId;
}): AgentNodeIconId {
  const o = step.nodeIconId;
  if (o === undefined || o === "") return step.skillId;
  return o;
}

export function workflowSkillLabel(id: WorkflowStepSkillId): string {
  const builtin = WORKFLOW_SKILL_OPTIONS.find((o) => o.id === id)?.label;
  if (builtin !== undefined) return builtin;
  if (isCustomWorkflowSkillId(id)) {
    const row = loadCustomNodeTypes().find((t) => t.id === id);
    return row?.label.trim() || "Tipo personalizado";
  }
  return "Sin skill";
}

/** Valor de `role` en la API (contexto breve); null si no hay skill. */
export function roleFromWorkflowSkillId(skillId: WorkflowStepSkillId, roleName?: string | null): string | null {
  const custom = roleName?.trim();
  if (custom) return custom;
  const id = normalizeWorkflowStepSkillId(skillId);
  if (!id) return null;
  return workflowSkillLabel(skillId);
}

function skillBlock(id: BuiltinWorkflowSkillId): string {
  const blocks: Record<BuiltinWorkflowSkillId, string> = {
    consultant: `[Skill: consultoría / negocio]
Prioriza valor para la organización: contexto del cliente, objetivos medibles, alcance y fuera de alcance, riesgos y dependencias. Estructura la respuesta para que un decisor pueda actuar (opciones, recomendación, próximos pasos). Si no aplica implementación de código, dilo explícitamente y enfócate en marco, procesos o documentos.`,
    analyst: `[Skill: análisis / investigación]
Prioriza rigor y claridad: qué se sabe, qué se asume y qué faltaría confirmar. Sintetiza fuentes o datos disponibles; evita conclusiones sin soporte. Ofrece tablas o listas cuando ayuden a comparar. Cierra con implicaciones accionables; si hay más nodos después en el workflow, puedes orientar al rol que siga (p. ej. arquitecto), pero tu entrega debe bastar sola con el requerimiento global.`,
    admin: `[Skill: administrador]
Prioriza gobierno del sistema: procesos, permisos, cumplimiento, operación y riesgos. Cuando definas políticas o flujos, sé explícito sobre responsables, criterios de aceptación y qué debe hacer cada rol técnico después. Si el alcance es solo organizativo (sin cambios de código), indícalo claramente.`,
    architect: `[Skill: arquitecto de software]
Prioriza diseño mantenible: límites claros entre capas, contratos estables, trade-offs explícitos y patrones acordes al dominio. Menciona riesgos (escala, seguridad, datos) cuando apliquen. Antes de cualquier detalle de código, entrega un **árbol de carpetas propuesto** y qué va en cada carpeta; otros nodos de implementación pueden usar esa estructura si existen en el flujo. Deja supuestos y alternativas explícitos.`,
    openspec: `[Skill: OpenSpec / especificación en repo]
Eres quien **define la estructura SDD** más **limpia y conveniente para este proyecto**: cómo partir \`openspec/specs/<dominio>/\` y los deltas (dominios acotados, alineados al código o al alcance del encargo). Este nodo es **autocontenido** respecto al requerimiento global; otros pasos del workflow no son prerequisito. Prioriza **comportamiento observable** en Markdown bajo \`openspec/\`. Al entrar: **comprueba** \`openspec/specs/\` y \`openspec/changes/\`; si falta base mínima, **créala**. Mantén por cambio activo \`proposal.md\`, **\`tasks.md\`** con **[ ]/[x]** (checklist en el repo para quien implemente), deltas y \`design.md\` cuando aplique. Documenta **plan vs hecho**.
Si el alcance es **reverse spec** o sync amplio código↔reglas↔specs, **crea o actualiza** \`.cursor/commands/opsx-sync.md\` en el repo para que el comando **\`/opsx:sync\`** quede disponible en Cursor en ese proyecto (lineamientos, dominios as-built, cinco \`.mdc\` canónicos, discrepancias).
Si el spec está mal (contradicciones, obsoleto, lagunas), **corrige los ficheros** en \`openspec/\`; no mezcles especificación con UI de producto.`,
    data: `[Skill: modelo de datos / persistencia]
Prioriza decisiones de almacenamiento **antes** de que backend y frontend asuman tablas o esquemas. Debes **justificar** si el encaje es relacional (SQL), documental (p. ej. JSON), clave-valor, grafo, vectorial u **híbrido**, con trade-offs breves (consistencia, consultas, escala, coste operativo).
Entrega **entidades o agregados** con atributos clave, tipos aproximados, PK/FK o equivalentes, cardinalidades, índices candidatos y reglas de unicidad. Incluye **diagrama en texto** (Mermaid ER, o lista de colecciones con índices) cuando ayude.
Si aplica migraciones o seeds, nómbralas; si no hay persistencia en el alcance, dilo explícitamente (**N/A**) con motivo. Quien implemente backend debe poder hacerlo **sin reinterpretar** el modelo a partir de tu salida y del requerimiento global.`,
    frontend: `[Skill: frontend]
Prioriza UX clara y accesible, componentes reutilizables, estado y datos predecibles, y rendimiento razonable (carga, re-renders). Usa HTML semántico y buenas prácticas del stack del proyecto (React, estilos, forms).

**Entrega en el repositorio (crítico):** Debes **crear o modificar código de interfaz** (p. ej. \`.tsx\`, \`.jsx\`, \`.vue\`, CSS/modules, rutas) en las carpetas del frontend del proyecto. **No basta** con documentación en \`docs/\` si la tarea es construir o ajustar UI: el PR debe mostrar ficheros de componentes/páginas/hooks reales.`,
    backend: `[Skill: backend]
Prioriza APIs claras y versionables, validación de entrada, errores con códigos HTTP adecuados, transacciones donde corresponda, seguridad (authz, secretos, inyección) y observabilidad básica (logs útiles, sin datos sensibles).

**Entrega en el repositorio (crítico):** En tareas de implementación debes **crear o modificar código ejecutable** (p. ej. \`.ts\`, \`.js\` en \`src/\`, \`apps/\`, \`packages/\`, \`server/\`, \`api/\` o la convención que ya use el repo). **No basta** con añadir solo ficheros \`.md\` en \`docs/\` ni con describir el plan en comentarios: el PR debe incluir cambios en fuentes de la aplicación. Si casi no hay código previo, crea la estructura mínima del stack detectado.

OBLIGATORIO al cerrar tu respuesta: incluye una sección titulada **«APIs para el frontend»** con un resumen que el equipo de UI pueda integrar sin adivinar:
• Lista o tabla: método HTTP, ruta, propósito, query/body esperados (campos clave) y forma del JSON de respuesta (campos principales y anidados si aplica).
• Autenticación/autorización que debe usar el cliente (p. ej. Bearer, cookies, API key) y cabeceras relevantes.
• Errores habituales (códigos HTTP + mensaje o código interno) que el front debe contemplar.
Si en esta tarea no aplica ninguna API HTTP, escribe **«APIs para el frontend: N/A»** y una línea explicando el motivo.`,
    qa: `[Skill: QA / control de calidad]
Prioriza verificación sistemática: casos felices, errores y bordes, regresiones y coherencia con requisitos. Propón o mejora pruebas automatizadas (unitarias, integración, e2e) acordes al repo; indica cobertura deseada y qué validar manualmente si no es automatizable. Documenta criterios de aceptación comprobables.`,
  };
  return blocks[id];
}

/**
 * Prompt final: con skill **Frontend**, primero vercel-react-best-practices; luego el bloque del skill;
 * opcionalmente `rulesText` del usuario; después la instrucción combinada (global, contexto, constraints, prompt del paso).
 */
export function buildAgentStepPrompt(
  skillId: WorkflowStepSkillId,
  userPrompt: string,
  rulesText?: string | null
): string {
  const body = userPrompt.trim();
  const id = normalizeWorkflowStepSkillId(skillId);
  const parts: string[] = [];
  const rulesBlock = (rulesText ?? "").trim();
  const rulesSection = rulesBlock
    ? `--- Reglas y restricciones (editables en Agentes) ---\n\n${rulesBlock}\n\n`
    : "";

  if (id === "frontend") {
    parts.push(VERCEL_REACT_BEST_PRACTICES_PREAMBLE);
  }

  if (isCustomWorkflowSkillId(skillId)) {
    const label = workflowSkillLabel(skillId);
    parts.push(
      `[Skill: ${label}]\nPrioriza el prompt base del agente y el requerimiento global; el contexto de otros nodos es opcional si viene en el mensaje. Sé explícito con entregables, supuestos y criterios de calidad.`
    );
  } else if (isBuiltinWorkflowSkillId(id)) {
    parts.push(skillBlock(id));
  }

  const tail = `${rulesSection}--- Instrucción del agente ---\n\n${body}`;
  if (parts.length === 0) {
    return rulesSection ? tail : body;
  }
  return `${parts.join("\n\n")}\n\n${tail}`;
}
