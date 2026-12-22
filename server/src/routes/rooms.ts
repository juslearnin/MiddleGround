import { Router } from "express";
import { createRoomController } from "../controllers/roomController";
import { createGuestAuthMiddleware } from "../middleware/guestAuth";
import type { RoomService } from "../services/rooms";
import type { RoomBroadcaster } from "../sockets";

export function createRoomsRouter(
  service: RoomService,
  getBroadcaster: () => RoomBroadcaster | null
): Router {
  const router = Router();
  const controller = createRoomController(service, getBroadcaster);
  const requireGuestAuth = createGuestAuthMiddleware(service);

  router.post("/", controller.createRoom);
  router.post("/join", controller.joinRoom);
  router.get("/:roomId", requireGuestAuth, controller.getRoom);
  router.patch("/:roomId/preferences", requireGuestAuth, controller.updatePreferences);
  router.post("/:roomId/veto", requireGuestAuth, controller.vetoVenue);
  router.post("/:roomId/discover-and-solve", requireGuestAuth, controller.discoverAndSolve);

  return router;
}
