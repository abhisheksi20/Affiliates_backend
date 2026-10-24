import express from "express";
import helmet from "helmet";
import cors from "cors";
import pinoHttp from "pino-http";
import { config } from "./config/env.js";
import { logger } from "./utils/logger.js";
import { requestId } from "./middleware/requestId.js";
import { apiRateLimiter } from "./middleware/rateLimiter.js";
import { notFound } from "./middleware/notFound.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { ValidationError } from "./errors/AppError.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { meRoutes } from "./modules/me/me.routes.js";
import { affiliateRoutes } from "./modules/affiliates/affiliates.routes.js";
import { operationsRoutes } from "./modules/operations/operations.routes.js";
import { dashboardRoutes } from "./modules/dashboard/dashboard.routes.js";
import { demoRoutes } from "./modules/demo/demo.routes.js";
import { configRoutes } from "./modules/config/config.routes.js";
import { userRoutes } from "./modules/users/users.routes.js";
import { campaignRoutes } from "./modules/campaigns/campaigns.routes.js";
import {
  adminApplicationRoutes,
  affiliateApplicationRoutes,
} from "./modules/campaigns/applications.routes.js";
import { sendSuccess } from "./utils/apiResponse.js";

export function createApp() {
  const app = express();
  if (config.trustProxy) {
    app.set("trust proxy", 1);
  }
  app.disable("x-powered-by");
  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      autoLogging: config.nodeEnv !== "test",
      genReqId: (req, res) => {
        res.setHeader("X-Request-Id", req.id);
        return req.id;
      },
    }),
  );
  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: false,
    }),
  );
  app.use((req, res, next) => {
    express.json({ limit: "100kb" })(req, res, (error) => {
      if (error) {
        next(new ValidationError("Request body must be valid JSON"));
        return;
      }
      next();
    });
  });
  app.use(apiRateLimiter);

  app.get("/health", (_req, res) => {
    sendSuccess(res, { message: "Service is healthy", data: { status: "ok" } });
  });

  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/me", meRoutes);
  app.use("/api/v1/affiliates", affiliateRoutes);
  app.use("/api/v1/dashboard", dashboardRoutes);
  app.use("/api/v1/demo", demoRoutes);
  app.use("/api/v1/config", configRoutes);
  app.use("/api/v1/users", userRoutes);
  app.use("/api/v1/campaigns", campaignRoutes);
  app.use("/api/v1/campaign-applications", adminApplicationRoutes);
  app.use("/api/v1/me/campaign-applications", affiliateApplicationRoutes);
  app.use("/api/v1", operationsRoutes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
