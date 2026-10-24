import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { createApp } from "../app.js";
import { User } from "../models/User.js";
import { CampaignLink } from "../models/CampaignLink.js";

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

describe("campaign applications", () => {
  it("lists only campaigns an affiliate can join", async () => {
    const admin = await staffToken("ADMIN", "admin-campaigns@example.com");
    const affiliate = await registerAffiliate("affiliate-campaigns@example.com");
    const open = await createCampaign(admin, { name: "Open plan" });
    await createCampaign(admin, { name: "Draft plan", status: "DRAFT" });
    await createCampaign(admin, { name: "Paused plan", status: "INACTIVE" });
    await createCampaign(admin, {
      name: "Future plan",
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      endsAt: new Date(Date.now() + 172_800_000).toISOString(),
    });
    await createCampaign(admin, {
      name: "Ended plan",
      startsAt: new Date(Date.now() - 172_800_000).toISOString(),
      endsAt: new Date(Date.now() - 86_400_000).toISOString(),
    });

    const listed = await request(app)
      .get("/api/v1/campaigns")
      .set("Authorization", `Bearer ${affiliate.accessToken}`);
    expect(listed.status).toBe(200);
    expect(listed.body.data.map((item) => item.name)).toEqual(["Open plan"]);
    expect(listed.body.data[0].id).toBe(open.body.data.id);
    expect(listed.body.data[0].canApply).toBe(true);
    expect(listed.body.data[0].application).toBeNull();
  });

  it("accepts one pending application and hides the referral link until approval", async () => {
    const admin = await staffToken("ADMIN", "admin-apply@example.com");
    const first = await registerAffiliate("first-apply@example.com");
    const second = await registerAffiliate("second-apply@example.com");
    const manager = await staffToken("AFFILIATE_MANAGER", "manager-apply@example.com");
    const campaign = await createCampaign(admin, { name: "Apply plan" });
    const campaignId = campaign.body.data.id;

    const rejectedBody = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/applications`)
      .set("Authorization", `Bearer ${first.accessToken}`)
      .send({ affiliateMessage: "I can promote this", affiliateId: "someone-else" });
    expect(rejectedBody.status).toBe(400);

    const created = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/applications`)
      .set("Authorization", `Bearer ${first.accessToken}`)
      .send({ affiliateMessage: "I can promote this" });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe("PENDING");
    expect(created.body.data.affiliateMessage).toBe("I can promote this");
    expect(created.body.data.internalReviewNote).toBeUndefined();
    expect(created.body.data.referralUrl).toBeNull();

    const duplicate = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/applications`)
      .set("Authorization", `Bearer ${first.accessToken}`)
      .send({});
    expect(duplicate.status).toBe(409);

    const ownList = await request(app)
      .get("/api/v1/me/campaign-applications")
      .set("Authorization", `Bearer ${first.accessToken}`);
    expect(ownList.body.data).toHaveLength(1);

    const otherList = await request(app)
      .get("/api/v1/me/campaign-applications")
      .set("Authorization", `Bearer ${second.accessToken}`);
    expect(otherList.body.data).toHaveLength(0);

    const hidden = await request(app)
      .get(`/api/v1/me/campaign-applications/${created.body.data.id}`)
      .set("Authorization", `Bearer ${second.accessToken}`);
    expect(hidden.status).toBe(404);

    const earlyLink = await request(app)
      .get(`/api/v1/me/campaign-applications/${created.body.data.id}/referral-link`)
      .set("Authorization", `Bearer ${first.accessToken}`);
    expect(earlyLink.status).toBe(409);

    const managerList = await request(app)
      .get("/api/v1/campaign-applications")
      .set("Authorization", `Bearer ${manager}`);
    expect(managerList.status).toBe(403);

    const managerDecision = await request(app)
      .post(`/api/v1/campaign-applications/${created.body.data.id}/approve`)
      .set("Authorization", `Bearer ${manager}`)
      .send({});
    expect(managerDecision.status).toBe(403);
  });

  it("approves a pending application once and attributes the checkout to that campaign", async () => {
    const admin = await staffToken("ADMIN", "admin-approve@example.com");
    const affiliate = await registerAffiliate("approve-affiliate@example.com");
    const campaign = await createCampaign(admin, {
      name: "Approved plan",
      rateBps: 2000,
    });
    const application = await request(app)
      .post(`/api/v1/campaigns/${campaign.body.data.id}/applications`)
      .set("Authorization", `Bearer ${affiliate.accessToken}`)
      .send({ affiliateMessage: "Ready" });

    const approved = await request(app)
      .post(`/api/v1/campaign-applications/${application.body.data.id}/approve`)
      .set("Authorization", `Bearer ${admin}`)
      .send({ internalReviewNote: "Looks fine" });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe("APPROVED");
    expect(approved.body.data.reviewedBy.email).toBe("admin-approve@example.com");
    expect(approved.body.data.reviewedAt).toBeTruthy();
    expect(approved.body.data.internalReviewNote).toBe("Looks fine");

    const again = await request(app)
      .post(`/api/v1/campaign-applications/${application.body.data.id}/approve`)
      .set("Authorization", `Bearer ${admin}`)
      .send({});
    expect(again.status).toBe(409);
    expect(await CampaignLink.countDocuments()).toBe(1);

    const link = await request(app)
      .get(`/api/v1/me/campaign-applications/${application.body.data.id}/referral-link`)
      .set("Authorization", `Bearer ${affiliate.accessToken}`);
    expect(link.status).toBe(200);
    expect(link.body.data.referralUrl).toBe(
      `http://localhost:3000/r/${link.body.data.code}`,
    );

    const seen = await request(app)
      .get(`/api/v1/me/campaign-applications/${application.body.data.id}`)
      .set("Authorization", `Bearer ${affiliate.accessToken}`);
    expect(seen.body.data.internalReviewNote).toBeUndefined();
    expect(seen.body.data.referralCode).toBe(link.body.data.code);

    const order = await request(app).post("/api/v1/demo/orders").send({
      referralCode: link.body.data.code,
      customerName: "Buyer",
      customerEmail: "buyer-campaign@example.com",
      idempotencyKey: crypto.randomUUID(),
    });
    expect(order.status).toBe(201);
    expect(order.body.data.referral.campaignId).toBe(campaign.body.data.id);
    expect(order.body.data.commission.campaignId).toBe(campaign.body.data.id);
    expect(order.body.data.commission.amountMinor).toBe(20000);
    expect(order.body.data.commission.rateBps).toBe(2000);

    const personal = await request(app).post("/api/v1/demo/orders").send({
      referralCode: affiliate.referralCode,
      customerName: "Buyer",
      customerEmail: "buyer-personal@example.com",
      idempotencyKey: crypto.randomUUID(),
    });
    expect(personal.status).toBe(201);
    expect(personal.body.data.referral.campaignId).toBeNull();
    expect(personal.body.data.commission.amountMinor).toBe(10000);
  });

  it("rejects with a required reason and allows a later reapplication", async () => {
    const admin = await staffToken("ADMIN", "admin-reject@example.com");
    const affiliate = await registerAffiliate("reject-affiliate@example.com");
    const campaign = await createCampaign(admin, { name: "Reject plan" });
    const application = await request(app)
      .post(`/api/v1/campaigns/${campaign.body.data.id}/applications`)
      .set("Authorization", `Bearer ${affiliate.accessToken}`)
      .send({});

    const missing = await request(app)
      .post(`/api/v1/campaign-applications/${application.body.data.id}/reject`)
      .set("Authorization", `Bearer ${admin}`)
      .send({});
    expect(missing.status).toBe(400);

    const rejected = await request(app)
      .post(`/api/v1/campaign-applications/${application.body.data.id}/reject`)
      .set("Authorization", `Bearer ${admin}`)
      .send({ reason: "Not a fit" });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe("REJECTED");
    expect(rejected.body.data.decisionReason).toBe("Not a fit");

    const second = await request(app)
      .post(`/api/v1/campaign-applications/${application.body.data.id}/reject`)
      .set("Authorization", `Bearer ${admin}`)
      .send({ reason: "Still no" });
    expect(second.status).toBe(409);

    const detail = await request(app)
      .get(`/api/v1/campaigns/${campaign.body.data.id}`)
      .set("Authorization", `Bearer ${affiliate.accessToken}`);
    expect(detail.body.data.application.status).toBe("REJECTED");
    expect(detail.body.data.application.decisionReason).toBe("Not a fit");
    expect(detail.body.data.canReapply).toBe(true);

    const reapplied = await request(app)
      .post(`/api/v1/campaigns/${campaign.body.data.id}/applications`)
      .set("Authorization", `Bearer ${affiliate.accessToken}`)
      .send({});
    expect(reapplied.status).toBe(201);
    expect(reapplied.body.data.status).toBe("PENDING");
  });

  it("refuses applications for a campaign that is not open", async () => {
    const admin = await staffToken("ADMIN", "admin-closed@example.com");
    const affiliate = await registerAffiliate("closed-affiliate@example.com");
    const campaign = await createCampaign(admin, {
      name: "Closed plan",
      status: "INACTIVE",
    });
    const response = await request(app)
      .post(`/api/v1/campaigns/${campaign.body.data.id}/applications`)
      .set("Authorization", `Bearer ${affiliate.accessToken}`)
      .send({});
    expect(response.status).toBe(400);
    const hidden = await request(app)
      .get(`/api/v1/campaigns/${campaign.body.data.id}`)
      .set("Authorization", `Bearer ${affiliate.accessToken}`);
    expect(hidden.status).toBe(404);
  });
});

function campaignBody(overrides) {
  return {
    name: "Spring plan",
    summary: "A short summary",
    description: "Promote the demo plan.",
    category: "Plans",
    commissionType: "PERCENTAGE",
    rateBps: 2000,
    startsAt: new Date(Date.now() - 60_000).toISOString(),
    endsAt: new Date(Date.now() + 86_400_000).toISOString(),
    terms: "Use the approved link.",
    eligibility: "Active affiliate accounts.",
    ...overrides,
  };
}

function createCampaign(token, overrides) {
  return request(app)
    .post("/api/v1/campaigns")
    .set("Authorization", `Bearer ${token}`)
    .send(campaignBody(overrides));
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
