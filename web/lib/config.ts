import { defineChain, type Address } from "viem";
import { foundry } from "viem/chains";

export const aevum = defineChain({
  id: 44005,
  name: "QDay Aevum Testnet",
  nativeCurrency: { name: "tQDAY", symbol: "tQDAY", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc-test.qday.info"] } },
  blockExplorers: { default: { name: "Aevum Explorer", url: "https://explorer-test.qday.info" } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
  testnet: true,
});

const network = process.env.NEXT_PUBLIC_NETWORK === "local" ? "local" : "aevum";

export const chain = network === "local" ? foundry : aevum;
export const isLocal = network === "local";

export const TUSD8_AEVUM: Address = "0x456569838f1d43009A91ebA4263147Afd7233483";

export const addresses = {
  escrow: process.env.NEXT_PUBLIC_ESCROW as Address | undefined,
  registry: process.env.NEXT_PUBLIC_REGISTRY as Address | undefined,
  token: (process.env.NEXT_PUBLIC_TOKEN as Address | undefined) ?? (isLocal ? undefined : TUSD8_AEVUM),
};

export const isConfigured = Boolean(addresses.escrow && addresses.registry && addresses.token);

export const TOKEN_DECIMALS = 6;
export const TOKEN_SYMBOL = "tUSD8";
export const FAUCET_URL = "https://faucet.qday.info";
export const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL ?? "https://github.com/Babyhex7/chainwork";

/** Aevum caps eth_getLogs at 1,000 blocks per request. */
export const LOG_CHUNK = 1000n;

export function explorerTx(hash: string) {
  return chain.blockExplorers ? `${chain.blockExplorers.default.url}/tx/${hash}` : undefined;
}

export function explorerAddress(address: string) {
  return chain.blockExplorers ? `${chain.blockExplorers.default.url}/address/${address}` : undefined;
}
