import {
  AiExplainChangeRequestSchema,
  AiMediatorChatRequestSchema,
  AiPreferenceParseRequestSchema,
  AiVetoInterpretRequestSchema,
} from "@middleground/shared";
import type { NextFunction, Response } from "express";
import { AppError } from "../middleware/errorHandler";
import type { AuthenticatedRequest } from "../middleware/guestAuth";
import type { MediatorService } from "../services/ai";
import type { RoomService } from "../services/rooms";

function formatZodIssues(issues: ReadonlyArray<{ path: (string | number)[]; message: string }>): string {
  return issues
    .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
    .join("; ");
}

export function createAiController(
  roomService: RoomService,
  mediatorService: MediatorService
) {
  function getStatus(_req: AuthenticatedRequest, res: Response): void {
    res.status(200).json(mediatorService.getStatus());
  }

  function getHistory(req: AuthenticatedRequest, res: Response): void {
    const session = req.guestSession!;
    res.status(200).json({
      roomId: session.roomId,
      messages: mediatorService.getConversationHistory(session.roomId),
    });
  }

  async function parsePreferences(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const parsed = AiPreferenceParseRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          `Invalid preference parse request: ${formatZodIssues(parsed.error.issues)}`,
          400,
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    try {
      const session = req.guestSession!;
      const rateKey = `${session.roomId}:${session.participantId}`;
      const result = await mediatorService.parsePreferences(rateKey, parsed.data.rawConstraint);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function interpretVeto(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const parsed = AiVetoInterpretRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          `Invalid veto interpret request: ${formatZodIssues(parsed.error.issues)}`,
          400,
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    try {
      const session = req.guestSession!;
      const room = roomService.getRoomSnapshot(session);
      const rateKey = `${session.roomId}:${session.participantId}`;
      const result = await mediatorService.interpretVeto(rateKey, room, parsed.data);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function chat(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const parsed = AiMediatorChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          `Invalid mediator chat request: ${formatZodIssues(parsed.error.issues)}`,
          400,
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    try {
      const session = req.guestSession!;
      const room = roomService.getRoomSnapshot(session);
      const rateKey = `${session.roomId}:${session.participantId}`;
      const result = await mediatorService.chat(rateKey, room, parsed.data);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function explainChange(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const parsed = AiExplainChangeRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      next(
        new AppError(
          `Invalid explain-change request: ${formatZodIssues(parsed.error.issues)}`,
          400,
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    try {
      const session = req.guestSession!;
      const room = roomService.getRoomSnapshot(session);
      const rateKey = `${session.roomId}:${session.participantId}`;
      const result = await mediatorService.explainChange(rateKey, room, parsed.data);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  return {
    getStatus,
    getHistory,
    parsePreferences,
    interpretVeto,
    chat,
    explainChange,
  };
}
