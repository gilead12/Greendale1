import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { clusterApiUrl } from "@solana/web3.js";

// Game NFT Program IDL Types
export type GameItemStat = {
  statType: string;
  value: number;
};

export type GameCollection = {
  authority: string;
  name: string;
  symbol: string;
  uri: string;
  totalSupply: number;
  isMutable: boolean;
};

export type GameItem = {
  owner: string;
  mint: string;
  itemType: string;
  rarity: string;
  stats: GameItemStat[];
  createdAt: number;
  upgradeCount: number;
  isTransferable: boolean;
};

// Marketplace Program IDL Types
export type Marketplace = {
  authority: string;
  feePercentage: number;
  totalListings: number;
  isActive: boolean;
};

export type Listing = {
  seller: string;
  mint: string;
  price: number;
  itemType: string;
  metadataUri: string;
  isActive: boolean;
  createdAt: number;
  listingId: number;
};

// Game NFT Program IDL
export const GAME_NFT_IDL = {
  version: "0.1.0",
  name: "game_nft",
  instructions: [
    {
      name: "initializeCollection",
      accounts: [
        { name: "collection", isMut: true, isSigner: false },
        { name: "authority", isMut: true, isSigner: true },
        { name: "mint", isMut: true, isSigner: true },
        { name: "authorityTokenAccount", isMut: true, isSigner: true },
        { name: "tokenProgram", isMut: false, isSigner: false },
        { name: "systemProgram", isMut: false, isSigner: false },
        { name: "rent", isMut: false, isSigner: false },
      ],
      args: [
        { name: "name", type: "string" },
        { name: "symbol", type: "string" },
        { name: "uri", type: "string" },
      ],
    },
    {
      name: "mintGameItem",
      accounts: [
        { name: "gameItem", isMut: true, isSigner: false },
        { name: "collection", isMut: true, isSigner: false },
        { name: "authority", isMut: true, isSigner: true },
        { name: "player", isMut: true, isSigner: true },
        { name: "mint", isMut: true, isSigner: true },
        { name: "playerTokenAccount", isMut: true, isSigner: true },
        { name: "collectionMint", isMut: false, isSigner: false },
        { name: "tokenProgram", isMut: false, isSigner: false },
        { name: "systemProgram", isMut: false, isSigner: false },
        { name: "rent", isMut: false, isSigner: false },
      ],
      args: [
        { name: "name", type: "string" },
        { name: "symbol", type: "string" },
        { name: "uri", type: "string" },
        { name: "itemType", type: "string" },
        { name: "rarity", type: "string" },
        { name: "stats", type: { vec: { defined: "GameItemStat" } } },
      ],
    },
    {
      name: "upgradeItem",
      accounts: [
        { name: "gameItem", isMut: true, isSigner: false },
        { name: "player", isMut: true, isSigner: true },
      ],
      args: [{ name: "newStats", type: { vec: { defined: "GameItemStat" } } }],
    },
    {
      name: "transferItem",
      accounts: [
        { name: "gameItem", isMut: true, isSigner: false },
        { name: "currentOwner", isMut: true, isSigner: true },
        { name: "newOwner", isMut: false, isSigner: false },
      ],
      args: [],
    },
  ],
  accounts: [
    {
      name: "GameCollection",
      type: {
        kind: "struct",
        fields: [
          { name: "authority", type: "publicKey" },
          { name: "name", type: "string" },
          { name: "symbol", type: "string" },
          { name: "uri", type: "string" },
          { name: "totalSupply", type: "u64" },
          { name: "isMutable", type: "bool" },
        ],
      },
    },
    {
      name: "GameItem",
      type: {
        kind: "struct",
        fields: [
          { name: "owner", type: "publicKey" },
          { name: "mint", type: "publicKey" },
          { name: "itemType", type: "string" },
          { name: "rarity", type: "string" },
          { name: "stats", type: { vec: { defined: "GameItemStat" } } },
          { name: "createdAt", type: "i64" },
          { name: "upgradeCount", type: "u8" },
          { name: "isTransferable", type: "bool" },
        ],
      },
    },
  ],
  types: [
    {
      name: "GameItemStat",
      type: {
        kind: "struct",
        fields: [
          { name: "statType", type: "string" },
          { name: "value", type: "u32" },
        ],
      },
    },
  ],
  errors: [
    { code: 6000, name: "NotOwner", msg: "You are not the owner of this item" },
    { code: 6001, name: "NotTransferable", msg: "This item is not transferable" },
  ],
} as const;

// Marketplace Program IDL
export const MARKETPLACE_IDL = {
  version: "0.1.0",
  name: "marketplace",
  instructions: [
    {
      name: "initializeMarketplace",
      accounts: [
        { name: "marketplace", isMut: true, isSigner: false },
        { name: "authority", isMut: true, isSigner: true },
        { name: "systemProgram", isMut: false, isSigner: false },
      ],
      args: [],
    },
    {
      name: "createListing",
      accounts: [
        { name: "listing", isMut: true, isSigner: false },
        { name: "marketplace", isMut: true, isSigner: false },
        { name: "seller", isMut: true, isSigner: true },
        { name: "mint", isMut: false, isSigner: false },
        { name: "sellerTokenAccount", isMut: true, isSigner: false },
        { name: "escrowTokenAccount", isMut: true, isSigner: false },
        { name: "tokenProgram", isMut: false, isSigner: false },
        { name: "systemProgram", isMut: false, isSigner: false },
        { name: "rent", isMut: false, isSigner: false },
      ],
      args: [
        { name: "price", type: "u64" },
        { name: "itemType", type: "string" },
        { name: "metadataUri", type: "string" },
      ],
    },
    {
      name: "purchaseItem",
      accounts: [
        { name: "listing", isMut: true, isSigner: false },
        { name: "marketplace", isMut: true, isSigner: false },
        { name: "buyer", isMut: true, isSigner: true },
        { name: "seller", isMut: true, isSigner: false },
        { name: "marketplaceAuthority", isMut: true, isSigner: false },
        { name: "mint", isMut: false, isSigner: false },
        { name: "buyerTokenAccount", isMut: true, isSigner: false },
        { name: "escrowTokenAccount", isMut: true, isSigner: false },
        { name: "tokenProgram", isMut: false, isSigner: false },
        { name: "systemProgram", isMut: false, isSigner: false },
        { name: "rent", isMut: false, isSigner: false },
      ],
      args: [],
    },
    {
      name: "cancelListing",
      accounts: [
        { name: "listing", isMut: true, isSigner: false },
        { name: "marketplace", isMut: true, isSigner: false },
        { name: "seller", isMut: true, isSigner: true },
        { name: "mint", isMut: false, isSigner: false },
        { name: "sellerTokenAccount", isMut: true, isSigner: false },
        { name: "escrowTokenAccount", isMut: true, isSigner: false },
        { name: "tokenProgram", isMut: false, isSigner: false },
      ],
      args: [],
    },
    {
      name: "updateListingPrice",
      accounts: [
        { name: "listing", isMut: true, isSigner: false },
        { name: "seller", isMut: false, isSigner: true },
      ],
      args: [{ name: "newPrice", type: "u64" }],
    },
  ],
  accounts: [
    {
      name: "Marketplace",
      type: {
        kind: "struct",
        fields: [
          { name: "authority", type: "publicKey" },
          { name: "feePercentage", type: "u16" },
          { name: "totalListings", type: "u64" },
          { name: "isActive", type: "bool" },
        ],
      },
    },
    {
      name: "Listing",
      type: {
        kind: "struct",
        fields: [
          { name: "seller", type: "publicKey" },
          { name: "mint", type: "publicKey" },
          { name: "price", type: "u64" },
          { name: "itemType", type: "string" },
          { name: "metadataUri", type: "string" },
          { name: "isActive", type: "bool" },
          { name: "createdAt", type: "i64" },
          { name: "listingId", type: "u64" },
        ],
      },
    },
  ],
  errors: [
    { code: 6000, name: "ListingNotActive", msg: "Listing is not active" },
    { code: 6001, name: "NotSeller", msg: "You are not the seller of this listing" },
    { code: 6002, name: "InsufficientTokens", msg: "Insufficient tokens in account" },
    { code: 6003, name: "InvalidPrice", msg: "Invalid price - must be greater than 0" },
    { code: 6004, name: "CalculationError", msg: "Arithmetic calculation error" },
  ],
} as const;

export type SolanaConfig = {
  network: WalletAdapterNetwork;
  rpcEndpoint: string;
  programIds: {
    marketplace: string;
    gameNFT: string;
  };
  deployedContracts: {
    marketplace: {
      programId: string;
      authority: string;
    };
    gameNFT: {
      programId: string;
      authority: string;
    };
  };
};

const solanaConfig: SolanaConfig = {
  // The Solana network to connect to
  network: WalletAdapterNetwork.Devnet,

  // RPC endpoint for the network
  rpcEndpoint: process.env.NEXT_PUBLIC_SOLANA_RPC_URL || clusterApiUrl(WalletAdapterNetwork.Devnet),

  // Program IDs - Both programs now deployed
  programIds: {
    marketplace: "2DbXVWzQkEXVXq1sz9BnTE6pvMXKKc8aP7q96q1cW7zZ", // Your deployed marketplace program
    gameNFT: "6DEsh6tx6QQjRQgpLjRxFX5AqcBpkRggs6aL4gBE6sMA", // Your deployed Game NFT program
  },

  // Deployed contract addresses
  deployedContracts: {
    marketplace: {
      programId: "2DbXVWzQkEXVXq1sz9BnTE6pvMXKKc8aP7q96q1cW7zZ", // Your deployed marketplace program
      authority: process.env.NEXT_PUBLIC_MARKETPLACE_AUTHORITY || "",
    },
    gameNFT: {
      programId: "6DEsh6tx6QQjRQgpLjRxFX5AqcBpkRggs6aL4gBE6sMA", // Your deployed Game NFT program
      authority: process.env.NEXT_PUBLIC_GAME_NFT_AUTHORITY || "",
    },
  },
};

export default solanaConfig;
