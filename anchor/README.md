# Greendale Game Anchor Programs

This directory contains the Solana programs for the Greendale Game marketplace and game NFT functionality.

## Programs

1. **Marketplace** (`programs/marketplace/`) - Handles buying, selling, and trading of game items
2. **Game NFT** (`programs/game_nft/`) - Manages creation and management of game items as NFTs

## Prerequisites

- Solana CLI installed and configured
- Anchor CLI v0.31.1 installed
- Node.js and npm/yarn
- A Solana wallet with devnet SOL for deployment

## Setup

1. **Configure Solana CLI for devnet:**

   ```bash
   solana config set --url devnet
   ```

2. **Create a new keypair (if you don't have one):**

   ```bash
   solana-keygen new --outfile ~/.config/solana/id.json
   ```

3. **Get devnet SOL:**
   ```bash
   solana airdrop 2
   ```

## Build and Deploy

1. **Build the programs:**

   ```bash
   anchor build
   ```

2. **Deploy to devnet:**

   ```bash
   anchor deploy
   ```

3. **Update program IDs:**
   After deployment, update the program IDs in:
   - `Anchor.toml`
   - `packages/nextjs/solana.config.ts`

## Testing

Run the test suite:

```bash
anchor test
```

## Program Features

### Marketplace Program

- Initialize marketplace with fee structure
- Create item listings with metadata
- Purchase items with SOL payments
- Cancel listings
- Escrow functionality for secure trades

### Game NFT Program

- Initialize NFT collections
- Mint game items as NFTs
- Upgrade item stats
- Transfer items between players
- Metadata integration with Metaplex

## Environment Variables

Add these to your `.env.local` file:

```env
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
NEXT_PUBLIC_MARKETPLACE_AUTHORITY=your_marketplace_authority_pubkey
NEXT_PUBLIC_GAME_NFT_AUTHORITY=your_game_nft_authority_pubkey
```

## Integration with Frontend

The programs are integrated with the Next.js frontend through:

- Solana wallet adapter for wallet connections
- Program interfaces for calling program methods
- Transaction building and signing
- Real-time updates through Supabase (game data) and Solana (ownership)
