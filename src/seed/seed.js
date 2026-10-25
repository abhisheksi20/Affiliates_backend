import { config } from "../config/env.js";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { CampaignLink } from "../models/CampaignLink.js";
import { createConversion } from "../services/conversions.js";
import {
  approveApplication,
  createCampaign,
  getReferralLink,
  submitApplication,
  transitionCampaign,
} from "../services/campaigns.js";
import { decideCommission } from "../services/commissions.js";
import { processPayout } from "../services/payouts.js";
import { logger } from "../utils/logger.js";
import { seedUsers } from "./seedUsers.js";

async function main() {
  await connectDatabase();
  const { manager, finance, admin, affiliateUser, affiliate } = await seedUsers();
  const campaignCode = await ensureCampaignCode(admin, affiliateUser, affiliate);

  const pending = await ensureConversion(
    campaignCode,
    manager.id,
    "seed-order-pending",
    "buyer.pending@demo.test",
  );
  const approved = await ensureConversion(
    campaignCode,
    manager.id,
    "seed-order-approved",
    "buyer.approved@demo.test",
  );
  const paid = await ensureConversion(
    campaignCode,
    manager.id,
    "seed-order-paid",
    "buyer.paid@demo.test",
  );

  if (approved.commission.status === "PENDING") {
    await decideCommission(approved.commission.id, manager.id, "APPROVED");
  }
  const payable =
    paid.commission.status === "PENDING"
      ? await decideCommission(paid.commission.id, manager.id, "APPROVED")
      : paid.commission;
  if (payable.status === "APPROVED") {
    await processPayout({
      affiliateId: affiliate.id,
      commissionIds: [payable.id],
      idempotencyKey: "8d0c1e2a-6b4f-4a1e-9c3d-5e7f9a1b2c3d",
      actorId: finance.id,
    });
  }

  logger.info(
    {
      campaignCode,
      pendingOrder: pending.referral.externalOrderId,
    },
    "Seed completed",
  );
  await disconnectDatabase();
}

async function ensureCampaignCode(admin, affiliateUser, affiliate) {
  const existing = await CampaignLink.findOne({ affiliateId: affiliate._id });
  if (existing) {
    return existing.code;
  }
  const campaign = await createCampaign(
    {
      name: "Demo Plan",
      summary: "The seeded demo campaign",
      commissionType: "PERCENTAGE",
      rateBps: config.commissionRateBps,
      startsAt: new Date(Date.now() - 60_000),
    },
    admin.id,
  );
  await transitionCampaign(campaign.id, "PUBLISHED");
  const application = await submitApplication({
    campaignId: campaign.id,
    userId: affiliateUser.id,
  });
  await approveApplication(application.id, admin.id);
  const link = await getReferralLink(application.id, affiliateUser.id);
  return link.code;
}

async function ensureConversion(
  campaignCode,
  actorId,
  externalOrderId,
  customerEmail,
) {
  const { Referral } = await import("../models/Referral.js");
  const { Commission } = await import("../models/Commission.js");
  const existing = await Referral.findOne({ externalOrderId });
  if (existing) {
    const commission = await Commission.findOne({ referralId: existing._id });
    return { referral: existing, commission };
  }
  return createConversion({
    referralCode: campaignCode,
    externalOrderId,
    orderAmountMinor: config.demoProductPriceMinor,
    customerEmail,
    customerName: "Seed Buyer",
    source: "SEED",
    createdBy: actorId,
  });
}

main().catch(async (error) => {
  logger.error({ err: error }, "Seed failed");
  await disconnectDatabase();
  process.exit(1);
});
