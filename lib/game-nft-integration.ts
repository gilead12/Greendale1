"use client";

import { WalletContextState } from "@solana/wallet-adapter-react";
import { Connection, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { GameItemStat } from "~~/solana.config";
import solanaConfig from "~~/solana.config";

// Game NFT Program Interface
export class GameNFTIntegration {
  private connection: Connection;
  private wallet: WalletContextState | null = null;
  private programId: PublicKey;

  constructor(connection: Connection) {
    this.connection = connection;
    this.programId = new PublicKey(solanaConfig.programIds.gameNFT);
  }

  // Initialize with wallet
  setWallet(wallet: WalletContextState) {
    this.wallet = wallet;
  }

  // Get collection PDA
  getCollectionPDA(authority: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync([Buffer.from("collection"), authority.toBuffer()], this.programId);
  }

  // Get game item PDA
  getGameItemPDA(mint: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync([Buffer.from("game_item"), mint.toBuffer()], this.programId);
  }

  // Helper function to create instruction data buffer
  private createInstructionData(discriminator: number[], data: any[]): Buffer {
    // This is a simplified version - in practice you'd use proper Anchor serialization
    const buffers = [
      Buffer.from(
        new Uint8Array([
          discriminator[0],
          discriminator[1],
          discriminator[2],
          discriminator[3],
          discriminator[4],
          discriminator[5],
          discriminator[6],
          discriminator[7],
        ]),
      ),
    ];

    // Add data serialization here based on your program's expected format
    // This is a placeholder - you'd need proper borsh serialization

    return Buffer.concat(buffers);
  }

  // Fetch account data using the connection
  async fetchAccountData(address: PublicKey): Promise<any> {
    try {
      const accountInfo = await this.connection.getAccountInfo(address);
      if (!accountInfo) return null;

      // Parse account data here - you'd need proper deserialization
      // This is a simplified version
      return {
        address: address.toBase58(),
        data: accountInfo.data,
        owner: accountInfo.owner.toBase58(),
      };
    } catch (error) {
      return null;
    }
  }

  // Get player's game items (simplified version)
  async getPlayerItems(playerPubkey: PublicKey): Promise<any[]> {
    try {
      // In a real implementation, you'd use proper account filtering
      // For now, return empty array - this would need RPC calls to get program accounts
      const programAccounts = await this.connection.getProgramAccounts(this.programId, {
        filters: [
          {
            memcmp: {
              offset: 8, // Skip discriminator
              bytes: playerPubkey.toBase58(),
            },
          },
        ],
      });

      return programAccounts.map(account => ({
        pubkey: account.pubkey,
        account: account.account,
      }));
    } catch (error) {
      return [];
    }
  }

  // Get collection info
  async getCollection(authority: PublicKey): Promise<any> {
    const [collectionPDA] = this.getCollectionPDA(authority);
    return await this.fetchAccountData(collectionPDA);
  }

  // Get specific game item
  async getGameItem(mint: PublicKey): Promise<any> {
    const [gameItemPDA] = this.getGameItemPDA(mint);
    return await this.fetchAccountData(gameItemPDA);
  }

  // Send transaction helper
  async sendTransaction(transaction: Transaction): Promise<string> {
    if (!this.wallet?.publicKey || !this.wallet?.signTransaction) {
      throw new Error("Wallet not connected");
    }

    transaction.recentBlockhash = (await this.connection.getLatestBlockhash()).blockhash;
    transaction.feePayer = this.wallet.publicKey;

    const signedTransaction = await this.wallet.signTransaction(transaction);
    const signature = await this.connection.sendRawTransaction(signedTransaction.serialize());

    await this.connection.confirmTransaction(signature);
    return signature;
  }

  // Helper function to create game stats for common item types
  static createItemStats(itemType: string, rarity: string): GameItemStat[] {
    const baseStats: Record<string, GameItemStat[]> = {
      tool: [
        { statType: "durability", value: 100 },
        { statType: "efficiency", value: 1 },
      ],
      weapon: [
        { statType: "damage", value: 10 },
        { statType: "durability", value: 100 },
      ],
      armor: [
        { statType: "defense", value: 5 },
        { statType: "durability", value: 100 },
      ],
      food: [
        { statType: "nutrition", value: 20 },
        { statType: "health_restore", value: 10 },
      ],
      resource: [
        { statType: "quality", value: 1 },
        { statType: "quantity", value: 1 },
      ],
    };

    let stats = baseStats[itemType] || baseStats.resource;

    // Apply rarity multipliers
    const rarityMultipliers: Record<string, number> = {
      common: 1,
      uncommon: 1.2,
      rare: 1.5,
      epic: 2,
      legendary: 3,
    };

    const multiplier = rarityMultipliers[rarity] || 1;

    return stats.map(stat => ({
      ...stat,
      value: Math.floor(stat.value * multiplier),
    }));
  }
}

// Export singleton instance
export const gameNFTIntegration = new GameNFTIntegration(new Connection(solanaConfig.rpcEndpoint, "confirmed"));

// Helper hook for React components
export const useGameNFTIntegration = () => {
  return {
    service: gameNFTIntegration,
    createItemStats: GameNFTIntegration.createItemStats,
    programId: solanaConfig.programIds.gameNFT,
  };
};

// Game integration helpers for your existing game logic
export const GameNFTHelpers = {
  // Convert game item to NFT metadata
  createNFTMetadata: (item: any) => ({
    name: `${item.name} (${item.rarity})`,
    symbol: "GDL",
    description: `A ${item.rarity} ${item.type} from Greendale Game`,
    image: `/assets/icons/items/${item.type}/${item.name}.png`,
    attributes: [
      { trait_type: "Type", value: item.type },
      { trait_type: "Rarity", value: item.rarity },
      { trait_type: "Level", value: item.level || 1 },
      ...Object.entries(item.stats || {}).map(([key, value]) => ({
        trait_type: key,
        value: value,
      })),
    ],
  }),

  // Convert item stats to GameItemStat format
  convertToGameItemStats: (stats: Record<string, number>): GameItemStat[] => {
    return Object.entries(stats).map(([statType, value]) => ({
      statType,
      value: Number(value),
    }));
  },

  // Generate item URI (for IPFS or centralized storage)
  generateItemURI: (item: any) => {
    // In production, you'd upload to IPFS or your metadata service
    return `https://api.greendale.game/metadata/${item.id}`;
  },
};
