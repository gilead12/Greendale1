/**
 * Game Store Configuration
 * Manages treasury wallets and pricing for resource items
 */

export interface GameStoreConfig {
  treasuryWallet: string;
  network: "devnet" | "mainnet-beta" | "testnet";
  defaultPrices: Record<string, number>; // SOL prices for different item types
  priceMultipliers: Record<string, number>; // Rarity-based multipliersyar
}

// Treasury wallet addresses for different networks
export const TREASURY_WALLETS = {
  devnet: process.env.NEXT_PUBLIC_TREASURY_WALLET_DEVNET || "8W6QginLcAydYyMYjxuyKQN56NzeakDE3aadqX2AWSU5",
  testnet: process.env.NEXT_PUBLIC_TREASURY_WALLET_TESTNET || "8W6QginLcAydYyMYjxuyKQN56NzeakDE3aadqX2AWSU5",
  "mainnet-beta": process.env.NEXT_PUBLIC_TREASURY_WALLET_MAINNET || "8W6QginLcAydYyMYjxuyKQN56NzeakDE3aadqX2AWSU5",
} as const;

// Default prices for different item categories (in SOL)
export const DEFAULT_ITEM_PRICES = {
  seeds: 0.001, // Adjust prices as needed
  tools: 0.01, // Adjust prices as needed
  materials: 0.005, // Adjust prices as needed
};

// Rarity-based price multipliers
export const RARITY_MULTIPLIERS = {
  common: 1.0,
  uncommon: 2.0,
  rare: 4.0,
  epic: 8.0,
  legendary: 16.0,
} as const;

// Get the current game store configuration
export function getGameStoreConfig(): GameStoreConfig {
  const network = (process.env.NEXT_PUBLIC_NETWORK as keyof typeof TREASURY_WALLETS) || "devnet";

  return {
    treasuryWallet: TREASURY_WALLETS[network],
    network,
    defaultPrices: DEFAULT_ITEM_PRICES,
    priceMultipliers: RARITY_MULTIPLIERS,
  };
}

// Calculate price for a resource item
export function calculateResourceItemPrice(itemType: string, rarity: string = "common", quantity: number = 1): number {
  const config = getGameStoreConfig();

  // Get base price for item type
  const basePrice = config.defaultPrices[itemType as keyof typeof DEFAULT_ITEM_PRICES] || config.defaultPrices.misc;

  // Apply rarity multiplier
  const rarityMultiplier = config.priceMultipliers[rarity as keyof typeof RARITY_MULTIPLIERS] || 1.0;

  // Calculate final price
  const finalPrice = basePrice * rarityMultiplier * quantity;

  return Number(finalPrice.toFixed(6)); // Round to 6 decimal places for SOL precision
}

// Validate treasury wallet address
export function validateTreasuryWallet(address: string): boolean {
  try {
    // Basic Solana address validation (44 characters, base58)
    const base58Regex = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
    return base58Regex.test(address) && address.length >= 32;
  } catch {
    return false;
  }
}

// Get treasury wallet for current network
export function getTreasuryWallet(): string {
  const config = getGameStoreConfig();

  if (!validateTreasuryWallet(config.treasuryWallet)) {
    throw new Error(`Invalid treasury wallet address for ${config.network}: ${config.treasuryWallet}`);
  }

  return config.treasuryWallet;
}
