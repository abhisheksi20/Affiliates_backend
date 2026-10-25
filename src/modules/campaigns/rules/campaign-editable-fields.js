export const CAMPAIGN_STATUSES = [
  "DRAFT",
  "PUBLISHED",
  "PAUSED",
  "ENDED",
  "ARCHIVED",
];

export const DESCRIPTIVE_FIELDS = ["name", "summary", "description", "category"];

export const COMMERCIAL_FIELDS = [
  "commissionType",
  "rateBps",
  "amountMinor",
  "startsAt",
  "endsAt",
  "terms",
  "eligibility",
  "eligibilityRules",
];

const TRANSITIONS = {
  DRAFT: ["PUBLISHED"],
  PUBLISHED: ["PAUSED", "ENDED", "ARCHIVED"],
  PAUSED: ["PUBLISHED", "ENDED", "ARCHIVED"],
  ENDED: ["ARCHIVED"],
  ARCHIVED: [],
};

export function editableFieldsFor(status) {
  if (status === "DRAFT") {
    return [...DESCRIPTIVE_FIELDS, ...COMMERCIAL_FIELDS];
  }
  if (status === "PUBLISHED" || status === "PAUSED" || status === "ENDED") {
    return [...DESCRIPTIVE_FIELDS];
  }
  return [];
}

export function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}

export function assertEditableUpdate(status, body) {
  const allowed = new Set(editableFieldsFor(status));
  const blocked = Object.keys(body).filter((key) => !allowed.has(key));
  return blocked;
}
