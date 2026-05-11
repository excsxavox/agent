/** Estados que el backend puede devolver (inglés en JSON; la UI los traduce). */
export type AgentApiStatus =
  | "idle"
  | "creating"
  | "running"
  | "completed"
  | "failed";

/** Fase global de una ejecución de workflow en la UI. */
export type WorkflowUiPhase = "idle" | "ejecutando" | "finalizado" | "error";

/** Estado de un paso dentro del timeline. */
export type StepUiStatus = "pendiente" | "en_curso" | "hecho" | "error";

/** Proveedor Git (valor enviado en JSON a tu API). */
export type GitProviderValue = "github" | "gitlab" | "bitbucket" | "azure_devops" | "other";

/** Imagen raster en base64 (sin prefijo `data:`) para `prompt.images` de la API de Cursor (máx. 5 por petición). */
export type RunAgentPromptImage = {
  data: string;
  dimension: { width: number; height: number };
};

export type RunAgentRequest = {
  prompt: string;
  baseRef: string;
  /** Solo GitHub: crear `main` desde la rama por defecto si no existe; usar `main` como ref. */
  createMainIfMissing: boolean;
  autoCreatePr: boolean;
  branchName: string | null;
  /** Rol del agente para este paso (tu API puede mapearlo a instrucciones de sistema). */
  role: string | null;
  /** Origen del repositorio (HTTPS o SSH). */
  repositoryUrl: string | null;
  /** Proveedor; tu backend puede mapearlo a la API correcta. */
  gitProvider: GitProviderValue | null;
  /**
   * Token o PAT solo en tránsito hacia tu API (HTTPS).
   * Vacío en la UI → null; lo ideal es que el servidor use variables de entorno y este campo quede vacío.
   */
  gitAccessToken: string | null;
  /** Opcional: hasta 5 imágenes (PNG, JPEG, GIF, WebP) que Cursor envía al modelo junto al texto. */
  promptImages?: RunAgentPromptImage[];
};

/** Adjuntos del panel «Requerimiento» en ejecución (texto de documentos + imágenes para la API). */
export type WorkflowRequirementExtras = {
  documentAppendix?: string;
  promptImages?: RunAgentPromptImage[];
};

export type AgentJobResponse = {
  id: string;
  status: AgentApiStatus;
  cursorUrl: string | null;
  prUrl: string | null;
  /** Resumen que devuelve Cursor en el estado del agente (`summary`). */
  summary?: string | null;
  errorMessage?: string | null;
};

/** IDs de handles en `AgentStepNode` (deben coincidir con el Edge en React Flow). */
export const WORKFLOW_SOURCE_HANDLE = "out";
export const WORKFLOW_TARGET_HANDLE = "in";

/** Arista entre pasos en el canvas (source → target). */
export type WorkflowEdge = {
  id: string;
  source: string;
  target: string;
  /** Obligatorio en RF si el Handle tiene `id`; por defecto out → in. */
  sourceHandle?: string;
  targetHandle?: string;
};

/** Roles predefinidos (inyectan bloques de contexto al ejecutar). */
export type BuiltinWorkflowSkillId =
  | "consultant"
  | "analyst"
  | "admin"
  | "architect"
  | "openspec"
  | "data"
  | "frontend"
  | "backend"
  | "qa";

/**
 * Rol del nodo: integrados (`consultant`, `analyst`, `admin`, `architect`, …) o personalizado (`custom:slug`).
 * Los `custom:*` se guardan en localStorage y aparecen en el desplegable.
 */
export type WorkflowStepSkillId = "" | BuiltinWorkflowSkillId | `custom:${string}`;

/** Iconos solo visuales (no son skills de workflow). */
export type AgentExtraIconId = "devops" | "mobile" | "security";

/** Icono de nodo en biblioteca / lienzo (skill o extra). */
export type AgentNodeIconId = WorkflowStepSkillId | AgentExtraIconId;

/** Estilo de arquitectura (nodo con skill arquitecto). */
export type WorkflowArchitectureStyle =
  | ""
  | "hexagonal"
  | "cqrs"
  | "clean"
  | "layered"
  | "mvc"
  | "event-driven"
  | "custom";

/** Stack elegido en el selector del paso (texto descriptivo va al prompt vía `workflowStepContext`). */
export type WorkflowTechStackId =
  | ""
  | "node-ts"
  | "node-js"
  | "python"
  | "dotnet"
  | "java-spring"
  | "go"
  | "rust"
  | "php-laravel"
  | "ruby-rails"
  | "react"
  | "next"
  | "vue"
  | "angular"
  | "postgres"
  | "mongodb"
  | "mysql"
  | "other";

/** Paso ejecutable por API vs nodo de herramienta (solo contexto en el flujo). */
export type WorkflowNodeKind = "agent" | "tool";

/** Variante de nodo herramienta en el lienzo. */
export type WorkflowToolType = "taskBoard" | "link" | "foreach" | "summary" | "openspecPrep";

/** Definición editable de un paso antes de ejecutar. */
export type WorkflowStepDraft = {
  id: string;
  /** `agent` por defecto si falta (flujos guardados antiguos). */
  nodeKind?: WorkflowNodeKind;
  /** Solo si `nodeKind === "tool"`. */
  toolType?: WorkflowToolType | "";
  /** Lista de tareas (texto o markdown) para `taskBoard`. */
  toolTasksText?: string;
  toolLinkUrl?: string;
  toolLinkLabel?: string;
  titulo: string;
  /** Texto breve bajo el título en el nodo del lienzo (configurable en Agentes o en Diseño). */
  descripcion: string;
  prompt: string;
  /**
   * Reglas de conducta y límites editables por el usuario; se inyectan en el prompt final antes de la instrucción.
   * Valores por defecto por rol en `agentRoleDefaults`.
   */
  rulesText: string;
  /** Arquitecto / Frontend / Backend / QA / Admin (opcional). Frontend añade además Vercel React best practices. */
  skillId: WorkflowStepSkillId;
  /**
   * Icono y estilo visual del nodo en biblioteca y lienzo.
   * Vacío: mismo icono que `skillId` (comportamiento por defecto).
   */
  nodeIconId: AgentNodeIconId;
  /** Nombre de rol opcional para enviar al backend (si está vacío, se usa el rol por tipo). */
  roleName: string;
  /** Para arquitecto: hexagonal, CQRS, etc. */
  architectureStyle: WorkflowArchitectureStyle;
  /** Stack / tecnologías (selector). */
  techStack: WorkflowTechStackId;
  /** Posición en el canvas React Flow */
  position: { x: number; y: number };
};

/** Estado en vivo de un paso durante / después del workflow. */
export type WorkflowStepState = {
  draftId: string;
  titulo: string;
  prompt: string;
  /** Reglas enviadas en la última ejecución (copia del paso). */
  rulesText: string;
  skillId: WorkflowStepSkillId;
  nodeKind?: WorkflowNodeKind;
  toolType?: WorkflowToolType | "";
  toolTasksText?: string;
  toolLinkUrl?: string;
  toolLinkLabel?: string;
  /** Tras ejecutar un nodo herramienta: texto realmente inyectado (p. ej. bloc de tareas desde el agente anterior). */
  toolResolvedPreview?: string;
  stepStatus: StepUiStatus;
  job: AgentJobResponse | null;
};

/** Un solo `gitRepositoryUrl` para todo el flujo, o repos distintos para nodos Front / Back. */
export type GitRepoLayoutMode = "single" | "split";

/** Tipo de proyecto / encargo en la pantalla Ejecución (antes de lanzar agentes). */
export type ProjectExecutionProfile = "" | "greenfield" | "brownfield" | "migration";

export type WorkflowSharedOptions = {
  baseRef: string;
  createMainIfMissing: boolean;
  autoCreatePr: boolean;
  branchName: string | null;
  gitProvider: GitProviderValue | "";
  gitRepoLayout: GitRepoLayoutMode;
  /**
   * Modo `single`: único remoto. Modo `split`: URL/PAT opcional de legado (p. ej. tras cambiar de modo); la UI solo
   * edita front/back. La resolución Git sigue usando estos campos como fallback junto a `gitRepositoryUrl*Backend`.
   */
  gitRepositoryUrl: string;
  /** Solo en memoria de la pestaña; no se persiste en historial ni localStorage. */
  gitAccessToken: string;
  /** Modo `split`: remoto del nodo Frontend (`gitRepositoryUrl` / PAT back como respaldo si faltan). */
  gitRepositoryUrlFrontend: string;
  gitAccessTokenFrontend: string;
  /** Modo `split`: remoto del nodo Backend y del resto de agentes/herramientas salvo Front. */
  gitRepositoryUrlBackend: string;
  gitAccessTokenBackend: string;
  /**
   * Perfil al ejecutar: vacío = agnóstico; `greenfield` = desde cero; `brownfield` = repo existente;
   * `migration` = migración entre dos remotos (usa `gitMigration*` + destino como clone de trabajo).
   */
  projectExecutionProfile: ProjectExecutionProfile;
  /** Repositorio origen (legado) cuando el perfil es migración. */
  gitMigrationSourceUrl: string;
  /** Repositorio destino / nueva versión donde Cursor clonará y commiteará por defecto. */
  gitMigrationTargetUrl: string;
  gitMigrationSourceToken: string;
  gitMigrationTargetToken: string;
  /**
   * Valor por defecto de arquitectura en los prompts de restricción cuando el nodo Arquitecto deja el selector vacío.
   */
  executionArchitectureStyle: WorkflowArchitectureStyle;
  /**
   * Valor por defecto de stack cuando los nodos Front/Back/QA/Datos dejan el selector vacío.
   */
  executionTechStack: WorkflowTechStackId;
  /** Notas libres inyectadas en el bloque de restricciones de cada agente (p. ej. monorepo, convenciones). */
  executionProfileNotes: string;
};

/** Job de Cursor registrado durante una ejecución de flujo (auditoría en localStorage). */
export type HistoryStepJob = {
  draftId: string;
  titulo: string;
  jobId: string;
  ok: boolean;
};

export type HistoryEntry = {
  id: string;
  at: string;
  promptSummary: string;
  finalStatus: AgentApiStatus | "unknown";
  kind?: "single" | "workflow";
  stepsTotal?: number;
  /** Identificador estable de la corrida (UUID). */
  executionId?: string;
  /** Rama Git enviada a todos los agentes de esta ejecución (misma rama → commits acumulados). */
  workflowBranch?: string;
  baseRef?: string;
  autoCreatePr?: boolean;
  /** Orden cronológico de llamadas POST /run (cada una es un Cloud Agent distinto en Cursor). */
  stepJobs?: HistoryStepJob[];
};

/** Contexto de la última ejecución iniciada (UI Ejecutar). */
export type WorkflowRunContext = {
  executionId: string;
  workflowBranch: string;
  historyListId: string;
};
