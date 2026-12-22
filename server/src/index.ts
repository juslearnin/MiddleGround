import { createServer } from "node:http";
import { createApp } from "./app";
import { env } from "./config/env";
import { initSocket } from "./sockets";

const app = createApp();
const httpServer = createServer(app);

initSocket(httpServer, env.clientOrigins);

httpServer.listen(env.port, () => {
  console.log(
    `[MiddleGround] API server running on http://localhost:${env.port} (${env.nodeEnv})`
  );
  console.log(`[MiddleGround] Allowed CORS origins: ${env.clientOrigins.join(", ")}`);
});

const shutdown = (signal: string) => {
  console.log(`[MiddleGround] Received ${signal}. Shutting down gracefully...`);
  httpServer.close(() => {
    process.exit(0);
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
