import { z } from "zod";
import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/apiResponse.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import {
  objectIdSchema,
  paginationSchema,
  referralCodeSchema,
  emailSchema,
  textSchema,
} from "../../validators/common.js";
import { createConversion } from "../../services/conversions.js";
import { decideCommission } from "../../services/commissions.js";
import { processPayout } from "../../services/payouts.js";
import {
  presentCommission,
  presentPayout,
  presentReferral,
} from "../../utils/presenters.js";
import { Referral } from "../../models/Referral.js";
import { Commission } from "../../models/Commission.js";
import { Payout } from "../../models/Payout.js";
import { buildPagination, sortFromQuery } from "../../utils/pagination.js";
import { NotFoundError, ValidationError } from "../../errors/AppError.js";
import { config } from "../../config/env.js";

const router = Router();
router.use(authenticate);
const staff = authorize("AFFILIATE_MANAGER", "FINANCE", "ADMIN");
const managers = authorize("AFFILIATE_MANAGER", "ADMIN");
const finance = authorize("FINANCE", "ADMIN");

const empty = { query: z.object({}).strict(), params: z.object({}).strict() };

router.post(
  "/conversions",
  managers,
  validate(
    z.object({
      body: z
        .object({
          referralCode: referralCodeSchema,
          externalOrderId: textSchema(1, 64),
          orderAmountMinor: z.number().int().positive().max(10_000_000_000),
          customerEmail: emailSchema,
          customerName: textSchema(1, 80).optional(),
        })
        .strict(),
      ...empty,
    }),
  ),
  asyncHandler(async (req, res) => {
    const result = await createConversion({
      ...req.validated.body,
      source: "STAFF",
      createdBy: req.user.id,
    });
    sendSuccess(res, {
      status: result.created ? 201 : 200,
      message: result.created
        ? "Conversion recorded"
        : "Conversion already recorded",
      data: {
        referral: presentReferral(await hydrateReferral(result.referral.id), {
          includeCustomer: true,
        }),
        commission: result.commission
          ? presentCommission(await hydrateCommission(result.commission.id))
          : null,
        eligible: result.eligible !== false,
      },
    });
  }),
);

router.get(
  "/referrals",
  staff,
  validate(
    z.object({
      body: z.object({}).strict(),
      params: z.object({}).strict(),
      query: paginationSchema.extend({
        affiliateId: objectIdSchema.optional(),
      }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const { page, limit, sort, affiliateId } = req.validated.query;
    const filter = affiliateId ? { affiliateId } : {};
    const sortBy = requireSort(sort, ["createdAt", "orderAmountMinor"]);
    const [items, total] = await Promise.all([
      Referral.find(filter)
        .sort(sortBy)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("affiliateId", "displayName referralCode"),
      Referral.countDocuments(filter),
    ]);
    sendSuccess(res, {
      message: "Referrals",
      data: items.map((item) =>
        presentReferral(item, { includeCustomer: true }),
      ),
      meta: buildPagination({ page, limit, total }),
    });
  }),
);

router.get(
  "/commissions",
  staff,
  validate(
    z.object({
      body: z.object({}).strict(),
      params: z.object({}).strict(),
      query: paginationSchema.extend({
        status: z
          .enum(["PENDING", "APPROVED", "IN_PAYOUT", "PAID", "REJECTED"])
          .optional(),
        affiliateId: objectIdSchema.optional(),
      }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const { page, limit, sort, status, affiliateId } = req.validated.query;
    const filter = {};
    if (status) filter.status = status;
    if (affiliateId) filter.affiliateId = affiliateId;
    const data = await listCommissions(filter, { page, limit, sort });
    sendSuccess(res, { message: "Commissions", ...data });
  }),
);

router.post(
  "/commissions/:id/approve",
  managers,
  validate(
    z.object({
      body: z.object({}).strict(),
      query: z.object({}).strict(),
      params: z.object({ id: objectIdSchema }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const commission = await decideCommission(
      req.validated.params.id,
      req.user.id,
      "APPROVED",
    );
    sendSuccess(res, {
      message: "Commission approved",
      data: presentCommission(await hydrateCommission(commission.id)),
    });
  }),
);

router.post(
  "/commissions/:id/reject",
  managers,
  validate(
    z.object({
      body: z
        .object({
          reason: textSchema(3, 500),
        })
        .strict(),
      query: z.object({}).strict(),
      params: z.object({ id: objectIdSchema }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const commission = await decideCommission(
      req.validated.params.id,
      req.user.id,
      "REJECTED",
      req.validated.body.reason,
    );
    sendSuccess(res, {
      message: "Commission rejected",
      data: presentCommission(await hydrateCommission(commission.id)),
    });
  }),
);

router.get(
  "/payouts/eligible",
  finance,
  validate(
    z.object({
      body: z.object({}).strict(),
      params: z.object({}).strict(),
      query: z.object({ affiliateId: objectIdSchema }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const commissions = await Commission.find({
      affiliateId: req.validated.query.affiliateId,
      status: "APPROVED",
      payoutId: null,
    })
      .sort({ createdAt: 1 })
      .populate(commissionPopulate());
    const totalAmountMinor = commissions.reduce(
      (sum, commission) => sum + commission.amountMinor,
      0,
    );
    sendSuccess(res, {
      message: "Eligible commissions",
      data: {
        currency: config.currency,
        totalAmountMinor,
        commissions: commissions.map((item) => presentCommission(item)),
      },
    });
  }),
);

router.post(
  "/payouts",
  finance,
  validate(
    z.object({
      body: z
        .object({
          affiliateId: objectIdSchema,
          commissionIds: z.array(objectIdSchema).min(1).max(50),
          idempotencyKey: z.string().uuid(),
        })
        .strict()
        .superRefine((value, ctx) => {
          if (
            new Set(value.commissionIds).size !== value.commissionIds.length
          ) {
            ctx.addIssue({
              code: "custom",
              path: ["commissionIds"],
              message: "Duplicate commissions are not allowed",
            });
          }
        }),
      ...empty,
    }),
  ),
  asyncHandler(async (req, res) => {
    const { payout, created } = await processPayout({
      ...req.validated.body,
      actorId: req.user.id,
    });
    const hydrated = await Payout.findById(payout.id).populate(
      "affiliateId",
      "displayName referralCode",
    );
    sendSuccess(res, {
      status: created ? 201 : 200,
      message: created
        ? "Simulated payout completed"
        : "Payout already processed",
      data: presentPayout(hydrated),
    });
  }),
);

router.get(
  "/payouts",
  finance,
  validate(
    z.object({
      body: z.object({}).strict(),
      params: z.object({}).strict(),
      query: paginationSchema.extend({
        status: z.enum(["PROCESSING", "PAID"]).optional(),
        affiliateId: objectIdSchema.optional(),
      }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const { page, limit, sort, status, affiliateId } = req.validated.query;
    const filter = {};
    if (status) filter.status = status;
    if (affiliateId) filter.affiliateId = affiliateId;
    const sortBy = requireSort(sort, ["createdAt", "totalAmountMinor"]);
    const [items, total] = await Promise.all([
      Payout.find(filter)
        .sort(sortBy)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("affiliateId", "displayName referralCode"),
      Payout.countDocuments(filter),
    ]);
    sendSuccess(res, {
      message: "Payouts",
      data: items.map((item) => presentPayout(item)),
      meta: buildPagination({ page, limit, total }),
    });
  }),
);

router.get(
  "/payouts/:id",
  finance,
  validate(
    z.object({
      body: z.object({}).strict(),
      query: z.object({}).strict(),
      params: z.object({ id: objectIdSchema }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const payout = await Payout.findById(req.validated.params.id).populate(
      "affiliateId",
      "displayName referralCode",
    );
    if (!payout) {
      throw new NotFoundError("Payout not found");
    }
    sendSuccess(res, { message: "Payout", data: presentPayout(payout) });
  }),
);

export const operationsRoutes = router;

function requireSort(sort, allowlist) {
  const sortBy = sortFromQuery(sort, allowlist);
  if (!sortBy) {
    throw new ValidationError("Unsupported sort field");
  }
  return sortBy;
}

function commissionPopulate() {
  return [
    { path: "referralId", select: "externalOrderId" },
    {
      path: "affiliateId",
      select: "displayName referralCode userId",
      populate: { path: "userId", select: "email" },
    },
  ];
}

async function listCommissions(filter, { page, limit, sort }) {
  const sortBy = requireSort(sort, ["createdAt", "amountMinor"]);
  const [items, total] = await Promise.all([
    Commission.find(filter)
      .sort(sortBy)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(commissionPopulate()),
    Commission.countDocuments(filter),
  ]);
  return {
    data: items.map((item) => presentCommission(item)),
    meta: buildPagination({ page, limit, total }),
  };
}

async function hydrateCommission(id) {
  return Commission.findById(id).populate(commissionPopulate());
}

async function hydrateReferral(id) {
  return Referral.findById(id).populate(
    "affiliateId",
    "displayName referralCode",
  );
}
