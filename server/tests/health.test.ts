import { HealthResponseSchema } from "@middleground/shared";
import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { getHealth } from "../src/controllers/healthController";

describe("GET /api/health", () => {
  it("returns the canonical health response validated by shared schema", () => {
    const status = vi.fn().mockReturnThis();
    const json = vi.fn();

    getHealth({} as Request, { status, json } as unknown as Response);

    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledTimes(1);

    const payload = json.mock.calls[0][0];
    const parsed = HealthResponseSchema.safeParse(payload);
    expect(parsed.success).toBe(true);
    expect(payload.status).toBe("ok");
    expect(payload.service).toBe("middleground-api");
    expect(typeof payload.timestamp).toBe("number");
  });
});
