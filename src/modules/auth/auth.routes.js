import { z } from "zod";
import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/apiResponse.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authRateLimiter } from "../../middleware/rateLimiter.js";
import { emailSchema, textSchema, optionalTextSchema } from "../../validators/common.js";
import {
  getAffiliateForUser,
  login,
  logout,
  refreshSession,
  registerAffiliate,
} from "../../utils/auth.js";
import { presentAffiliate, presentUser } from "../../utils/presenters.js";

const router = Router();

const registerSchema = z.object({
  body: z
    .object({
      name: textSchema(2, 80),
      email: emailSchema,
      password: z.string().min(8).max(72),
      payoutLabel: optionalTextSchema(80),
    })
    .strict(),
  query: z.object({}).strict(),
  params: z.object({}).strict(),
});

const loginSchema = z.object({
  body: z
    .object({
      email: emailSchema,
      password: z.string().min(1).max(72),
    })
    .strict(),
  query: z.object({}).strict(),
  params: z.object({}).strict(),
});

const refreshSchema = z.object({
  body: z
    .object({
      refreshToken: z.string().min(20),
    })
    .strict(),
  query: z.object({}).strict(),
  params: z.object({}).strict(),
});

router.post(
  "/register",
  authRateLimiter,
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const { user, affiliate, tokens } = await registerAffiliate(
      req.validated.body,
    );
    sendSuccess(res, {
      status: 201,
      message: "Affiliate account created",
      data: {
        user: presentUser(user),
        affiliate: presentAffiliate(affiliate),
        tokens,
      },
    });
  }),
);

router.post(
  "/login",
  authRateLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { user, tokens } = await login(req.validated.body);
    const affiliate =
      user.role === "AFFILIATE" ? await getAffiliateForUser(user.id) : null;
    sendSuccess(res, {
      message: "Logged in",
      data: {
        user: presentUser(user),
        affiliate: affiliate ? presentAffiliate(affiliate) : null,
        tokens,
      },
    });
  }),
);

router.post(
  "/refresh",
  authRateLimiter,
  validate(refreshSchema),
  asyncHandler(async (req, res) => {
    const { user, tokens } = await refreshSession(
      req.validated.body.refreshToken,
    );
    sendSuccess(res, {
      message: "Session refreshed",
      data: { user: presentUser(user), tokens },
    });
  }),
);

router.post(
  "/logout",
  validate(refreshSchema),
  asyncHandler(async (req, res) => {
    await logout(req.validated.body.refreshToken);
    sendSuccess(res, { message: "Logged out", data: {} });
  }),
);

router.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    const affiliate =
      req.user.role === "AFFILIATE"
        ? await getAffiliateForUser(req.user.id)
        : null;
    sendSuccess(res, {
      message: "Current user",
      data: {
        user: req.user,
        affiliate: affiliate ? presentAffiliate(affiliate) : null,
      },
    });
  }),
);

export const authRoutes = router;
