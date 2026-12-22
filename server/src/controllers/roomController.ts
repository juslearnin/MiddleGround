import {
  CreateRoomRequestSchema,
  JoinRoomRequestSchema,
  RoomDiscoverAndSolveRequestSchema,
  UpdatePreferencesRequestSchema,
  VetoVenueRequestSchema,
} from "@middleground/shared";
import type { NextFunction, Request, Response } from "express";
import { AppError } from "../middleware/errorHandler";
import type { AuthenticatedRequest } from "../middleware/guestAuth";
import type { RoomService } from "../services/rooms";
import type { RoomBroadcaster } from "../sockets";

function formatZodIssues(issues: ReadonlyArray<{ path: (string | number)[]; message: string }>): string {
  return issues
    .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
    .join("; ");
}

export function createRoomController(
  service: RoomService,
  getBroadcaster: () => RoomBroadcaster | null
) {
  function createRoom(req: Request, res: Response, next: NextFunction): void {
    const parsed = CreateRoomRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          `Invalid create room request: ${formatZodIssues(parsed.error.issues)}`,
          400,
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    try {
      const result = service.createRoom(parsed.data);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function joinRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
    const parsed = JoinRoomRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          `Invalid join room request: ${formatZodIssues(parsed.error.issues)}`,
          400,
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    try {
      const result = await service.joinRoom(parsed.data);
      const broadcaster = getBroadcaster();
      broadcaster?.emitParticipantJoined(result.room, result.participant);
      broadcaster?.emitState(result.room);
      res.status(201).json({ session: result.session, room: result.room });
    } catch (err) {
      next(err);
    }
  }

  function getRoom(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const session = req.guestSession!;
      const room = service.getRoomSnapshot(session);
      res.status(200).json(room);
    } catch (err) {
      next(err);
    }
  }

  async function updatePreferences(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const parsed = UpdatePreferencesRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          `Invalid preference update request: ${formatZodIssues(parsed.error.issues)}`,
          400,
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    try {
      const session = req.guestSession!;
      const room = await service.updatePreferences(session, parsed.data);
      getBroadcaster()?.emitState(room);
      res.status(200).json(room);
    } catch (err) {
      next(err);
    }
  }

  async function vetoVenue(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const parsed = VetoVenueRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          `Invalid veto request: ${formatZodIssues(parsed.error.issues)}`,
          400,
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    try {
      const session = req.guestSession!;
      const result = await service.vetoVenue(session, parsed.data);
      getBroadcaster()?.emitState(result.room);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function discoverAndSolve(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const parsed = RoomDiscoverAndSolveRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      next(
        new AppError(
          `Invalid room discovery request: ${formatZodIssues(parsed.error.issues)}`,
          400,
          "VALIDATION_ERROR"
        )
      );
      return;
    }

    try {
      const session = req.guestSession!;
      const room = await service.discoverAndSolveForRoom(session, parsed.data);
      getBroadcaster()?.emitState(room);
      res.status(200).json(room);
    } catch (err) {
      next(err);
    }
  }

  return {
    createRoom,
    joinRoom,
    getRoom,
    updatePreferences,
    vetoVenue,
    discoverAndSolve,
  };
}
