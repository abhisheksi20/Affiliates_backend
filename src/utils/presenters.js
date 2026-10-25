import { config } from "../config/env.js";
import { campaignIsOpen } from "./campaignRules.js";
import { describeRule } from "../modules/campaigns/rules/campaign-eligibility-rules.js";
import {
  canonicalStatus,
  editableFieldsFor,
} from "../modules/campaigns/rules/campaign-editable-fields.js";
import { maskDestination } from "./money.js";

export function presentUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export function presentAffiliate(affiliate, { includeEmail = true } = {}) {
  const user =
    affiliate.userId && affiliate.userId.email ? affiliate.userId : null;
  return {
    id: affiliate.id,
    name: affiliate.displayName,
    email: includeEmail ? user?.email || null : undefined,
    referralCode: affiliate.referralCode,
    payoutLabel: affiliate.payoutLabel || "",
    createdAt: affiliate.createdAt,
  };
}

export function presentReferral(referral, { includeCustomer = false } = {}) {
  const affiliate = referral.affiliateId?.referralCode
    ? referral.affiliateId
    : null;
  return {
    id: referral.id,
    externalOrderId: referral.externalOrderId,
    orderAmountMinor: referral.orderAmountMinor,
    currency: referral.currency,
    customerName: includeCustomer ? referral.customerName : undefined,
    customerEmail: includeCustomer ? referral.customerEmail : undefined,
    source: referral.source,
    eligible: referral.eligible !== false,
    campaignId: referral.campaignId ? String(referral.campaignId) : null,
    affiliate: affiliate
      ? {
          id: affiliate.id,
          name: affiliate.displayName,
          referralCode: affiliate.referralCode,
        }
      : { id: referral.affiliateId?.toString?.() || referral.affiliateId },
    createdAt: referral.createdAt,
  };
}

export function presentCommission(commission) {
  const referral = commission.referralId?.externalOrderId
    ? commission.referralId
    : null;
  const affiliate = commission.affiliateId?.referralCode
    ? commission.affiliateId
    : null;
  return {
    id: commission.id,
    status: commission.status,
    orderAmountMinor: commission.orderAmountMinor,
    amountMinor: commission.amountMinor,
    rateBps: commission.rateBps,
    commissionType: commission.commissionType || "PERCENTAGE",
    campaignId: commission.campaignId ? String(commission.campaignId) : null,
    currency: commission.currency,
    rejectionReason: commission.rejectionReason || "",
    approvedAt: commission.approvedAt,
    rejectedAt: commission.rejectedAt,
    externalOrderId: referral?.externalOrderId || null,
    affiliate: affiliate
      ? {
          id: affiliate.id,
          name: affiliate.displayName,
          referralCode: affiliate.referralCode,
          email: affiliate.userId?.email || null,
        }
      : { id: commission.affiliateId?.toString?.() || commission.affiliateId },
    createdAt: commission.createdAt,
  };
}

export function presentPayout(payout) {
  const affiliate = payout.affiliateId?.referralCode
    ? payout.affiliateId
    : null;
  return {
    id: payout.id,
    status: payout.status,
    totalAmountMinor: payout.totalAmountMinor,
    currency: payout.currency,
    commissionCount: payout.commissionIds.length,
    commissionIds: payout.commissionIds.map((id) => id.toString()),
    destination: maskDestination(payout.destinationSnapshot),
    providerReference: payout.providerReference || "",
    simulated: true,
    affiliate: affiliate
      ? {
          id: affiliate.id,
          name: affiliate.displayName,
          referralCode: affiliate.referralCode,
        }
      : { id: payout.affiliateId?.toString?.() || payout.affiliateId },
    createdAt: payout.createdAt,
    processedAt: payout.processedAt,
  };
}

export function presentCampaign(campaign) {
  return {
    id: campaign.id,
    name: campaign.name,
    summary: campaign.summary || "",
    description: campaign.description || "",
    category: campaign.category || "",
    commissionType: campaign.commissionType,
    rateBps: campaign.rateBps ?? null,
    amountMinor: campaign.amountMinor ?? null,
    currency: campaign.currency,
    startsAt: campaign.startsAt,
    endsAt: campaign.endsAt,
    status: canonicalStatus(campaign.status),
    statusNote: campaign.statusNote || "",
    terms: campaign.terms || "",
    eligibility: campaign.eligibility || "",
    eligibilityRules: (campaign.eligibilityRules || []).map((rule) => ({
      type: rule.type,
      operator: rule.operator,
      valueMinor: rule.valueMinor,
      enabled: rule.enabled !== false,
      summary: describeRule(rule, campaign.currency, config.minorUnitDigits),
    })),
    editableFields: editableFieldsFor(campaign.status),
    open: campaignIsOpen(campaign),
    createdAt: campaign.createdAt,
  };
}

export function presentCampaignApplication(
  application,
  { audience = "affiliate", link = null } = {},
) {
  const campaign = application.campaignId?.name ? application.campaignId : null;
  const affiliate = application.affiliateId?.displayName
    ? application.affiliateId
    : null;
  const reviewer = application.reviewedBy?.name ? application.reviewedBy : null;
  const shared = {
    id: application.id,
    status: application.status,
    affiliateMessage: application.affiliateMessage || "",
    requestedAt: application.requestedAt,
    reviewedAt: application.reviewedAt,
    decisionReason: application.decisionReason || "",
    campaign: campaign
      ? presentCampaign(campaign)
      : { id: String(application.campaignId) },
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
  };

  if (audience === "admin") {
    return {
      ...shared,
      internalReviewNote: application.internalReviewNote || "",
      reviewedBy: reviewer
        ? { id: reviewer.id, name: reviewer.name, email: reviewer.email }
        : null,
      affiliate: affiliate
        ? {
            id: affiliate.id,
            name: affiliate.displayName,
            email: affiliate.userId?.email || null,
            referralCode: affiliate.referralCode,
            payoutLabel: affiliate.payoutLabel || "",
            createdAt: affiliate.createdAt,
          }
        : { id: String(application.affiliateId) },
    };
  }

  return {
    ...shared,
    canReapply:
      application.status === "REJECTED" && campaign
        ? campaignIsOpen(campaign)
        : false,
    referralCode: link?.code || null,
    referralUrl: link
      ? `${config.referralBaseUrl}/r/${link.code}`
      : null,
  };
}
