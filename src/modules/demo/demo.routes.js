import { z } from "zod";
import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/apiResponse.js";
import { validate } from "../../middleware/validate.js";
import { authRateLimiter } from "../../middleware/rateLimiter.js";
import {
  emailSchema,
  referralCodeSchema,
  textSchema,
} from "../../validators/common.js";
import { config } from "../../config/env.js";
import { Affiliate } from "../../models/Affiliate.js";
import { NotFoundError } from "../../errors/AppError.js";
import { createConversion } from "../../services/conversions.js";
import { createExternalOrderId } from "../../utils/referralCode.js";
import { presentCommission, presentReferral } from "../../utils/presenters.js";
import { Commission } from "../../models/Commission.js";
import { Referral } from "../../models/Referral.js";

const router = Router();

router.get(
  "/referral-codes/:code",
  authRateLimiter,
  validate(
    z.object({
      body: z.object({}).strict(),
      query: z.object({}).strict(),
      params: z.object({ code: referralCodeSchema }),
    }),
  ),
  asyncHandler(async (req, res) => {
    ensureEnabled();
    const affiliate = await Affiliate.findOne({
      referralCode: req.validated.params.code,
    });
    if (!affiliate) {
      throw new NotFoundError("Referral code was not found");
    }
    sendSuccess(res, {
      message: "Referral code",
      data: {
        referralCode: affiliate.referralCode,
        displayName: affiliate.displayName,
        currency: config.currency,
        minorUnitDigits: config.minorUnitDigits,
        product: {
          name: config.demoProductName,
          priceMinor: config.demoProductPriceMinor,
        },
      },
    });
  }),
);

router.post(
  "/orders",
  authRateLimiter,
  validate(
    z.object({
      body: z
        .object({
          referralCode: referralCodeSchema,
          customerName: textSchema(1, 80),
          customerEmail: emailSchema,
          idempotencyKey: z.string().uuid(),
        })
        .strict(),
      query: z.object({}).strict(),
      params: z.object({}).strict(),
    }),
  ),
  asyncHandler(async (req, res) => {
    ensureEnabled();
    const result = await createConversion({
      referralCode: req.validated.body.referralCode,
      externalOrderId: createExternalOrderId("demo"),
      orderAmountMinor: config.demoProductPriceMinor,
      customerEmail: req.validated.body.customerEmail,
      customerName: req.validated.body.customerName,
      source: "DEMO_CHECKOUT",
      idempotencyKey: req.validated.body.idempotencyKey,
    });
    const [referral, commission] = await Promise.all([
      Referral.findById(result.referral.id).populate(
        "affiliateId",
        "displayName referralCode",
      ),
      Commission.findById(result.commission.id).populate([
        { path: "referralId", select: "externalOrderId" },
        { path: "affiliateId", select: "displayName referralCode" },
      ]),
    ]);
    sendSuccess(res, {
      status: result.created ? 201 : 200,
      message: result.created
        ? "Demo order recorded"
        : "Demo order already recorded",
      data: {
        simulated: true,
        referral: presentReferral(referral),
        commission: presentCommission(commission),
      },
    });
  }),
);

export const demoRoutes = router;

function ensureEnabled() {
  if (!config.demoCheckoutEnabled) {
    throw new NotFoundError("Demo checkout is not available");
  }
}
