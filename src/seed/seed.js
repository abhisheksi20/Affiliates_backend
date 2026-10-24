import bcrypt from "bcryptjs";
import { config } from "../config/env.js";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { User } from "../models/User.js";
import { Affiliate } from "../models/Affiliate.js";
import { createConversion } from "../services/conversions.js";
import { decideCommission } from "../services/commissions.js";
import { processPayout } from "../services/payouts.js";
import { logger } from "../utils/logger.js";

const PASSWORD = config.seedPassword || "DemoPass123!";

const STAFF = [
  {
    name: "Demo Manager",
    email: "manager@demo.test",
    role: "AFFILIATE_MANAGER",
  },
  { name: "Demo Finance", email: "finance@demo.test", role: "FINANCE" },
  { name: "Demo Admin", email: "admin@demo.test", role: "ADMIN" },
];

async function upsertUser({ name, email, role }) {
  const passwordHash = await bcrypt.hash(PASSWORD, config.bcryptRounds);
  return User.findOneAndUpdate(
    { email },
    { name, email, role, passwordHash, status: "ACTIVE" },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );
}

async function main() {
  await connectDatabase();
  const manager = await upsertUser(STAFF[0]);
  const finance = await upsertUser(STAFF[1]);
  await upsertUser(STAFF[2]);

  const affiliateUser = await upsertUser({
    name: "Demo Affiliate",
    email: "affiliate@demo.test",
    role: "AFFILIATE",
  });

  let affiliate = await Affiliate.findOne({ userId: affiliateUser.id });
  if (!affiliate) {
    affiliate = await Affiliate.create({
      userId: affiliateUser.id,
      displayName: affiliateUser.name,
      referralCode: "DEMO1001",
      payoutLabel: "demo@upi",
    });
  }

  const pending = await ensureConversion(
    affiliate,
    manager.id,
    "seed-order-pending",
    "buyer.pending@demo.test",
  );
  const approved = await ensureConversion(
    affiliate,
    manager.id,
    "seed-order-approved",
    "buyer.approved@demo.test",
  );
  const paid = await ensureConversion(
    affiliate,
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
      affiliateCode: affiliate.referralCode,
      pendingOrder: pending.referral.externalOrderId,
    },
    "Seed completed",
  );
  await disconnectDatabase();
}

async function ensureConversion(
  affiliate,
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
    referralCode: affiliate.referralCode,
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
