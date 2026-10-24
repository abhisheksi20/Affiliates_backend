import jwt from "jsonwebtoken";
import { config } from "../config/env.js";
import { AuthenticationError } from "../errors/AppError.js";

function sign(payload, secret, expiresIn) {
  return jwt.sign(payload, secret, {
    expiresIn,
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
  });
}

export function signAccessToken(user) {
  return sign(
    { sub: user.id, role: user.role, type: "access" },
    config.jwt.accessSecret,
    config.jwt.accessTtl,
  );
}

export function signRefreshToken(user) {
  return sign(
    { sub: user.id, type: "refresh" },
    config.jwt.refreshSecret,
    config.jwt.refreshTtl,
  );
}

export function verifyAccessToken(token) {
  try {
    const payload = jwt.verify(token, config.jwt.accessSecret, {
      issuer: config.jwt.issuer,
      audience: config.jwt.audience,
    });
    if (payload.type !== "access") {
      throw new AuthenticationError("Invalid access token");
    }
    return payload;
  } catch (error) {
    if (error instanceof AuthenticationError) {
      throw error;
    }
    throw new AuthenticationError("Invalid or expired access token");
  }
}

export function verifyRefreshToken(token) {
  try {
    const payload = jwt.verify(token, config.jwt.refreshSecret, {
      issuer: config.jwt.issuer,
      audience: config.jwt.audience,
    });
    if (payload.type !== "refresh") {
      throw new AuthenticationError("Invalid refresh token");
    }
    return payload;
  } catch (error) {
    if (error instanceof AuthenticationError) {
      throw error;
    }
    throw new AuthenticationError("Invalid or expired refresh token");
  }
}
