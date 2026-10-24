import mongoose from "mongoose";

const payoutSchema = new mongoose.Schema(
  {
    affiliateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Affiliate",
      required: true,
      index: true,
    },
    commissionIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Commission",
        required: true,
      },
    ],
    totalAmountMinor: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true },
    destinationSnapshot: { type: String, default: "" },
    idempotencyKey: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ["PROCESSING", "PAID"],
      default: "PROCESSING",
      index: true,
    },
    providerReference: { type: String, default: "" },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    processedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const Payout = mongoose.model("Payout", payoutSchema);
