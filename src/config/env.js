import dotenv from "dotenv";
import { z } from "zod";

if (process.env.NODE_ENV !== "test") {
  dotenv.config();
}

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().min(1).default("15m"),
  JWT_REFRESH_TTL: z.string().min(1).default("7d"),
  JWT_ISSUER: z.string().min(1).default("affiliate-platform"),
  JWT_AUDIENCE: z.string().min(1).default("affiliate-clients"),
  CORS_ORIGINS: z.string().min(1),
  DEFAULT_COMMISSION_RATE_BPS: z.coerce.number().int().min(0).max(10000),
  DEFAULT_CURRENCY: z.string().regex(/^[A-Z]{3}$/),
  CURRENCY_MINOR_UNIT_DIGITS: z.coerce.number().int().min(0).max(3).default(2),
  REFERRAL_BASE_URL: z.string().url(),
  PAYOUT_PROVIDER: z.literal("simulated").default("simulated"),
  DEMO_CHECKOUT_ENABLED: z.enum(["true", "false"]).default("true"),
  DEMO_PRODUCT_NAME: z.string().min(1).default("Demo Plan"),
  DEMO_PRODUCT_PRICE_MINOR: z.coerce.number().int().positive(),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  RATE_LIMIT_DISABLED: z.enum(["true", "false"]).default("false"),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  API_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  LOG_LEVEL: z.string().default("info"),
  TRUST_PROXY: z.enum(["true", "false"]).default("false"),
  SEED_PASSWORD: z.string().min(8).optional(),
  ADMIN_NAME: z.string().trim().min(2).max(80).default("Admin"),
  ADMIN_EMAIL: z.string().trim().email().max(254),
  ADMIN_PASSWORD: z.string().min(8).max(72),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map(
    (issue) => `${issue.path.join(".")}: ${issue.message}`,
  );
  console.error("Invalid environment configuration:");
  for (const detail of details) {
    console.error(`- ${detail}`);
  }
  process.exit(1);
}

const env = parsed.data;

export const config = {
  nodeEnv: env.NODE_ENV,
  port: env.PORT,
  mongodbUri: env.MONGODB_URI,
  jwt: {
    accessSecret: env.JWT_ACCESS_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    accessTtl: env.JWT_ACCESS_TTL,
    refreshTtl: env.JWT_REFRESH_TTL,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  },
  corsOrigins: env.CORS_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  commissionRateBps: env.DEFAULT_COMMISSION_RATE_BPS,
  currency: env.DEFAULT_CURRENCY,
  minorUnitDigits: env.CURRENCY_MINOR_UNIT_DIGITS,
  referralBaseUrl: env.REFERRAL_BASE_URL.replace(/\/$/, ""),
  payoutProvider: env.PAYOUT_PROVIDER,
  demoCheckoutEnabled: env.DEMO_CHECKOUT_ENABLED === "true",
  demoProductName: env.DEMO_PRODUCT_NAME,
  demoProductPriceMinor: env.DEMO_PRODUCT_PRICE_MINOR,
  bcryptRounds: env.BCRYPT_ROUNDS,
  rateLimitDisabled: env.RATE_LIMIT_DISABLED === "true",
  authRateLimitMax: env.AUTH_RATE_LIMIT_MAX,
  apiRateLimitMax: env.API_RATE_LIMIT_MAX,
  logLevel: env.LOG_LEVEL,
  trustProxy: env.TRUST_PROXY === "true",
  seedPassword: env.SEED_PASSWORD,
  admin: {
    name: env.ADMIN_NAME,
    email: env.ADMIN_EMAIL.toLowerCase(),
    password: env.ADMIN_PASSWORD,
  },
};
