import { config } from "../config/env.js";
import { Affiliate } from "../models/Affiliate.js";
import { Commission } from "../models/Commission.js";
import { Payout } from "../models/Payout.js";
import { ConflictError, NotFoundError } from "../errors/AppError.js";

export async function processPayout({
  affiliateId,
  commissionIds,
  idempotencyKey,
  actorId,
}) {
  const existing = await Payout.findOne({ idempotencyKey });
  if (existing) {
    assertSamePayoutRequest(existing, affiliateId, commissionIds);
    return { payout: existing, created: false };
  }

  const affiliate = await Affiliate.findById(affiliateId);
  if (!affiliate) {
    throw new NotFoundError("Affiliate not found");
  }

  const commissions = await Commission.find({ _id: { $in: commissionIds } });
  if (commissions.length !== commissionIds.length) {
    throw new ConflictError(
      "One or more commissions cannot be paid",
      "COMMISSION_NOT_ELIGIBLE",
    );
  }

  for (const commission of commissions) {
    const eligible =
      commission.status === "APPROVED" &&
      !commission.payoutId &&
      commission.affiliateId.equals(affiliate._id) &&
      commission.currency === config.currency;
    if (!eligible) {
      throw new ConflictError(
        "One or more commissions cannot be paid",
        "COMMISSION_NOT_ELIGIBLE",
      );
    }
  }

  const totalAmountMinor = commissions.reduce(
    (sum, commission) => sum + commission.amountMinor,
    0,
  );

  let payout;
  try {
    payout = await Payout.create({
      affiliateId: affiliate._id,
      commissionIds,
      totalAmountMinor,
      currency: config.currency,
      destinationSnapshot: affiliate.payoutLabel || "",
      idempotencyKey,
      status: "PROCESSING",
      createdBy: actorId,
    });
  } catch (error) {
    if (error?.code === 11000) {
      const replay = await Payout.findOne({ idempotencyKey });
      if (replay) {
        assertSamePayoutRequest(replay, affiliateId, commissionIds);
        return { payout: replay, created: false };
      }
    }
    throw error;
  }

  try {
    for (const commissionId of commissionIds) {
      const claimed = await Commission.findOneAndUpdate(
        {
          _id: commissionId,
          status: "APPROVED",
          affiliateId: affiliate._id,
          payoutId: null,
          currency: config.currency,
        },
        { $set: { status: "IN_PAYOUT", payoutId: payout._id } },
        { new: true },
      );
      if (!claimed) {
        throw new ConflictError(
          "One or more commissions cannot be paid",
          "COMMISSION_NOT_ELIGIBLE",
        );
      }
    }

    const providerReference = `sim_${payout.id}`;
    await Commission.updateMany(
      { payoutId: payout._id, status: "IN_PAYOUT" },
      { $set: { status: "PAID" } },
    );
    payout.status = "PAID";
    payout.providerReference = providerReference;
    payout.processedAt = new Date();
    await payout.save();
    return { payout, created: true };
  } catch (error) {
    await Commission.updateMany(
      { payoutId: payout._id, status: "IN_PAYOUT" },
      { $set: { status: "APPROVED", payoutId: null } },
    );
    await Payout.deleteOne({ _id: payout._id, status: "PROCESSING" });
    throw error;
  }
}

function assertSamePayoutRequest(payout, affiliateId, commissionIds) {
  const sameAffiliate = payout.affiliateId.equals(affiliateId);
  const stored = payout.commissionIds.map((id) => id.toString()).sort();
  const incoming = [...commissionIds].sort();
  const sameCommissions =
    stored.length === incoming.length &&
    stored.every((id, index) => id === incoming[index]);
  if (!sameAffiliate || !sameCommissions) {
    throw new ConflictError(
      "Idempotency key was already used for a different payout",
      "IDEMPOTENCY_CONFLICT",
    );
  }
}
