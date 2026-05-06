import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createAuthMiddleware, JwtVerifier } from "./auth";

describe("OIDC auth middleware", () => {
  const createProtectedApp = (verifier: JwtVerifier) => {
    const app = express();
    app.use(createAuthMiddleware(verifier));
    app.get("/protected", (_req, res) => {
      res.status(200).json({ ok: true });
    });
    return app;
  };

  it("returns 401 when bearer token is missing", async () => {
    const verifier = vi.fn().mockResolvedValue({});
    const app = createProtectedApp(verifier);

    const response = await request(app).get("/protected");

    expect(response.status).toBe(401);
    expect(verifier).not.toHaveBeenCalled();
  });

  it("returns 401 when verifier rejects token", async () => {
    const verifier = vi.fn().mockRejectedValue(new Error("bad token"));
    const app = createProtectedApp(verifier);

    const response = await request(app)
      .get("/protected")
      .set("Authorization", "Bearer invalid.jwt");

    expect(response.status).toBe(401);
    expect(verifier).toHaveBeenCalledWith("invalid.jwt");
  });

  it("allows request when verifier accepts token", async () => {
    const verifier = vi.fn().mockResolvedValue({ sub: "user-123" });
    const app = createProtectedApp(verifier);

    const response = await request(app)
      .get("/protected")
      .set("Authorization", "Bearer valid.jwt");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
    expect(verifier).toHaveBeenCalledWith("valid.jwt");
  });
});
