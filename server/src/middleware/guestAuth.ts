import type { NextFunction, Request, Response } from "express";
import { AppError } from "./errorHandler";
import type { AuthenticatedSession, RoomService } from "../services/rooms";

export interface AuthenticatedRequest extends Request {
  guestSession?: AuthenticatedSession;
}

function extractBearerToken(headerValue: string | undefined): string | undefined {
  if (!headerValue) return undefined;
  const parts = headerValue.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") {
    return undefined;
  }
  return parts[1];
}

export function createGuestAuthMiddleware(service: RoomService) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    const token = extractBearerToken(req.headers.authorization);
    const expectedRoomId =
      typeof req.params.roomId === "string" && req.params.roomId.length > 0
        ? req.params.roomId
        : undefined;

    try {
      req.guestSession = service.authenticateToken(token, expectedRoomId);
      next();
    } catch (err) {
      if (err instanceof AppError) {
        next(err);
        return;
      }
      next(new AppError("Guest authentication failed.", 401, "INVALID_GUEST_SESSION"));
    }
  };
}
