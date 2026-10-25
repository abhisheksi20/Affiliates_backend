export const ELIGIBILITY_RULES = [
  {
    type: "MIN_ORDER_AMOUNT",
    label: "Minimum order amount",
    description:
      "The order total, before any later adjustment, must meet this amount.",
    operators: ["GTE"],
    valueType: "money",
    min: 1,
  },
  {
    type: "MIN_PRODUCT_PRICE",
    label: "Minimum product price",
    description: "The product unit price must meet this amount.",
    operators: ["GTE"],
    valueType: "money",
    min: 1,
  },
];

const BY_TYPE = new Map(ELIGIBILITY_RULES.map((rule) => [rule.type, rule]));

export function ruleDefinition(type) {
  return BY_TYPE.get(type) || null;
}

export function describeRule(rule, currency, minorUnitDigits = 2) {
  const definition = ruleDefinition(rule.type);
  const label = definition?.label || rule.type;
  const amount = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: minorUnitDigits,
    maximumFractionDigits: minorUnitDigits,
  }).format(rule.valueMinor / 10 ** minorUnitDigits);
  return `${label} must be at least ${amount}.`;
}
