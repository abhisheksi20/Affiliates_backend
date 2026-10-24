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
  textSchema,
} from "../../validators/common.js";
import { buildPagination } from "../../utils/pagination.js";
import {
  approveApplication,
  getAffiliateApplication,
  getApplicationForAdmin,
  getReferralLink,
  listAffiliateApplications,
  listApplicationsForAdmin,
  rejectApplication,
  searchApplicationFilter,
} from "../../services/campaigns.js";

const optionalInstant = (boundary) =>
  z
    .string()
    .optional()
    .superRefine((value, context) => {
      if (value && Number.isNaN(Date.parse(value))) {
        context.addIssue({ code: "custom", message: "Invalid date" });
      }
    })
    .transform((value) => {
      if (!value) {
        return undefined;
      }
      const parsed = new Date(value);
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        if (boundary === "end") {
          parsed.setUTCHours(23, 59, 59, 999);
        } else {
          parsed.setUTCHours(0, 0, 0, 0);
        }
      }
      return parsed;
    });

const listQuery = paginationSchema.extend({
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "WITHDRAWN"]).optional(),
  campaignId: objectIdSchema.optional(),
  search: optionalTextSchema(80),
  from: optionalInstant("start"),
  to: optionalInstant("end"),
});

const affiliateRouter = Router();
affiliateRouter.use(authenticate, authorize("AFFILIATE"));

affiliateRouter.get(
  "/",
  validate(
    z.object({
      body: z.object({}).strict(),
      params: z.object({}).strict(),
      query: listQuery.pick({
        page: true,
        limit: true,
        sort: true,
        status: true,
      }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const { page, limit, status } = req.validated.query;
    const result = await listAffiliateApplications(req.user.id, {
      page,
      limit,
      status,
    });
    sendSuccess(res, {
      message: "Campaign applications",
      data: result.items,
      meta: buildPagination({ page, limit, total: result.total }),
    });
  }),
);

affiliateRouter.get(
  "/:id",
  validate(idOnly()),
  asyncHandler(async (req, res) => {
    sendSuccess(res, {
      message: "Campaign application",
      data: await getAffiliateApplication(req.validated.params.id, req.user.id),
    });
  }),
);

affiliateRouter.get(
  "/:id/referral-link",
  validate(idOnly()),
  asyncHandler(async (req, res) => {
    sendSuccess(res, {
      message: "Referral link",
      data: await getReferralLink(req.validated.params.id, req.user.id),
    });
  }),
);

const adminRouter = Router();
adminRouter.use(authenticate, authorize("ADMIN"));

adminRouter.get(
  "/",
  validate(
    z.object({
      body: z.object({}).strict(),
      params: z.object({}).strict(),
      query: listQuery,
    }),
  ),
  asyncHandler(async (req, res) => {
    const { page, limit, ...filters } = req.validated.query;
    const filter = await searchApplicationFilter(filters);
    const result = await listApplicationsForAdmin(filter, { page, limit });
    sendSuccess(res, {
      message: "Campaign applications",
      data: result.items,
      meta: buildPagination({ page, limit, total: result.total }),
    });
  }),
);

adminRouter.get(
  "/:id",
  validate(idOnly()),
  asyncHandler(async (req, res) => {
    sendSuccess(res, {
      message: "Campaign application",
      data: await getApplicationForAdmin(req.validated.params.id),
    });
  }),
);

adminRouter.post(
  "/:id/approve",
  validate(
    z.object({
      body: z.object({ internalReviewNote: optionalTextSchema(500) }).strict(),
      query: z.object({}).strict(),
      params: z.object({ id: objectIdSchema }),
    }),
  ),
  asyncHandler(async (req, res) => {
    sendSuccess(res, {
      message: "Application approved",
      data: await approveApplication(
        req.validated.params.id,
        req.user.id,
        req.validated.body.internalReviewNote,
      ),
    });
  }),
);

adminRouter.post(
  "/:id/reject",
  validate(
    z.object({
      body: z.object({ reason: textSchema(3, 500) }).strict(),
      query: z.object({}).strict(),
      params: z.object({ id: objectIdSchema }),
    }),
  ),
  asyncHandler(async (req, res) => {
    sendSuccess(res, {
      message: "Application rejected",
      data: await rejectApplication(
        req.validated.params.id,
        req.user.id,
        req.validated.body.reason,
      ),
    });
  }),
);

function idOnly() {
  return z.object({
    body: z.object({}).strict(),
    query: z.object({}).strict(),
    params: z.object({ id: objectIdSchema }),
  });
}

export const affiliateApplicationRoutes = affiliateRouter;
export const adminApplicationRoutes = adminRouter;
