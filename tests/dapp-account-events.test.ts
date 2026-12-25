import { describe, expect, it } from "vitest";
import { buildAccountChangedEvents } from "../src/walletfi/connectors/dapp-account-events";

const approved = "0x000000000000000000000000000000000000dEaD";
const other = "0x000000000000000000000000000000000000bEEF";
const session = { topic: "topic-1", namespaces: { eip155: { accounts: [
  "eip155:1:" + approved,
  "eip155:137:" + approved,
  "eip155:1:" + other
] } } };

describe("dApp accountChanged events", () => {
  it("emits the selected HD account for every approved chain", () => {
    expect(buildAccountChangedEvents([session], other)).toEqual([
      { topic: "topic-1", chainId: 1, caipChainId: "eip155:1", accounts: [other] },
      { topic: "topic-1", chainId: 137, caipChainId: "eip155:137", accounts: [] }
    ]);
  });
  it("emits an empty account list when the active account is not approved", () => {
    const result = buildAccountChangedEvents([session], "0x000000000000000000000000000000000000c0Fe");
    expect(result).toHaveLength(2);
    expect(result.every(item => item.accounts.length === 0)).toBe(true);
  });
  it("ignores malformed namespaces and rejects an invalid active address", () => {
    expect(buildAccountChangedEvents([{topic:"bad",namespaces:{}}], approved)).toEqual([]);
    expect(() => buildAccountChangedEvents([session], "not-an-address")).toThrow(/invalid/);
  });
});
