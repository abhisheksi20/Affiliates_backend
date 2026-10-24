import bcrypt from "bcryptjs";
import { config } from "../config/env.js";
import { User } from "../models/User.js";
import { Affiliate } from "../models/Affiliate.js";
import { logger } from "../utils/logger.js";

const PASSWORD = config.seedPassword || "DemoPass123!";

const USERS = [
  {
    name: "Demo Manager",
    email: "manager@demo.test",
    role: "AFFILIATE_MANAGER",
  },
  { name: "Demo Finance", email: "finance@demo.test", role: "FINANCE" },
  { name: "Demo Admin", email: "admin@demo.test", role: "ADMIN" },
  { name: "Demo Affiliate", email: "affiliate@demo.test", role: "AFFILIATE" },
];

async function upsertUser({ name, email, role }) {
  const passwordHash = await bcrypt.hash(PASSWORD, config.bcryptRounds);
  return User.findOneAndUpdate(
    { email },
    { name, email, role, passwordHash, status: "ACTIVE" },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );
}

export async function seedUsers() {
  const [manager, finance, admin, affiliateUser] = await Promise.all(
    USERS.map((user) => upsertUser(user)),
  );

  let affiliate = await Affiliate.findOne({ userId: affiliateUser.id });
  if (!affiliate) {
    affiliate = await Affiliate.create({
      userId: affiliateUser.id,
      displayName: affiliateUser.name,
      referralCode: "DEMO1001",
      payoutLabel: "demo@upi",
    });
  }

  logger.info(
    { affiliateCode: affiliate.referralCode },
    "Demo users ready",
  );
  return { manager, finance, admin, affiliateUser, affiliate };
}

export async function ensureAdmin() {
  const passwordHash = await bcrypt.hash(
    config.admin.password,
    config.bcryptRounds,
  );
  await User.findOneAndUpdate(
    { email: config.admin.email },
    {
      name: config.admin.name,
      email: config.admin.email,
      role: "ADMIN",
      passwordHash,
      status: "ACTIVE",
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );
  logger.info({ email: config.admin.email }, "Admin account ready");
}
