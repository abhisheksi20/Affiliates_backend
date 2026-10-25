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
  CAMPAIGN_STATUSES,
  COMMERCIAL_FIELDS,
  DESCRIPTIVE_FIELDS,
} from "./rules/campaign-editable-fields.js";
import { ELIGIBILITY_RULES } from "./rules/campaign-eligibility-rules.js";
import {
  createCampaign,
  getCampaign,
  listCampaignsForAdmin,
  listCampaignsForAffiliate,
  submitApplication,
  transitionCampaign,
  updateCampaign,
} from "../../services/campaigns.js";
import { presentCampaign } from "../../utils/presenters.js";

const router = Router();
router.use(authenticate);

const timestamp = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value));

const ruleSchema = z
  .object({
    type: z.enum(["MIN_ORDER_AMOUNT", "MIN_PRODUCT_PRICE"]),
    operator: z.enum(["GTE"]),
    valueMinor: z.number().int().min(1),
    enabled: z.boolean().optional(),
  })
  .strict();

const campaignFields = {
  name: textSchema(2, 80),
  summary: optionalTextSchema(160),
  description: optionalTextSchema(2000),
  category: optionalTextSchema(40),
  commissionType: z.enum(["PERCENTAGE", "FIXED"]),
  rateBps: z.number().int().min(1).max(10000).optional(),
  amountMinor: z.number().int().min(1).optional(),
  startsAt: timestamp,
  endsAt: timestamp.nullable().optional(),
  terms: optionalTextSchema(2000),
  eligibility: optionalTextSchema(500),
  eligibilityRules: z.array(ruleSchema).max(2).optional(),
};

const createSchema = z.object({
  body: z
    .object(campaignFields)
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
  "/form-metadata",
  authorize("ADMIN"),
  validate(
    z.object({
      body: z.object({}).strict(),
      params: z.object({}).strict(),
      query: z.object({}).strict(),
    }),
  ),
  asyncHandler(async (_req, res) => {
    sendSuccess(res, {
      message: "Campaign form metadata",
      data: {
        statuses: CAMPAIGN_STATUSES,
        descriptiveFields: DESCRIPTIVE_FIELDS,
        commercialFields: COMMERCIAL_FIELDS,
        rules: ELIGIBILITY_RULES,
      },
    });
  }),
);

router.get(
  "/",
  authorize("AFFILIATE", "ADMIN"),
  validate(
    z.object({
      body: z.object({}).strict(),
      params: z.object({}).strict(),
      query: paginationSchema.extend({
        status: z.enum(CAMPAIGN_STATUSES).optional(),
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
        .object({
          name: campaignFields.name.optional(),
          summary: campaignFields.summary,
          description: campaignFields.description,
          category: campaignFields.category,
          commissionType: campaignFields.commissionType.optional(),
          rateBps: campaignFields.rateBps,
          amountMinor: campaignFields.amountMinor,
          startsAt: campaignFields.startsAt.optional(),
          endsAt: campaignFields.endsAt,
          terms: campaignFields.terms,
          eligibility: campaignFields.eligibility,
          eligibilityRules: campaignFields.eligibilityRules,
        })
        .strict(),
      query: z.object({}).strict(),
      params: z.object({ id: objectIdSchema }),
    }),
  ),
  asyncHandler(async (req, res) => {
    sendSuccess(res, {
      message: "Campaign updated",
      data: await updateCampaign(req.validated.params.id, req.validated.body),
    });
  }),
);

for (const [path, status, message] of [
  ["publish", "PUBLISHED", "Campaign published"],
  ["pause", "PAUSED", "Campaign paused"],
  ["resume", "PUBLISHED", "Campaign resumed"],
  ["end", "ENDED", "Campaign ended"],
  ["archive", "ARCHIVED", "Campaign archived"],
]) {
  router.post(
    `/:id/${path}`,
    authorize("ADMIN"),
    validate(transitionSchema()),
    asyncHandler(async (req, res) => {
      sendSuccess(res, {
        message,
        data: await transitionCampaign(
          req.validated.params.id,
          status,
          req.validated.body.note,
        ),
      });
    }),
  );
}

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

function transitionSchema() {
  return z.object({
    body: z.object({ note: optionalTextSchema(500) }).strict(),
    query: z.object({}).strict(),
    params: z.object({ id: objectIdSchema }),
  });
}

export const campaignRoutes = router;
