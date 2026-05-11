/**
 * Directivas SDD / **OpenSpec** para el **repositorio objetivo** en el que trabajan los Cloud Agents
 * (proyecto del cliente), no para el monorepo del orquestador.
 *
 * Modelo y vocabulario alineados con la guía oficial de Fission-AI:
 * https://github.com/Fission-AI/OpenSpec/blob/main/docs/concepts.md
 */
import type { BuiltinWorkflowSkillId, WorkflowStepSkillId } from "@/types";
import { isCustomWorkflowSkillId } from "@/workflow/stepSkills";

/** Guía de referencia (filosofía, specs, changes, artefactos, delta specs). */
export const OPENSPEC_CONCEPTS_DOC_URL =
  "https://github.com/Fission-AI/OpenSpec/blob/main/docs/concepts.md";

const SDD_CORE = `### Repositorio objetivo — OpenSpec (SDD)
Todo lo que crees o modifiques aplica en **el repositorio que Cursor clona para esta tarea** (el producto). Sigue el modelo **OpenSpec** descrito en **${OPENSPEC_CONCEPTS_DOC_URL}** (no inventes otra convención de carpetas salvo que el propio repo ya use otra y debas adaptarte).

**Filosofía (resumen)** — *fluid not rigid*, *iterative not waterfall*, *easy not complex*, *brownfield-first*: trabajo por deltas y mejora continua sobre código existente, sin gates de fase rígidos.

**Dos áreas en \`openspec/\`**
- **\`openspec/specs/<dominio>/spec.md\`** — fuente de verdad del comportamiento **actual** del sistema (por dominio lógico: auth, ui, api…).
- **\`openspec/changes/<id>/\`** — modificación **propuesta** (carpeta autocontenida) hasta integrarse en los specs canónicos. \`<id>\` en kebab-case (p. ej. \`add-dark-mode\`).

**Qué es un spec (OpenSpec)** — contrato de **comportamiento observable**, no plan de implementación: \`## Purpose\`, \`### Requirement:\`, \`#### Scenario:\`, palabras RFC 2119 (SHALL / MUST / SHOULD / MAY). Evita nombres de clases internas o elección de librerías dentro del spec canónico; el detalle técnico vive en \`design.md\` y el checklist en \`tasks.md\`.

**Estructura típica de un cambio**
\`\`\`text
openspec/changes/<id>/
  proposal.md       # intención, alcance, enfoque (por qué / qué)
  design.md         # cómo: decisiones técnicas y arquitectura
  tasks.md          # checklist con casillas (pasos de implementación)
  .openspec.yaml    # metadata del cambio (opcional)
  specs/<dominio>/spec.md   # delta respecto a openspec/specs/<dominio>/spec.md
\`\`\`

**Flujo de artefactos** (OpenSpec): proposal → delta en \`specs/\` → design → tasks → implementar. Los deltas pueden usar secciones como **ADDED / MODIFIED / REMOVED** cuando describan cambios sobre el spec base.

**Orden de trabajo**
1. **Leer** \`openspec/specs/**\` relevantes antes de proponer o implementar.
2. Si el alcance **no está** en spec, crea o amplía \`openspec/changes/<id>/\` (proposal, delta bajo \`changes/.../specs/\`, design, tasks) antes de código fuera de alcance.
3. La **implementación** sigue \`tasks.md\` y los deltas; si cambia comportamiento observable, actualiza el delta en el **mismo lote** de commits cuando sea razonable.
4. Al archivar o completar el cambio, el delta debe poder **fusionarse** en \`openspec/specs/\` (a menudo paso manual explícito); mantén delta y código **coherentes**.`;

const BY_SKILL: Record<BuiltinWorkflowSkillId, string> = {
  consultant: `• Vuelca alcance, criterios de aceptación y riesgos en \`openspec/changes/<id>/proposal.md\` (Intent / Scope / Approach al estilo OpenSpec).
• Indica qué dominios bajo \`openspec/specs/<dominio>/\` conviene leer antes de implementar (si aplica).`,

  analyst: `• Comprueba si existe \`openspec/\`; si falta y hay desarrollo activo, recomienda la estructura mínima y un dominio inicial (p. ej. \`specs/core/spec.md\`) con lo observable en el repo.
• Contrasta **código vs specs** y señala desvíos o lagunas respecto a la fuente de verdad en \`openspec/specs/\`.`,

  admin: `• Cambios sensibles: exige que \`proposal.md\` y los artefactos reflejen responsables, ventanas, cumplimiento y plan de rollback si aplica.`,

  architect: `• Rellena \`openspec/changes/<id>/design.md\` (decisiones técnicas, diagramas) y el **delta** en \`openspec/changes/<id>/specs/<dominio>/spec.md\` — no sustituyas el spec canónico entero en el delta.
• Quien implemente backend o frontend debe poder hacerlo leyendo proposal + delta + design + \`tasks.md\` (no asumas un orden fijo de nodos en el workflow).`,

  openspec: `• **Antes de escribir:** verifica si existe \`openspec/\`; si no hay estructura mínima, créala (specs canónicos + cambio activo según el encargo).
• **Estructura SDD:** este rol **decide** cómo organizar dominios bajo \`openspec/specs/\` y los deltas para que sea lo **más limpio y útil para este proyecto** (no un esquema genérico denso): pocos dominios, nombres estables, alineados con el repo; explica desvíos en \`proposal.md\` o README bajo \`openspec/specs/\`.
• Mantén coherentes \`openspec/specs/\` y los **deltas** en \`openspec/changes/<id>/specs/\`: escenarios verificables; sin fugas de implementación en el spec canónico salvo comportamiento observable.
• \`proposal.md\` = alcance e intención; **\`tasks.md\`** = orden de trabajo en el repo con **[x]** para lo ya hecho; implementadores (incl. nodos Backend/Frontend si existen) deben poder seguir esa lista.
• Si el Markdown contradice el requerimiento o a sí mismo, **corrige** el fichero en el repo y deja breve nota del arreglo.
• Indica dominios (\`specs/<dominio>/\`) que deben leerse antes de codificar APIs o UI.
• **Comando Cursor \`/opsx:sync\` en el repo objetivo:** cuando el alcance implique reverse spec / sincronizar documentación desde el código, **crea o actualiza** \`.cursor/commands/opsx-sync.md\` con el procedimiento completo (Purpose, pasos 1–11, guardrails): **un** \`openspec/specs/lineamientos/spec.md\`; specs **as-built** por **dominio de negocio** bajo \`openspec/specs/<dominio>/...\`; **merge/gap-fill** obligatorio de las **cinco** reglas canónicas \`.cursor/rules/\`: \`estandar.mdc\`, \`reglas-arquitectura.mdc\`, \`testing.mdc\`, \`use-custom-ui-components.mdc\`, \`use-global-color-palette.mdc\`; \`openspec/sync/discrepancies/\` cuando código y reglas diverjan. Así el usuario puede ejecutar **\`/opsx:sync\`** en Cursor en cualquier clone **sin depender** del orquestador ni de URLs externas para el texto del comando.`,

  data: `• Añade o actualiza en el **delta** del dominio que corresponda (\`data\`, \`persistence\`, \`core\`, etc.) el modelo de datos: entidades, relaciones, decisiones relacional vs no relacional, alineado con OpenSpec (requisitos y escenarios verificables).
• En \`design.md\`, enlaza diagramas o listas de entidades para que backend alinee migraciones y API.`,

  backend: `• Antes de codificar: lee \`tasks.md\` del cambio activo y los specs / deltas que apliquen a API, datos o errores.
• Si cambia comportamiento observable, actualiza el **delta** bajo \`openspec/changes/<id>/specs/\` en el mismo conjunto de commits cuando sea razonable.`,

  frontend: `• Antes de codificar: lee \`tasks.md\` y los specs / deltas de UI, rutas y contratos con API.
• Cambios de flujo de usuario o integración: refleja el delta en el dominio correspondiente del cambio activo.`,

  qa: `• Enlaza casos de prueba con \`### Requirement:\` / \`#### Scenario:\` en \`openspec/specs/\` o en el delta del cambio activo.
• Si algo no es verificable desde el spec, dilo como **laguna de especificación** (OpenSpec prioriza escenarios comprobables).`,
};

/**
 * Añade al final de las reglas por defecto del skill el bloque OpenSpec / SDD para el repo objetivo.
 */
export function appendTargetRepoSddRules(skillId: WorkflowStepSkillId, baseRules: string): string {
  const base = baseRules.trimEnd();
  if (skillId === "") {
    return `${base}\n\n${SDD_CORE}\n• Si tocas el repo del producto, sigue el bloque anterior al implementar o documentar comportamiento.`;
  }
  if (isCustomWorkflowSkillId(skillId)) {
    return `${base}\n\n${SDD_CORE}\n• Con roles personalizados, aplica el mismo enfoque OpenSpec cuando el encargo afecte código o especificación del producto (ver ${OPENSPEC_CONCEPTS_DOC_URL}).`;
  }
  const extra = BY_SKILL[skillId as BuiltinWorkflowSkillId];
  return `${base}\n\n${SDD_CORE}\n${extra}`;
}

/** Párrafo corto para inyectar en prompts demo o requerimientos plantilla. */
export const SDD_TARGET_REPO_PROMPT_SNIPPET = `**OpenSpec (repo objetivo, SDD):** Mantén \`openspec/specs/\` como comportamiento canónico y \`openspec/changes/<id>/\` para cambios (proposal, design, tasks, delta bajo \`changes/.../specs/\`, opcionalmente \`.openspec.yaml\`). Referencia: ${OPENSPEC_CONCEPTS_DOC_URL} — no implementes fuera de alcance sin actualizar esos artefactos.`;

/** Línea para herramientas que generan texto (bloc / resumen). */
export const SDD_TOOL_HINT = `Alinea la salida con OpenSpec del repo: \`openspec/specs/\` y \`openspec/changes/<id>/\` (proposal, tasks, deltas). Guía: ${OPENSPEC_CONCEPTS_DOC_URL}`;
