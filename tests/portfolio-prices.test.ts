import { describe, expect, it } from "vitest";
import { usdValue } from "../src/walletfi/prices/coingecko";

describe("portfolio USD valuation", () => {
  it("calculates a balance value from a valid USD price", () => {
    expect(usdValue("1.25", 2000)).toBe(2500);
  });

  it("returns zero for unavailable or invalid prices without throwing", () => {
    expect(usdValue("1.25", undefined)).toBe(0);
    expect(usdValue("not-a-number", 10)).toBe(0);
    expect(usdValue("-2", 10)).toBe(0);
    expect(usdValue("2", Number.NaN)).toBe(0);
  });
});
