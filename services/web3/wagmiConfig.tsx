// Removed wallet imports since we're using Solana-only
import { Chain } from "viem";
import { mainnet } from "viem/chains";
import { createConfig, http } from "wagmi";
import scaffoldConfig, { DEFAULT_ALCHEMY_API_KEY, ScaffoldConfig } from "~~/scaffold.config";
import { getAlchemyHttpUrl } from "~~/utils/scaffold-eth";

const { targetNetworks } = scaffoldConfig;

// For Solana-only game, use minimal supported chain to avoid wagmi errors
// We're not actually using these chains, just providing a valid config
export const enabledChains = [mainnet]; // Use mainnet as a fallback

// Build transports for mainnet only (Solana-only game)
const transports: Record<number, any> = {};
const httpConfig = {
  timeout: 10_000, // 10 second timeout
  retryCount: 3,
  retryDelay: 1000, // 1 second delay between retries
};

// Use default mainnet transport
transports[mainnet.id] = http(undefined, httpConfig);

// For Solana-only game, use minimal connectors to avoid chain compatibility issues
const connectors = [];

export const wagmiConfig = createConfig({
  chains: enabledChains,
  connectors,
  transports,
});
