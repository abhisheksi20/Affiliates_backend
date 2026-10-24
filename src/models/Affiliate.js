import mongoose from "mongoose";

const affiliateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    displayName: { type: String, required: true, trim: true, maxlength: 80 },
    referralCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      minlength: 4,
      maxlength: 16,
      match: /^[A-Z0-9]{4,16}$/,
    },
    payoutLabel: { type: String, default: "", trim: true, maxlength: 80 },
  },
  { timestamps: true },
);

export const Affiliate = mongoose.model("Affiliate", affiliateSchema);
