import cors from "cors";
import express, { type Express } from "express";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { requestLogger } from "./middleware/requestLogger";
import { fairnessRouter } from "./routes/fairness";
import { geospatialRouter } from "./routes/geospatial";
import { healthRouter } from "./routes/health";
import { createRoomsRouter } from "./routes/rooms";
import type { MediatorService } from "./services/ai";
import { roomService as defaultRoomService, type RoomService } from "./services/rooms";
import type { RoomBroadcaster } from "./sockets";

export interface CreateAppOptions {
  roomService?: RoomService;
  mediatorService?: MediatorService;
  getBroadcaster?: () => RoomBroadcaster | null;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const service = options.roomService ?? defaultRoomService;
  const getBroadcaster = options.getBroadcaster ?? (() => null);

  app.use(
    cors({
      origin: [...env.clientOrigins],
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
    })
  );

  app.use(express.json({ limit: "1mb" }));
  app.use(requestLogger);

  app.use("/api/health", healthRouter);
  app.use("/api/fairness", fairnessRouter);
  app.use("/api/geospatial", geospatialRouter);
  app.use("/api/rooms", createRoomsRouter(service, getBroadcaster, options.mediatorService));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
