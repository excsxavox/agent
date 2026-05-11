import type {
  WorkflowArchitectureStyle,
  WorkflowSharedOptions,
  WorkflowStepDraft,
  WorkflowStepSkillId,
  WorkflowTechStackId,
} from "@/types";
import { isCustomWorkflowSkillId, workflowSkillLabel } from "@/workflow/stepSkills";

export const ARCHITECTURE_STYLE_OPTIONS: { id: WorkflowArchitectureStyle; label: string }[] = [
  { id: "", label: "— Sin estilo fijo —" },
  { id: "hexagonal", label: "Hexagonal (puertos y adaptadores)" },
  { id: "cqrs", label: "CQRS" },
  { id: "clean", label: "Clean architecture" },
  { id: "layered", label: "Capas (N-tier)" },
  { id: "mvc", label: "MVC" },
  { id: "event-driven", label: "Event-driven" },
  { id: "custom", label: "Otro (detalla en el prompt)" },
];

export const TECH_STACK_OPTIONS: { id: WorkflowTechStackId; label: string }[] = [
  { id: "", label: "— Sin stack fijo —" },
  { id: "node-ts", label: "Node.js + TypeScript" },
  { id: "node-js", label: "Node.js (JavaScript)" },
  { id: "python", label: "Python 3" },
  { id: "dotnet", label: ".NET / C#" },
  { id: "java-spring", label: "Java + Spring Boot" },
  { id: "go", label: "Go" },
  { id: "rust", label: "Rust" },
  { id: "php-laravel", label: "PHP + Laravel" },
  { id: "ruby-rails", label: "Ruby on Rails" },
  { id: "react", label: "React (SPA / Vite)" },
  { id: "next", label: "Next.js" },
  { id: "vue", label: "Vue.js" },
  { id: "angular", label: "Angular" },
  { id: "postgres", label: "PostgreSQL" },
  { id: "mongodb", label: "MongoDB" },
  { id: "mysql", label: "MySQL / MariaDB" },
  { id: "other", label: "Otro (detalla stack en el prompt)" },
];

export function normalizeArchitectureStyle(v: unknown): WorkflowArchitectureStyle {
  const allowed: WorkflowArchitectureStyle[] = [
    "",
    "hexagonal",
    "cqrs",
    "clean",
    "layered",
    "mvc",
    "event-driven",
    "custom",
  ];
  return allowed.includes(v as WorkflowArchitectureStyle) ? (v as WorkflowArchitectureStyle) : "";
}

export function normalizeTechStackId(v: unknown): WorkflowTechStackId {
  const allowed = TECH_STACK_OPTIONS.map((o) => o.id);
  return allowed.includes(v as WorkflowTechStackId) ? (v as WorkflowTechStackId) : "";
}

function effectiveArchitectureStyle(
  step: WorkflowStepDraft,
  options?: WorkflowSharedOptions | null
): WorkflowArchitectureStyle {
  const fromStep = normalizeArchitectureStyle(step.architectureStyle);
  if (fromStep) return fromStep;
  return normalizeArchitectureStyle(options?.executionArchitectureStyle);
}

function effectiveTechStack(step: WorkflowStepDraft, options?: WorkflowSharedOptions | null): WorkflowTechStackId {
  const fromStep = normalizeTechStackId(step.techStack);
  if (fromStep) return fromStep;
  return normalizeTechStackId(options?.executionTechStack);
}

/** Texto que refuerza arquitectura / stack antes del prompt libre del agente. */
export function buildStepConstraintsBlock(step: WorkflowStepDraft, options?: WorkflowSharedOptions | null): string {
  const parts: string[] = [];
  const skill = step.skillId as WorkflowStepSkillId;

  const profile = options?.projectExecutionProfile ?? "";
  const notes = (options?.executionProfileNotes ?? "").trim();
  const hasExecDefaults =
    Boolean(normalizeArchitectureStyle(options?.executionArchitectureStyle ?? "")) ||
    Boolean(normalizeTechStackId(options?.executionTechStack ?? ""));

  if (profile === "brownfield") {
    parts.push(
      `[Perfil de ejecución: proyecto existente]\n` +
        `Prioriza como fuente de verdad **openspec/** (\`openspec/specs/\`, deltas y \`openspec/changes/<id>/design.md\` cuando existan) y la **estructura real del repo**. ` +
        `La arquitectura y tecnologías ya decididas deben inferirse del spec y del código; los selectores vacíos en los nodos **no sustituyen** ese contexto. ` +
        `Si hay conflicto entre requerimiento global y el spec existente, documéntalo y propón cómo alinearlos sin romper el modelo acordado.`
    );
  } else if (profile === "greenfield") {
    parts.push(
      `[Perfil de ejecución: proyecto nuevo]\n` +
        `Puedes **definir** arquitectura y stack de forma explícita (esta pantalla o los nodos) y dejar constancia en **openspec/changes/<id>/** (\`proposal.md\`, \`design.md\`). ` +
        `Otros nodos del flujo (si los hay) deben poder implementar sin ambigüedad sobre límites y tecnologías a partir de lo que documentes aquí y en OpenSpec.`
    );
  } else if (profile === "migration") {
    const src = (options?.gitMigrationSourceUrl ?? "").trim();
    const dst = (options?.gitMigrationTargetUrl ?? "").trim();
    parts.push(
      `[Perfil de ejecución: migración]\n` +
        `Hay **dos remotos Git**: **origen** (legado) ${src ? `\`${src}\`` : "*(indica URL en Ejecución → Conexión Git)*"} y **destino** (nueva versión / donde trabaja Cursor) ${dst ? `\`${dst}\`` : "*(indica URL)*"}. ` +
        `Los clones y commits de esta corrida aplican al **destino**; usa el origen como **línea base de comportamiento** para specs y código (contraste, paridad, tablas equivalencia salvo que el encargo rompa compatibilidad a propósito). ` +
        `Los artefactos OpenSpec nuevos en destino **deben referenciar el proyecto anterior**: qué rutas/pantallas/módulos legado corresponden a cada requisito o dominio — no escribir specs como si no existiera sistema previo.`
    );
  } else if (hasExecDefaults || notes) {
    parts.push(
      `[Perfil de ejecución]\n` +
        `Sin tipo de proyecto fijo: donde un nodo dejó **vacíos** arquitectura o stack, aplican los **valores por defecto de esta ejecución** si los definiste; ` +
        `si ya hay **openspec/** o código previo, alinea con ellos antes de imponer un stack distinto.`
    );
  }

  if (notes) {
    parts.push(`[Notas del usuario para esta ejecución]\n${notes}`);
  }

  parts.push(
    `[Independencia de nodos]\n` +
      `Cada paso del workflow puede ser **autónomo**: basta el **requerimiento global** y este encargo para cumplir tu rol. Si recibes contexto de pasos anteriores, úsalo como **refuerzo**; **no asumas** que otro agente ya ejecutó ni que debes esperar una salida previa salvo que el texto del flujo lo diga explícitamente.`
  );

  if (isCustomWorkflowSkillId(skill)) {
    parts.push(
      `[Tipo de nodo: ${workflowSkillLabel(skill)}]\n` +
        `Aplica el contexto del prompt base del agente y el requerimiento del flujo. Concreta entregables, supuestos y criterios de calidad.`
    );
    return parts.join("\n\n");
  }

  if (skill === "admin") {
    parts.push(
      `[Alcance administrativo]\n` +
        `Enfócate en gobierno, procesos, riesgos y criterios de decisión. Si propones cambios técnicos, sepáralos de las directrices de política o de operación.`
    );
  }

  if (skill === "qa") {
    parts.push(
      `[Alcance QA / calidad]\n` +
        `Enfócate en pruebas, criterios de aceptación, riesgos de regresión y calidad observable (logs, métricas básicas si aplica). Separa hallazgos bloqueantes de mejoras opcionales.`
    );
  }

  if (skill === "data") {
    parts.push(
      `[Modelo de datos / persistencia]\n` +
        `Define el enfoque de almacenamiento (relacional, documental, clave-valor, grafo, híbrido u otro) y el modelo lógico de entidades antes de que backend implemente migraciones o repositorios. Sé explícito con cardinalidades, índices y consistencia.`
    );
  }

  if (skill === "architect") {
    const style = effectiveArchitectureStyle(step, options);
    if (style) {
      const label =
        style === "custom"
          ? "Otro / personalizado (amplía en el prompt del agente)"
          : ARCHITECTURE_STYLE_OPTIONS.find((o) => o.id === style)?.label ?? style;
      parts.push(
        `[Arquitectura solicitada]\n` +
          `Estilo: ${label}\n\n` +
          `IMPORTANTE: Tu respuesta debe incluir una propuesta **explícita** de estructura de carpetas (árbol de directorios) y el rol de cada capa/módulo; si después hay un nodo de implementación en el flujo, debe poder seguir esa estructura sin reinterpretar.`
      );
    } else {
      parts.push(
        `[Arquitectura]\nDefine una estructura de carpetas concreta (árbol) acorde al dominio y deja clara la responsabilidad de cada carpeta; otros nodos de implementación pueden apoyarse en ese árbol cuando existan en el flujo.`
      );
    }
  }

  const techId = effectiveTechStack(step, options);
  if (techId && (skill === "frontend" || skill === "backend" || skill === "qa" || skill === "data")) {
    const label = TECH_STACK_OPTIONS.find((o) => o.id === techId)?.label ?? techId;
    const line =
      techId === "other"
        ? skill === "qa"
          ? "Stack no listado: alinea pruebas y criterios con lo que el usuario describe en el prompt."
          : skill === "data"
            ? "Motor o familia de datos no listados: detalla en el prompt (p. ej. DynamoDB, Redis, BigQuery)."
            : "Stack no listado: usa exactamente el que el usuario describe en el prompt de este agente."
        : skill === "qa"
          ? `Enfoca validación y pruebas sobre: ${label}`
          : skill === "data"
            ? `Alinea el modelo lógico y convenciones con: ${label} (tipos, índices, transacciones típicas de ese entorno).`
            : `Implementar o diseñar teniendo en cuenta: ${label}`;
    const title =
      skill === "qa" ? "[Stack bajo prueba]" : skill === "data" ? "[Motor / familia de datos]" : "[Stack / tecnologías]";
    parts.push(`${title}\n${line}`);
  }

  return parts.filter(Boolean).join("\n\n");
}
