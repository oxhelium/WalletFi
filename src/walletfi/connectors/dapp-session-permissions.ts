/** Build an updated WalletConnect namespace after revoking one approved EVM account. */
export function removeSessionAccount(namespaces: any, caipAccount: string): any {
  if (typeof caipAccount !== "string") throw new Error("Invalid approved account.");
  const parts = caipAccount.split(":");
  if (parts.length !== 3 || parts[0] !== "eip155" || !/^\\d+$/.test(parts[1]) || !/^0x[0-9a-fA-F]{40}$/.test(parts[2])) {
    throw new Error("Invalid CAIP-10 EVM account.");
  }
  const eip155 = namespaces?.eip155;
  if (!eip155 || !Array.isArray(eip155.accounts) || !eip155.accounts.includes(caipAccount)) {
    throw new Error("Account is not approved in this session.");
  }
  const sameChain = eip155.accounts.filter((item: string) => typeof item === "string" && item.split(":").slice(0, 2).join(":") === parts.slice(0, 2).join(":"));
  if (sameChain.length <= 1) throw new Error("Cannot revoke the last approved account for this chain. Disconnect the complete session instead.");
  return {
    ...namespaces,
    eip155: { ...eip155, accounts: eip155.accounts.filter((item: string) => item !== caipAccount) }
  };
}
