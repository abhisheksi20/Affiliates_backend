import rateLimit from "express-rate-limit";
import { config } from "../config/env.js";
import { RateLimitError } from "../errors/AppError.js";

function buildLimiter(max) {
  if (config.rateLimitDisabled) {
    return (_req, _res, next) => next();
  }

  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new RateLimitError());
    },
  });
}

export const apiRateLimiter = buildLimiter(config.apiRateLimitMax);
export const authRateLimiter = buildLimiter(config.authRateLimitMax);
