import type { HealthResponse } from "@middleground/shared";
import type { Request, Response } from "express";

export function getHealth(_req: Request, res: Response<HealthResponse>): void {
  res.status(200).json({
    status: "ok",
    service: "middleground-api",
    timestamp: Date.now(),
  });
}
