import type { EvmNetwork, TrackedToken } from "../types";

const nativeCoinIds: Record<number, string> = {
  1: "ethereum",
  137: "polygon-ecosystem-token",
  42161: "ethereum",
  10: "ethereum",
  8453: "ethereum",
  56: "binancecoin",
  43114: "avalanche-2"
};

const platformIds: Record<number, string> = {
  1: "ethereum",
  137: "polygon-pos",
  42161: "arbitrum-one",
  10: "optimistic-ethereum",
  8453: "base",
  56: "binance-smart-chain",
  43114: "avalanche"
};

type CoinGeckoSimplePrice = Record<string, { usd?: number }>;
type CoinGeckoTokenPrice = Record<string, { usd?: number }>;

async function readJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`Price provider returned HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

export async function fetchPortfolioPrices(
  networks: EvmNetwork[],
  tokens: TrackedToken[]
): Promise<Record<string, number>> {
  const result: Record<string, number> = {};
  const coinIds = [...new Set(networks.map(n => nativeCoinIds[n.chainId]).filter((id): id is string => !!id))];
  if (coinIds.length) {
    try {
      const query = new URLSearchParams({ ids: coinIds.join(","), vs_currencies: "usd" });
      const data = await readJson<CoinGeckoSimplePrice>(`https://api.coingecko.com/api/v3/simple/price?${query}`);
      for (const network of networks) {
        const id = nativeCoinIds[network.chainId];
        const price = id ? data[id]?.usd : undefined;
        if (typeof price === "number" && Number.isFinite(price)) result[`${network.chainId}:native`] = price;
      }
    } catch {
      // Price feeds are optional; RPC balances remain available when pricing is offline.
    }
  }
  const byPlatform = new Map<string, { chainIds: number[]; addresses: Set<string> }>();
  for (const token of tokens) {
    const platform = platformIds[token.chainId];
    if (!platform) continue;
    const entry = byPlatform.get(platform) ?? { chainIds: [], addresses: new Set<string>() };
    if (!entry.chainIds.includes(token.chainId)) entry.chainIds.push(token.chainId);
    entry.addresses.add(token.address.toLowerCase());
    byPlatform.set(platform, entry);
  }
  await Promise.all([...byPlatform.entries()].map(async ([platform, group]) => {
    try {
      const query = new URLSearchParams({ contract_addresses: [...group.addresses].join(","), vs_currencies: "usd" });
      const data = await readJson<CoinGeckoTokenPrice>(`https://api.coingecko.com/api/v3/simple/token_price/${platform}?${query}`);
      for (const token of tokens) {
        if (!group.chainIds.includes(token.chainId)) continue;
        const price = data[token.address.toLowerCase()]?.usd;
        if (typeof price === "number" && Number.isFinite(price)) result[`${token.chainId}:${token.address.toLowerCase()}`] = price;
      }
    } catch {
      // Some tokens have no listed market price or the public API may rate-limit.
    }
  }));
  return result;
}

export function usdValue(balance: string, price: number | undefined): number {
  if (price === undefined || !Number.isFinite(price)) return 0;
  const amount = Number(balance);
  return Number.isFinite(amount) && amount > 0 ? amount * price : 0;
}
