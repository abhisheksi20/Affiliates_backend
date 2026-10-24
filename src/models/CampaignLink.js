import mongoose from "mongoose";

const linkSchema = new mongoose.Schema(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CampaignApplication",
      required: true,
      unique: true,
    },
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
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      minlength: 4,
      maxlength: 16,
    },
  },
  { timestamps: true },
);

linkSchema.index({ affiliateId: 1, campaignId: 1 }, { unique: true });

export const CampaignLink = mongoose.model("CampaignLink", linkSchema);
