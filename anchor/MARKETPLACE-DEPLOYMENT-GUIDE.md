# Marketplace Program Deployment Guide

## Overview

This guide will help you deploy the Marketplace program to work alongside your already deployed Game NFT program (`6DEsh6tx6QQjRQgpLjRxFX5AqcBpkRggs6aL4gBE6sMA`).

## Prerequisites

- Your Game NFT program is already deployed at: `6DEsh6tx6QQjRQgpLjRxFX5AqcBpkRggs6aL4gBE6sMA`
- You have Solana CLI configured for devnet
- You have a wallet with sufficient SOL for deployment
- Anchor CLI 0.29.0 is installed

## SolPG Deployment Steps

### Step 1: Copy Marketplace Program to SolPG

1. Go to https://beta.solpg.io/
2. Create a new workspace or open existing one
3. Copy the marketplace program code:

```rust
// Copy the entire content from packages/nextjs/anchor/programs/marketplace/src/lib.rs
```

4. Copy the Cargo.toml dependencies:

```toml
[dependencies]
anchor-lang = "0.29.0"
anchor-spl = "0.29.0"
```

### Step 2: Deploy Marketplace Program

1. **Build the program** in SolPG
2. **Deploy to devnet**
3. **Save the deployed program ID** - you'll need this

### Step 3: Update Configuration

After deployment, update the program ID in your project:

1. **Update `packages/nextjs/solana.config.ts`**:

```typescript
programIds: {
  marketplace: "YOUR_DEPLOYED_MARKETPLACE_PROGRAM_ID", // Replace with actual ID
  gameNFT: "6DEsh6tx6QQjRQgpLjRxFX5AqcBpkRggs6aL4gBE6sMA",
},
```

2. **Update `packages/nextjs/anchor/Anchor.toml`**:

```toml
[programs.devnet]
game_nft = "6DEsh6tx6QQjRQgpLjRxFX5AqcBpkRggs6aL4gBE6sMA"
marketplace = "YOUR_DEPLOYED_MARKETPLACE_PROGRAM_ID"
```

## Integration with Game UI

### Step 4: Initialize Marketplace (One-time)

Before anyone can use the marketplace, you need to initialize it:

```typescript
import { PublicKey } from "@solana/web3.js";
import { useGameNFTIntegration } from "~~/lib/game-nft-integration";

// In your admin component or initialization script
const initializeMarketplace = async () => {
  const { service } = useGameNFTIntegration();
  // This would need proper implementation with marketplace program
  // Call initialize_marketplace instruction
};
```

### Step 5: Marketplace Features Integration

Your marketplace program supports:

#### 1. **Create Listing**

```typescript
// When a player wants to sell an item
const createListing = async (mint: PublicKey, price: number, itemType: string) => {
  // Call marketplace program's create_listing instruction
  // This transfers the NFT to escrow and creates a listing
};
```

#### 2. **Purchase Item**

```typescript
// When a player wants to buy an item
const purchaseItem = async (listingPubkey: PublicKey) => {
  // Call marketplace program's purchase_item instruction
  // Handles SOL payment and NFT transfer
};
```

#### 3. **Cancel Listing**

```typescript
// When a seller wants to cancel their listing
const cancelListing = async (listingPubkey: PublicKey) => {
  // Call marketplace program's cancel_listing instruction
  // Returns NFT to seller
};
```

#### 4. **Update Price**

```typescript
// When a seller wants to change the price
const updateListingPrice = async (listingPubkey: PublicKey, newPrice: number) => {
  // Call marketplace program's update_listing_price instruction
};
```

## Program Features

### Marketplace Program Structure

**Instructions:**

- `initialize_marketplace()` - Set up marketplace with configurable fees (2.5% default)
- `create_listing()` - List game items for sale
- `purchase_item()` - Buy items from other players with secure escrow
- `cancel_listing()` - Remove items from sale
- `update_listing_price()` - Modify listing prices

**Account Types:**

- `Marketplace` - Marketplace configuration and state
- `Listing` - Individual sale listing with metadata

**Security Features:**

- Secure escrow system for NFT trading
- Arithmetic overflow protection
- Input validation and ownership checks
- Configurable marketplace fees

## Integration with Your Game

### 1. **Crafting System Integration**

```typescript
// When player crafts a valuable item
const onItemCrafted = async (craftedItem: Item) => {
  // 1. Add to local inventory (existing logic)
  inventoryManager.addItem(craftedItem);

  // 2. Optionally mint as NFT for rare items
  if (craftedItem.rarity === "legendary" || craftedItem.rarity === "epic") {
    await mintGameItemNFT(craftedItem);
  }

  // 3. Allow player to list on marketplace
  showMarketplaceListingOption(craftedItem);
};
```

### 2. **Marketplace UI Integration**

```typescript
// In your marketplace page component
const loadMarketplaceItems = async () => {
  // Fetch active listings from blockchain
  const listings = await getActiveListings();
  setMarketplaceItems(listings);
};
```

### 3. **Player Inventory Integration**

```typescript
// Show NFT items in inventory with marketplace options
const renderInventoryItem = (item: Item) => {
  return (
    <div className="inventory-item">
      <img src={item.image} alt={item.name} />
      <div className="item-actions">
        {item.isNFT && (
          <>
            <button onClick={() => listOnMarketplace(item)}>Sell</button>
            <button onClick={() => transferToPlayer(item)}>Gift</button>
          </>
        )}
      </div>
    </div>
  );
};
```

## Testing the Integration

### 1. **Initialize Marketplace**

- Call `initialize_marketplace` with your authority wallet

### 2. **Test Listing Flow**

- Mint a test NFT using Game NFT program
- Create a listing on the marketplace
- Verify the item appears in marketplace UI

### 3. **Test Purchase Flow**

- Use a different wallet to purchase the item
- Verify SOL payment and NFT transfer
- Check marketplace fees are collected

### 4. **Test Cancel/Update**

- Cancel a listing and verify NFT returns to seller
- Update listing price and verify changes

## Environment Variables

Add these to your `.env.local`:

```env
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
NEXT_PUBLIC_MARKETPLACE_AUTHORITY=your_marketplace_authority_pubkey
NEXT_PUBLIC_GAME_NFT_AUTHORITY=your_game_nft_authority_pubkey
```

## Monitoring and Maintenance

### 1. **Monitor Marketplace Activity**

- Track total listings and sales volume
- Monitor fee collection
- Check for any failed transactions

### 2. **Update Program Versions**

- Keep programs updated for security patches
- Test thoroughly on devnet before mainnet deployment

### 3. **Backup Important Data**

- Keep copies of program IDs and authority keys
- Document all configuration changes

## Next Steps

1. **Deploy the marketplace program on SolPG**
2. **Update your configuration files with the new program ID**
3. **Initialize the marketplace**
4. **Test the integration with your game UI**
5. **Deploy to mainnet when ready**

## Support

If you encounter issues:

1. Check the Solana explorer for transaction details
2. Verify program IDs are correct in configuration
3. Ensure proper account permissions and ownership
4. Test on devnet before mainnet deployment

## Program IDs Summary

- **Game NFT Program**: `6DEsh6tx6QQjRQgpLjRxFX5AqcBpkRggs6aL4gBE6sMA` ✅ Deployed
- **Marketplace Program**: `UPDATE_AFTER_DEPLOYMENT` 🔄 Deploy Next

Your Greendale game now has full NFT functionality with marketplace trading capabilities!
