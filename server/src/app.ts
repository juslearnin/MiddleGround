import cors from "cors";
import express, { type Express } from "express";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { requestLogger } from "./middleware/requestLogger";
import { fairnessRouter } from "./routes/fairness";
import { geospatialRouter } from "./routes/geospatial";
import { healthRouter } from "./routes/health";

export function createApp(): Express {
  const app = express();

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

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
