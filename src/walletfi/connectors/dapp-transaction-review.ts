import { formatUnits, getAddress } from "ethers";
import type { EvmNetwork } from "../types";

export interface DappTransactionReview {
  from: string;
  to: string | null;
  contractCreation: boolean;
  valueWei: string;
  valueNative: string;
  data: string;
  dataBytes: number;
  functionSelector: string | null;
  chainId: number;
  networkName: string;
  gasLimit: string | null;
  maxFeePerGas: string | null;
  maxPriorityFeePerGas: string | null;
  gasPrice: string | null;
  estimatedMaxFeeNative: string | null;
}

function parseChainId(value: unknown): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  try {
    const parsed = typeof value === "string" && /^0x[0-9a-f]+$/i.test(value)
      ? Number(BigInt(value))
      : Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function parseHexQuantity(value: unknown, field: string): bigint {
  if (value === undefined || value === null || value === "") return 0n;
  try {
    if (typeof value === "bigint") {
      if (value < 0n) throw new Error();
      return value;
    }
    if (typeof value === "number") {
      if (!Number.isSafeInteger(value) || value < 0) throw new Error();
      return BigInt(value);
    }
    if (typeof value === "string" && (/^0x[0-9a-f]+$/i.test(value) || /^\d+$/.test(value))) {
      const parsed = BigInt(value);
      if (parsed < 0n) throw new Error();
      return parsed;
    }
  } catch {
    throw new Error("Invalid transaction " + field + ".");
  }
  throw new Error("Invalid transaction " + field + ".");
}

export function reviewDappTransaction(
  input: unknown,
  network: EvmNetwork,
  expectedAddress: string
): DappTransactionReview {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("dApp transaction payload is invalid.");
  }
  const tx = input as Record<string, unknown>;
  const from = getAddress(String(tx.from ?? ""));
  const expected = getAddress(expectedAddress);
  if (from !== expected) throw new Error("Transaction sender does not match the active WalletFi account.");

  if (tx.chainId !== undefined) {
    const suppliedChainId = parseChainId(tx.chainId);
    if (suppliedChainId !== network.chainId) {
      throw new Error("Transaction chain ID does not match the approved session chain.");
    }
  }

  const toValue = tx.to;
  const to = toValue === undefined || toValue === null || toValue === ""
    ? null
    : getAddress(String(toValue));
  const data = tx.data === undefined ? "0x" : String(tx.data);
  if (!/^0x(?:[0-9a-f]{2})*$/i.test(data)) {
    throw new Error("Transaction calldata must be valid even-length hex data.");
  }
  const value = parseHexQuantity(tx.value, "value");
  const gasLimitRaw = tx.gasLimit ?? tx.gas;
  const gasLimit = gasLimitRaw === undefined ? null : parseHexQuantity(gasLimitRaw, "gas limit");
  const maxFeePerGas = tx.maxFeePerGas === undefined ? null : parseHexQuantity(tx.maxFeePerGas, "max fee per gas");
  const maxPriorityFeePerGas = tx.maxPriorityFeePerGas === undefined ? null : parseHexQuantity(tx.maxPriorityFeePerGas, "max priority fee per gas");
  const gasPrice = tx.gasPrice === undefined ? null : parseHexQuantity(tx.gasPrice, "gas price");
  const effectiveFeePerGas = maxFeePerGas ?? gasPrice;
  const estimatedMaxFee = gasLimit !== null && effectiveFeePerGas !== null ? gasLimit * effectiveFeePerGas : null;
  const dataBytes = (data.length - 2) / 2;

  return {
    from,
    to,
    contractCreation: to === null,
    valueWei: value.toString(),
    valueNative: formatUnits(value, network.nativeCurrency.decimals),
    data,
    dataBytes,
    functionSelector: dataBytes >= 4 ? data.slice(0, 10) : null,
    chainId: network.chainId,
    networkName: network.name,
    gasLimit: gasLimit?.toString() ?? null,
    maxFeePerGas: maxFeePerGas?.toString() ?? null,
    maxPriorityFeePerGas: maxPriorityFeePerGas?.toString() ?? null,
    gasPrice: gasPrice?.toString() ?? null,
    estimatedMaxFeeNative: estimatedMaxFee === null ? null : formatUnits(estimatedMaxFee, network.nativeCurrency.decimals)
  };
}
