import { Router } from "express";
import { validateBody } from "../middleware/validateBody.js";
import { runAgentBodySchema } from "../schemas/runAgentSchema.js";
import { verifyGithubBodySchema } from "../schemas/verifyGithubSchema.js";
import {
  getAgentConversationAssistantText,
  getAgentStatus,
  launchAgent,
  requestAgentStop,
  stopActiveCursorAgents,
} from "../services/cursorAgentsService.js";
import { verifyGithubTokenAccess } from "../services/githubVerifyService.js";

export const cloudAgentRouter = Router();

/** Comprueba PAT + repo privado contra api.github.com (sin llamar a Cursor). */
cloudAgentRouter.post("/verify-github", validateBody(verifyGithubBodySchema), async (req, res, next) => {
  try {
    const { repositoryUrl, gitAccessToken, branch } = req.body;
    const result = await verifyGithubTokenAccess(repositoryUrl, gitAccessToken, branch);
    res.status(200).json(result);
  } catch (e) {
    next(e);
  }
});

cloudAgentRouter.post("/run", validateBody(runAgentBodySchema), async (req, res, next) => {
  try {
    const job = await launchAgent(req.body);
    res.status(201).json(job);
  } catch (e) {
    next(e);
  }
});

/** Lista agentes vía Cursor y cancela los que siguen activos (libera cupo simultáneo). */
cloudAgentRouter.post("/agents/stop-active", async (_req, res, next) => {
  try {
    const summary = await stopActiveCursorAgents();
    res.status(200).json(summary);
  } catch (e) {
    next(e);
  }
});

cloudAgentRouter.get("/jobs/:id", async (req, res, next) => {
  try {
    const job = await getAgentStatus(req.params.id);
    res.json(job);
  } catch (e) {
    next(e);
  }
});

/** Detener / cancelar el agente remoto en Cursor (libera cupo de agentes simultáneos si aplica). */
cloudAgentRouter.post("/jobs/:id/stop", async (req, res, next) => {
  try {
    const result = await requestAgentStop(req.params.id);
    res.status(200).json(result);
  } catch (e) {
    next(e);
  }
});

/** Conversación del agente (mensajes del asistente concatenados) para encadenar pasos en el workflow. */
cloudAgentRouter.get("/jobs/:id/conversation", async (req, res, next) => {
  try {
    const text = await getAgentConversationAssistantText(req.params.id);
    res.json({ text });
  } catch (e) {
    next(e);
  }
});
