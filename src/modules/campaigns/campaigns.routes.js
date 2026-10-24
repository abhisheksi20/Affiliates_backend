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
  createCampaign,
  getCampaign,
  listCampaignsForAdmin,
  listCampaignsForAffiliate,
  setCampaignStatus,
  submitApplication,
} from "../../services/campaigns.js";
import { presentCampaign } from "../../utils/presenters.js";

const router = Router();
router.use(authenticate);

const timestamp = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value));

const createSchema = z.object({
  body: z
    .object({
      name: textSchema(2, 80),
      summary: optionalTextSchema(160),
      description: optionalTextSchema(2000),
      category: optionalTextSchema(40),
      commissionType: z.enum(["PERCENTAGE", "FIXED"]),
      rateBps: z.number().int().min(1).max(10000).optional(),
      amountMinor: z.number().int().min(1).optional(),
      startsAt: timestamp,
      endsAt: timestamp.optional(),
      status: z.enum(["DRAFT", "ACTIVE", "INACTIVE"]).optional(),
      terms: optionalTextSchema(2000),
      eligibility: optionalTextSchema(500),
    })
    .strict()
    .superRefine((value, context) => {
      if (value.commissionType === "PERCENTAGE" && value.rateBps == null) {
        context.addIssue({
          code: "custom",
          path: ["rateBps"],
          message: "Enter a commission rate",
        });
      }
      if (value.commissionType === "FIXED" && value.amountMinor == null) {
        context.addIssue({
          code: "custom",
          path: ["amountMinor"],
          message: "Enter a commission amount",
        });
      }
      if (value.endsAt && value.endsAt <= value.startsAt) {
        context.addIssue({
          code: "custom",
          path: ["endsAt"],
          message: "End date must be after the start date",
        });
      }
    }),
  query: z.object({}).strict(),
  params: z.object({}).strict(),
});

router.get(
  "/",
  authorize("AFFILIATE", "ADMIN"),
  validate(
    z.object({
      body: z.object({}).strict(),
      params: z.object({}).strict(),
      query: paginationSchema.extend({
        status: z.enum(["DRAFT", "ACTIVE", "INACTIVE"]).optional(),
      }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const { page, limit, status } = req.validated.query;
    const result =
      req.user.role === "ADMIN"
        ? await listCampaignsForAdmin({ page, limit, status })
        : await listCampaignsForAffiliate(req.user.id, { page, limit });
    sendSuccess(res, {
      message: "Campaigns",
      data: result.items,
      meta: buildPagination({ page, limit, total: result.total }),
    });
  }),
);

router.post(
  "/",
  authorize("ADMIN"),
  validate(createSchema),
  asyncHandler(async (req, res) => {
    const campaign = await createCampaign(req.validated.body, req.user.id);
    sendSuccess(res, {
      status: 201,
      message: "Campaign created",
      data: presentCampaign(campaign),
    });
  }),
);

router.get(
  "/:id",
  authorize("AFFILIATE", "ADMIN"),
  validate(
    z.object({
      body: z.object({}).strict(),
      query: z.object({}).strict(),
      params: z.object({ id: objectIdSchema }),
    }),
  ),
  asyncHandler(async (req, res) => {
    sendSuccess(res, {
      message: "Campaign",
      data: await getCampaign(req.validated.params.id, req.user),
    });
  }),
);

router.patch(
  "/:id",
  authorize("ADMIN"),
  validate(
    z.object({
      body: z
        .object({ status: z.enum(["DRAFT", "ACTIVE", "INACTIVE"]) })
        .strict(),
      query: z.object({}).strict(),
      params: z.object({ id: objectIdSchema }),
    }),
  ),
  asyncHandler(async (req, res) => {
    sendSuccess(res, {
      message: "Campaign updated",
      data: await setCampaignStatus(
        req.validated.params.id,
        req.validated.body.status,
      ),
    });
  }),
);

router.post(
  "/:id/applications",
  authorize("AFFILIATE"),
  validate(
    z.object({
      body: z.object({ affiliateMessage: optionalTextSchema(500) }).strict(),
      query: z.object({}).strict(),
      params: z.object({ id: objectIdSchema }),
    }),
  ),
  asyncHandler(async (req, res) => {
    const application = await submitApplication({
      campaignId: req.validated.params.id,
      userId: req.user.id,
      message: req.validated.body.affiliateMessage,
    });
    sendSuccess(res, {
      status: 201,
      message: "Application submitted",
      data: application,
    });
  }),
);

export const campaignRoutes = router;
