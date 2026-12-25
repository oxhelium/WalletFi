import { describe, expect, it } from "vitest";
import { buildReceiveUri } from "../src/walletfi/receive/qr";

describe("network-specific receive URI", () => {
  it("encodes the checksum address and selected chain ID", () => {
    expect(buildReceiveUri("0x000000000000000000000000000000000000dead", 8453)).toBe("ethereum:0x000000000000000000000000000000000000dEaD@8453");
  });
  it("rejects invalid addresses and chain IDs", () => {
    expect(() => buildReceiveUri("bad", 1)).toThrow(/valid EVM address/);
    expect(() => buildReceiveUri("0x000000000000000000000000000000000000dEaD", 0)).toThrow(/valid EVM chain ID/);
    expect(() => buildReceiveUri("0x000000000000000000000000000000000000dEaD", 1.2)).toThrow(/valid EVM chain ID/);
  });
});
