import { config } from "../config/env.js";
import { Affiliate } from "../models/Affiliate.js";
import { User } from "../models/User.js";
import { Campaign } from "../models/Campaign.js";
import { CampaignApplication } from "../models/CampaignApplication.js";
import { CampaignLink } from "../models/CampaignLink.js";
import { ConflictError, NotFoundError, ValidationError } from "../errors/AppError.js";
import { campaignIsOpen } from "../utils/campaignRules.js";
import {
  assertEditableUpdate,
  canTransition,
} from "../modules/campaigns/rules/campaign-editable-fields.js";
import { validateEligibilityRules } from "../modules/campaigns/rules/campaign-rule-validation.js";
import { generateReferralCode } from "../utils/referralCode.js";
import {
  presentCampaign,
  presentCampaignApplication,
} from "../utils/presenters.js";

const BLOCKING_STATUSES = ["PENDING", "APPROVED"];

export async function requireAffiliateForUser(userId) {
  const affiliate = await Affiliate.findOne({ userId });
  if (!affiliate) {
    throw new NotFoundError("Affiliate profile was not found");
  }
  return affiliate;
}

export async function createCampaign(input, adminId) {
  const ruleErrors = validateEligibilityRules(input.eligibilityRules || []);
  if (ruleErrors.length > 0) {
    throw new ValidationError("The eligibility rules are invalid", ruleErrors);
  }
  return Campaign.create({
    name: input.name,
    summary: input.summary || "",
    description: input.description || "",
    category: input.category || "",
    commissionType: input.commissionType,
    rateBps: input.commissionType === "PERCENTAGE" ? input.rateBps : undefined,
    amountMinor: input.commissionType === "FIXED" ? input.amountMinor : undefined,
    currency: config.currency,
    startsAt: input.startsAt,
    endsAt: input.endsAt || null,
    status: "DRAFT",
    terms: input.terms || "",
    eligibility: input.eligibility || "",
    eligibilityRules: input.eligibilityRules || [],
    createdBy: adminId,
  });
}

export async function updateCampaign(id, body) {
  const campaign = await Campaign.findById(id);
  if (!campaign) {
    throw new NotFoundError("Campaign not found");
  }
  const blocked = assertEditableUpdate(campaign.status, body);
  if (blocked.length > 0) {
    throw new ValidationError("These fields cannot be changed", blocked.map((field) => ({
      path: field,
      message: "This field is locked for the current campaign status",
    })));
  }
  if (body.eligibilityRules) {
    const errors = validateEligibilityRules(body.eligibilityRules);
    if (errors.length > 0) {
      throw new ValidationError("The eligibility rules are invalid", errors);
    }
  }
  Object.assign(campaign, body);
  if (body.endsAt === undefined && "endsAt" in body) {
    campaign.endsAt = null;
  }
  await campaign.save();
  return presentCampaign(campaign);
}

export async function transitionCampaign(id, nextStatus, note = "") {
  const campaign = await Campaign.findById(id);
  if (!campaign) {
    throw new NotFoundError("Campaign not found");
  }
  if (!canTransition(campaign.status, nextStatus)) {
    throw new ConflictError(
      "This campaign cannot move to that status",
      "INVALID_STATE",
    );
  }
  if (nextStatus === "PUBLISHED" && campaign.status === "DRAFT") {
    assertPublishable(campaign);
  }
  campaign.status = nextStatus;
  campaign.statusNote = note || "";
  await campaign.save();
  return presentCampaign(campaign);
}

export async function listCampaignsForAdmin({ page, limit, status }) {
  const filter = status ? { status } : {};
  const [items, total] = await Promise.all([
    Campaign.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Campaign.countDocuments(filter),
  ]);
  return { items: items.map((item) => presentCampaign(item)), total };
}

export async function listCampaignsForAffiliate(userId, { page, limit }) {
  const affiliate = await requireAffiliateForUser(userId);
  const now = new Date();
  const filter = {
    status: "PUBLISHED",
    startsAt: { $lte: now },
    $or: [{ endsAt: null }, { endsAt: { $gte: now } }],
  };
  const [items, total] = await Promise.all([
    Campaign.find(filter)
      .sort({ startsAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Campaign.countDocuments(filter),
  ]);
  const applications = await latestApplications(
    affiliate._id,
    items.map((item) => item._id),
  );
  return {
    items: items.map((item) =>
      withAffiliateAccess(item, applications.get(String(item._id)) || null),
    ),
    total,
  };
}

export async function getCampaign(id, user) {
  const campaign = await Campaign.findById(id);
  if (!campaign) {
    throw new NotFoundError("Campaign not found");
  }
  if (user.role === "ADMIN") {
    return presentCampaign(campaign);
  }
  const affiliate = await requireAffiliateForUser(user.id);
  const application = await CampaignApplication.findOne({
    affiliateId: affiliate._id,
    campaignId: campaign._id,
  }).sort({ requestedAt: -1 });
  if (!campaignIsOpen(campaign) && !application) {
    throw new NotFoundError("Campaign not found");
  }
  return withAffiliateAccess(campaign, application);
}

export async function submitApplication({ campaignId, userId, message }) {
  const affiliate = await requireAffiliateForUser(userId);
  const campaign = await Campaign.findById(campaignId);
  if (!campaign || !campaignIsOpen(campaign)) {
    throw new ValidationError("This campaign is not open for applications");
  }
  const blocking = await CampaignApplication.findOne({
    affiliateId: affiliate._id,
    campaignId: campaign._id,
    status: { $in: BLOCKING_STATUSES },
  });
  if (blocking) {
    throw new ConflictError(
      blocking.status === "APPROVED"
        ? "You are already approved for this campaign"
        : "You already have a pending application for this campaign",
    );
  }

  try {
    const application = await CampaignApplication.create({
      affiliateId: affiliate._id,
      campaignId: campaign._id,
      status: "PENDING",
      affiliateMessage: message || "",
      requestedAt: new Date(),
    });
    application.campaignId = campaign;
    return presentCampaignApplication(application);
  } catch (error) {
    if (error?.code === 11000) {
      throw new ConflictError(
        "You already have an application for this campaign",
      );
    }
    throw error;
  }
}

export async function listAffiliateApplications(userId, { page, limit, status }) {
  const affiliate = await requireAffiliateForUser(userId);
  const filter = { affiliateId: affiliate._id };
  if (status) {
    filter.status = status;
  }
  const [items, total] = await Promise.all([
    CampaignApplication.find(filter)
      .sort({ requestedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("campaignId"),
    CampaignApplication.countDocuments(filter),
  ]);
  const links = await linksByApplication(items.map((item) => item._id));
  return {
    items: items.map((item) =>
      presentCampaignApplication(item, {
        link: links.get(String(item._id)) || null,
      }),
    ),
    total,
  };
}

export async function getAffiliateApplication(applicationId, userId) {
  const affiliate = await requireAffiliateForUser(userId);
  const application = await CampaignApplication.findOne({
    _id: applicationId,
    affiliateId: affiliate._id,
  }).populate("campaignId");
  if (!application) {
    throw new NotFoundError("Application not found");
  }
  const link = await CampaignLink.findOne({ applicationId: application._id });
  return presentCampaignApplication(application, { link });
}

export async function getReferralLink(applicationId, userId) {
  const affiliate = await requireAffiliateForUser(userId);
  const application = await CampaignApplication.findOne({
    _id: applicationId,
    affiliateId: affiliate._id,
  });
  if (!application) {
    throw new NotFoundError("Application not found");
  }
  if (application.status !== "APPROVED") {
    throw new ConflictError(
      "A referral link is available after the application is approved",
      "INVALID_STATE",
    );
  }
  const campaign = await Campaign.findById(application.campaignId);
  if (!campaignIsOpen(campaign)) {
    throw new ConflictError(
      "This campaign is not open for promotion",
      "INVALID_STATE",
    );
  }
  const link = await ensureCampaignLink(application);
  return {
    code: link.code,
    referralUrl: `${config.referralBaseUrl}/r/${link.code}`,
    campaignId: String(application.campaignId),
    affiliateId: String(application.affiliateId),
  };
}

export async function listApplicationsForAdmin(filter, { page, limit }) {
  const [items, total] = await Promise.all([
    CampaignApplication.find(filter)
      .sort({ requestedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(adminPopulation()),
    CampaignApplication.countDocuments(filter),
  ]);
  return {
    items: items.map((item) =>
      presentCampaignApplication(item, { audience: "admin" }),
    ),
    total,
  };
}

export async function getApplicationForAdmin(id) {
  const application = await CampaignApplication.findById(id).populate(
    adminPopulation(),
  );
  if (!application) {
    throw new NotFoundError("Application not found");
  }
  return presentCampaignApplication(application, { audience: "admin" });
}

export async function approveApplication(id, reviewerId, note = "") {
  const application = await CampaignApplication.findOneAndUpdate(
    { _id: id, status: "PENDING" },
    {
      $set: {
        status: "APPROVED",
        reviewedAt: new Date(),
        reviewedBy: reviewerId,
        internalReviewNote: note || "",
        decisionReason: "",
      },
    },
    { new: true },
  );
  if (!application) {
    await rejectSecondDecision(id);
  }
  await ensureCampaignLink(application);
  return getApplicationForAdmin(application.id);
}

export async function rejectApplication(id, reviewerId, reason) {
  const application = await CampaignApplication.findOneAndUpdate(
    { _id: id, status: "PENDING" },
    {
      $set: {
        status: "REJECTED",
        reviewedAt: new Date(),
        reviewedBy: reviewerId,
        decisionReason: reason,
      },
    },
    { new: true },
  );
  if (!application) {
    await rejectSecondDecision(id);
  }
  return getApplicationForAdmin(application.id);
}

export async function resolvePromotionCode(code) {
  const normalized = code.toUpperCase();
  const link = await CampaignLink.findOne({ code: normalized });
  if (link) {
    const [affiliate, campaign, application] = await Promise.all([
      Affiliate.findById(link.affiliateId).populate("userId", "email name"),
      Campaign.findById(link.campaignId),
      CampaignApplication.findById(link.applicationId),
    ]);
    if (
      !affiliate?.userId ||
      !campaign ||
      !application ||
      application.status !== "APPROVED"
    ) {
      throw new NotFoundError("Referral code was not found");
    }
    if (!campaignIsOpen(campaign)) {
      throw new ValidationError("This campaign is not open for promotion");
    }
    return { affiliate, campaign, code: link.code };
  }

  throw new NotFoundError("Referral code was not found");
}

export async function searchApplicationFilter({
  status,
  campaignId,
  search,
  from,
  to,
}) {
  const filter = {};
  if (status) {
    filter.status = status;
  }
  if (campaignId) {
    filter.campaignId = campaignId;
  }
  if (from || to) {
    filter.requestedAt = {};
    if (from) {
      filter.requestedAt.$gte = from;
    }
    if (to) {
      filter.requestedAt.$lte = to;
    }
  }
  if (!search) {
    return filter;
  }

  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(escaped, "i");
  const [users, campaigns] = await Promise.all([
    User.find({
      $or: [{ name: pattern }, { email: pattern }],
    }).select("_id"),
    Campaign.find({ name: pattern }).select("_id"),
  ]);
  const affiliates = await Affiliate.find({
    $or: [
      { displayName: pattern },
      { userId: { $in: users.map((user) => user._id) } },
    ],
  }).select("_id");
  filter.$or = [
    { affiliateId: { $in: affiliates.map((item) => item._id) } },
    { campaignId: { $in: campaigns.map((item) => item._id) } },
  ];
  return filter;
}

function withAffiliateAccess(campaign, application) {
  const open = campaignIsOpen(campaign);
  const blocking =
    application && BLOCKING_STATUSES.includes(application.status);
  return {
    ...presentCampaign(campaign),
    canApply: open && !blocking,
    canReapply: application?.status === "REJECTED" && open,
    application: application
      ? {
          id: application.id,
          status: application.status,
          requestedAt: application.requestedAt,
          reviewedAt: application.reviewedAt,
          decisionReason: application.decisionReason || "",
        }
      : null,
  };
}

async function latestApplications(affiliateId, campaignIds) {
  const rows = await CampaignApplication.find({
    affiliateId,
    campaignId: { $in: campaignIds },
  }).sort({ requestedAt: -1 });
  const latest = new Map();
  for (const row of rows) {
    const key = String(row.campaignId);
    if (!latest.has(key)) {
      latest.set(key, row);
    }
  }
  return latest;
}

async function linksByApplication(ids) {
  const links = await CampaignLink.find({ applicationId: { $in: ids } });
  return new Map(links.map((link) => [String(link.applicationId), link]));
}

function adminPopulation() {
  return [
    { path: "campaignId" },
    { path: "reviewedBy", select: "name email" },
    {
      path: "affiliateId",
      select: "displayName referralCode payoutLabel userId createdAt",
      populate: { path: "userId", select: "name email" },
    },
  ];
}

async function ensureCampaignLink(application) {
  const existing = await CampaignLink.findOne({
    applicationId: application._id,
  });
  if (existing) {
    return existing;
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateReferralCode(12);
    const usedByAffiliate = await Affiliate.exists({ referralCode: code });
    if (usedByAffiliate) {
      continue;
    }
    try {
      return await CampaignLink.create({
        applicationId: application._id,
        affiliateId: application.affiliateId,
        campaignId: application.campaignId,
        code,
      });
    } catch (error) {
      if (error?.code !== 11000) {
        throw error;
      }
      const saved = await CampaignLink.findOne({
        applicationId: application._id,
      });
      if (saved) {
        return saved;
      }
    }
  }
  throw new ConflictError("Could not create a referral link");
}

function assertPublishable(campaign) {
  const errors = [];
  if (!campaign.name || campaign.name.trim().length < 2) {
    errors.push({ path: "name", message: "Enter a campaign name" });
  }
  if (!campaign.startsAt) {
    errors.push({ path: "startsAt", message: "Choose a start date" });
  }
  if (campaign.endsAt && campaign.endsAt <= campaign.startsAt) {
    errors.push({ path: "endsAt", message: "End date must be after the start date" });
  }
  if (campaign.commissionType === "PERCENTAGE" && !campaign.rateBps) {
    errors.push({ path: "rateBps", message: "Enter a commission rate" });
  }
  if (campaign.commissionType === "FIXED" && !campaign.amountMinor) {
    errors.push({ path: "amountMinor", message: "Enter a commission amount" });
  }
  errors.push(...validateEligibilityRules(campaign.eligibilityRules));
  if (errors.length > 0) {
    throw new ValidationError("This campaign is not ready to publish", errors);
  }
}

async function rejectSecondDecision(id) {
  const existing = await CampaignApplication.findById(id);
  if (!existing) {
    throw new NotFoundError("Application not found");
  }
  throw new ConflictError(
    "This application has already been reviewed",
    "INVALID_STATE",
  );
}
