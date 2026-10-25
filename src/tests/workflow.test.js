import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { createApp } from "../app.js";
import { User } from "../models/User.js";

const app = createApp();
let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) {
    await mongo.stop();
  }
});

beforeEach(async () => {
  const collections = mongoose.connection.collections;
  await Promise.all(
    Object.values(collections).map((collection) => collection.deleteMany({})),
  );
});

describe("affiliate commission payout workflow", () => {
  it("rejects a client-supplied role and creates an affiliate", async () => {
    const rejected = await request(app).post("/api/v1/auth/register").send({
      name: "Asha Rao",
      email: "asha@example.com",
      password: "DemoPass123!",
      role: "ADMIN",
    });
    expect(rejected.status).toBe(400);
    expect(rejected.body.error.code).toBe("VALIDATION_ERROR");

    const created = await request(app).post("/api/v1/auth/register").send({
      name: "Asha Rao",
      email: "asha@example.com",
      password: "DemoPass123!",
      payoutLabel: "asha@upi",
    });
    expect(created.status).toBe(201);
    expect(created.body.data.user.role).toBe("AFFILIATE");
    expect(created.body.data.affiliate.referralCode).toHaveLength(8);
    expect(created.body.data.user.passwordHash).toBeUndefined();
  });

  it("uses the same error for an unknown email and a wrong password", async () => {
    await registerAffiliate("known@example.com");
    const unknown = await request(app).post("/api/v1/auth/login").send({
      email: "missing@example.com",
      password: "DemoPass123!",
    });
    const wrong = await request(app).post("/api/v1/auth/login").send({
      email: "known@example.com",
      password: "wrong-password",
    });
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
  });

  it("keeps affiliates, managers, and finance on their own side of the ledger", async () => {
    const affiliate = await registerAffiliate("owner@example.com");
    const other = await registerAffiliate("other@example.com");
    const managerToken = await staffToken(
      "AFFILIATE_MANAGER",
      "manager@example.com",
    );
    const financeToken = await staffToken("FINANCE", "finance@example.com");

    const code = await campaignCode(affiliate);
    const conversion = await request(app)
      .post("/api/v1/conversions")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({
        referralCode: code,
        externalOrderId: "order-100",
        orderAmountMinor: 100000,
        customerEmail: "buyer@example.com",
        customerName: "Buyer",
      });
    expect(conversion.status).toBe(201);
    expect(conversion.body.data.commission.amountMinor).toBe(10000);
    expect(conversion.body.data.commission.status).toBe("PENDING");

    const duplicate = await request(app)
      .post("/api/v1/conversions")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({
        referralCode: code,
        externalOrderId: "order-100",
        orderAmountMinor: 100000,
        customerEmail: "buyer@example.com",
      });
    expect(duplicate.status).toBe(409);

    const selfReferral = await request(app)
      .post("/api/v1/conversions")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({
        referralCode: code,
        externalOrderId: "order-self",
        orderAmountMinor: 100000,
        customerEmail: "owner@example.com",
      });
    expect(selfReferral.status).toBe(400);

    const commissionId = conversion.body.data.commission.id;
    const financeApprove = await request(app)
      .post(`/api/v1/commissions/${commissionId}/approve`)
      .set("Authorization", `Bearer ${financeToken}`)
      .send({});
    expect(financeApprove.status).toBe(403);

    const affiliateApprove = await request(app)
      .post(`/api/v1/commissions/${commissionId}/approve`)
      .set("Authorization", `Bearer ${affiliate.accessToken}`)
      .send({});
    expect(affiliateApprove.status).toBe(403);

    const approved = await request(app)
      .post(`/api/v1/commissions/${commissionId}/approve`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({});
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe("APPROVED");

    const secondDecision = await request(app)
      .post(`/api/v1/commissions/${commissionId}/approve`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({});
    expect(secondDecision.status).toBe(409);

    const managerPayout = await request(app)
      .post("/api/v1/payouts")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({
        affiliateId: affiliate.affiliateId,
        commissionIds: [commissionId],
        idempotencyKey: crypto.randomUUID(),
      });
    expect(managerPayout.status).toBe(403);

    const idempotencyKey = crypto.randomUUID();
    const payout = await request(app)
      .post("/api/v1/payouts")
      .set("Authorization", `Bearer ${financeToken}`)
      .send({
        affiliateId: affiliate.affiliateId,
        commissionIds: [commissionId],
        idempotencyKey,
      });
    expect(payout.status).toBe(201);
    expect(payout.body.data.status).toBe("PAID");
    expect(payout.body.data.totalAmountMinor).toBe(10000);
    expect(payout.body.data.simulated).toBe(true);
    expect(payout.body.data.destination).toBe("����@upi");

    const replay = await request(app)
      .post("/api/v1/payouts")
      .set("Authorization", `Bearer ${financeToken}`)
      .send({
        affiliateId: affiliate.affiliateId,
        commissionIds: [commissionId],
        idempotencyKey,
      });
    expect(replay.status).toBe(200);
    expect(replay.body.data.id).toBe(payout.body.data.id);

    const again = await request(app)
      .post("/api/v1/payouts")
      .set("Authorization", `Bearer ${financeToken}`)
      .send({
        affiliateId: affiliate.affiliateId,
        commissionIds: [commissionId],
        idempotencyKey: crypto.randomUUID(),
      });
    expect(again.status).toBe(409);

    const ownCommissions = await request(app)
      .get("/api/v1/me/commissions")
      .set("Authorization", `Bearer ${affiliate.accessToken}`);
    expect(ownCommissions.status).toBe(200);
    expect(ownCommissions.body.data).toHaveLength(1);
    expect(ownCommissions.body.data[0].status).toBe("PAID");
    expect(ownCommissions.body.data[0].customerEmail).toBeUndefined();

    const otherCommissions = await request(app)
      .get("/api/v1/me/commissions")
      .set("Authorization", `Bearer ${other.accessToken}`);
    expect(otherCommissions.body.data).toHaveLength(0);

    const hiddenStaffList = await request(app)
      .get("/api/v1/affiliates")
      .set("Authorization", `Bearer ${affiliate.accessToken}`);
    expect(hiddenStaffList.status).toBe(403);
  });

  it("requires a rejection reason and leaves the commission unpaid", async () => {
    const affiliate = await registerAffiliate("reject@example.com");
    const managerToken = await staffToken(
      "AFFILIATE_MANAGER",
      "reject-manager@example.com",
    );
    const financeToken = await staffToken(
      "FINANCE",
      "reject-finance@example.com",
    );
    const code = await campaignCode(affiliate);
    const conversion = await request(app)
      .post("/api/v1/conversions")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({
        referralCode: code,
        externalOrderId: "order-reject",
        orderAmountMinor: 50000,
        customerEmail: "buyer-reject@example.com",
      });
    const commissionId = conversion.body.data.commission.id;
    const missingReason = await request(app)
      .post(`/api/v1/commissions/${commissionId}/reject`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({});
    expect(missingReason.status).toBe(400);

    const rejected = await request(app)
      .post(`/api/v1/commissions/${commissionId}/reject`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ reason: "Duplicate order from the merchant" });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe("REJECTED");

    const payout = await request(app)
      .post("/api/v1/payouts")
      .set("Authorization", `Bearer ${financeToken}`)
      .send({
        affiliateId: affiliate.affiliateId,
        commissionIds: [commissionId],
        idempotencyKey: crypto.randomUUID(),
      });
    expect(payout.status).toBe(409);
  });

  it("lets only one overlapping payout claim a commission", async () => {
    const affiliate = await registerAffiliate("race@example.com");
    const managerToken = await staffToken(
      "AFFILIATE_MANAGER",
      "race-manager@example.com",
    );
    const financeToken = await staffToken(
      "FINANCE",
      "race-finance@example.com",
    );
    const code = await campaignCode(affiliate);
    const conversion = await request(app)
      .post("/api/v1/conversions")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({
        referralCode: code,
        externalOrderId: "order-race",
        orderAmountMinor: 100000,
        customerEmail: "buyer-race@example.com",
      });
    const commissionId = conversion.body.data.commission.id;
    await request(app)
      .post(`/api/v1/commissions/${commissionId}/approve`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({});

    const [first, second] = await Promise.all([
      request(app)
        .post("/api/v1/payouts")
        .set("Authorization", `Bearer ${financeToken}`)
        .send({
          affiliateId: affiliate.affiliateId,
          commissionIds: [commissionId],
          idempotencyKey: crypto.randomUUID(),
        }),
      request(app)
        .post("/api/v1/payouts")
        .set("Authorization", `Bearer ${financeToken}`)
        .send({
          affiliateId: affiliate.affiliateId,
          commissionIds: [commissionId],
          idempotencyKey: crypto.randomUUID(),
        }),
    ]);

    expect([first.status, second.status].sort()).toEqual([201, 409]);
    const paid = [first, second].find((response) => response.status === 201);
    expect(paid.body.data.totalAmountMinor).toBe(10000);
  });

  it("lets only an admin create a user and returns the password once", async () => {
    const adminToken = await staffToken("ADMIN", "admin-create@example.com");
    const managerToken = await staffToken(
      "AFFILIATE_MANAGER",
      "manager-create@example.com",
    );
    const payload = {
      name: "New Finance",
      email: "new.finance@example.com",
      password: "FinancePass1",
      role: "FINANCE",
    };
    const denied = await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${managerToken}`)
      .send(payload);
    expect(denied.status).toBe(403);

    const created = await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    expect(created.status).toBe(201);
    expect(created.body.data.user.role).toBe("FINANCE");
    expect(created.body.data.password).toBe("FinancePass1");
    expect(created.body.data.affiliate).toBeNull();

    const duplicate = await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    expect(duplicate.status).toBe(409);

    const affiliate = await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "New Affiliate",
        email: "new.affiliate@example.com",
        password: "AffiliatePass1",
        role: "AFFILIATE",
        payoutLabel: "new@upi",
      });
    expect(affiliate.status).toBe(201);
    expect(affiliate.body.data.affiliate.referralCode).toHaveLength(8);

    await registerAffiliate("public-list@example.com");
    const listed = await request(app)
      .get("/api/v1/users?limit=50")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(listed.status).toBe(200);
    const emails = listed.body.data.map((user) => user.email);
    expect(emails).toHaveLength(2);
    expect(emails).toContain("new.affiliate@example.com");
    expect(emails).toContain("new.finance@example.com");
    expect(emails).not.toContain("public-list@example.com");
    expect(emails).not.toContain("admin-create@example.com");
    expect(listed.body.data[0].password).toBeUndefined();
    expect(JSON.stringify(listed.body)).not.toContain("passwordHash");
    expect(JSON.stringify(listed.body)).not.toContain("FinancePass1");

    const hidden = await request(app)
      .get("/api/v1/users")
      .set("Authorization", `Bearer ${managerToken}`);
    expect(hidden.status).toBe(403);
  });

  it("rejects profile fields that an affiliate must not change", async () => {
    const affiliate = await registerAffiliate("profile@example.com");
    const response = await request(app)
      .patch("/api/v1/me/profile")
      .set("Authorization", `Bearer ${affiliate.accessToken}`)
      .send({ role: "ADMIN", payoutLabel: "new@upi" });
    expect(response.status).toBe(400);
  });
});

async function campaignCode(affiliate) {
  const admin = await staffToken(
    "ADMIN",
    `campaign-${affiliate.affiliateId}@example.com`,
  );
  const campaign = await request(app)
    .post("/api/v1/campaigns")
    .set("Authorization", `Bearer ${admin}`)
    .send({
      name: "Default plan",
      commissionType: "PERCENTAGE",
      rateBps: 1000,
      startsAt: new Date(Date.now() - 60_000).toISOString(),
    });
  expect(campaign.status).toBe(201);
  const published = await request(app)
    .post(`/api/v1/campaigns/${campaign.body.data.id}/publish`)
    .set("Authorization", `Bearer ${admin}`)
    .send({});
  expect(published.status).toBe(200);
  const application = await request(app)
    .post(`/api/v1/campaigns/${campaign.body.data.id}/applications`)
    .set("Authorization", `Bearer ${affiliate.accessToken}`)
    .send({});
  expect(application.status).toBe(201);
  const approved = await request(app)
    .post(`/api/v1/campaign-applications/${application.body.data.id}/approve`)
    .set("Authorization", `Bearer ${admin}`)
    .send({});
  expect(approved.status).toBe(200);
  const link = await request(app)
    .get(
      `/api/v1/me/campaign-applications/${application.body.data.id}/referral-link`,
    )
    .set("Authorization", `Bearer ${affiliate.accessToken}`);
  expect(link.status).toBe(200);
  return link.body.data.code;
}

async function registerAffiliate(email) {
  const response = await request(app).post("/api/v1/auth/register").send({
    name: "Affiliate User",
    email,
    password: "DemoPass123!",
    payoutLabel: "user@upi",
  });
  expect(response.status).toBe(201);
  return {
    accessToken: response.body.data.tokens.accessToken,
    referralCode: response.body.data.affiliate.referralCode,
    affiliateId: response.body.data.affiliate.id,
  };
}

async function staffToken(role, email) {
  const passwordHash = await bcrypt.hash("DemoPass123!", 4);
  await User.create({ name: role, email, passwordHash, role });
  const response = await request(app).post("/api/v1/auth/login").send({
    email,
    password: "DemoPass123!",
  });
  expect(response.status).toBe(200);
  return response.body.data.tokens.accessToken;
}
