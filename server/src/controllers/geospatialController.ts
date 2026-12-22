import {
  GeocodeRequestSchema,
  GeospatialDiscoverRequestSchema,
  GeospatialSolveRequestSchema,
  type GeocodeResponse,
  type GeospatialDiscoverResponse,
  type GeospatialSolveResponse,
} from "@middleground/shared";
import type { NextFunction, Request, Response } from "express";
import { AppError } from "../middleware/errorHandler";
import { geospatialPipeline, ProviderRequestError } from "../services/geospatial";

function formatZodIssues(issues: ReadonlyArray<{ path: (string | number)[]; message: string }>): string {
  return issues
    .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
    .join("; ");
}

function mapProviderError(err: unknown, next: NextFunction): void {
  if (err instanceof ProviderRequestError) {
    const statusCode = err.isTimeout ? 504 : 502;
    next(new AppError(err.message, statusCode, err.isTimeout ? "PROVIDER_TIMEOUT" : "PROVIDER_ERROR"));
    return;
  }
  next(err);
}

export async function geocodeHandler(
  req: Request,
  res: Response<GeocodeResponse>,
  next: NextFunction
): Promise<void> {
  const parsed = GeocodeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    next(
      new AppError(
        `Invalid geocode request: ${formatZodIssues(parsed.error.issues)}`,
        400,
        "VALIDATION_ERROR"
      )
    );
    return;
  }

  try {
    const result = await geospatialPipeline.geocode(parsed.data);
    res.status(200).json(result);
  } catch (err) {
    mapProviderError(err, next);
  }
}

export async function discoverGeospatialHandler(
  req: Request,
  res: Response<GeospatialDiscoverResponse>,
  next: NextFunction
): Promise<void> {
  const parsed = GeospatialDiscoverRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    next(
      new AppError(
        `Invalid geospatial discover request: ${formatZodIssues(parsed.error.issues)}`,
        400,
        "VALIDATION_ERROR"
      )
    );
    return;
  }

  try {
    const result = await geospatialPipeline.discover(parsed.data);
    res.status(200).json(result);
  } catch (err) {
    mapProviderError(err, next);
  }
}

export async function discoverAndSolveHandler(
  req: Request,
  res: Response<GeospatialSolveResponse>,
  next: NextFunction
): Promise<void> {
  const parsed = GeospatialSolveRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    next(
      new AppError(
        `Invalid discover-and-solve request: ${formatZodIssues(parsed.error.issues)}`,
        400,
        "VALIDATION_ERROR"
      )
    );
    return;
  }

  try {
    const result = await geospatialPipeline.discoverAndSolve(parsed.data);
    res.status(200).json(result);
  } catch (err) {
    mapProviderError(err, next);
  }
}
