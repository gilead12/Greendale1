# Greendale Game NFT & Marketplace Programs - SolPG Deployment Guide

## Overview

This repository contains two Solana programs built with Anchor 0.29.0, specifically designed for compatibility with SolPG (https://beta.solpg.io/):

1. **Game NFT Program** - Handles minting and managing game items as NFTs
2. **Marketplace Program** - Enables trading of game items between players

## Program Features

### Game NFT Program (`game_nft`)

- ✅ **Initialize Collection**: Create a collection for game items
- ✅ **Mint Game Items**: Create NFTs representing game items with stats and metadata
- ✅ **Upgrade Items**: Modify item stats and track upgrade history
- ✅ **Transfer Items**: Move items between players

### Marketplace Program (`marketplace`)

- ✅ **Initialize Marketplace**: Set up marketplace with configurable fees
- ✅ **Create Listings**: List game items for sale
- ✅ **Purchase Items**: Buy items from other players
- ✅ **Cancel Listings**: Remove items from sale
- ✅ **Update Prices**: Modify listing prices

## SolPG Deployment Instructions

### Step 1: Import Programs to SolPG

1. Go to https://beta.solpg.io/
2. Create a new workspace or open existing one
3. Copy the program files:
   - Copy `programs/game_nft/src/lib.rs` → Create new file in SolPG
   - Copy `programs/marketplace/src/lib.rs` → Create new file in SolPG
   - Copy `programs/game_nft/Cargo.toml` content for dependencies
   - Copy `programs/marketplace/Cargo.toml` content for dependencies

### Step 2: Configure Dependencies

Ensure your SolPG workspace has these dependencies in Cargo.toml:

```toml
[dependencies]
anchor-lang = "0.29.0"
anchor-spl = "0.29.0"
mpl-token-metadata = "3.2.1"
```

### Step 3: Deploy Programs

1. **Build Programs**:
   - Click "Build" in SolPG interface
   - Wait for compilation to complete

2. **Deploy to Devnet**:
   - Ensure you're connected to Devnet
   - Click "Deploy" for each program
   - Save the deployed program IDs

### Step 4: Update Game UI Configuration

After deployment, update the program IDs in your game configuration:

```typescript
// In your Solana config file
export const PROGRAM_IDS = {
  gameNft: "YOUR_DEPLOYED_GAME_NFT_PROGRAM_ID",
  marketplace: "YOUR_DEPLOYED_MARKETPLACE_PROGRAM_ID",
};
```

## Game UI Integration

### How the Programs Work with Your Game

#### 1. Item Collection and NFT Minting

When players collect items in the game, they can be minted as NFTs:

```typescript
// Example: Mint a game item when player collects something
const mintGameItem = async (player: PublicKey, itemType: string, rarity: string, stats: GameItemStat[]) => {
  // Call game_nft program's mint_game_item instruction
  // This creates an NFT with game-specific metadata
};
```

#### 2. Marketplace Integration

Your existing marketplace UI (`/marketplace`) can interact with the programs:

```typescript
// Example: List an item for sale
const createListing = async (mint: PublicKey, price: number, itemType: string) => {
  // Call marketplace program's create_listing instruction
  // Transfers NFT to escrow and creates listing
};

// Example: Purchase an item
const purchaseItem = async (listingId: string) => {
  // Call marketplace program's purchase_item instruction
  // Handles SOL payment and NFT transfer
};
```

#### 3. Inventory System

The programs complement your existing inventory system:

- **Local Game State**: Fast inventory operations for gameplay
- **Blockchain State**: Permanent ownership and trading capabilities
- **Sync Mechanism**: Your existing `InventorySyncService` can integrate with these programs

## Program Architecture

### Game NFT Program Structure

```rust
// Main Instructions
- initialize_collection()  // Set up item collection
- mint_game_item()        // Create new game item NFT
- upgrade_item()          // Modify item stats
- transfer_item()         // Move between players

// Account Types
- GameCollection         // Collection metadata
- GameItem              // Individual item data
- GameItemStat          // Item statistics
```

### Marketplace Program Structure

```rust
// Main Instructions
- initialize_marketplace() // Set up marketplace
- create_listing()        // List item for sale
- purchase_item()         // Buy listed item
- cancel_listing()        // Remove listing
- update_listing_price()  // Change price

// Account Types
- Marketplace            // Marketplace configuration
- Listing               // Individual sale listing
```

## Integration Examples

### 1. Crafting System Integration

```typescript
// When player crafts an item in your CraftingManager
const onItemCrafted = async (craftedItem: Item) => {
  // 1. Add to local inventory (existing logic)
  inventoryManager.addItem(craftedItem);

  // 2. Optionally mint as NFT for valuable items
  if (craftedItem.rarity === "legendary") {
    await mintGameItem(playerWallet, craftedItem.type, craftedItem.rarity, craftedItem.stats);
  }
};
```

### 2. Marketplace UI Integration

```typescript
// In your marketplace page component
const loadMarketplaceItems = async () => {
  // Fetch active listings from blockchain
  const listings = await program.account.listing.all([
    {
      memcmp: {
        offset: 8 + 32 + 32 + 8 + 64 + 256, // isActive field offset
        bytes: anchor.utils.bytes.bs58.encode([1]), // true
      },
    },
  ]);

  setMarketplaceItems(listings);
};
```

### 3. Player Inventory Integration

```typescript
// Load player's NFT items
const loadPlayerNFTs = async (playerWallet: PublicKey) => {
  const gameItems = await program.account.gameItem.all([
    {
      memcmp: {
        offset: 8, // owner field offset
        bytes: playerWallet.toBase58(),
      },
    },
  ]);

  return gameItems;
};
```

## Testing the Integration

### 1. Initialize Collection (One-time setup)

```bash
# Call initialize_collection with your authority wallet
# This creates the master collection for all game items
```

### 2. Test Item Minting

```bash
# Mint a test item to verify the integration works
# Check that it appears in player's wallet and game inventory
```

### 3. Test Marketplace

```bash
# List an item for sale
# Purchase it with another wallet
# Verify ownership transfer
```

## Benefits for Your Game

1. **True Ownership**: Players own their items as NFTs
2. **Cross-Game Compatibility**: Items can be used across different games
3. **Player-to-Player Trading**: Decentralized marketplace
4. **Upgrade Tracking**: On-chain history of item improvements
5. **Rarity Verification**: Immutable proof of item rarity and stats

## Security Features

- ✅ Owner verification for all operations
- ✅ Secure escrow for marketplace transactions
- ✅ Transfer restrictions for non-transferable items
- ✅ Arithmetic overflow protection
- ✅ Input validation for all parameters

## Next Steps

1. Deploy the programs using SolPG
2. Update your game's Solana configuration with new program IDs
3. Integrate the program calls into your existing game systems
4. Test the integration thoroughly on devnet
5. Deploy to mainnet when ready

## Support

The programs are designed to work seamlessly with your existing game architecture. The local inventory system continues to work for fast gameplay, while the blockchain provides permanent ownership and trading capabilities.

Your existing save system (`SaveManager`, `SupabaseSaveManager`) can be extended to also sync with these programs for a complete solution.
