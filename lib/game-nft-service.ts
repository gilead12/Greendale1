"use client";

import { TOKEN_PROGRAM_ID, getOrCreateAssociatedTokenAccount } from "@solana/spl-token";
import { WalletContextState } from "@solana/wallet-adapter-react";
import { Connection, Keypair, PublicKey, SYSVAR_RENT_PUBKEY, SystemProgram, Transaction } from "@solana/web3.js";
import { GameCollection, GameItem, GameItemStat } from "~~/solana.config";
import solanaConfig from "~~/solana.config";

export class GameNFTService {
  private connection: Connection;
  private wallet: WalletContextState | null = null;

  constructor(connection: Connection) {
    this.connection = connection;
  }

  // Initialize the service with wallet
  async initialize(wallet: WalletContextState) {
    if (!wallet.publicKey) {
      throw new Error("Wallet not connected");
    }
    this.wallet = wallet;
  }

  // Helper function to get collection PDA
  getCollectionPDA(authority: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("collection"), authority.toBuffer()],
      new PublicKey(solanaConfig.programIds.gameNFT),
    );
  }

  // Helper function to get game item PDA
  getGameItemPDA(mint: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("game_item"), mint.toBuffer()],
      new PublicKey(solanaConfig.programIds.gameNFT),
    );
  }

  // Initialize a new collection (one-time setup)
  async initializeCollection(
    authority: PublicKey,
    name: string,
    symbol: string,
    uri: string,
  ): Promise<{ signature: string; collectionPDA: PublicKey; mintPubkey: PublicKey }> {
    if (!this.program || !this.provider) {
      throw new Error("Program not initialized");
    }

    const mint = Keypair.generate();
    const [collectionPDA] = this.getCollectionPDA(authority);

    // Create associated token account for authority
    const authorityTokenAccount = await getOrCreateAssociatedTokenAccount(
      this.connection,
      authority as any, // This would need proper signing
      mint.publicKey,
      authority,
    );

    const tx = await this.program.methods
      .initializeCollection(name, symbol, uri)
      .accounts({
        collection: collectionPDA,
        authority,
        mint: mint.publicKey,
        authorityTokenAccount: authorityTokenAccount.address,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .signers([mint])
      .rpc();

    return {
      signature: tx,
      collectionPDA,
      mintPubkey: mint.publicKey,
    };
  }

  // Mint a new game item NFT
  async mintGameItem(
    authority: PublicKey,
    player: PublicKey,
    collectionMint: PublicKey,
    name: string,
    symbol: string,
    uri: string,
    itemType: string,
    rarity: string,
    stats: GameItemStat[],
  ): Promise<{ signature: string; gameItemPDA: PublicKey; mintPubkey: PublicKey }> {
    if (!this.program || !this.provider) {
      throw new Error("Program not initialized");
    }

    const mint = Keypair.generate();
    const [gameItemPDA] = this.getGameItemPDA(mint.publicKey);
    const [collectionPDA] = this.getCollectionPDA(authority);

    // Create associated token account for player
    const playerTokenAccount = await getOrCreateAssociatedTokenAccount(
      this.connection,
      player as any, // This would need proper signing
      mint.publicKey,
      player,
    );

    const tx = await this.program.methods
      .mintGameItem(name, symbol, uri, itemType, rarity, stats)
      .accounts({
        gameItem: gameItemPDA,
        collection: collectionPDA,
        authority,
        player,
        mint: mint.publicKey,
        playerTokenAccount: playerTokenAccount.address,
        collectionMint,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .signers([mint])
      .rpc();

    return {
      signature: tx,
      gameItemPDA,
      mintPubkey: mint.publicKey,
    };
  }

  // Upgrade an existing game item
  async upgradeItem(player: PublicKey, mint: PublicKey, newStats: GameItemStat[]): Promise<string> {
    if (!this.program) {
      throw new Error("Program not initialized");
    }

    const [gameItemPDA] = this.getGameItemPDA(mint);

    const tx = await this.program.methods
      .upgradeItem(newStats)
      .accounts({
        gameItem: gameItemPDA,
        player,
      })
      .rpc();

    return tx;
  }

  // Transfer item to another player
  async transferItem(currentOwner: PublicKey, newOwner: PublicKey, mint: PublicKey): Promise<string> {
    if (!this.program) {
      throw new Error("Program not initialized");
    }

    const [gameItemPDA] = this.getGameItemPDA(mint);

    const tx = await this.program.methods
      .transferItem()
      .accounts({
        gameItem: gameItemPDA,
        currentOwner,
        newOwner,
      })
      .rpc();

    return tx;
  }

  // Fetch all game items owned by a player
  async getPlayerItems(playerPubkey: PublicKey): Promise<Array<{ publicKey: PublicKey; account: GameItem }>> {
    if (!this.program) {
      throw new Error("Program not initialized");
    }

    const items = await this.program.account.gameItem.all([
      {
        memcmp: {
          offset: 8, // Skip discriminator
          bytes: playerPubkey.toBase58(),
        },
      },
    ]);

    return items.map(item => ({
      publicKey: item.publicKey,
      account: item.account as GameItem,
    }));
  }

  // Fetch collection info
  async getCollection(authority: PublicKey): Promise<{ publicKey: PublicKey; account: GameCollection } | null> {
    if (!this.program) {
      throw new Error("Program not initialized");
    }

    const [collectionPDA] = this.getCollectionPDA(authority);

    try {
      const collection = await this.program.account.gameCollection.fetch(collectionPDA);
      return {
        publicKey: collectionPDA,
        account: collection as GameCollection,
      };
    } catch {
      return null;
    }
  }

  // Fetch specific game item
  async getGameItem(mint: PublicKey): Promise<{ publicKey: PublicKey; account: GameItem } | null> {
    if (!this.program) {
      throw new Error("Program not initialized");
    }

    const [gameItemPDA] = this.getGameItemPDA(mint);

    try {
      const gameItem = await this.program.account.gameItem.fetch(gameItemPDA);
      return {
        publicKey: gameItemPDA,
        account: gameItem as GameItem,
      };
    } catch {
      return null;
    }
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
export const gameNFTService = new GameNFTService(new Connection(solanaConfig.rpcEndpoint, "confirmed"));

// Helper hook for React components
export const useGameNFT = () => {
  return {
    service: gameNFTService,
    createItemStats: GameNFTService.createItemStats,
  };
};
