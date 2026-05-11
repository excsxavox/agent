import { createApp } from "./app.js";
import { config } from "./config.js";

const app = createApp();
app.listen(config.port, () => {
  console.log(`cloud-agent-api en http://localhost:${config.port}`);
  console.log(
    `  POST /api/cloud-agent/run  ·  POST /api/cloud-agent/agents/stop-active  ·  GET /api/cloud-agent/jobs/:id  ·  GET .../jobs/:id/conversation`
  );
  console.log(`  Consola: [http] por cada petición${config.httpLog ? "" : " (HTTP_LOG=0)"}; [AppError] en errores controlados`);
  if (config.cursorDebugLog) {
    console.log(`  CURSOR_DEBUG_LOG=1: trazas del cuerpo de respuestas Cursor`);
  }
  if (!config.cursorApiKey) {
    console.warn("  [aviso] CURSOR_API_KEY no definida: /run responderá 503 hasta que configures .env");
  }
});
