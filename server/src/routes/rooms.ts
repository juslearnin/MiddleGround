import { Router } from "express";
import { createAiController } from "../controllers/aiController";
import { createRoomController } from "../controllers/roomController";
import { createGuestAuthMiddleware } from "../middleware/guestAuth";
import {
  mediatorService as defaultMediatorService,
  type MediatorService,
} from "../services/ai";
import type { RoomService } from "../services/rooms";
import type { RoomBroadcaster } from "../sockets";

export function createRoomsRouter(
  service: RoomService,
  getBroadcaster: () => RoomBroadcaster | null,
  mediator: MediatorService = defaultMediatorService
): Router {
  const router = Router();
  const controller = createRoomController(service, getBroadcaster);
  const aiController = createAiController(service, mediator);
  const requireGuestAuth = createGuestAuthMiddleware(service);

  router.post("/", controller.createRoom);
  router.post("/join", controller.joinRoom);
  router.get("/:roomId", requireGuestAuth, controller.getRoom);
  router.patch("/:roomId/preferences", requireGuestAuth, controller.updatePreferences);
  router.post("/:roomId/veto", requireGuestAuth, controller.vetoVenue);
  router.post("/:roomId/discover-and-solve", requireGuestAuth, controller.discoverAndSolve);

  // Room-scoped authenticated Gemini AI Mediator endpoints
  router.get("/:roomId/ai/status", requireGuestAuth, aiController.getStatus);
  router.get("/:roomId/ai/history", requireGuestAuth, aiController.getHistory);
  router.post("/:roomId/ai/parse-preferences", requireGuestAuth, aiController.parsePreferences);
  router.post("/:roomId/ai/interpret-veto", requireGuestAuth, aiController.interpretVeto);
  router.post("/:roomId/ai/chat", requireGuestAuth, aiController.chat);
  router.post("/:roomId/ai/explain-change", requireGuestAuth, aiController.explainChange);

  return router;
}
