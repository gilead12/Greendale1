import * as chains from "viem/chains";

export type ScaffoldConfig = {
  targetNetworks: readonly chains.Chain[];
  pollingInterval: number;
  alchemyApiKey: string;
  rpcOverrides?: Record<number, string>;
  walletConnectProjectId?: string;
  onlyLocalBurnerWallet: boolean;
};

export const DEFAULT_ALCHEMY_API_KEY = "";

// Define ApeChain Curtis testnet
const apeChainCurtis = {
  id: 33111,
  name: "ApeChain Curtis",
  nativeCurrency: { name: "APE", symbol: "APE", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://curtis.rpc.caldera.xyz/http"] },
    public: { http: ["https://curtis.rpc.caldera.xyz/http"] },
  },
  blockExplorers: {
    default: {
      name: "ApeChain Curtis Explorer",
      url: "https://curtis.explorer.caldera.xyz",
    },
  },
  testnet: true,
} as const satisfies chains.Chain;

const scaffoldConfig = {
  // The networks on which your DApp is live
  targetNetworks: [chains.arbitrumSepolia, apeChainCurtis],

  // The interval at which your front-end polls the RPC servers for new data
  // it has no effect if you only target the local network (default is 4000)
  pollingInterval: 30000,

  // This is ours Alchemy's default API key.
  // You can get your own at https://dashboard.alchemyapi.io
  // It's recommended to store it in an env variable:
  // .env.local for local testing, and in the Vercel/system env config for live apps.
  alchemyApiKey: process.env.NEXT_PUBLIC_ALCHEMY_API_KEY || DEFAULT_ALCHEMY_API_KEY,

  // If you want to use a different RPC for a specific network, you can add it here.
  // The key is the chain ID, and the value is the HTTP RPC URL
  rpcOverrides: {
    // Add custom RPC endpoints if needed
    // Arbitrum Sepolia (421614) - Using official Arbitrum RPC endpoint
    421614: "https://sepolia-rollup.arbitrum.io/rpc",
    // ApeChain Curtis (33111) - Using official ApeChain Curtis RPC endpoint
    33111: "https://curtis.rpc.caldera.xyz/http",
  },

  // WalletConnect project ID is no longer needed since we removed WalletConnect
  // walletConnectProjectId: process.env.NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID || "3a8170812b534d0ff9d794f19a901d64",

  // Only show the Burner Wallet when running on hardhat network
  onlyLocalBurnerWallet: false,
} as const satisfies ScaffoldConfig;

export default scaffoldConfig;
