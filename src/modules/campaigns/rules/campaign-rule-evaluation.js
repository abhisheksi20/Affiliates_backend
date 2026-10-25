export function evaluateEligibility(rules, { orderAmountMinor, productPriceMinor }) {
  const failures = [];
  for (const rule of rules || []) {
    if (rule.enabled === false) {
      continue;
    }
    const actual =
      rule.type === "MIN_PRODUCT_PRICE" ? productPriceMinor : orderAmountMinor;
    if (rule.operator === "GTE" && actual < rule.valueMinor) {
      failures.push(rule.type);
    }
  }
  return { eligible: failures.length === 0, failures };
}
