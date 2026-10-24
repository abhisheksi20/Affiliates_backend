export function campaignIsOpen(campaign, now = new Date()) {
  if (!campaign || campaign.status !== "ACTIVE") {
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
