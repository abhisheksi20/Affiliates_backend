import mongoose from "mongoose";

const referralSchema = new mongoose.Schema(
  {
    affiliateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Affiliate",
      required: true,
      index: true,
    },
    externalOrderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 64,
    },
    orderAmountMinor: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true },
    customerEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    customerName: { type: String, default: "", trim: true, maxlength: 80 },
    source: {
      type: String,
      enum: ["STAFF", "DEMO_CHECKOUT", "SEED"],
      required: true,
    },
    idempotencyKey: { type: String, unique: true, sparse: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Campaign",
      default: null,
      index: true,
    },
    eligible: { type: Boolean, default: true },
    ineligibilityReasons: { type: [String], default: [] },
  },
  { timestamps: true },
);

export const Referral = mongoose.model("Referral", referralSchema);
