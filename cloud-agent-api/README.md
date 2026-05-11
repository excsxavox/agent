# cloud-agent-api

Backend para **cloud-agent-ui**: recibe el mismo JSON que la UI, valida con Zod y llama a la **Cursor Cloud Agents API** (`POST https://api.cursor.com/v0/agents`, `GET .../v0/agents/:id`).

Autenticación con Cursor: **HTTP Basic** (`Authorization: Basic base64(apiKey + ":")`), según [documentación oficial](https://cursor.com/docs/cloud-agent/api/endpoints).

## Requisitos

- Node 20+
- Clave **CURSOR_API_KEY** (Cursor Dashboard → Settings)

## Variables de entorno

Copia `.env.example` a `.env`:

| Variable | Obligatorio | Descripción |
|----------|-------------|-------------|
| `CURSOR_API_KEY` | Sí (para lanzar agentes) | API key de Cursor |
| `PORT` | No | Puerto (default `4001`) |
| `CURSOR_API_BASE` | No | Default `https://api.cursor.com` |
| `CURSOR_MODEL` | No | Si **no** está definida: el servidor usa **Composer** (`composer-2` en código). `default` = modelo por defecto del dashboard Cursor. `omit`/`inherit`/`none`/`-` = sin campo `model` en la API. Cualquier otro valor = ID de `GET /v0/models` (p. ej. `composer-2-fast`, `composer-1.5`). La API **no** acepta el literal `auto`. |
| `DEFAULT_REPOSITORY_URL` | No | Repo HTTPS GitHub si la UI no envía `repositoryUrl` |
| `CORS_ORIGIN` | No | Origen del frontend (default `http://localhost:5174`) |

### Git / token desde la UI

- **`repositoryUrl`** y **`baseRef`** se envían a Cursor en `source.repository` y `source.ref`.
- **`gitProvider`** y **`role`** se añaden al texto del prompt (contexto).
- **`gitAccessToken`**: no se reenvía a `api.cursor.com`. El servidor lo usa solo contra **api.github.com** (rama por defecto si `baseRef` está vacío, comprobación `master`/`main`, y el endpoint `POST /verify-github`). La verificación del repo en **Cursor Cloud Agents** sigue la cuenta GitHub vinculada a tu `CURSOR_API_KEY`.

## Probar PAT contra GitHub (repo privado)

`POST /api/cloud-agent/verify-github` — no usa Cursor; solo llama a **api.github.com** con tu token.

Cuerpo JSON:

```json
{
  "repositoryUrl": "https://github.com/org/repo",
  "gitAccessToken": "ghp_…",
  "branch": "main"
}
```

- `branch` opcional: si va vacío, usa la rama por defecto del repo según GitHub.
- Respuesta `200` con `"ok": true` → el token lee el repo y la rama. Con `"ok": false` mira `message` y `hints` (SSO, fine-grained, etc.).

Ejemplo con `curl` (ajusta URL del API si no es localhost):

```bash
curl -s -X POST http://localhost:4001/api/cloud-agent/verify-github \
  -H "Content-Type: application/json" \
  -d "{\"repositoryUrl\":\"https://github.com/TU_ORG/TU_REPO\",\"gitAccessToken\":\"TU_PAT\",\"branch\":\"main\"}"
```

## Arranque

**Solo esta API** (desde esta carpeta `cloud-agent-api`):

```bash
npm run dev
# equivalente:
npm run dev:cloud-agent
```

**API + interfaz web a la vez**: ejecuta desde la **raíz del repo** (`interface curosr`), no desde esta carpeta:

```bash
cd ..
npm run dev:cloud-agent
```

Primera vez en el monorepo:

```bash
npm install
copy cloud-agent-api\.env.example cloud-agent-api\.env
# Edita cloud-agent-api\.env y pon CURSOR_API_KEY
```

También puedes usar `npm run dev -w cloud-agent-api` desde la raíz.

API en **http://localhost:4001** (o el `PORT` que definas).

## Endpoints

- `GET /health`
- `POST /api/cloud-agent/run` — cuerpo igual que en `cloud-agent-ui/README.md`
- `GET /api/cloud-agent/jobs/:id` — estado del agente (mapeado a `creating` | `running` | `completed` | `failed`)
- `POST /api/cloud-agent/jobs/:id/stop` — pide cancelar el agente en Cursor (`DELETE /v0/agents/:id`, o `POST .../stop` si la API lo requiere). Respuesta JSON `{ ok, httpStatus, message }`. La UI lo usa al **Detener ejecución** o al limpiar el panel con un job en curso.
- `POST /api/cloud-agent/agents/stop-active` — lista `GET /v0/agents` (paginado) y cancela los que no están en estado terminal; respuesta `{ scanned, activeCount, stoppedIds, failures }`. La UI expone **Detener agentes en Cursor** en la página Ejecución.

## Stack con la UI

En otra terminal:

```bash
npm run dev -w cloud-agent-ui
```

Asegúrate de que `cloud-agent-ui` apunte a este API (proxy por defecto a `:4001`) y **`VITE_USE_MOCK` no esté en `true`**.

O ambos a la vez:

```bash
npm run dev:cloud-agent
```
