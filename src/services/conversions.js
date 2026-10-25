import { config } from "../config/env.js";
import { Affiliate } from "../models/Affiliate.js";
import { Referral } from "../models/Referral.js";
import { Commission } from "../models/Commission.js";
import { ValidationError } from "../errors/AppError.js";
import { calculateCommissionMinor } from "../utils/money.js";
import { evaluateEligibility } from "../modules/campaigns/rules/campaign-rule-evaluation.js";
import { resolvePromotionCode } from "./campaigns.js";

export async function createConversion({
  referralCode,
  externalOrderId,
  orderAmountMinor,
  customerEmail,
  customerName = "",
  source,
  idempotencyKey,
  createdBy = null,
}) {
  if (idempotencyKey) {
    const replay = await findByIdempotencyKey(idempotencyKey);
    if (replay) {
      return { ...replay, created: false };
    }
  }

  const resolved = await resolvePromotionCode(referralCode);
  const affiliate = resolved.affiliate;
  const campaign = resolved.campaign;

  const normalizedEmail = customerEmail.toLowerCase();
  if (affiliate.userId.email === normalizedEmail) {
    throw new ValidationError(
      "Self-referrals are not eligible for commission",
      [
        {
          path: "body.customerEmail",
          message: "Customer email matches the affiliate",
        },
      ],
    );
  }

  const trustedOrderAmount =
    source === "DEMO_CHECKOUT" ? config.demoProductPriceMinor : orderAmountMinor;
  const trustedProductPrice =
    source === "DEMO_CHECKOUT" ? config.demoProductPriceMinor : orderAmountMinor;
  const eligibility = evaluateEligibility(campaign?.eligibilityRules, {
    orderAmountMinor: trustedOrderAmount,
    productPriceMinor: trustedProductPrice,
  });
  const priced = eligibility.eligible
    ? priceCommission(trustedOrderAmount, campaign)
    : null;
  if (eligibility.eligible && priced.amountMinor < 1) {
    throw new ValidationError(
      "The order amount is too small to earn a commission",
    );
  }

  let referral;
  try {
    referral = await Referral.create({
      affiliateId: affiliate._id,
      externalOrderId,
      orderAmountMinor: trustedOrderAmount,
      currency: config.currency,
      eligible: eligibility.eligible,
      ineligibilityReasons: eligibility.failures,
      customerEmail: normalizedEmail,
      customerName,
      source,
      idempotencyKey: idempotencyKey || undefined,
      createdBy,
      campaignId: campaign?._id || null,
    });
  } catch (error) {
    if (error?.code === 11000 && idempotencyKey) {
      const replay = await findByIdempotencyKey(idempotencyKey);
      if (replay) {
        return { ...replay, created: false };
      }
    }
    throw error;
  }

  const commission = eligibility.eligible
    ? await Commission.create({
        referralId: referral._id,
        affiliateId: affiliate._id,
        orderAmountMinor: trustedOrderAmount,
        rateBps: priced.rateBps,
        amountMinor: priced.amountMinor,
        commissionType: priced.commissionType,
        campaignId: campaign?._id || null,
        currency: config.currency,
        status: "PENDING",
      })
    : null;

  return {
    referral,
    commission,
    affiliate,
    eligible: eligibility.eligible,
    created: true,
  };
}

function priceCommission(orderAmountMinor, campaign) {
  if (!campaign) {
    return {
      commissionType: "PERCENTAGE",
      rateBps: config.commissionRateBps,
      amountMinor: calculateCommissionMinor(
        orderAmountMinor,
        config.commissionRateBps,
      ),
    };
  }
  if (campaign.commissionType === "FIXED") {
    return {
      commissionType: "FIXED",
      rateBps: 0,
      amountMinor:
        campaign.amountMinor > orderAmountMinor ? 0 : campaign.amountMinor,
    };
  }
  return {
    commissionType: "PERCENTAGE",
    rateBps: campaign.rateBps,
    amountMinor: calculateCommissionMinor(orderAmountMinor, campaign.rateBps),
  };
}

async function findByIdempotencyKey(idempotencyKey) {
  const referral = await Referral.findOne({ idempotencyKey });
  if (!referral) {
    return null;
  }
  const commission = await Commission.findOne({ referralId: referral._id });
  const affiliate = await Affiliate.findById(referral.affiliateId).populate(
    "userId",
    "email name",
  );
  return {
    referral,
    commission,
    affiliate,
    eligible: referral.eligible !== false,
  };
}
