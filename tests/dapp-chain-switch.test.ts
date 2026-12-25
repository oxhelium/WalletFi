import { describe, expect, it } from "vitest";
import { getApprovedSwitchChain } from "../src/walletfi/connectors/dapp-chain-switch";

const networks = [
  { chainId: 1, name: "Ethereum", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://rpc.invalid.example"] },
  { chainId: 137, name: "Polygon", nativeCurrency: { name: "POL", symbol: "POL", decimals: 18 }, rpcUrls: ["https://rpc.invalid.example"] }
];

describe("dApp approved chain switching", () => {
  it("accepts hexadecimal IDs for chains approved in the session", () => {
    expect(getApprovedSwitchChain("0x89", networks, ["eip155:1:0xabc", "eip155:137:0xabc"]))
      .toEqual({ chainId: 137, caipChainId: "eip155:137" });
  });

  it("rejects a configured chain that the session did not approve", () => {
    expect(() => getApprovedSwitchChain(137, networks, ["eip155:1:0xabc"]))
      .toThrow(/not been approved/);
  });

  it("rejects unconfigured and malformed chain IDs", () => {
    expect(() => getApprovedSwitchChain(10, networks, ["eip155:10:0xabc"]))
      .toThrow(/not configured/);
    expect(() => getApprovedSwitchChain("0xzz", networks, []))
      .toThrow(/invalid/);
  });
});
