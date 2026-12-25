import { describe, expect, it } from "vitest";
import { removeSessionAccount } from "../src/walletfi/connectors/dapp-session-permissions";

const a = "eip155:1:0x000000000000000000000000000000000000dEaD";
const b = "eip155:1:0x000000000000000000000000000000000000bEEF";
const c = "eip155:137:0x000000000000000000000000000000000000c0Fe";
const namespaces = { eip155: { chains: ["eip155:1", "eip155:137"], accounts: [a,b,c], methods: ["personal_sign"], events: ["accountsChanged"] } };

describe("dApp session account permissions", () => {
  it("removes only the selected account and preserves the rest of the namespace", () => {
    expect(removeSessionAccount(namespaces, a)).toEqual({ eip155: { ...namespaces.eip155, accounts: [b,c] } });
  });
  it("blocks removal of the last account for a chain", () => {
    expect(() => removeSessionAccount(namespaces, c)).toThrow(/last approved account/);
  });
  it("rejects accounts that are not approved and malformed CAIP-10 values", () => {
    expect(() => removeSessionAccount(namespaces, "eip155:1:0x0000000000000000000000000000000000001234")).toThrow(/not approved/);
    expect(() => removeSessionAccount(namespaces, "bad")).toThrow(/Invalid CAIP/);
  });
});
