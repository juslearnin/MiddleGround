import {
  FairnessSolveRequestSchema,
  type FairnessSolveResponse,
} from "@middleground/shared";
import type { NextFunction, Request, Response } from "express";
import { solveFairness } from "../fairness";
import { AppError } from "../middleware/errorHandler";

export function solveFairnessHandler(
  req: Request,
  res: Response<FairnessSolveResponse>,
  next: NextFunction
): void {
  const parsed = FairnessSolveRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
      .join("; ");
    next(new AppError(`Invalid fairness solve request: ${details}`, 400, "VALIDATION_ERROR"));
    return;
  }

  try {
    const result = solveFairness(parsed.data);
    res.status(200).json(result);
  } catch (err) {
    if (err instanceof Error) {
      next(new AppError(err.message, 400, "SOLVER_INPUT_ERROR"));
      return;
    }
    next(err);
  }
}
