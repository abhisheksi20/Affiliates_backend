import { z } from "zod";
import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/apiResponse.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import {
  optionalTextSchema,
  paginationSchema,
  textSchema,
} from "../../validators/common.js";
import { Affiliate } from "../../models/Affiliate.js";
import { User } from "../../models/User.js";
import { Referral } from "../../models/Referral.js";
import { Commission } from "../../models/Commission.js";
import { Payout } from "../../models/Payout.js";
import { NotFoundError, ValidationError } from "../../errors/AppError.js";
import {
  presentAffiliate,
  presentCommission,
  presentPayout,
  presentReferral,
} from "../../utils/presenters.js";
import { buildPagination, sortFromQuery } from "../../utils/pagination.js";
import { config } from "../../config/env.js";

const router = Router();
router.use(authenticate, authorize("AFFILIATE"));

router.get(
  "/summary",
  asyncHandler(async (req, res) => {
    const affiliate = await requireAffiliate(req.user.id);
    const [referralCount, grouped] = await Promise.all([
      Referral.countDocuments({ affiliateId: affiliate._id }),
      Commission.aggregate([
        { $match: { affiliateId: affiliate._id } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            amountMinor: { $sum: "$amountMinor" },
          },
        },
      ]),
    ]);
    sendSuccess(res, {
      message: "Affiliate summary",
      data: {
        currency: config.currency,
        referralCode: affiliate.referralCode,
        referralUrl: `${config.referralBaseUrl}/r/${affiliate.referralCode}`,
        referralCount,
        ...amountsByStatus(grouped),
      },
    });
  }),
);

router.get(
  "/referral",
  asyncHandler(async (req, res) => {
    const affiliate = await requireAffiliate(req.user.id);
    sendSuccess(res, {
      message: "Referral code",
      data: {
        referralCode: affiliate.referralCode,
        referralUrl: `${config.referralBaseUrl}/r/${affiliate.referralCode}`,
      },
    });
  }),
);

router.patch(
  "/profile",
  validate(
    z.object({
      body: z
        .object({
          name: textSchema(2, 80).optional(),
          payoutLabel: optionalTextSchema(80),
        })
        .strict()
        .refine(
          (value) =>
            value.name !== undefined || value.payoutLabel !== undefined,
          {
            message: "Provide a name or payout label to update",
          },
        ),
      query: z.object({}).strict(),
      params: z.object({}).strict(),
    }),
  ),
  asyncHandler(async (req, res) => {
    const affiliate = await requireAffiliate(req.user.id);
    const { name, payoutLabel } = req.validated.body;
    if (name) {
      affiliate.displayName = name;
      await User.updateOne({ _id: req.user.id }, { $set: { name } });
    }
    if (payoutLabel !== undefined) {
      affiliate.payoutLabel = payoutLabel;
    }
    await affiliate.save();
    sendSuccess(res, {
      message: "Profile updated",
      data: presentAffiliate({
        ...affiliate.toObject(),
        id: affiliate.id,
        userId: { email: req.user.email },
      }),
    });
  }),
);

router.get(
  "/referrals",
  validate(listSchema()),
  asyncHandler(async (req, res) => {
    const affiliate = await requireAffiliate(req.user.id);
    const { page, limit, sort } = req.validated.query;
    const sortBy = requireSort(sort, ["createdAt", "orderAmountMinor"]);
    const filter = { affiliateId: affiliate._id };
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
      data: items.map((item) => presentReferral(item)),
      meta: buildPagination({ page, limit, total }),
    });
  }),
);

router.get(
  "/commissions",
  validate(
    listSchema(
      z
        .enum(["PENDING", "APPROVED", "IN_PAYOUT", "PAID", "REJECTED"])
        .optional(),
    ),
  ),
  asyncHandler(async (req, res) => {
    const affiliate = await requireAffiliate(req.user.id);
    const { page, limit, sort, status } = req.validated.query;
    const sortBy = requireSort(sort, ["createdAt", "amountMinor"]);
    const filter = { affiliateId: affiliate._id };
    if (status) filter.status = status;
    const [items, total] = await Promise.all([
      Commission.find(filter)
        .sort(sortBy)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate([
          { path: "referralId", select: "externalOrderId" },
          { path: "affiliateId", select: "displayName referralCode" },
        ]),
      Commission.countDocuments(filter),
    ]);
    sendSuccess(res, {
      message: "Commissions",
      data: items.map((item) => presentCommission(item)),
      meta: buildPagination({ page, limit, total }),
    });
  }),
);

router.get(
  "/payouts",
  validate(listSchema()),
  asyncHandler(async (req, res) => {
    const affiliate = await requireAffiliate(req.user.id);
    const { page, limit, sort } = req.validated.query;
    const sortBy = requireSort(sort, ["createdAt", "totalAmountMinor"]);
    const filter = { affiliateId: affiliate._id };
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

export const meRoutes = router;

function listSchema(status) {
  return z.object({
    body: z.object({}).strict(),
    params: z.object({}).strict(),
    query: paginationSchema.extend({
      status: status || z.undefined(),
    }),
  });
}

function requireSort(sort, allowlist) {
  const sortBy = sortFromQuery(sort, allowlist);
  if (!sortBy) {
    throw new ValidationError("Unsupported sort field");
  }
  return sortBy;
}

async function requireAffiliate(userId) {
  const affiliate = await Affiliate.findOne({ userId });
  if (!affiliate) {
    throw new NotFoundError("Affiliate profile not found");
  }
  return affiliate;
}

function amountsByStatus(grouped) {
  const read = (status) =>
    grouped.find((row) => row._id === status) || { count: 0, amountMinor: 0 };
  const pending = read("PENDING");
  const approved = read("APPROVED");
  const paid = read("PAID");
  return {
    pendingCount: pending.count,
    pendingAmountMinor: pending.amountMinor,
    approvedCount: approved.count,
    approvedAmountMinor: approved.amountMinor,
    paidCount: paid.count,
    paidAmountMinor: paid.amountMinor,
  };
}
