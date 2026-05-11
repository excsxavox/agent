# Consola Agente Cursor (UI)

Interfaz web responsive con **React Flow** (`@xyflow/react`): cada **agente** es un nodo en el canvas. El **orden de ejecución** viene del **grafo** (enlaces explícitos o cadena implícita en el orden en que se añadieron los agentes); **mover nodos no cambia ese orden**. Puedes **arrastrar** para colocar, **añadir** agentes y editar título/prompt (vista compacta + ⚙). Durante la ejecución: estado (pendiente / en curso / hecho / error), **animación** en la arista entrante al agente activo y enlaces **Cursor / PR** cuando la API los devuelve. Incluye minimapa y controles de zoom.

La **API key de Cursor no entra en el navegador**: solo existe en tu backend. Cada agente ejecuta `POST /api/cloud-agent/run` y la UI **espera** a `completed` o `failed` antes del siguiente.

## SDD / OpenSpec en el **repositorio objetivo**

Las **reglas por defecto** de cada rol (y el flujo demo) siguen el modelo **OpenSpec** ([Concepts](https://github.com/Fission-AI/OpenSpec/blob/main/docs/concepts.md)) para el **repo que Cursor clona** (URL Git del flujo), no para el código de esta consola:

- **Specs canónicos:** `openspec/specs/<dominio>/spec.md` (comportamiento actual; requisitos y escenarios).
- **Cambios propuestos:** `openspec/changes/<id>/` con `proposal.md`, `design.md`, `tasks.md`, delta bajo `changes/.../specs/`, y opcionalmente `.openspec.yaml`.

Los nodos herramienta **OpenSpec** (estado y arranque de `openspec/` al inicio), «Bloc» y «Resumen» alinean la salida con ese modelo cuando aplique.

Si en un nodo reemplazas todo el campo **Reglas**, dejas de usar los defaults (y con ello el bloque SDD); deja el campo vacío para volver a aplicar reglas + SDD automáticos.

## Backend real (`cloud-agent-api`)

En el monorepo, **`cloud-agent-api`** implementa `POST /api/cloud-agent/run` y `GET /api/cloud-agent/jobs/:id` y habla con **Cursor**. Ver `../cloud-agent-api/README.md`. Arranque conjunto:

```bash
npm run dev:cloud-agent
```

## Cómo levantar la UI

```bash
# desde la raíz del monorepo (tras npm install)
npm run dev -w cloud-agent-ui
```

O dentro de esta carpeta:

```bash
cd cloud-agent-ui
npm install
npm run dev
```

Por defecto Vite sirve en **http://localhost:5174** y reenvía `/api/*` al valor de `VITE_DEV_PROXY_TARGET` (por defecto `http://localhost:4001`). Ajusta ese puerto al de tu API real.

## Variables de entorno (frontend)

Copia `.env.example` a `.env` si quieres personalizar.

| Variable | Uso |
|----------|-----|
| `VITE_API_URL` | Base absoluta de la API (ej. `https://api.tudominio.com`). Si está vacío, las rutas son relativas (`/api/...`) y en dev el **proxy** de Vite las redirige. **Nunca** pongas aquí la API key de Cursor. |
| `VITE_DEV_PROXY_TARGET` | Solo desarrollo: a dónde apunta el proxy para `/api` (servidor Vite). |
| `VITE_USE_MOCK` | `true` = no llama al backend; simula creación → ejecución → finalizado y enlaces de ejemplo. |

## Contrato HTTP que espera esta UI

### `POST /api/cloud-agent/run`

**Request:**

```json
{
  "prompt": "string",
  "baseRef": "main",
  "autoCreatePr": true,
  "branchName": "string | null",
  "role": "string | null",
  "repositoryUrl": "string | null",
  "gitProvider": "github | gitlab | bitbucket | azure_devops | other | null",
  "gitAccessToken": "string | null"
}
```

- `role`: etiqueta derivada del skill del paso en la UI (p. ej. «Frontend»); sin skill → `null`.
- `repositoryUrl`: URL HTTPS o SSH del repo; vacío → `null`.
- `gitProvider`: proveedor; vacío en la UI → `null`.
- `gitAccessToken`: PAT u otro token **solo en tránsito**; vacío → `null`. Lo recomendable es que tu backend use secretos en servidor y este campo no se rellene en la UI.

**Response 2xx (ejemplo):**

```json
{
  "id": "agt_01HZZZZZZZZZZZZZZZZZZZZZZ",
  "status": "creating",
  "cursorUrl": null,
  "prUrl": null
}
```

### `GET /api/cloud-agent/jobs/:id`

**Response 2xx (ejemplo):**

```json
{
  "id": "agt_01HZZZZZZZZZZZZZZZZZZZZZZ",
  "status": "running",
  "cursorUrl": "https://cursor.com/...",
  "prUrl": null,
  "errorMessage": null
}
```

**Valores de `status`** (la UI los muestra en español):

| Valor API | Significado |
|-----------|-------------|
| `creating` | Creando / arrancando el agente |
| `running` | En ejecución |
| `completed` | Terminado correctamente |
| `failed` | Error |

En errores 4xx/5xx, un cuerpo JSON con `{ "error": "mensaje legible" }` se mostrará al usuario (sin asumir que contiene secretos).

## Historial

Los últimos **workflows** se guardan en **localStorage** (`cloud-agent-ui-history`), con número de pasos, resumen y estado final (`completed` / `failed` del conjunto).

## Build de producción

```bash
npm run build -w cloud-agent-ui
```

Sirve la carpeta `dist/` detrás de tu CDN o el mismo host que exponga la API; define `VITE_API_URL` en build si el frontend y la API están en orígenes distintos.
