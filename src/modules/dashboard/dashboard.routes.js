import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/apiResponse.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { Affiliate } from "../../models/Affiliate.js";
import { Commission } from "../../models/Commission.js";
import { Payout } from "../../models/Payout.js";
import { config } from "../../config/env.js";

const router = Router();
router.use(authenticate, authorize("AFFILIATE_MANAGER", "FINANCE", "ADMIN"));

router.get(
  "/summary",
  asyncHandler(async (_req, res) => {
    const [affiliateCount, grouped, paidPayouts] = await Promise.all([
      Affiliate.countDocuments(),
      Commission.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            amountMinor: { $sum: "$amountMinor" },
          },
        },
      ]),
      Payout.countDocuments({ status: "PAID" }),
    ]);
    const read = (status) =>
      grouped.find((row) => row._id === status) || { count: 0, amountMinor: 0 };
    const pending = read("PENDING");
    const approved = read("APPROVED");
    const paid = read("PAID");
    sendSuccess(res, {
      message: "Operations summary",
      data: {
        currency: config.currency,
        affiliateCount,
        pendingCount: pending.count,
        pendingAmountMinor: pending.amountMinor,
        approvedCount: approved.count,
        approvedAmountMinor: approved.amountMinor,
        paidCount: paid.count,
        paidAmountMinor: paid.amountMinor,
        paidPayouts,
      },
    });
  }),
);

export const dashboardRoutes = router;
