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
        description: "এই call token contract-কে নির্দিষ্ট recipient-এ token পাঠাতে বলছে।",
        fields: [{ name: "Recipient", value: address(args[0]) }, { name: "Amount", value: amount(args[1]) }],
        warning: null
      };
    }
    if (parsed.name === "approve") {
      const value = BigInt(args[1] as bigint);
      return {
        label: "ERC-20 approve",
        description: "এই call spender-কে আপনার token balance থেকে transfer করার allowance দিতে বলছে।",
        fields: [{ name: "Spender", value: address(args[0]) }, { name: "Allowance", value: amount(value) }],
        warning: value === UINT256_MAX ? "Unlimited allowance: spender contract আপনার এই token-এর সর্বোচ্চ অনুমোদিত পরিমাণ খরচ করতে পারবে।" : "Allowance পরে revoke বা কমাতে হতে পারে; spender contract বিশ্বাসযোগ্য কি না যাচাই করুন।"
      };
    }
    if (parsed.name === "transferFrom") {
      return {
        label: "ERC-20 transferFrom",
        description: "এই call allowance ব্যবহার করে অন্য account থেকে token সরাতে বলছে।",
        fields: [{ name: "From", value: address(args[0]) }, { name: "To", value: address(args[1]) }, { name: "Amount", value: amount(args[2]) }],
        warning: "যে account-এর token সরানো হবে তার allowance এবং spender contract যাচাই করুন।"
      };
    }
    if (parsed.name === "increaseAllowance" || parsed.name === "decreaseAllowance") {
      return {
        label: parsed.name === "increaseAllowance" ? "ERC-20 increase allowance" : "ERC-20 decrease allowance",
        description: "এই call spender-এর token allowance পরিবর্তন করবে।",
        fields: [{ name: "Spender", value: address(args[0]) }, { name: "Allowance change", value: amount(args[1]) }],
        warning: "এটি token spending permission পরিবর্তন করে; spender address যাচাই করুন।"
      };
    }
    if (parsed.name === "permit") {
      const value = BigInt(args[2] as bigint);
      return {
        label: "ERC-20 permit signature submission",
        description: "এই call EIP-2612 permit authorization contract-এ জমা দেবে; এটি allowance তৈরি বা পরিবর্তন করতে পারে।",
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
