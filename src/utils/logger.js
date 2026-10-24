import pino from "pino";
import { config } from "../config/env.js";

export const logger = pino({
  level: config.logLevel,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.body.password",
      "req.body.refreshToken",
      "password",
      "refreshToken",
    ],
    censor: "[redacted]",
  },
});
