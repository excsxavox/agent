/**
 * Logs de React Flow / aristas. En desarrollo siempre activo; en prod: `VITE_RF_DEBUG=true` en `.env`.
 */
export const RF_DEBUG =
  import.meta.env.DEV || String(import.meta.env.VITE_RF_DEBUG ?? "").toLowerCase() === "true";

export function rfLog(...args: unknown[]): void {
  if (RF_DEBUG) {
    const t = new Date().toISOString().slice(11, 23);
    console.log(`[RF ${t}]`, ...args);
  }
}
