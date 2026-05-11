/**
 * Prompt y rol para el nodo herramienta «Bloc de tareas»: invoca la misma API que los agentes
 * pero solo para producir una lista normalizada (sin ser un nodo de catálogo).
 */
import { SDD_TOOL_HINT } from "@/workflow/targetRepoSdd";

export const TASK_BOARD_NORMALIZER_ROLE =
  "Normalizador de tareas del flujo (herramienta entre agentes; no implementar código)";

export function buildTaskBoardNormalizerPrompt(args: {
  priorAgentOutput: string;
  globalRequirementPlain: string;
  nodeTitle: string;
}): string {
  const prior = args.priorAgentOutput.trim();
  const gr = args.globalRequirementPlain.trim();
  const title = args.nodeTitle.trim() || "Bloc de tareas";

  const lines: string[] = [];

  if (gr) {
    lines.push("## Requerimiento global del proyecto");
    lines.push("");
    lines.push(gr);
    lines.push("");
  }

  lines.push("## Salida del agente anterior (fuente para la lista)");
  lines.push("");
  lines.push(prior);
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("## Tu tarea (herramienta del workflow)");
  lines.push("");
  lines.push(
    "Eres un paso de **herramienta** entre agentes: **no** implementas código, **no** propones cambios en el repositorio y **no** repites el rol de arquitecto ni de desarrollador."
  );
  lines.push("");
  lines.push(
    "A partir del bloque «Salida del agente anterior», genera **únicamente** una lista de tareas técnicas **concretas y ejecutables**, en orden lógico de implementación."
  );
  lines.push("");
  lines.push("**Formato de salida**");
  lines.push("- Markdown en español.");
  const migrationFileQueue = /archivo|cola de archivo|migraci/i.test(title);
  if (migrationFileQueue) {
    lines.push(
      "- **Cola de migración por ficheros:** prioriza la sección «Lista para Foreach» (o equivalente) del agente anterior. **Conserva las rutas de archivo de forma literal** en cada ítem numerado (p. ej. `1. src/app/shell/Sidebar.tsx — shell — …`). No sustituyas por frases genéricas tipo «migrar sidebar» sin path."
    );
    lines.push("- Mantén el **orden** (shell/layout antes que features). Un ítem = un paso del Foreach.");
    lines.push("- No mezcles backend en esta plantilla de solo front salvo que el texto fuente lo pida explícitamente.");
  } else {
    lines.push("- Lista numerada principal (1., 2., …); puedes usar subtítulos `## Backend`, `## Frontend`, `## Infra / datos`, etc. si encaja con el contenido.");
    lines.push("- Cada ítem debe ser una acción clara (qué hacer), no un párrafo genérico.");
    lines.push("- Sintetiza: no copies texto largo del arquitecto; extrae y ordena.");
  }
  lines.push("- Si falta información, incluye al final un ítem: «Pendiente de aclarar: …».");
  lines.push("");
  lines.push("**OpenSpec / SDD (repositorio objetivo)**");
  lines.push(`- ${SDD_TOOL_HINT}`);
  lines.push(
    "- Cierra con un párrafo breve «Checklist OpenSpec» que indique cómo esta lista numerada se mapearía a `openspec/changes/<id>/tasks.md` y qué dominios de `openspec/specs/` tocan (solo en tu respuesta Markdown; no escribas ficheros en el repo desde este paso)."
  );
  lines.push("");
  lines.push(`Nombre del bloc en el flujo: «${title}».`);
  lines.push("");
  lines.push("Responde solo con la lista y subtítulos necesarios, sin preámbulos ni despedidas.");

  return lines.join("\n");
}
