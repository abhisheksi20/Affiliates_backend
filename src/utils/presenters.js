import { config } from "../config/env.js";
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
    referralUrl: `${config.referralBaseUrl}/r/${affiliate.referralCode}`,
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
