import bcrypt from "bcryptjs";
import { config } from "../config/env.js";
import { User } from "../models/User.js";
import { Affiliate } from "../models/Affiliate.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { AuthenticationError, ConflictError } from "../errors/AppError.js";
import { generateReferralCode, hashToken } from "./referralCode.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "./tokens.js";

const INVALID_LOGIN = "Email or password is incorrect";

export async function createUserAccount({
  name,
  email,
  password,
  role,
  payoutLabel,
  createdBy,
}) {
  const existing = await User.findOne({ email });
  if (existing) {
    throw new ConflictError("Email already exists");
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role,
    createdBy,
  });
  const affiliate =
    role === "AFFILIATE"
      ? await createAffiliateWithUniqueCode(user, payoutLabel)
      : null;
  return { user, affiliate };
}

export async function registerAffiliate({
  name,
  email,
  password,
  payoutLabel,
}) {
  const existing = await User.findOne({ email });
  if (existing) {
    throw new ConflictError("Email already exists");
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role: "AFFILIATE",
  });

  const affiliate = await createAffiliateWithUniqueCode(user, payoutLabel);
  const tokens = await issueTokens(user);
  return { user, affiliate, tokens };
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user) {
    throw new AuthenticationError(INVALID_LOGIN);
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw new AuthenticationError(INVALID_LOGIN);
  }

  const tokens = await issueTokens(user);
  return { user, tokens };
}

export async function refreshSession(refreshToken) {
  const payload = verifyRefreshToken(refreshToken);
  const tokenHash = hashToken(refreshToken);
  const stored = await RefreshToken.findOne({ tokenHash, userId: payload.sub });

  if (!stored || stored.revokedAt || stored.expiresAt.getTime() <= Date.now()) {
    throw new AuthenticationError("Invalid or expired refresh token");
  }

  const user = await User.findById(payload.sub);
  if (!user || user.status !== "ACTIVE") {
    throw new AuthenticationError("Invalid or expired refresh token");
  }

  stored.revokedAt = new Date();
  await stored.save();
  const tokens = await issueTokens(user);
  return { user, tokens };
}

export async function logout(refreshToken) {
  const tokenHash = hashToken(refreshToken);
  await RefreshToken.updateOne(
    { tokenHash, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

export async function getAffiliateForUser(userId) {
  return Affiliate.findOne({ userId });
}

async function issueTokens(user) {
  const accessToken = signAccessToken({ id: user.id, role: user.role });
  const refreshToken = signRefreshToken({ id: user.id, role: user.role });
  const payload = verifyRefreshToken(refreshToken);
  await RefreshToken.create({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(payload.exp * 1000),
  });
  return { accessToken, refreshToken };
}

async function createAffiliateWithUniqueCode(user, payoutLabel) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await Affiliate.create({
        userId: user.id,
        displayName: user.name,
        referralCode: generateReferralCode(),
        payoutLabel: payoutLabel || "",
      });
    } catch (error) {
      if (error?.code === 11000 && error.keyPattern?.referralCode) {
        continue;
      }
      throw error;
    }
  }
  throw new ConflictError("Could not allocate a referral code");
}
