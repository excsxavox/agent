# Cloud Agent (UI + API)

Monorepo mínimo para **orquestar workflows** contra **Cursor Cloud Agents**: consola visual (`cloud-agent-ui`) y backend que valida peticiones y llama a `api.cursor.com` (`cloud-agent-api`).

Los agentes del flujo incluyen directivas **SDD / OpenSpec** para el **repositorio Git objetivo** de cada ejecución (no para este monorepo). Detalle: `cloud-agent-ui/README.md` → sección *SDD / OpenSpec*.

## Estructura

```
.
├── cloud-agent-ui/    # React + Vite: flujo de pasos, ejecución, historial
├── cloud-agent-api/   # Express: POST /run, GET jobs, conversación para encadenar pasos
├── package.json       # workspaces npm
└── README.md
```

## Requisitos

- Node.js 20+
- Clave **CURSOR_API_KEY** (ver `cloud-agent-api/.env.example`)

## Instalación

```bash
npm install
```

## Variables de entorno

- **API:** copia `cloud-agent-api/.env.example` → `cloud-agent-api/.env`
- **UI:** copia `cloud-agent-ui/.env.example` → `cloud-agent-ui/.env` (`VITE_API_URL` apuntando al API, p. ej. `http://localhost:4001`)

## Ejecutar en local

API y UI a la vez:

```bash
npm run dev
```

Por separado:

```bash
npm run dev:agent-api
npm run dev:agent-ui
```

**Detener, recompilar y volver a levantar** (cierra procesos en los puertos **5174** UI y **4001** API, ejecuta `build` y arranca `dev`):

```bash
npm run restart
```

Solo liberar puertos y arrancar de nuevo **sin** `build` completo (Vite/tsx recompilan al vuelo):

```bash
npm run restart:dev
```

## Build y tests

```bash
npm run build
npm run test
```

## Documentación detallada

- [cloud-agent-api/README.md](cloud-agent-api/README.md)
- [cloud-agent-ui/README.md](cloud-agent-ui/README.md)

## Carpetas `backend/` o `frontend/` vacías

Si quedaron directorios vacíos de un MVP anterior y Windows no deja borrarlos (`EBUSY`), cierra terminales/IDE con la carpeta abierta y elimínalos a mano desde el explorador o:

```powershell
Remove-Item -Path backend, frontend -Recurse -Force -ErrorAction SilentlyContinue
```
