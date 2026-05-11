import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";

describe("cloud-agent-api", () => {
  it("GET /health", async () => {
    const res = await request(createApp()).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it("POST /api/cloud-agent/verify-github validación sin token → 400", async () => {
    const res = await request(createApp())
      .post("/api/cloud-agent/verify-github")
      .send({ repositoryUrl: "https://github.com/a/b", gitAccessToken: "" });
    expect(res.status).toBe(400);
  });
});
