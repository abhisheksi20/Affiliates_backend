import mongoose from "mongoose";

const STATUSES = ["PENDING", "APPROVED", "IN_PAYOUT", "PAID", "REJECTED"];

const commissionSchema = new mongoose.Schema(
  {
    referralId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Referral",
      required: true,
      unique: true,
    },
    affiliateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Affiliate",
      required: true,
      index: true,
    },
    orderAmountMinor: { type: Number, required: true },
    rateBps: { type: Number, required: true },
    amountMinor: { type: Number, required: true, min: 0 },
    commissionType: {
      type: String,
      enum: ["PERCENTAGE", "FIXED"],
      default: "PERCENTAGE",
    },
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Campaign",
      default: null,
    },
    currency: { type: String, required: true },
    status: { type: String, enum: STATUSES, default: "PENDING", index: true },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    approvedAt: { type: Date, default: null },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    rejectedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: "", maxlength: 500 },
    payoutId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payout",
      default: null,
      index: true,
    },
  },
  { timestamps: true },
);

commissionSchema.index({ affiliateId: 1, status: 1, createdAt: -1 });

export const Commission = mongoose.model("Commission", commissionSchema);
