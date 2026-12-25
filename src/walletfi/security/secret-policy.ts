/**
 * Secret-handling contract for WalletFi.
 * Never log, transmit, or persist recovery phrases/private keys in plaintext.
 * The encrypted vault and re-authentication flow are implemented in the next security milestone.
 */
export function assertNeverSendSecretToServer(_secret: string): never {
  throw new Error("Recovery phrases and private keys must remain local to the device");
}
