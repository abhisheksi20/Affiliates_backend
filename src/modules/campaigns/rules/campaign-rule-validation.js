import { ruleDefinition } from "./campaign-eligibility-rules.js";

export function validateEligibilityRules(rules) {
  if (rules == null) {
    return [];
  }
  if (!Array.isArray(rules)) {
    return [{ path: "eligibilityRules", message: "Eligibility rules must be a list" }];
  }
  const errors = [];
  const seen = new Set();
  rules.forEach((rule, index) => {
    const path = `eligibilityRules.${index}`;
    if (!rule || typeof rule !== "object") {
      errors.push({ path, message: "Each rule must be an object" });
      return;
    }
    const definition = ruleDefinition(rule.type);
    if (!definition) {
      errors.push({ path: `${path}.type`, message: "Unknown eligibility rule" });
      return;
    }
    if (seen.has(rule.type)) {
      errors.push({ path: `${path}.type`, message: "This rule is already set" });
    }
    seen.add(rule.type);
    if (!definition.operators.includes(rule.operator)) {
      errors.push({
        path: `${path}.operator`,
        message: "Unsupported operator",
      });
    }
    if (!Number.isInteger(rule.valueMinor) || rule.valueMinor < definition.min) {
      errors.push({
        path: `${path}.valueMinor`,
        message: "Enter a whole amount of at least 1 minor unit",
      });
    }
  });
  return errors;
}
