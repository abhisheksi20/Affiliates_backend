import { createApp } from "./app.js";
import { config } from "./config/env.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { ensureAdmin } from "./seed/seedUsers.js";
import { logger } from "./utils/logger.js";

const app = createApp();
let server;

connectDatabase()
  .then(() => ensureAdmin())
  .then(() => {
    server = app.listen(config.port, () => {
      logger.info({ port: config.port }, "API listening");
    });
  })
  .catch((error) => {
    logger.error({ err: error }, "Startup failed");
    process.exit(1);
  });

async function shutdown(signal) {
  logger.info({ signal }, "Shutting down");
  if (!server) {
    await disconnectDatabase();
    process.exit(0);
  }
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
