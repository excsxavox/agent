/**
 * Prompt y rol para el nodo herramienta «Resumen»: invoca la API como paso Cursor
 * que condensa el contexto para que el usuario y los agentes siguientes vean un resumen claro.
 */
import { SDD_TOOL_HINT } from "@/workflow/targetRepoSdd";

export const SUMMARY_TOOL_ROLE =
  "Generador de resumen ejecutivo del flujo (herramienta entre agentes; no implementar código)";

export function buildSummaryToolPrompt(args: {
  priorContext: string;
  globalRequirementPlain: string;
  nodeTitle: string;
}): string {
  const prior = args.priorContext.trim();
  const gr = args.globalRequirementPlain.trim();
  const title = args.nodeTitle.trim() || "Resumen";

  const lines: string[] = [];

  if (gr) {
    lines.push("## Requerimiento global del proyecto");
    lines.push("");
    lines.push(gr);
    lines.push("");
  }

  lines.push("## Contexto acumulado del flujo (agentes y herramientas anteriores)");
  lines.push("");
  lines.push(prior);
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("## Tu tarea (herramienta «Resumen»)");
  lines.push("");
  lines.push(
    "Eres un paso de **herramienta** entre agentes: **no** implementas código ni propones cambios en el repositorio."
  );
  lines.push("");
  lines.push(
    "Produce **solo** un **resumen ejecutivo en español** (Markdown) que permita a una persona y a los agentes siguientes entender qué se ha decidido y qué queda por hacer."
  );
  lines.push("");
  lines.push("**Incluye** (con viñetas o párrafos breves):");
  lines.push("- Qué se ha hecho o definido hasta ahora (hechos clave).");
  lines.push("- Decisiones de arquitectura o alcance relevantes, si aparecen en el contexto.");
  lines.push("- Riesgos, dependencias o puntos abiertos.");
  lines.push("- Si aplica, próximos pasos sugeridos en orden lógico (sin repetir el texto completo del contexto).");
  lines.push(`- ${SDD_TOOL_HINT}`);
  lines.push("");
  lines.push("**Formato**: título `## Resumen`, secciones cortas; máximo ~40 líneas; sin saludos ni cierres de carta.");
  lines.push("");
  lines.push(`Nombre del nodo en el flujo: «${title}».`);
  lines.push("");
  lines.push("Responde únicamente con el resumen en Markdown.");

  return lines.join("\n");
}
