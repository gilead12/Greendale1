import { GameSave } from "../game/managers/SaveManager";
import { RealtimeChannel, SupabaseClient, createClient } from "@supabase/supabase-js";

// Types for real-time events
interface PlayerPresenceUpdate {
  wallet_address: string;
  status: "online" | "away" | "busy" | "offline";
  current_region?: string;
  position_x?: number;
  position_y?: number;
  activity_description?: string;
  last_seen: string;
}

interface ChatMessage {
  id: number;
  channel_id: string;
  sender_address: string;
  sender_name: string;
  message_content: string;
  message_type: "text" | "system" | "achievement" | "trade" | "emote";
  sender_x?: number;
  sender_y?: number;
  region_name?: string;
  created_at: string;
}

interface MarketplaceListing {
  id: number;
  wallet_address: string;
  item_id: string;
  quantity: number;
  price: string;
  seller: string;
  status: "active" | "sold" | "cancelled";
  listing_timestamp: string;
}

interface GameDataUpdate {
  wallet_address: string;
  data_type: "inventory" | "farming" | "map_changes" | "player_stats";
  data: any;
  timestamp: string;
}

// Event callback types
type PresenceCallback = (update: PlayerPresenceUpdate) => void;
type ChatCallback = (message: ChatMessage) => void;
type MarketplaceCallback = (listing: MarketplaceListing) => void;
type GameDataCallback = (update: GameDataUpdate) => void;

export class SupabaseRealtimeManager {
  private static instance: SupabaseRealtimeManager;
  private supabase: SupabaseClient | null = null;
  private channels: Map<string, RealtimeChannel> = new Map();
  private isConnected: boolean = false;

  // Event callbacks
  private presenceCallbacks: Set<PresenceCallback> = new Set();
  private chatCallbacks: Set<ChatCallback> = new Set();
  private marketplaceCallbacks: Set<MarketplaceCallback> = new Set();
  private gameDataCallbacks: Set<GameDataCallback> = new Set();

  private constructor() {
    this.initializeSupabase();
  }

  public static getInstance(): SupabaseRealtimeManager {
    if (!SupabaseRealtimeManager.instance) {
      SupabaseRealtimeManager.instance = new SupabaseRealtimeManager();
    }
    return SupabaseRealtimeManager.instance;
  }

  private initializeSupabase(): void {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (supabaseUrl && supabaseAnonKey) {
      this.supabase = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: false,
        },
        global: {
          headers: {
            "x-client-info": "greendale-game-realtime/1.0.0",
          },
        },
        realtime: {
          params: {
            eventsPerSecond: 50, // Higher rate for real-time gaming
          },
        },
      });

      this.checkConnection();
    } else {
    }
  }

  private async checkConnection(): Promise<void> {
    if (!this.supabase) return;

    try {
      const { data, error } = await this.supabase.from("players").select("count").limit(1);
      this.isConnected = !error;

      if (this.isConnected) {
      } else {
      }
    } catch (error) {
      this.isConnected = false;
    }
  }

  // ==========================================
  // GAME DATA STORAGE FUNCTIONS
  // ==========================================

  /**
   * Store complete game state with real-time updates
   */
  public async storeGameData(walletAddress: string, gameData: GameSave): Promise<boolean> {
    if (!this.supabase || !this.isConnected) {
      return false;
    }

    try {
      // Store using the database function
      const { data, error } = await this.supabase.rpc("save_game_state", {
        p_wallet_address: walletAddress.toLowerCase(),
        p_save_data: gameData,
      });

      if (error) {
        return false;
      }

      // Trigger real-time update for game data
      await this.broadcastGameDataUpdate(walletAddress, "player_stats", {
        position: gameData.player.position,
        health: gameData.player.health,
        selectedHotbarSlot: gameData.player.selectedHotbarSlot,
      });

      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Store player inventory with real-time updates
   */
  public async storeInventory(walletAddress: string, inventory: any[]): Promise<boolean> {
    if (!this.supabase || !this.isConnected) return false;

    try {
      // Clear existing inventory
      await this.supabase.from("player_inventory").delete().eq("wallet_address", walletAddress.toLowerCase());

      // Insert new inventory items
      if (inventory.length > 0) {
        const inventoryData = inventory.map(item => ({
          wallet_address: walletAddress.toLowerCase(),
          slot_index: item.slotIndex,
          item_id: item.itemId,
          quantity: item.quantity,
        }));

        const { error } = await this.supabase.from("player_inventory").insert(inventoryData);

        if (error) throw error;
      }

      // Broadcast inventory update
      await this.broadcastGameDataUpdate(walletAddress, "inventory", inventory);

      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Store farming data with real-time updates
   */
  public async storeFarmingData(walletAddress: string, farmingData: any[]): Promise<boolean> {
    if (!this.supabase || !this.isConnected) return false;

    try {
      // Clear existing farming data
      await this.supabase.from("player_farming").delete().eq("wallet_address", walletAddress.toLowerCase());

      // Insert new farming data
      if (farmingData.length > 0) {
        const farmingInsertData = farmingData.map(crop => ({
          wallet_address: walletAddress.toLowerCase(),
          position_x: crop.x,
          position_y: crop.y,
          crop_id: crop.cropId,
          growth_stage: crop.growthStage,
          planted_time: new Date(crop.plantedTime).toISOString(),
          last_watered_time: new Date(crop.lastWateredTime).toISOString(),
        }));

        const { error } = await this.supabase.from("player_farming").insert(farmingInsertData);

        if (error) throw error;
      }

      // Broadcast farming update
      await this.broadcastGameDataUpdate(walletAddress, "farming", farmingData);

      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Store map changes with real-time updates
   */
  public async storeMapChanges(walletAddress: string, mapChanges: any[]): Promise<boolean> {
    if (!this.supabase || !this.isConnected) return false;

    try {
      // Clear existing map changes
      await this.supabase.from("player_map_changes").delete().eq("wallet_address", walletAddress.toLowerCase());

      // Insert new map changes
      if (mapChanges.length > 0) {
        const mapChangeData = mapChanges.map(change => ({
          wallet_address: walletAddress.toLowerCase(),
          layer_name: change.layerName,
          position_x: change.x,
          position_y: change.y,
          tile_index: change.tileIndex,
        }));

        const { error } = await this.supabase.from("player_map_changes").insert(mapChangeData);

        if (error) throw error;
      }

      // Broadcast map changes update
      await this.broadcastGameDataUpdate(walletAddress, "map_changes", mapChanges);

      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Store player metadata
   */
  public async storePlayerMetadata(walletAddress: string, metadata: any): Promise<boolean> {
    if (!this.supabase || !this.isConnected) return false;

    try {
      const { error } = await this.supabase.rpc("save_game_metadata", {
        p_wallet_address: walletAddress.toLowerCase(),
        p_metadata: metadata,
      });

      if (error) throw error;
      return true;
    } catch (error) {
      return false;
    }
  }

  // ==========================================
  // REAL-TIME SUBSCRIPTION SETUP
  // ==========================================

  /**
   * Subscribe to player presence updates
   */
  public subscribeToPlayerPresence(callback: PresenceCallback): void {
    this.presenceCallbacks.add(callback);

    if (!this.channels.has("player_presence")) {
      const channel = this.supabase
        ?.channel("player_presence")
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "player_presence",
          },
          payload => {
            const update: PlayerPresenceUpdate = payload.new as PlayerPresenceUpdate;
            this.presenceCallbacks.forEach(cb => cb(update));
          },
        )
        .subscribe();

      if (channel) {
        this.channels.set("player_presence", channel);
      }
    }
  }

  /**
   * Subscribe to chat messages
   */
  public subscribeToChatMessages(channelId: string, callback: ChatCallback): void {
    this.chatCallbacks.add(callback);

    const channelKey = `chat_${channelId}`;
    if (!this.channels.has(channelKey)) {
      const channel = this.supabase
        ?.channel(channelKey)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "chat_messages",
            filter: `channel_id=eq.${channelId}`,
          },
          payload => {
            const message: ChatMessage = payload.new as ChatMessage;
            this.chatCallbacks.forEach(cb => cb(message));
          },
        )
        .subscribe();

      if (channel) {
        this.channels.set(channelKey, channel);
      }
    }
  }

  /**
   * Subscribe to marketplace listings
   */
  public subscribeToMarketplace(callback: MarketplaceCallback): void {
    this.marketplaceCallbacks.add(callback);

    if (!this.channels.has("marketplace_listings")) {
      const channel = this.supabase
        ?.channel("marketplace_listings")
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "marketplace_listings",
          },
          payload => {
            const listing: MarketplaceListing = payload.new as MarketplaceListing;
            this.marketplaceCallbacks.forEach(cb => cb(listing));
          },
        )
        .subscribe();

      if (channel) {
        this.channels.set("marketplace_listings", channel);
      }
    }
  }

  /**
   * Subscribe to game data updates for a specific player
   */
  public subscribeToPlayerGameData(walletAddress: string, callback: GameDataCallback): void {
    this.gameDataCallbacks.add(callback);

    // Subscribe to inventory changes
    const inventoryKey = `inventory_${walletAddress}`;
    if (!this.channels.has(inventoryKey)) {
      const inventoryChannel = this.supabase
        ?.channel(inventoryKey)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "player_inventory",
            filter: `wallet_address=eq.${walletAddress.toLowerCase()}`,
          },
          payload => {
            const update: GameDataUpdate = {
              wallet_address: walletAddress,
              data_type: "inventory",
              data: payload.new,
              timestamp: new Date().toISOString(),
            };
            this.gameDataCallbacks.forEach(cb => cb(update));
          },
        )
        .subscribe();

      if (inventoryChannel) {
        this.channels.set(inventoryKey, inventoryChannel);
      }
    }

    // Subscribe to farming changes
    const farmingKey = `farming_${walletAddress}`;
    if (!this.channels.has(farmingKey)) {
      const farmingChannel = this.supabase
        ?.channel(farmingKey)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "player_farming",
            filter: `wallet_address=eq.${walletAddress.toLowerCase()}`,
          },
          payload => {
            const update: GameDataUpdate = {
              wallet_address: walletAddress,
              data_type: "farming",
              data: payload.new,
              timestamp: new Date().toISOString(),
            };
            this.gameDataCallbacks.forEach(cb => cb(update));
          },
        )
        .subscribe();

      if (farmingChannel) {
        this.channels.set(farmingKey, farmingChannel);
      }
    }
  }

  // ==========================================
  // REAL-TIME BROADCASTING
  // ==========================================

  /**
   * Update player presence in real-time
   */
  public async updatePlayerPresence(
    walletAddress: string,
    status: "online" | "away" | "busy" | "offline",
    region?: string,
    position?: { x: number; y: number },
    activity?: string,
  ): Promise<boolean> {
    if (!this.supabase || !this.isConnected) return false;

    try {
      const { error } = await this.supabase.rpc("update_player_presence", {
        p_wallet_address: walletAddress.toLowerCase(),
        p_status: status,
        p_current_region: region,
        p_position_x: position?.x,
        p_position_y: position?.y,
        p_activity_description: activity,
      });

      if (error) throw error;
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Send chat message in real-time
   */
  public async sendChatMessage(
    channelId: string,
    senderAddress: string,
    senderName: string,
    content: string,
    messageType: "text" | "system" | "achievement" | "trade" | "emote" = "text",
    position?: { x: number; y: number },
    region?: string,
  ): Promise<number | null> {
    if (!this.supabase || !this.isConnected) return null;

    try {
      const { data, error } = await this.supabase.rpc("send_chat_message", {
        p_channel_id: channelId,
        p_sender_address: senderAddress.toLowerCase(),
        p_sender_name: senderName,
        p_message_content: content,
        p_message_type: messageType,
        p_sender_x: position?.x,
        p_sender_y: position?.y,
        p_region_name: region,
      });

      if (error) throw error;
      return data;
    } catch (error) {
      return null;
    }
  }

  /**
   * Create marketplace listing in real-time
   */
  public async createMarketplaceListing(
    walletAddress: string,
    itemId: string,
    quantity: number,
    price: string,
    seller: string,
  ): Promise<boolean> {
    if (!this.supabase || !this.isConnected) return false;

    try {
      const { error } = await this.supabase.from("marketplace_listings").insert({
        wallet_address: walletAddress.toLowerCase(),
        item_id: itemId,
        quantity: quantity,
        price: price,
        seller: seller,
        status: "active",
      });

      if (error) throw error;
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Broadcast game data update
   */
  private async broadcastGameDataUpdate(
    walletAddress: string,
    dataType: "inventory" | "farming" | "map_changes" | "player_stats",
    data: any,
  ): Promise<void> {
    // This will trigger the real-time subscriptions automatically
    // when the database changes are made
  }

  // ==========================================
  // UTILITY FUNCTIONS
  // ==========================================

  /**
   * Get online players in a region
   */
  public async getOnlinePlayersInRegion(region?: string): Promise<PlayerPresenceUpdate[]> {
    if (!this.supabase || !this.isConnected) return [];

    try {
      const { data, error } = await this.supabase.rpc("get_online_players_in_region", {
        p_region_name: region,
      });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return [];
    }
  }

  /**
   * Get recent chat messages
   */
  public async getRecentChatMessages(channelId: string, limit: number = 50): Promise<ChatMessage[]> {
    if (!this.supabase || !this.isConnected) return [];

    try {
      const { data, error } = await this.supabase.rpc("get_channel_messages", {
        p_channel_id: channelId,
        p_limit: limit,
      });

      if (error) throw error;
      return data || [];
    } catch (error) {
      return [];
    }
  }

  /**
   * Get active marketplace listings
   */
  public async getActiveMarketplaceListings(itemId?: string): Promise<MarketplaceListing[]> {
    if (!this.supabase || !this.isConnected) return [];

    try {
      let query = this.supabase
        .from("marketplace_listings")
        .select("*")
        .eq("status", "active")
        .order("listing_timestamp", { ascending: false });

      if (itemId) {
        query = query.eq("item_id", itemId);
      }

      const { data, error } = await query;

      if (error) throw error;
      return data || [];
    } catch (error) {
      return [];
    }
  }

  // ==========================================
  // CLEANUP AND MANAGEMENT
  // ==========================================

  /**
   * Unsubscribe from a specific channel
   */
  public unsubscribeFromChannel(channelKey: string): void {
    const channel = this.channels.get(channelKey);
    if (channel) {
      this.supabase?.removeChannel(channel);
      this.channels.delete(channelKey);
    }
  }

  /**
   * Unsubscribe from all channels
   */
  public unsubscribeFromAll(): void {
    this.channels.forEach((channel, key) => {
      this.supabase?.removeChannel(channel);
    });
    this.channels.clear();

    // Clear all callbacks
    this.presenceCallbacks.clear();
    this.chatCallbacks.clear();
    this.marketplaceCallbacks.clear();
    this.gameDataCallbacks.clear();
  }

  /**
   * Get connection status
   */
  public getConnectionStatus(): boolean {
    return this.isConnected;
  }

  /**
   * Get active channels count
   */
  public getActiveChannelsCount(): number {
    return this.channels.size;
  }

  /**
   * Destroy the manager
   */
  public destroy(): void {
    this.unsubscribeFromAll();
    this.supabase = null;
    this.isConnected = false;
  }
}

export default SupabaseRealtimeManager;
