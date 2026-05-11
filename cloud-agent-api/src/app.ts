import express from "express";
import cors from "cors";
import { config } from "./config.js";
import { cloudAgentRouter } from "./routes/cloudAgentRoutes.js";
import { isAppError } from "./lib/errors.js";

function httpRequestLogger(req: express.Request, res: express.Response, next: express.NextFunction) {
  const start = Date.now();
  res.on("finish", () => {
    if (!config.httpLog) return;
    const ms = Date.now() - start;
    const path = req.originalUrl || req.url;
    console.log(`[http] ${req.method} ${path} -> ${res.statusCode} ${ms}ms`);
  });
  next();
}

export function createApp() {
  const app = express();
  app.use(
    cors({
      origin: config.corsOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(httpRequestLogger);

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "cloud-agent-api" });
  });

  app.use("/api/cloud-agent", cloudAgentRouter);

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (isAppError(err)) {
        console.warn(`[AppError] ${err.statusCode} ${err.code ?? "(sin código)"} ${err.message}`);
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
        });
      }
      console.error("[error no controlado]", err);
      return res.status(500).json({
        error: "Error interno del servidor",
        code: "INTERNAL_ERROR",
      });
    }
  );

  return app;
}
