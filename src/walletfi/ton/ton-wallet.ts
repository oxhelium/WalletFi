import { Buffer } from "buffer";
import { Address, toNano, fromNano } from "@ton/core";
import { deriveEd25519Path, keyPairFromSeed, mnemonicToPrivateKey, mnemonicValidate } from "@ton/crypto";
import { Mnemonic } from "ethers";
import { TonClient, WalletContractV4, internal } from "@ton/ton";

if (!(globalThis as typeof globalThis & { Buffer?: typeof Buffer }).Buffer) {
  (globalThis as typeof globalThis & { Buffer?: typeof Buffer }).Buffer = Buffer;
}

export type TonNetwork = "mainnet" | "testnet";
export const TON_ENDPOINTS: Record<TonNetwork, string> = {
  mainnet: "https://toncenter.com/api/v2/jsonRPC",
  testnet: "https://testnet.toncenter.com/api/v2/jsonRPC"
};

/** Derive TON from the same BIP-39 phrase used by EVM (SLIP-0010, m/44'/607'/0'). */
export async function validateTonMnemonic(value: string): Promise<boolean> {
  const words = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 12) {
    try { return Mnemonic.isValidMnemonic(words.join(" ")); } catch { return false; }
  }
  // Backward compatibility for older WalletFi vaults with a TON-native 24-word phrase.
  if (words.length === 24) {
    try { return await mnemonicValidate(words); } catch { return false; }
  }
  return false;
}

export async function deriveTonWallet(value: string) {
  const words = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!(await validateTonMnemonic(value))) throw new Error("Invalid recovery phrase. Use the WalletFi 12-word phrase or a legacy TON 24-word phrase.");
  const keys = words.length === 12
    ? (() => { throw new Error("TON key derivation must be asynchronous."); })()
    : await mnemonicToPrivateKey(words);
  let keyPair = keys;
  if (words.length === 12) {
    const bip39Seed = Buffer.from(Mnemonic.fromPhrase(words.join(" ")).computeSeed().slice(2), "hex");
    const childSeed = await deriveEd25519Path(bip39Seed, [44, 607, 0]);
    keyPair = keyPairFromSeed(childSeed) as typeof keys;
  }
  const wallet = WalletContractV4.create({ workchain: 0, publicKey: keyPair.publicKey });
  return { address: wallet.address.toString({ bounceable: false, urlSafe: true }), keys: keyPair, wallet };
}

export function createTonClient(network: TonNetwork): TonClient {
  return new TonClient({ endpoint: TON_ENDPOINTS[network], timeout: 15000 });
}
export async function getTonBalance(value: string, network: TonNetwork): Promise<string> {
  const client = createTonClient(network);
  return fromNano(await client.getBalance(Address.parse(value)));
}
export function validateTonTransfer(recipient: string, amount: string): bigint {
  let address: Address;
  try { address = Address.parse(recipient.trim()); } catch { throw new Error("Enter a valid TON address."); }
  if (address.workChain !== 0) throw new Error("Only standard TON basechain addresses are supported.");
  let nano: bigint;
  try { nano = toNano(amount.trim()); } catch { throw new Error("Enter a valid TON amount (up to 9 decimal places)."); }
  if (nano <= 0n) throw new Error("TON amount must be greater than zero.");
  return nano;
}
export async function sendTonTransfer(mnemonic: string, network: TonNetwork, recipient: string, amount: string) {
  const nano = validateTonTransfer(recipient, amount);
  const { keys, wallet } = await deriveTonWallet(mnemonic);
  const contract = createTonClient(network).open(wallet);
  const balance = await contract.getBalance();
  if (balance < nano + toNano("0.06")) throw new Error("Insufficient TON balance. Keep at least 0.06 TON available for network fees.");
  const seqno = await contract.getSeqno();
  await contract.sendTransfer({ seqno, secretKey: keys.secretKey, messages: [internal({ to: Address.parse(recipient.trim()), value: nano, bounce: true })] });
  return { address: wallet.address.toString({ bounceable: false, urlSafe: true }), seqno, network };
}
