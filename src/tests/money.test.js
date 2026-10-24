import { describe, expect, it } from "vitest";
import { calculateCommissionMinor } from "../utils/money.js";

describe("commission rounding", () => {
  it("calculates an exact 10 percent commission in paise", () => {
    expect(calculateCommissionMinor(100000, 1000)).toBe(10000);
  });

  it("rounds half a paise up", () => {
    expect(calculateCommissionMinor(5, 1000)).toBe(1);
  });

  it("rounds a tenth of a paise down", () => {
    expect(calculateCommissionMinor(1, 1000)).toBe(0);
  });

  it("rounds 999 paise at 10 percent to 100 paise", () => {
    expect(calculateCommissionMinor(999, 1000)).toBe(100);
  });
});
