import { describe, expect, it } from "vitest";
import { Interface } from "ethers";
import { decodeErc20Call } from "../src/walletfi/connectors/dapp-calldata";

const abi = new Interface([
  "function transfer(address to,uint256 value)",
  "function approve(address spender,uint256 value)",
  "function transferFrom(address from,address to,uint256 value)",
  "function permit(address owner,address spender,uint256 value,uint256 deadline,uint8 v,bytes32 r,bytes32 s)"
]);
const a = "0x000000000000000000000000000000000000dEaD";
const b = "0x000000000000000000000000000000000000bEEF";

describe("dApp ERC-20 calldata review", () => {
  it("decodes transfer recipient and raw amount", () => {
    const data = abi.encodeFunctionData("transfer", [a, 123n]);
    const result = decodeErc20Call(data);
    expect(result?.label).toBe("ERC-20 transfer");
    expect(result?.fields).toEqual([{name:"Recipient",value:a},{name:"Amount",value:"123 (raw token units)"}]);
  });
  it("flags unlimited approve", () => {
    const result = decodeErc20Call(abi.encodeFunctionData("approve", [b, (1n << 256n) - 1n]));
    expect(result?.label).toBe("ERC-20 approve");
    expect(result?.warning).toMatch(/Unlimited allowance/);
  });
  it("decodes transferFrom and permit", () => {
    const transfer = decodeErc20Call(abi.encodeFunctionData("transferFrom", [a,b,50n]));
    expect(transfer?.fields[0]).toEqual({name:"From",value:a});
    const permit = decodeErc20Call(abi.encodeFunctionData("permit", [a,b,50n,1900000000,27,"0x"+"11".repeat(32),"0x"+"22".repeat(32)]));
    expect(permit?.label).toContain("permit");
    expect(permit?.fields[3]).toEqual({name:"Deadline (Unix seconds)",value:"1900000000"});
  });
  it("returns null for unknown selectors and malformed calldata", () => {
    expect(decodeErc20Call("0x12345678")).toBeNull();
    expect(decodeErc20Call("0x123")).toBeNull();
  });
});
