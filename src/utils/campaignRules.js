import { canonicalStatus } from "../modules/campaigns/rules/campaign-editable-fields.js";

export function campaignIsOpen(campaign, now = new Date()) {
  if (!campaign || canonicalStatus(campaign.status) !== "PUBLISHED") {
    return false;
  }
  if (campaign.startsAt && campaign.startsAt.getTime() > now.getTime()) {
    return false;
  }
  if (campaign.endsAt && campaign.endsAt.getTime() < now.getTime()) {
    return false;
  }
  return true;
}
