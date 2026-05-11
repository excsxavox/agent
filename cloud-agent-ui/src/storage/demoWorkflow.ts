import type { DesignDraft } from "./designDraft";
import { materializeDesignDraft } from "./designDraft";
import type { BuiltinWorkflowSkillId, WorkflowStepDraft } from "@/types";
import { newWorkflowStepId } from "@/workflow/initialSteps";
import { createOpenspecPrepToolStep } from "@/workflow/openspecPrepTool";
import { SDD_TARGET_REPO_PROMPT_SNIPPET } from "@/workflow/targetRepoSdd";

/** Flujo de prueba (9 nodos): OpenSpec prep → consultor → analista → arquitecto → resumen → bloc → foreach → back+front por tarea. */
const COL_GAP = 240;
const ROW_Y = 96;
const START_X = 48;

function makeAgent(args: {
  titulo: string;
  descripcion: string;
  prompt: string;
  skillId: BuiltinWorkflowSkillId;
  index: number;
  architectureStyle?: WorkflowStepDraft["architectureStyle"];
  techStack?: WorkflowStepDraft["techStack"];
}): WorkflowStepDraft {
  const x = START_X + args.index * COL_GAP;
  return {
    id: newWorkflowStepId(),
    nodeKind: "agent",
    titulo: args.titulo,
    descripcion: args.descripcion,
    prompt: args.prompt,
    rulesText: "",
    skillId: args.skillId,
    nodeIconId: "",
    roleName: "",
    architectureStyle: args.architectureStyle ?? "",
    techStack: args.techStack ?? "",
    position: { x, y: ROW_Y },
  };
}

function makeTool(
  index: number,
  toolType: "summary" | "taskBoard" | "foreach",
  titulo: string,
  descripcion: string
): WorkflowStepDraft {
  const x = START_X + index * COL_GAP;
  return {
    id: newWorkflowStepId(),
    nodeKind: "tool",
    toolType,
    toolTasksText: "",
    toolLinkUrl: "",
    toolLinkLabel: "",
    titulo,
    descripcion,
    prompt: "",
    rulesText: "",
    skillId: "",
    nodeIconId: "",
    roleName: "",
    architectureStyle: "",
    techStack: "",
    position: { x, y: ROW_Y },
  };
}

const PER_TASK_SUFFIX = `

**Importante:** Si aparece un bloque «Foreach: tarea X de Y», esa es la **única** entrega de esta ejecución (además del requerimiento global). No adelantes otras tareas de la lista.`;

/**
 * Flujo de prueba: **OpenSpec** → consultor → analista → arquitecto → resumen → bloc → foreach → por tarea **backend → frontend** (sin nodo modelo de datos / SQL).
 */
export function createDemoDesignDraft(): DesignDraft {
  let i = 0;
  const steps: WorkflowStepDraft[] = [
    createOpenspecPrepToolStep({ x: START_X + (i++) * COL_GAP, y: ROW_Y }),
    makeAgent({
      index: i++,
      titulo: "Consultoría — Alcance",
      descripcion: "Objetivos y criterios de aceptación antes del diseño técnico.",
      skillId: "consultant",
      prompt: `Actúa como consultor de producto. A partir del repositorio (si existe) y del requerimiento global del workflow:
- Si en el contexto aparece el bloque «OpenSpec — estado y arranque», úsalo como verdad de trabajo sobre la carpeta \`openspec/\` y no lo contradigas sin motivo explícito.
- Resume en 3–5 viñetas el propósito aparente del proyecto.
- Propón objetivos medibles para esta iteración.
- Lista criterios de aceptación verificables (checklist o Given/When/Then breve).
No escribas código; solo clarifica alcance.

${SDD_TARGET_REPO_PROMPT_SNIPPET}`,
    }),
    makeAgent({
      index: i++,
      titulo: "Analista — Auditoría",
      descripcion: "Estructura del repo, riesgos y deuda técnica.",
      skillId: "analyst",
      prompt: `Actúa como analista técnico. Inspecciona el repositorio y entrega:
1. Mapa breve de módulos o carpetas relevantes.
2. Deuda técnica o riesgos (seguridad, acoplamiento, ausencia de tests).
3. Qué está listo y qué falta para nuevas features.
Usa el contexto del consultor anterior si viene en el mensaje.

${SDD_TARGET_REPO_PROMPT_SNIPPET}`,
    }),
    makeAgent({
      index: i++,
      titulo: "Arquitectura",
      descripcion: "Diseño de alto nivel (clean + Node/TS como referencia).",
      skillId: "architect",
      architectureStyle: "clean",
      techStack: "node-ts",
      prompt: `Como arquitecto de software, propón un diseño alineado con el análisis previo:
- Capas o bounded contexts sugeridos.
- Contratos entre frontend y backend (REST u otro estilo que encaje con el repo).
- Convenciones para ubicar nuevos ficheros.
Incluye un diagrama en texto (Mermaid o ASCII) si ayuda.
Al final, resume qué entregables técnicos tendrían sentido como tareas encadenables (el bloc de tareas siguiente los volverá numerados).

${SDD_TARGET_REPO_PROMPT_SNIPPET}`,
    }),
    makeTool(
      i++,
      "summary",
      "Resumen ejecutivo",
      "Condensa consultoría, análisis y arquitectura antes del bloc de tareas ejecutable."
    ),
    makeTool(
      i++,
      "taskBoard",
      "Bloc de tareas",
      "IA normaliza el contexto en lista numerada (1. 2. …); Foreach ejecutará Backend→Frontend por cada ítem (2 llamadas API por tarea; menos choque con el límite de Cursor)."
    ),
    makeTool(
      i++,
      "foreach",
      "Foreach",
      "Por cada tarea numerada del bloc: Backend luego Frontend (dos agentes × N tareas). Opcional: arrastra QA desde la biblioteca después de Frontend si tu plan aguanta más agentes."
    ),
    makeAgent({
      index: i++,
      titulo: "Backend (por tarea)",
      descripcion: "API y servicios para la tarea actual del Foreach.",
      skillId: "backend",
      techStack: "node-ts",
      prompt: `Como desarrollador backend (Node/TypeScript si aplica), con el contexto del flujo y el bloc de tareas:
- **Obligatorio:** commitea cambios en ficheros de código (rutas, controladores, servicios, modelos, etc.), no solo markdown en \`docs/\`.
- Cambios concretos de API, servicios o datos para la tarea actual; nombra en el mensaje de commit los paths tocados.
- Si el repo casi no tiene backend aún, crea la estructura mínima coherente con el stack (p. ej. carpeta \`src/\` o \`api/\` según el proyecto).
Solo si el sandbox no puede escribir archivos, deja plan paso a paso **y** el listado exacto de ficheros a crear.

${SDD_TARGET_REPO_PROMPT_SNIPPET}${PER_TASK_SUFFIX}`,
    }),
    makeAgent({
      index: i++,
      titulo: "Frontend (por tarea)",
      descripcion: "UI alineada con la tarea actual y con lo hecho en Backend en esta vuelta.",
      skillId: "frontend",
      techStack: "react",
      prompt: `Como desarrollador frontend, coherente con el backend de esta misma vuelta y el contexto global:
- **Obligatorio:** commit de ficheros TSX/JSX y estilos en el árbol del frontend del repo; no entregues solo markdown en docs/.
- Componentes o pantallas concretas para la tarea; estado, llamadas HTTP y errores básicos.
- Alinea rutas de import y carpetas con el proyecto existente (React/Next/Vite u otro detectado).
- Al cerrar, añade una subsección breve **«Checklist QA»** (3–6 ítems verificables a mano para esta tarea; sin otro agente Cloud).
Solo si no puedes escribir código, detalla archivos a crear y contenido esquemático.

${SDD_TARGET_REPO_PROMPT_SNIPPET}${PER_TASK_SUFFIX}`,
    }),
  ];

  return materializeDesignDraft({
    steps,
    options: {
      baseRef: "main",
      createMainIfMissing: false,
      autoCreatePr: true,
      branchName: null,
      gitProvider: "github",
      gitRepoLayout: "single",
      gitRepositoryUrl: "",
      gitAccessToken: "",
      gitRepositoryUrlFrontend: "",
      gitAccessTokenFrontend: "",
      gitRepositoryUrlBackend: "",
      gitAccessTokenBackend: "",
      projectExecutionProfile: "",
      gitMigrationSourceUrl: "",
      gitMigrationTargetUrl: "",
      gitMigrationSourceToken: "",
      gitMigrationTargetToken: "",
      executionArchitectureStyle: "",
      executionTechStack: "",
      executionProfileNotes: "",
    },
    workflowEdges: undefined,
  });
}

const MIGRATION_EXEC_NOTES =
  "Migración solo frontend (plantilla): en Ejecución elige Tipo de proyecto = Migración; URL origen = repo UI legado; URL destino = nueva versión del front (Cursor clona y commitea en el destino). " +
  "No hay nodo backend en este flujo: las APIs se asumen existentes o gestionadas fuera del repo destino. " +
  "Migración front = **funcionalidad + diseño**: misma capacidad de usuario **y** resultado visual/layout coherente con el legado salvo **cambios de diseño documentados** en OpenSpec (design system nuevo, rebranding). " +
  "OpenSpec: **migration-catalog.md**; **lista numerada de archivos** (legado) para **Foreach**: el Bloc normaliza y Foreach ejecuta **Frontend una vez por ítem** (todo el lote sin depender de un solo agente). " +
  "Orden: **shell/layout primero** en la lista (mismas filas que Ola 0), luego features. Funcionalidad + diseño; API mock documentada — evitar 500 crudo.";

/**
 * Migración solo front: prep → OpenSpec → consultor → arquitecto → **analista (lista 1. 2. … de archivos)** → **Bloc de tareas** → **Foreach** → **Frontend (por archivo)** → QA.
 * Foreach repite el nodo Frontend N veces (N = archivos listados).
 */
export function createMigrationSpecFlowDraft(): DesignDraft {
  let i = 0;
  const steps: WorkflowStepDraft[] = [
    createOpenspecPrepToolStep({ x: START_X + (i++) * COL_GAP, y: ROW_Y }),
    makeAgent({
      index: i++,
      titulo: "OpenSpec — Cambio migración",
      descripcion: "Proposal, deltas y tasks.md en openspec/changes/… para la migración.",
      skillId: "openspec",
      prompt: `Eres el responsable OpenSpec para una **migración solo de frontend** (origen UI legado → destino nuevo). **No** hay implementación backend en este flujo: contratos HTTP, BFF o APIs se tratan como **existentes** o fuera del repo destino salvo que el contexto diga lo contrario.

**Objetivo:** en el **repo destino**, un cambio OpenSpec **mergeable** referido al proyecto anterior (**origen / legado**): **paridad funcional** (flujos, validaciones, estados, errores, vacíos) **y paridad de diseño** cuando el alcance sea front — layout, jerarquía visual, tipografía, espaciado, color/estados (hover/disabled), iconografía, vista **responsive** comparable al legado. Si el equipo **adelgaza** UI o cambia marca/tokens respecto al legado, debe constar como **decisión documentada** en \`proposal.md\` / \`design.md\`, no como omisión accidental.

**Trazabilidad obligatoria con el proyecto anterior**
- Identifica el **repo origen** desde el contexto de ejecución (URL migración origen) o del requerimiento global; todos los artefactos OpenSpec nuevos deben poder leerse como «qué cambia vs el legado».
- En \`proposal.md\`: sección **Equivalencias legado → destino** (tabla: ruta o pantalla legado, equivalente en destino, estado: paridad / cambio / fuera de alcance).
- En cada delta \`openspec/changes/<id>/specs/<dominio>/spec.md\`: en **Purpose** o primer requisito, indicar **baseline legado** (comportamiento que se sustituye o replica) y **Resultado en destino**; los escenarios **GIVEN/WHEN/THEN** deben poder contrastarse con pantallas/rutas del proyecto anterior salvo que documentes ruptura intencional.
- Si creas o actualizas specs canónicos bajo \`openspec/specs/\`, mantén la misma lógica: **no** escribas como proyecto nuevo sin historia; enlaza dominios a las capacidades ya conocidas del origen.

**Catálogo y olas (obligatorio — sin esto el flujo queda incompleto)**
- Crea \`openspec/changes/<id>/migration-catalog.md\`: **una fila por bloque migrable** con columnas mínimas: **#**, **Tipo** (\`shell\` o \`feature\`), **Nombre**, **Ruta(s) legado**, **Paths legado** (archivos), **APIs**, **Depende de (#)**, **Destino previsto**, **Paridad diseño**, **Estado**, **DoD funcional + visual**.
- **Regla de oro:** las primeras filas (**#1…**) **DEBEN** ser **Tipo = shell**: marco global del legado — *top bar* (logo/marca, búsqueda, notificaciones, bloque usuario), *sidebar* (favoritos + menú principal con ítems y submenús como en React), *router-outlet*, *tema/colores/tipografía* base, *layout responsive*. Sin esto, migrar solo «Cotizaciones» deja una UI **incomparable** al producto real (pantalla suelta vs app completa).
- \`tasks.md\`: olas coherentes con el catálogo; además debe poder derivarse una **lista plana de archivos del legado** ordenada (**shell primero**, luego features) para el paso analista **Foreach**.

**Debes crear o actualizar** (nombres orientativos; tú eliges el id kebab-case del cambio, p. ej. \`migrate-from-legacy\`):
- \`openspec/changes/<id>/proposal.md\` — alcance **solo UI/cliente**, tabla equivalencias + **resumen del catálogo** (nº de filas/olas), riesgos de regresión y de **brecha API** (causa típica de fallos tipo 500), criterios de éxito por **ola completada**.
- \`openspec/changes/<id>/design.md\` — strangler en SPA; **estrategia por ola**; **mapeo diseño legado → destino** (tokens/CSS variables/Tailwind/theme Angular, grid, breakpoints, componentes UI compartidos); cómo **simulan o enlazan** HTTP (interceptor, \`environment\`, mocks); feature flags; capturas o enlaces de referencia si el equipo los usa.
- \`openspec/changes/<id>/tasks.md\` — **solo checklist por olas** alineado al catálogo (no listas genéricas); cada ítem debe enlazar a una fila # del \`migration-catalog.md\`.
- \`openspec/changes/<id>/migration-catalog.md\` — como arriba (**obligatorio**).
- Deltas bajo \`openspec/changes/<id>/specs/<dominio>/spec.md\` — requisitos por dominio **anclados a filas del catálogo** (#) cuando aplique.

**Partición SDD:** dominios alineados al **producto en pantalla** y a los **módulos del legado** que migra cada dominio.

**Salida:** ficheros tocados bajo \`openspec/\`; confirma **catálogo + olas + tasks** coherentes entre sí.

${SDD_TARGET_REPO_PROMPT_SNIPPET}`,
    }),
    makeAgent({
      index: i++,
      titulo: "Consultoría — Alcance migración",
      descripcion: "Objetivos, ventanas, rollback y criterios de aceptación de la migración.",
      skillId: "consultant",
      prompt: `Actúa como consultor en una **migración solo de frontend** (sin cambio de backend en el alcance de este flujo).

A partir del requerimiento global y del contexto del flujo (incl. OpenSpec y \`migration-catalog.md\`):
- Prioriza **olas** según valor de negocio y dependencias; acuerda MVP vs fases posteriores **en funcionalidad y en diseño** (si un módulo entra sin pulido visual, debe ser decisión explícita).
- Resume **qué** filas del catálogo entran en esta release y cuáles se aplazan; incluye si hay **refresh visual** autorizado vs **paridad con legado**.
- Riesgos de **no-paridad funcional**, **brecha API** y **brecha diseño** (usuarios esperan mismas pantallas «de negocio»); mitigaciones.

No escribas código; clarifica para arquitectura UI y desarrollo front.

${SDD_TARGET_REPO_PROMPT_SNIPPET}`,
    }),
    makeAgent({
      index: i++,
      titulo: "Arquitectura — Puente legado → destino (solo UI)",
      descripcion: "Módulos, rutas, mapa visual y sistema de diseño destino.",
      skillId: "architect",
      architectureStyle: "layered",
      techStack: "angular",
      prompt: `Como arquitecto en una **migración solo frontend** (este flujo **no** incluye nodos de datos ni backend):
- **Outlet y shell primero**: define cómo el **router** del destino envuelve **todas** las rutas hijas en el mismo **layout** que el legado (sidebar + header fijos). Las rutas de negocio son **hijas** del layout, no páginas sueltas sin menú.
- **Mapa** legado → destino: cada fila del **migration-catalog** con sitio en árbol (carpetas \`shell/\`, \`features/<modulo>/\`, **shared**).
- **Sistema de diseño**: tokens/colores marca (p. ej. azul corporativo), tipografía, iconos de menú; equivalencias si cambia stack (React → Angular, etc.).
- **Ola 0** en \`tasks.md\` = solo implementación de filas **Tipo shell**; **Ola 1+** = features. **Secuencia** explícita en texto.
- Strangler + **adapters HTTP** por feature; \`environment.*\`; errores con UX acorde al diseño.

Incluye diagrama si ayuda. Sin endpoints servidor nuevos salvo BFF explícito en el repo front.

${SDD_TARGET_REPO_PROMPT_SNIPPET}`,
    }),
    makeAgent({
      index: i++,
      titulo: "Analista — Lista de archivos para Foreach",
      descripcion: "Cola numerada de ficheros legado (shell primero); alimenta Bloc + Foreach.",
      skillId: "analyst",
      prompt: `Eres **analista** en migración front. Tu salida **alimenta el Foreach**: debe contener una **lista numerada** que el motor convierte en **N ejecuciones** del nodo Frontend (una por ítem).

**Entrada:** \`openspec/changes/<id>/migration-catalog.md\`, \`tasks.md\`, y el árbol del **repo legado** (origen) cuando Cursor tenga contexto del clone origen o rutas citadas en el catálogo.

**Debes**
1. **Actualizar** \`migration-catalog.md\` si faltan paths de archivo en legado (columna paths por fila).
2. Opcional: escribir \`openspec/changes/<id>/migration-files-queue.md\` con la misma cola en texto plano (una línea por archivo).
3. **Al final de tu respuesta**, incluir **obligatoriamente** un apartado titulado exactamente:

## Lista para Foreach — archivos a migrar (orden de ejecución)

Seguido de líneas **exactamente** en este formato (una línea por ítem, numeradas):

\`1. <ruta/archivo/en/repo/legado.tsx> — shell|feature — destino previsto <ruta/opcional/en/angular>\`

**Reglas críticas**
- **Primero todos los ítems shell** (layout, header, sidebar, tema global, rutas padre…), **después** features (cotizaciones, facturación…). Mal orden = shell después de páginas sueltas.
- Un ítem puede agrupar **un solo archivo** o **varios paths separados por «; »** si deben migrarse en el mismo paso (usar con moderación).
- Usa rutas **relativas** al repo legado como aparecen en Git.
- Sin esta lista numerada el **Bloc** no puede normalizar y el **Foreach** no ejecutará una migración completa por pasos.

**Salida:** Markdown con la sección anterior **siempre presente** + commits si tocaste \`openspec/\`.

${SDD_TARGET_REPO_PROMPT_SNIPPET}`,
    }),
    makeTool(
      i++,
      "taskBoard",
      "Bloc de tareas — cola de archivos",
      "Normaliza el contexto previo en lista 1. 2. … (una línea por archivo/tarea legado); Foreach lanzará Frontend por cada ítem."
    ),
    makeTool(
      i++,
      "foreach",
      "Foreach — un Frontend por archivo",
      "Por cada número del bloc: una ejecución completa del agente Frontend en el repo destino."
    ),
    makeAgent({
      index: i++,
      titulo: "Frontend — Migración por archivo (Foreach)",
      descripcion: "Porta solo la tarea actual (archivo legado → destino); funcionalidad + diseño.",
      skillId: "frontend",
      techStack: "angular",
      prompt: `Migración **incremental**: el bloque «Foreach: tarea X de Y» describe **solo este paso**. No intentes migrar todo el producto en una respuesta.

**Lee la línea de tarea actual**: path(s) en el **repo legado**, tipo \`shell\` o \`feature\`, y ruta destino si viene indicada.

**Si es shell / layout:** implementa o completa **marco** (top bar, sidebar, menú, outlet, tema, dashboard home) en el **repo destino** hasta que sea comparable al legado para ese archivo; rutas de negocio pueden ser placeholder dentro del layout.

**Si es feature:** portar **solo** las vistas/lógica/servicios equivalentes de esa pieza en destino, **dentro del shell ya existente**; paridad funcional + visual con la pantalla legado; APIs con \`environment\`/adapter/mock si falta backend.

**Commits** en destino con paths claros; actualiza **[x]** en \`tasks.md\` solo para lo tocado en esta tarea.

${PER_TASK_SUFFIX}

${SDD_TARGET_REPO_PROMPT_SNIPPET}`,
    }),
    makeAgent({
      index: i++,
      titulo: "QA — Verificación migración",
      descripcion: "Funcional, visual/regresión y checklist de cutover.",
      skillId: "qa",
      techStack: "react",
      prompt: `QA para **migración solo frontend** (tras **Foreach** = N pasadas de migración por archivo):
- Revisa **cobertura** de la cola del analista: que haya quedado al menos un **Layout/shell** acorde al legado **antes** de exigir paridad en módulos de negocio.
- **Funcional** contra \`migration-catalog.md\` y spec: casos **# fila**; comparación **legado vs destino** misma regla.
- **Shell / menú**: el destino no puede ser solo una pantalla aislada sin el **mismo tipo de marco** que la app React (barra, menú lateral) salvo excepción en \`design.md\`.
- **Diseño**: checklist por pantalla — jerarquía, botones, tablas/listas, formularios, modales; **coherencia visual** con \`design.md\` / capturas.
- **Responsive**: vista estrecha vs ancha si aplica al producto.
- **Errores HTTP**: UX acordada en \`design.md\`; fallar QA si solo fallo técnico sin recuperación.

**Pull request (no confundir con «mergeado a main»)**  
- Tu trabajo puede quedar en un **PR abierto** desde la rama del agente (p. ej. \`cursor/wf-…\`). Si el PR en GitHub figura **Closed** sin merge, eso **no borra** los commits: siguen en esa rama en el remoto.  
- En \`openspec/changes/<id>/design.md\` o al final de \`tasks.md\`, añade un bloque breve **«Estado integración»**: enlace al PR, rama origen, y si quedó cerrado sin fusionar — **qué hacer después** (reabrir PR, nuevo PR desde la misma rama, o cherry-pick a otra rama). Así el equipo no pierde el trabajo de QA aunque alguien cancele el PR.

${SDD_TARGET_REPO_PROMPT_SNIPPET}`,
    }),
  ];

  return materializeDesignDraft({
    steps,
    options: {
      baseRef: "main",
      createMainIfMissing: false,
      autoCreatePr: true,
      branchName: null,
      gitProvider: "github",
      gitRepoLayout: "single",
      gitRepositoryUrl: "",
      gitAccessToken: "",
      gitRepositoryUrlFrontend: "",
      gitAccessTokenFrontend: "",
      gitRepositoryUrlBackend: "",
      gitAccessTokenBackend: "",
      projectExecutionProfile: "",
      gitMigrationSourceUrl: "",
      gitMigrationTargetUrl: "",
      gitMigrationSourceToken: "",
      gitMigrationTargetToken: "",
      executionArchitectureStyle: "",
      executionTechStack: "",
      executionProfileNotes: MIGRATION_EXEC_NOTES,
    },
    workflowEdges: undefined,
  });
}
