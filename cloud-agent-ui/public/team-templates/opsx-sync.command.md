---
name: /opsx:sync
id: opsx-sync
category: Workflow
description: >
  Generar y sincronizar specs OpenSpec, las cinco reglas canónicas .cursor/rules/*.mdc (merge/gap-fill)
  e informes de discrepancias desde el código (Reverse Spec Engineering).
---

# /opsx:sync

Analiza el codebase actual y:

1. **Genera/actualiza specs OpenSpec** solo bajo `openspec/specs/` (nunca una carpeta `specs/` suelta en la raíz). Estructura: **un** `openspec/specs/lineamientos/spec.md` + specs **as-built** agrupados por **dominio de negocio**, con anidación opcional, formato *Specification* (Purpose, Requirements, Scenarios — véase paso 9).

2. **(Obligatorio)** Generar o **fusionar (merge)** el conjunto canónico de reglas Cursor bajo `.cursor/rules/` (paso 2c): `estandar.mdc`, `reglas-arquitectura.mdc`, `testing.mdc`, `use-custom-ui-components.mdc`, `use-global-color-palette.mdc`. El contenido **MUST** reflejar el proyecto real (rutas, capas, librería UI, `src/styles.css`, herramientas de test). Si un archivo ya existe: **MUST** actualizar lo faltante **sin** borrar secciones válidas salvo obsoletas demostrables.

3. **Reconciliar** otras reglas o skills con el repo: detectar gaps, registrar violaciones opcionales, enrutar contenido para que los specs **no dupliquen** lo que ya vive en reglas.

4. **Persistir discrepancias** bajo `openspec/sync/discrepancies/` cuando existan reglas de proyecto y haya desalineación código↔documento.

5. **(Obligatorio si el alcance toca UI Angular)** Validar alineación con el design system del repo (tokens `--color-*`, `text-(--color-neutral-…)`, `bg-(--color-primary-bg)`, componentes `hlm-*` según las reglas 2c). Desviaciones intencionadas **MUST** quedar en `openspec/sync/discrepancies/` o en `visual-review.md` del cambio OpenSpec afectado.

**Input:** Alcance opcional (p. ej. `/opsx:sync auth-module`). Si se omite → proyecto completo. Si es ambiguo → **preguntar** al usuario.

## Purpose

Reverse spec engineering + alineación Cursor:

- Lee el proyecto (front, back, infra).
- Produce exactamente **un** `openspec/specs/lineamientos/spec.md` — lineamientos **organizativos del repo** (no taxonomía genérica artificial).
- Produce specs **as-built** que documentan solo comportamiento **ya desplegado**, misma forma que specs normativos (título *Specification*, Purpose, Requirements, escenarios con **GIVEN / WHEN / THEN / AND**). En reverse engineering, **SHALL** describe lo que la implementación **debe exhibit hoy** (contrato del comportamiento actual), no trabajo futuro.

### Agrupación por dominio de negocio (crítico)

Antes de crear carpetas, clasifica cada capacidad por **dominio de negocio** (ej. ficha cliente, facturación, autenticación). Capacidades que comparten mismo producto / journey / bounded context → `openspec/specs/<dominio-negocio>/...`. Ejemplo: home/buscador y detalle ficha → `openspec/specs/ficha-cliente/home-buscador/spec.md` y `.../detalle-ficha/spec.md`. Dominios no relacionados → hermanos bajo `openspec/specs/<otro-dominio>/...` o `openspec/specs/<capability>/spec.md` si no hay padre natural.

Preocupaciones transversales (shell, clientes API globales, estado de plataforma) → `openspec/specs/<plataforma-o-capa>/spec.md` o bajo dominio `plataforma/` si el repo ya lo usa.

**Granularidad:** subcarpetas cuando sub-áreas tienen UI o evolución distintas; un solo `spec.md` bajo el dominio cuando la lógica es fina.

Si existen `.cursor/rules` (incl. las cinco canónicas, 2c): comparar con código, fusionar faltantes, no piso total salvo obsoleto; registrar discrepancias en `openspec/sync/discrepancies/`.

Si **no** existen `.cursor/rules`: generar el conjunto canónico (2c) desde evidencia; el análisis de discrepancias puede ser mínimo en el primer sync.

## Steps

### 1. Determinar alcance

Con scope → limitar análisis. Sin scope → proyecto completo. Si no está claro → preguntar.

**Anunciar** al usuario el alcance elegido.

### 2. Descubrir reglas Cursor

Reglas en `.cursor/rules/`; opcional `.cursor/skills/`, `AGENTS.md`.

`hasProjectRules = true` si hay al menos un fichero de reglas con contenido útil; si no, `false`.

### 2b. Alineación UI obligatoria (si `src/app` o front está en alcance)

Con pantallas o rutas bajo `src/app`: revisar plantillas vs `use-custom-ui-components` y `use-global-color-palette` (prioridad primitivas `hlm-*` y variables semánticas). Excepciones documentadas en discrepancias o `visual-review.md`, no solo comentarios.

### 2c. Conjunto canónico `.cursor/rules` (MUST en cada sync)

Objetivo: existan **cinco** reglas alineadas al código real, accionables (no plantillas vacías).

| Archivo | Rol |
|--------|-----|
| `.cursor/rules/estandar.mdc` | Nomenclatura, clases, signals/templates… Frontmatter: p. ej. `alwaysApply: true` si el repo lo usa. |
| `.cursor/rules/reglas-arquitectura.mdc` | Capas, carpetas bajo `src/app/`, SSOT, presentacional/contenedor. Rutas **reales**. |
| `.cursor/rules/testing.mdc` | Karma/Jest según `angular.json` / `package.json`, cobertura, qué probar. |
| `.cursor/rules/use-custom-ui-components.mdc` | Rutas reales a `hlm-*`, imports, design system. |
| `.cursor/rules/use-global-color-palette.mdc` | Leer `src/styles.css` (o fuente de tokens), `--color-*`, Tailwind/clases. |

Si falta un archivo → crearlo con frontmatter coherente y cuerpo en español (salvo `description` en inglés donde aplique).

Si existe → **merge / gap-fill**: conservar secciones válidas; añadir faltantes; actualizar rutas selectores tablas; eliminar solo lo demostrablemente obsoleto; registrar conflicto código vs regla antigua en `openspec/sync/discrepancies/`.

**Evidencia mínima:** `package.json`, `angular.json` (o equivalente), `src/styles.css`, árbol `src/app/componentes/libs/ui`, `servicios/`, `interfaces/`, `paginas/`.

### 3. Escanear estructura del proyecto

Inferir dominios de negocio, pantallas por dominio, lineamientos organizativos (tipos, servicios, mocks, páginas).

### 4. Rama: reglas vs código

**4a** `hasProjectRules`: parsear reglas → discrepancias → `openspec/sync/discrepancies/` (`index` o `overview.md` + opcional `by-area/*.md`).

**4b** Sin reglas: 2c crea el conjunto; discrepancias profundas opcionales salvo fragmentos sueltos conflictivos.

### 5. Enrutar contenido: regla vs skill vs spec

| Destino | Uso |
|---------|-----|
| Las cinco `.cursor/rules/*.mdc` | Normas detalladas editor/IA |
| Otras `.cursor/rules/*.mdc` | Convenciones adicionales |
| `.cursor/skills/` | Procedimientos repetibles |
| `openspec/specs/lineamientos/spec.md` | Un solo doc de lineamientos — enlazar a reglas, no pegar todo el prosa |
| `openspec/specs/<dominio>/.../spec.md` | Comportamiento as-built por dominio/sub-capacidad |

Desduplicar: punteros a `.cursor/rules` en lugar de repetir párrafos largos en specs.

### 6–8. Detectar dominios, layout en disco, revisar specs legacy

Requerido: `openspec/specs/lineamientos/spec.md`. As-built con rutas por dominio; nombre canónico `spec.md`; índice opcional `openspec/specs/spec.md` con enlaces. Migrar paths planos legacy a carpetas de dominio cuando aplique.

### 9. Formato canonical de specs

**A.** `lineamientos/spec.md` — Purpose, Requirements con escenarios GIVEN/WHEN/THEN/AND (lineamientos = layout, naming, dirección de dependencias **observada**).

**B.** Cada as-built: mismo patrón; **SHALL** = obligaciones visibles del código **hoy**; escenarios alineados a rutas reales en código.

**C.** Consistencia con specs existentes del repo (mismos niveles de encabezado).

### 10. Fuente de verdad

Specs = código; dominios = límites de negocio reales; discrepancias separan “arreglar código” vs “arreglar regla”. **No inventar** lógica inexistente.

### 11. Resumen de salida

Listar paths tocados (reglas, discrepancias, specs, skills) con estado **creado / fusionado / sin cambios** para cada una de las cinco reglas + una línea de justificación. Preguntas abiertas y revisiones recomendidas.

## Guardrails

- Un solo `lineamientos`; as-built por dominio/sub-capacidad, no solo por capas abstractas.
- Formato Specification (Purpose + Requirements + Scenarios).
- **Nunca** `specs/` en raíz; solo `openspec/specs/`.
- Cada ejecución **MUST** procesar las cinco reglas canónicas (2c): merge desde evidencia.
- En specs, enlazar `.cursor/rules` en lugar de duplicar prosa normativa larga.

## Cuándo pausar

Estructura confusa, arquitecturas mezcladas, ficheros críticos ausentes, alcance ambiguo o reglas contradictorias → pedir aclaración.

## Filosofía (OpenSpec)

`lineamientos` + specs de dominio = **qué es** y cómo está organizado el repo; las reglas = **cómo trabajamos aquí**. Cambios posteriores vía `/opsx:propose`, `/opsx:apply` cuando aplique.

## Comandos relacionados

- `/opsx:sync-continue` — refinar salida del sync con comentarios del usuario  
- `/opsx:propose` — definir cambios nuevos  
- `/opsx:apply` — implementar desde specs  
- `/opsx:continue` — completar artefactos
