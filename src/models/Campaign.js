import mongoose from "mongoose";

const campaignSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    summary: { type: String, default: "", trim: true, maxlength: 160 },
    description: { type: String, default: "", trim: true, maxlength: 2000 },
    category: { type: String, default: "", trim: true, maxlength: 40 },
    commissionType: {
      type: String,
      enum: ["PERCENTAGE", "FIXED"],
      required: true,
    },
    rateBps: { type: Number, min: 1, max: 10000 },
    amountMinor: { type: Number, min: 1 },
    currency: { type: String, required: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ["DRAFT", "PUBLISHED", "PAUSED", "ENDED", "ARCHIVED"],
      default: "DRAFT",
      index: true,
    },
    statusNote: { type: String, default: "", trim: true, maxlength: 500 },
    terms: { type: String, default: "", trim: true, maxlength: 2000 },
    eligibility: { type: String, default: "", trim: true, maxlength: 500 },
    eligibilityRules: {
      type: [
        {
          type: {
            type: String,
            enum: ["MIN_ORDER_AMOUNT", "MIN_PRODUCT_PRICE"],
            required: true,
          },
          operator: { type: String, enum: ["GTE"], required: true },
          valueMinor: { type: Number, required: true, min: 1 },
          enabled: { type: Boolean, default: true },
        },
      ],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true },
);

campaignSchema.index({ status: 1, startsAt: 1, endsAt: 1 });

export const Campaign = mongoose.model("Campaign", campaignSchema);
