import "dotenv/config";

function required(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v || undefined;
}

function envFlag(name: string): boolean {
  const v = process.env[name]?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

const OMIT_MODEL_TOKENS = new Set(["omit", "inherit", "none", "-"]);

/**
 * Modelo por defecto para `POST /v0/agents` si no hay `CURSOR_MODEL`.
 * Composer suele ser más económico que Opus/Codex; el slug exacto puede variar: `GET /v0/models` con tu API key.
 */
export const DEFAULT_CLOUD_AGENT_MODEL = "composer-2";

function resolveCursorModel(raw: string | undefined): string | null {
  if (raw === undefined || raw.trim() === "") return DEFAULT_CLOUD_AGENT_MODEL;
  const t = raw.trim();
  if (OMIT_MODEL_TOKENS.has(t.toLowerCase())) return null;
  return t;
}

export const config = {
  port: Number(process.env.PORT) || 4001,
  cursorApiKey: required("CURSOR_API_KEY"),
  cursorApiBase: (process.env.CURSOR_API_BASE || "https://api.cursor.com").replace(/\/$/, ""),
  /**
   * ID de modelo para POST /v0/agents`.
   * Sin `CURSOR_MODEL`: **Composer** (`DEFAULT_CLOUD_AGENT_MODEL`, p. ej. `composer-2`).
   * `default`: predeterminado del dashboard Cursor (Cloud Agents).
   * `omit` / `inherit` / `none` / `-`: no se envía `model` (resolución usuario → equipo → sistema).
   * La API no acepta el literal `auto`.
   */
  cursorModel: resolveCursorModel(process.env.CURSOR_MODEL),
  defaultRepositoryUrl: process.env.DEFAULT_REPOSITORY_URL?.trim() || null,
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5174",
  /** Si true, imprime en consola el cuerpo (truncado) de las respuestas de Cursor API. */
  cursorDebugLog: envFlag("CURSOR_DEBUG_LOG"),
  /**
   * Una línea por petición HTTP (método, URL, status, ms). Por defecto activo; pon HTTP_LOG=0 para silenciar.
   */
  httpLog: process.env.HTTP_LOG?.trim().toLowerCase() !== "0",
};
