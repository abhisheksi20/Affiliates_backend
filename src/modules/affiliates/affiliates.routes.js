import { z } from "zod";
import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/apiResponse.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import {
  objectIdSchema,
  optionalTextSchema,
  paginationSchema,
} from "../../validators/common.js";
import { Affiliate } from "../../models/Affiliate.js";
import { User } from "../../models/User.js";
import { Commission } from "../../models/Commission.js";
import { NotFoundError, ValidationError } from "../../errors/AppError.js";
import { presentAffiliate, presentCommission } from "../../utils/presenters.js";
import { buildPagination, sortFromQuery } from "../../utils/pagination.js";

const router = Router();
router.use(authenticate, authorize("AFFILIATE_MANAGER", "FINANCE", "ADMIN"));

router.get(
  "/",
  validate(
    z.object({
      body: z.object({}).strict(),
      params: z.object({}).strict(),
      query: paginationSchema.extend({
        search: optionalTextSchema(80),
      }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const { page, limit, sort, search } = req.validated.query;
    const filter = await searchFilter(search);
    const sortBy = sortFromQuery(sort, ["createdAt", "displayName"]);
    if (!sortBy) {
      throw new ValidationError("Unsupported sort field");
    }
    const [items, total] = await Promise.all([
      Affiliate.find(filter)
        .sort(sortBy)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("userId", "email name"),
      Affiliate.countDocuments(filter),
    ]);
    sendSuccess(res, {
      message: "Affiliates",
      data: items.map((item) => presentAffiliate(item)),
      meta: buildPagination({ page, limit, total }),
    });
  }),
);

router.get(
  "/:id",
  validate(
    z.object({
      body: z.object({}).strict(),
      query: z.object({}).strict(),
      params: z.object({ id: objectIdSchema }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const affiliate = await Affiliate.findById(
      req.validated.params.id,
    ).populate("userId", "email name");
    if (!affiliate) {
      throw new NotFoundError("Affiliate not found");
    }
    const commissions = await Commission.find({ affiliateId: affiliate._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate([
        { path: "referralId", select: "externalOrderId" },
        {
          path: "affiliateId",
          select: "displayName referralCode userId",
          populate: { path: "userId", select: "email" },
        },
      ]);
    sendSuccess(res, {
      message: "Affiliate",
      data: {
        affiliate: presentAffiliate(affiliate),
        commissions: commissions.map((item) => presentCommission(item)),
      },
    });
  }),
);

export const affiliateRoutes = router;

async function searchFilter(search) {
  if (!search) {
    return {};
  }
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const users = await User.find({
    role: "AFFILIATE",
    $or: [
      { name: new RegExp(escaped, "i") },
      { email: new RegExp(escaped, "i") },
    ],
  }).select("_id");
  return {
    $or: [
      { displayName: new RegExp(escaped, "i") },
      { referralCode: new RegExp(escaped, "i") },
      { userId: { $in: users.map((user) => user._id) } },
    ],
  };
}
