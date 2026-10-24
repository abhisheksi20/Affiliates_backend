import { config } from "../config/env.js";
import { Affiliate } from "../models/Affiliate.js";
import { Referral } from "../models/Referral.js";
import { Commission } from "../models/Commission.js";
import { NotFoundError, ValidationError } from "../errors/AppError.js";
import { calculateCommissionMinor } from "../utils/money.js";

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

  const affiliate = await Affiliate.findOne({
    referralCode: referralCode.toUpperCase(),
  }).populate("userId", "email name");
  if (!affiliate || !affiliate.userId) {
    throw new NotFoundError("Referral code was not found");
  }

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

  const amountMinor = calculateCommissionMinor(
    orderAmountMinor,
    config.commissionRateBps,
  );
  if (amountMinor < 1) {
    throw new ValidationError(
      "The order amount is too small to earn a commission",
    );
  }

  let referral;
  try {
    referral = await Referral.create({
      affiliateId: affiliate._id,
      externalOrderId,
      orderAmountMinor,
      currency: config.currency,
      customerEmail: normalizedEmail,
      customerName,
      source,
      idempotencyKey: idempotencyKey || undefined,
      createdBy,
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

  const commission = await Commission.create({
    referralId: referral._id,
    affiliateId: affiliate._id,
    orderAmountMinor,
    rateBps: config.commissionRateBps,
    amountMinor,
    currency: config.currency,
    status: "PENDING",
  });

  return { referral, commission, affiliate, created: true };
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
  return { referral, commission, affiliate };
}
