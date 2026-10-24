const HALF_DIVISOR = 10000n;
const HALF_BIAS = 5000n;

/**
 * Half-up commission in minor units.
 * commission = (orderAmountMinor * rateBps + 5000) / 10000
 */
export function calculateCommissionMinor(orderAmountMinor, rateBps) {
  const amount = BigInt(orderAmountMinor) * BigInt(rateBps);
  return Number((amount + HALF_BIAS) / HALF_DIVISOR);
}

export function maskDestination(value) {
  if (!value || !value.trim()) {
    return "Not provided";
  }
  const trimmed = value.trim();
  if (trimmed.length <= 4) {
    return "����";
  }
  return `����${trimmed.slice(-4)}`;
}
