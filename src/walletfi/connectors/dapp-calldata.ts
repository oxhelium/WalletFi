import { Interface, getAddress } from "ethers";

const erc20 = new Interface([
  "function transfer(address to,uint256 value)",
  "function approve(address spender,uint256 value)",
  "function transferFrom(address from,address to,uint256 value)",
  "function increaseAllowance(address spender,uint256 addedValue)",
  "function decreaseAllowance(address spender,uint256 subtractedValue)",
  "function permit(address owner,address spender,uint256 value,uint256 deadline,uint8 v,bytes32 r,bytes32 s)"
]);

export interface DecodedErc20Call {
  label: string;
  description: string;
  fields: Array<{ name: string; value: string }>;
  warning: string | null;
}

const UINT256_MAX = (1n << 256n) - 1n;

export function decodeErc20Call(data: string): DecodedErc20Call | null {
  if (typeof data !== "string" || !/^0x(?:[0-9a-f]{2})*$/i.test(data) || data.length < 10) return null;
  try {
    const parsed = erc20.parseTransaction({ data });
    if (!parsed) return null;
    const args = parsed.args;
    const address = (value: unknown) => getAddress(String(value));
    const amount = (value: unknown) => BigInt(value as bigint).toString() + " (raw token units)";
    if (parsed.name === "transfer") {
      return {
        label: "ERC-20 transfer",
        description: "This call instructs the token contract to transfer tokens to a specified recipient.",
        fields: [{ name: "Recipient", value: address(args[0]) }, { name: "Amount", value: amount(args[1]) }],
        warning: null
      };
    }
    if (parsed.name === "approve") {
      const value = BigInt(args[1] as bigint);
      return {
        label: "ERC-20 approve",
        description: "This call grants a spender permission to transfer tokens from your balance.",
        fields: [{ name: "Spender", value: address(args[0]) }, { name: "Allowance", value: amount(value) }],
        warning: value === UINT256_MAX ? "Unlimited allowance: the spender contract may spend the maximum permitted amount of this token." : "You may need to revoke or reduce this allowance later. Verify that you trust the spender contract."
      };
    }
    if (parsed.name === "transferFrom") {
      return {
        label: "ERC-20 transferFrom",
        description: "This call uses an allowance to transfer tokens from another account.",
        fields: [{ name: "From", value: address(args[0]) }, { name: "To", value: address(args[1]) }, { name: "Amount", value: amount(args[2]) }],
        warning: "Verify the token allowance and spender contract for the account being debited."
      };
    }
    if (parsed.name === "increaseAllowance" || parsed.name === "decreaseAllowance") {
      return {
        label: parsed.name === "increaseAllowance" ? "ERC-20 increase allowance" : "ERC-20 decrease allowance",
        description: "This call changes the spender's token allowance.",
        fields: [{ name: "Spender", value: address(args[0]) }, { name: "Allowance change", value: amount(args[1]) }],
        warning: "This changes token spending permissions. Verify the spender address."
      };
    }
    if (parsed.name === "permit") {
      const value = BigInt(args[2] as bigint);
      return {
        label: "ERC-20 permit signature submission",
        description: "This call submits an EIP-2612 permit authorization to a contract and may create or change an allowance.",
        fields: [
          { name: "Owner", value: address(args[0]) },
          { name: "Spender", value: address(args[1]) },
          { name: "Allowance", value: amount(value) },
          { name: "Deadline (Unix seconds)", value: String(args[3]) }
        ],
        warning: value === UINT256_MAX ? "Permit grants an unlimited allowance." : "Permit changes token spending permission. Verify owner, spender, token contract and deadline."
      };
    }
    return null;
  } catch {
    return null;
  }
}
