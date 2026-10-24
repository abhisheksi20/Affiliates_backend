import mongoose from "mongoose";
import { ZodError } from "zod";
import { AppError } from "../errors/AppError.js";
import { formatZodError } from "./validate.js";
import { logger } from "../utils/logger.js";
import { config } from "../config/env.js";

export function errorHandler(error, req, res, _next) {
  const requestId = req.id || "unknown";
  const normalized = normalizeError(error);

  if (!normalized.isOperational) {
    logger.error({ err: error, requestId }, "Unexpected error");
  } else {
    logger.warn({ requestId, code: normalized.code }, normalized.message);
  }

  const body = {
    success: false,
    error: {
      code: normalized.code,
      message: normalized.message,
      details: normalized.details || [],
    },
    requestId,
  };

  if (res.headersSent) {
    return;
  }

  res.status(normalized.statusCode).json(body);
}

function normalizeError(error) {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof ZodError) {
    return new AppError(
      "The request contains invalid data",
      400,
      "VALIDATION_ERROR",
      formatZodError(error),
    );
  }

  if (error instanceof mongoose.Error.CastError) {
    return new AppError(
      "The request contains an invalid identifier",
      400,
      "VALIDATION_ERROR",
    );
  }

  if (error instanceof mongoose.Error.ValidationError) {
    const details = Object.values(error.errors).map((item) => ({
      path: item.path,
      message: item.message,
    }));
    return new AppError(
      "The request contains invalid data",
      400,
      "VALIDATION_ERROR",
      details,
    );
  }

  if (error?.code === 11000) {
    const key =
      Object.keys(error.keyPattern || error.keyValue || {})[0] || "field";
    return new AppError(`${labelForKey(key)} already exists`, 409, "CONFLICT");
  }

  if (config.nodeEnv === "production") {
    return new AppError(
      "Something went wrong",
      500,
      "INTERNAL_ERROR",
      [],
      false,
    );
  }

  return new AppError("Something went wrong", 500, "INTERNAL_ERROR", [], false);
}

function labelForKey(key) {
  const labels = {
    email: "Email",
    referralCode: "Referral code",
    externalOrderId: "Order",
    idempotencyKey: "Idempotency key",
    userId: "Affiliate profile",
    referralId: "Commission",
    tokenHash: "Session",
  };
  return labels[key] || "Record";
}
