import * as chains from "viem/chains";
import { injected, safe, coinbaseWallet as wagmiCoinbaseWallet } from "wagmi/connectors";
import { metaMask } from "wagmi/connectors";
import scaffoldConfig from "~~/scaffold.config";

const { onlyLocalBurnerWallet, targetNetworks } = scaffoldConfig;

/**
 * wagmi connectors without WalletConnect
 */
export const wagmiConnectors = [
  // Rainbow Wallet (uses injected connector)
  injected({
    target: "rainbow",
  }),
  // MetaMask
  metaMask(),
  // Generic injected connector for other wallets
  injected(),
  // Coinbase Wallet
  wagmiCoinbaseWallet({
    appName: "Greendale",
    appLogoUrl: "https://example.com/logo.png",
  }),
  // Safe Wallet
  safe(),
];
