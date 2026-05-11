/**
 * Nodo herramienta «OpenSpec — Estado y arranque»: invoca la API como un paso Cursor
 * para auditar / inicializar `openspec/` y dejar un informe visible antes del resto del flujo.
 */
import type { WorkflowStepDraft } from "@/types";
import { newWorkflowStepId } from "@/workflow/initialSteps";
import { OPENSPEC_CONCEPTS_DOC_URL, SDD_TOOL_HINT } from "@/workflow/targetRepoSdd";

const OPENSPEC_PREP_TITULO = "OpenSpec — Estado y arranque";
const OPENSPEC_PREP_DESCRIPCION =
  "Antes del resto: audita o crea openspec/ y deja un informe de estado en el repo para los agentes siguientes.";

/** Paso herramienta reutilizable (demo, migración de flujos base). */
export function createOpenspecPrepToolStep(position: { x: number; y: number }): WorkflowStepDraft {
  return {
    id: newWorkflowStepId(),
    nodeKind: "tool",
    toolType: "openspecPrep",
    toolTasksText: "",
    toolLinkUrl: "",
    toolLinkLabel: "",
    titulo: OPENSPEC_PREP_TITULO,
    descripcion: OPENSPEC_PREP_DESCRIPCION,
    prompt: "",
    rulesText: "",
    skillId: "",
    nodeIconId: "",
    roleName: "",
    architectureStyle: "",
    techStack: "",
    position,
  };
}

export const OPENSPEC_PREP_TOOL_ROLE =
  "OpenSpec — auditoría y arranque en el repo (herramienta; prioriza commits coherentes con OpenSpec)";

export type OpenspecPrepGitPass = {
  /** p. ej. Backend / Frontend / Repositorio del flujo */
  label: string;
  repositoryUrl: string;
  passIndex: number;
  passTotal: number;
};

/** Cuando el perfil de ejecución es migración: el spec en destino debe anclarse al comportamiento del repo origen. */
export type OpenspecPrepMigrationBaseline = {
  /** URL o identificador del repo legado (referencia); puede estar vacío si no se configuró aún */
  sourceRepoUrl: string;
  /** Repo destino (este clone suele coincidir) */
  targetRepoUrl: string;
};

export function buildOpenspecPrepToolPrompt(args: {
  priorContext: string;
  globalRequirementPlain: string;
  nodeTitle: string;
  /** Si el flujo usa dos repos, cada invocación lleva su clone; no mezcles rutas entre pasadas. */
  gitPass?: OpenspecPrepGitPass;
  /** Si viene informado: los artefactos `openspec/` deben explicitar equivalencia con el proyecto anterior */
  migrationFromLegacy?: OpenspecPrepMigrationBaseline | null;
}): string {
  const prior = args.priorContext.trim();
  const gr = args.globalRequirementPlain.trim();
  const title = args.nodeTitle.trim() || "OpenSpec — Estado y arranque";
  const gp = args.gitPass;

  const lines: string[] = [];

  if (gr) {
    lines.push("## Requerimiento global del proyecto");
    lines.push("");
    lines.push(gr);
    lines.push("");
  }

  lines.push("## Contexto ya acumulado en el flujo (puede estar vacío si eres el primer paso)");
  lines.push("");
  lines.push(prior || "_(Sin salida de agentes anteriores; parte solo del requerimiento global y del repositorio.)_");
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push(`## Tu tarea (herramienta «${title}»)`);
  lines.push("");
  lines.push(
    "Eres el **primer paso operativo** de preparación OpenSpec cuando el flujo te coloca al inicio, o un **refuerzo** si ya hay contexto. Puedes **hacer commits** en el repositorio clonado para dejar `openspec/` usable."
  );
  lines.push("");
  if (gp) {
    const urlLine = gp.repositoryUrl.trim() ? `\`${gp.repositoryUrl.trim()}\`` : "_(sin URL en esta configuración)_";
    lines.push("### Alcance de ESTE trabajo (clone Git)");
    lines.push("");
    if (gp.passTotal > 1) {
      lines.push(
        `El flujo dispara **${gp.passTotal}** trabajos Cursor para OpenSpec; **esta es la pasada ${gp.passIndex}/${gp.passTotal}**. Solo debes auditar y escribir en **este** clon.`
      );
      lines.push("");
    }
    lines.push(
      `- **Rol en el flujo:** ${gp.label}.\n- **Remoto de esta pasada:** ${urlLine}\n- No asumas que existen los mismos ficheros en otro repositorio del mismo flujo.`
    );
    lines.push("");
  }
  lines.push("**Referencia obligatoria del modelo:** " + OPENSPEC_CONCEPTS_DOC_URL);
  lines.push("");
  const mig = args.migrationFromLegacy;
  if (mig) {
    const src = mig.sourceRepoUrl.trim();
    const dst = mig.targetRepoUrl.trim();
    lines.push("### Migración desde proyecto anterior (obligatorio en los specs de este repo)");
    lines.push("");
    lines.push(
      "La ejecución está en modo **migración**: trabajas en el **repositorio destino** (nuevo). El comportamiento esperado del producto debe **alinearse con el proyecto legado en origen**, no tratarse como greenfield sin historia."
    );
    lines.push("");
    lines.push("- **Origen (legado, referencia):** " + (src ? `\`${src}\`` : "*(configura URL origen en Ejecución si falta)*"));
    lines.push("- **Destino (aquí):** " + (dst ? `\`${dst}\`` : "*(URL destino en Ejecución)*"));
    lines.push("");
    lines.push(
      "Todo texto nuevo bajo `openspec/` (README, `changes/<id>/proposal.md`, deltas en `changes/<id>/specs/`, y specs canónicos si los tocas) **DEBE** dejar explícito el vínculo con el sistema anterior cuando describa comportamiento:"
    );
    lines.push("- Tabla o lista **equivalencias legado → destino** (rutas UI, nombres de módulos/carpetas, pantallas equivalentes).");
    lines.push(
      "- En requirements/escenarios: partir del **contrato observable del legado** como baseline (paridad o desviaciones documentadas en `design.md` o discrepancias)."
    );
    lines.push("- No inventes capacidades sin indicar si **existían**, **dejan de existir** o **cambian respecto al origen**.");
    lines.push(
      "- El flujo de migración espera **catálogo + olas**: bajo `openspec/changes/<id>/` deben existir (o planificarse en tu informe) **`migration-catalog.md`** (filas por ruta/feature/componente legado) y **`tasks.md`** agrupado por **olas** implementables una a una — sin eso la migración queda incompleta."
    );
    lines.push("");
  }
  lines.push("### Qué debes hacer (en orden)");
  lines.push(
    "0. **Analizar el estado actual del proyecto** en este clone: estructura de carpetas relevante (app, packages, `src/`, etc.), manifiestos o configs que definan el stack, y **cómo encaja** con lo que ya exista bajo `openspec/`."
  );
  lines.push(
    "1. **Inspeccionar** `openspec/` en la raíz: `specs/` (specs vigentes por dominio), `changes/` (propuestas activas o archivadas) y archivos auxiliares (p. ej. `.openspec.yaml`). Resume hallazgos **a partir del contenido real**, no de suposiciones."
  );
  lines.push(
    "2. **Informar** en tu respuesta (Markdown) un apartado `## Estado OpenSpec` con: qué rutas existen, qué falta, specs por dominio (títulos o alcance breve), carpetas bajo `changes/` y estado aproximado."
  );
  lines.push(
    "3. **Crear o completar lo mínimo** si falta estructura para trabajar con OpenSpec: por ejemplo `openspec/specs/README.md` o un dominio inicial `openspec/specs/core/spec.md` con Purpose + al menos un Requirement de alto nivel **solo si** el repo aún no tiene specs; y/o `openspec/changes/<id>/proposal.md` de borrador alineado al requerimiento global (`<id>` en kebab-case). No borres trabajo existente."
  );
  lines.push(
    "4. Si ya hay `openspec/` sano, **no dupliques**; limita a ajustes pequeños (p. ej. enlaces en README) o indica «sin cambios necesarios»."
  );
  lines.push(
    "5. **Pull request (obligatorio en este paso):** Si hiciste commits en `openspec/` o specs, **antes de dar por cerrado este trabajo** debes dejar **abierto o actualizado un PR** hacia la rama base con esos commits (el flujo envía la petición a Cursor para ello). Los agentes **Backend** y **Frontend** posteriores asumen spec ya publicado en remoto para implementar encima; no pospongas el PR «para después»."
  );
  lines.push("");
  lines.push("**Salida**");
  lines.push("- Markdown en **español**.");
  lines.push(
    "- Este informe es **para el repo, el PR y agentes posteriores**; el desarrollo **frontend** debe **implementar** el producto sin usar este Markdown como copy de pantallas para usuarios finales (no rutas `openspec/…` ni tablas de trazabilidad en la UI pública)."
  );
  lines.push(
    "- Secciones sugeridas: `## Estado OpenSpec`, `## Análisis del proyecto (breve)`, `## Acciones realizadas` (lista), `## Próximos pasos sugeridos` para el consultor / analista siguientes."
  );
  lines.push(`- Incluye una línea con: ${SDD_TOOL_HINT}`);
  lines.push("- Sin saludos ni despedidas; máximo ~80 líneas de texto útil si hubo dos repos en el flujo, ~60 si uno.");

  return lines.join("\n");
}
