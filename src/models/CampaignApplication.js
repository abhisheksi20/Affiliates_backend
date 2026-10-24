import mongoose from "mongoose";

const applicationSchema = new mongoose.Schema(
  {
    affiliateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Affiliate",
      required: true,
    },
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Campaign",
      required: true,
    },
    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED", "WITHDRAWN"],
      default: "PENDING",
    },
    affiliateMessage: { type: String, default: "", trim: true, maxlength: 500 },
    requestedAt: { type: Date, required: true },
    reviewedAt: { type: Date, default: null },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    decisionReason: { type: String, default: "", trim: true, maxlength: 500 },
    internalReviewNote: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
  },
  { timestamps: true },
);

applicationSchema.index(
  { affiliateId: 1, campaignId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "PENDING" },
    name: "unique_pending_application",
  },
);
applicationSchema.index(
  { affiliateId: 1, campaignId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "APPROVED" },
    name: "unique_approved_application",
  },
);
applicationSchema.index({ status: 1, requestedAt: -1 });
applicationSchema.index({ campaignId: 1, status: 1, requestedAt: -1 });
applicationSchema.index({ affiliateId: 1, requestedAt: -1 });

export const CampaignApplication = mongoose.model(
  "CampaignApplication",
  applicationSchema,
);
