# Supabase Real-time Game Data Manager

This document explains how to use the `SupabaseRealtimeManager` for storing game data and setting up real-time subscriptions in the Greendale game.

## Overview

The `SupabaseRealtimeManager` provides a comprehensive solution for:

- **Game Data Storage**: Store player data, inventory, farming, map changes, and metadata
- **Real-time Subscriptions**: Listen to live updates for player presence, chat messages, marketplace listings, and game data changes
- **Event Broadcasting**: Send real-time updates to all connected players

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Game Client                              │
├─────────────────────────────────────────────────────────────┤
│  GameRealtimeService (Usage Layer)                         │
├─────────────────────────────────────────────────────────────┤
│  SupabaseRealtimeManager (Core Manager)                    │
├─────────────────────────────────────────────────────────────┤
│  Supabase Client (Database & Real-time)                    │
├─────────────────────────────────────────────────────────────┤
│  PostgreSQL Database with Real-time Extensions             │
└─────────────────────────────────────────────────────────────┘
```

## Core Components

### 1. SupabaseRealtimeManager

The main manager class that handles all database operations and real-time subscriptions.

### 2. GameRealtimeService

A higher-level service that provides game-specific functionality and examples.

### 3. Database Schema

The PostgreSQL database with tables for:

- `players` - Player information and stats
- `player_inventory` - Player inventory items
- `player_farming` - Farming data and crop information
- `player_map_changes` - Map modifications by players
- `marketplace_listings` - Items for sale
- `chat_messages` - Chat system messages
- `player_presence` - Online status and activity
- `save_versions` - Game save versioning
- `player_metadata` - Additional player data

## Quick Start

### 1. Initialize the Service

```typescript
import { GameRealtimeService } from "./lib/supabase-realtime-usage-example";

// Create service instance
const gameService = new GameRealtimeService();

// Initialize with player's wallet address
const walletAddress = "0x1234567890abcdef";
gameService.initialize(walletAddress);
```

### 2. Store Game Data

```typescript
// Save complete game state
const gameData = {
  version: 1,
  timestamp: Date.now(),
  player: {
    position: { x: 10, y: 20 },
    health: 100,
    selectedHotbarSlot: 0,
  },
  inventory: [
    { slotIndex: 0, itemId: "wheat_seeds", quantity: 10 },
    { slotIndex: 1, itemId: "watering_can", quantity: 1 },
  ],
  farming: [
    {
      position: { x: 5, y: 5 },
      cropId: "wheat",
      growthStage: 2,
      plantedTime: Date.now() - 3600000,
      lastWateredTime: Date.now() - 1800000,
    },
  ],
  mapChanges: [],
};

await gameService.saveCompleteGameState(gameData);
```

### 3. Real-time Chat

```typescript
// Send a chat message
await gameService.sendChatMessage(
  "global", // channel
  "Hello everyone!", // message
  "text", // type
  "PlayerName", // sender name
  { x: 10, y: 20 }, // position
  "farm_area", // region
);
```

### 4. Marketplace Integration

```typescript
// Create a marketplace listing
await gameService.createMarketplaceListing(
  "wheat", // item ID
  50, // quantity
  "0.1 ETH", // price
  "PlayerName", // seller name
);
```

### 5. Player Presence

```typescript
// Update player presence
await gameService.updatePresence(
  "online", // status
  "marketplace", // region
  { x: 100, y: 200 }, // position
  "Trading items", // activity
);
```

## Advanced Usage

### Direct Manager Access

For more control, you can use the `SupabaseRealtimeManager` directly:

```typescript
import { SupabaseRealtimeManager } from "./lib/supabase-realtime-manager";

const manager = SupabaseRealtimeManager.getInstance();

// Store inventory directly
await manager.storeInventory(walletAddress, inventoryData);

// Subscribe to specific events
manager.subscribeToPlayerPresence(update => {
  console.log("Player presence update:", update);
});

manager.subscribeToChatMessages("global", message => {
  console.log("New chat message:", message);
});
```

### Custom Event Handling

```typescript
class CustomGameService extends GameRealtimeService {
  protected handlePresenceUpdate(update: any): void {
    super.handlePresenceUpdate(update);

    // Custom logic for presence updates
    if (update.status === "online") {
      this.showPlayerJoinedNotification(update.wallet_address);
    }
  }

  protected handleChatMessage(message: any): void {
    super.handleChatMessage(message);

    // Custom chat processing
    if (message.message_type === "achievement") {
      this.showAchievementNotification(message);
    }
  }
}
```

## Data Storage Functions

### Complete Game State

```typescript
await manager.storeGameData(walletAddress, gameData);
```

### Individual Components

```typescript
// Store inventory
await manager.storeInventory(walletAddress, inventory);

// Store farming data
await manager.storeFarmingData(walletAddress, farmingData);

// Store map changes
await manager.storeMapChanges(walletAddress, mapChanges);

// Store metadata
await manager.storePlayerMetadata(walletAddress, metadata);
```

## Real-time Subscriptions

### Player Presence

```typescript
manager.subscribeToPlayerPresence(update => {
  console.log(`Player ${update.wallet_address} is ${update.status}`);
});
```

### Chat Messages

```typescript
manager.subscribeToChatMessages("global", message => {
  console.log(`${message.sender_name}: ${message.message_content}`);
});
```

### Marketplace Updates

```typescript
manager.subscribeToMarketplace(listing => {
  console.log(`New listing: ${listing.item_id} for ${listing.price}`);
});
```

### Game Data Changes

```typescript
manager.subscribeToPlayerGameData(walletAddress, update => {
  console.log(`Game data updated: ${update.data_type}`);
});
```

## Broadcasting Functions

### Update Player Presence

```typescript
await manager.updatePlayerPresence(walletAddress, "online", "farm_area", { x: 10, y: 20 }, "Farming wheat");
```

### Send Chat Message

```typescript
const messageId = await manager.sendChatMessage(
  "global",
  walletAddress,
  "PlayerName",
  "Hello world!",
  "text",
  { x: 10, y: 20 },
  "farm_area",
);
```

### Create Marketplace Listing

```typescript
await manager.createMarketplaceListing(walletAddress, "wheat", 100, "0.5 ETH", "PlayerName");
```

## Data Retrieval

### Get Online Players

```typescript
const onlinePlayers = await manager.getOnlinePlayersInRegion("farm_area");
```

### Get Chat History

```typescript
const messages = await manager.getRecentChatMessages("global", 50);
```

### Get Marketplace Listings

```typescript
const listings = await manager.getActiveMarketplaceListings("wheat");
```

## Error Handling

The manager includes built-in error handling and connection management:

```typescript
// Check connection status
if (manager.getConnectionStatus()) {
  console.log("Connected to Supabase");
} else {
  console.log("Disconnected from Supabase");
}

// Handle connection issues
try {
  await manager.storeGameData(walletAddress, gameData);
} catch (error) {
  console.error("Failed to store game data:", error);
  // Implement fallback logic (e.g., local storage)
}
```

## Cleanup

Always clean up when the player disconnects:

```typescript
// When player logs out
await gameService.cleanup();

// Or manually
manager.unsubscribeFromAll();
manager.destroy();
```

## Environment Setup

Ensure your environment variables are configured:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## Database Functions

The system uses PostgreSQL functions for complex operations:

- `save_game_state()` - Store complete game state
- `load_game_state()` - Load complete game state
- `save_game_metadata()` - Store player metadata
- `load_game_metadata()` - Load player metadata
- `send_chat_message()` - Send chat message
- `update_player_presence()` - Update player presence
- `get_online_players_in_region()` - Get online players
- `get_channel_messages()` - Get chat messages

## Performance Considerations

1. **Batch Operations**: Group multiple updates together when possible
2. **Selective Subscriptions**: Only subscribe to channels you need
3. **Connection Management**: Monitor connection status and handle reconnections
4. **Data Validation**: Validate data before sending to reduce errors
5. **Rate Limiting**: Be mindful of Supabase rate limits (50 events/second by default)

## Security

1. **Row Level Security (RLS)**: Enabled on all tables to ensure players can only access their own data
2. **Wallet Address Validation**: All operations require valid wallet addresses
3. **Input Sanitization**: All inputs are sanitized before database operations
4. **Real-time Authorization**: Subscriptions are filtered by user permissions

## Troubleshooting

### Common Issues

1. **Connection Failed**: Check environment variables and network connectivity
2. **Subscription Not Working**: Ensure RLS policies allow the operation
3. **Data Not Saving**: Check wallet address format and data validation
4. **Real-time Delays**: Monitor network conditions and Supabase status

### Debug Mode

Enable debug logging:

```typescript
// Add to your initialization
console.log("Connection status:", manager.getConnectionStatus());
console.log("Active channels:", manager.getActiveChannelsCount());
```

## Examples

See `supabase-realtime-usage-example.ts` for comprehensive examples of:

- Service initialization
- Game data storage
- Real-time subscriptions
- Event handling
- Error management
- Cleanup procedures

This system provides a robust foundation for real-time multiplayer gaming with persistent data storage and live updates.
