import { HotbarIndex } from "../game/managers/InventoryManager";
import { GameSave } from "../game/managers/SaveManager";
import { SupabaseClient, createClient } from "@supabase/supabase-js";

interface OfflineQueueItem {
  operation: "save" | "load" | "delete";
  data: any;
  retryCount: number;
  timestamp: number;
}

class SupabaseManager {
  private static instance: SupabaseManager;
  private supabase: SupabaseClient | null = null;
  private isConnected: boolean = false;
  private offlineQueue: OfflineQueueItem[] = [];
  private connectionCheckInterval: NodeJS.Timeout | null = null;
  private readonly MAX_RETRIES = 3;
  private readonly RETRY_DELAY = 1000; // 1 second base delay

  private constructor() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (supabaseUrl && supabaseAnonKey) {
      this.supabase = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: false,
        },
        global: {
          headers: {
            "x-client-info": "greendale-game/1.0.0",
          },
        },
        db: {
          schema: "public",
        },
        realtime: {
          params: {
            eventsPerSecond: 10,
          },
        },
      });

      // Start connection monitoring
      this.startConnectionMonitoring();
    } else {
    }
  }

  public static getInstance(): SupabaseManager {
    if (!SupabaseManager.instance) {
      SupabaseManager.instance = new SupabaseManager();
    }
    return SupabaseManager.instance;
  }

  private startConnectionMonitoring(): void {
    // Initial connection check
    this.checkConnection();

    // Set up periodic connection checking
    this.connectionCheckInterval = setInterval(() => {
      this.checkConnection();
    }, 30000); // Check every 30 seconds
  }

  private async checkConnection(): Promise<void> {
    if (!this.supabase) return;

    try {
      const { data, error } = await this.supabase.from("players").select("count").limit(1);

      const wasConnected = this.isConnected;
      this.isConnected = !error;

      if (!wasConnected && this.isConnected) {
        this.processOfflineQueue();
      } else if (wasConnected && !this.isConnected) {
      }
    } catch (error) {
      this.isConnected = false;
    }
  }

  public validateGameSave(save: GameSave): boolean {
    try {


      if (!save || typeof save !== "object") {
        return false;
      }

      if (!save.version || typeof save.version !== "number") {
        // console.error("Invalid save version:", {
        //   version: save.version,
        //   type: typeof save.version,
        // });
        return false;
      }

      if (!save.timestamp || typeof save.timestamp !== "number") {
        // console.error("Invalid save timestamp:", {
        //   timestamp: save.timestamp,
        //   type: typeof save.timestamp,
        // });
        return false;
      }

      // Validate player data
      if (!save.player || typeof save.player !== "object") {
        // console.error("Invalid player data:", {
        //   player: save.player,
        //   type: typeof save.player,
        // });
        return false;
      }

      if (
        !save.player.position ||
        typeof save.player.position.x !== "number" ||
        typeof save.player.position.y !== "number"
      ) {
        // console.error("Invalid player position:", {
        //   position: save.player.position,
        //   hasPosition: !!save.player.position,
        //   x: save.player.position?.x,
        //   y: save.player.position?.y,
        //   xType: typeof save.player.position?.x,
        //   yType: typeof save.player.position?.y,
        // });
        return false;
      }

      if (typeof save.player.health !== "number") {
        // console.error("Invalid player health:", {
        //   health: save.player.health,
        //   type: typeof save.player.health,
        // });
        return false;
      }

      if (typeof save.player.selectedHotbarSlot !== "number") {
        // console.error("Invalid selected hotbar slot:", {
        //   selectedHotbarSlot: save.player.selectedHotbarSlot,
        //   type: typeof save.player.selectedHotbarSlot,
        // });
        return false;
      }

      // Validate arrays
      if (!Array.isArray(save.inventory)) {
        // console.error("Invalid inventory array:", {
        //   inventory: save.inventory,
        //   type: typeof save.inventory,
        // });
        return false;
      }

      if (!Array.isArray(save.farming)) {
        // console.error("Invalid farming array:", {
        //   farming: save.farming,
        //   type: typeof save.farming,
        // });
        return false;
      }

      if (!Array.isArray(save.mapChanges)) {
        // console.error("Invalid mapChanges array:", {
        //   mapChanges: save.mapChanges,
        //   type: typeof save.mapChanges,
        // });
        return false;
      }

      // Validate inventory items
      for (let i = 0; i < save.inventory.length; i++) {
        const item = save.inventory[i];
        if (typeof item.slotIndex !== "number" || !item.itemId || !item.quantity) {
          // console.error("Invalid inventory item:", {
          //   index: i,
          //   item,
          //   slotIndexType: typeof item.slotIndex,
          //   hasItemId: !!item.itemId,
          //   hasQuantity: !!item.quantity,
          // });
          return false;
        }
        if (typeof item.slotIndex !== "number" || typeof item.quantity !== "number") {
          // console.error("Invalid inventory item types:", {
          //   index: i,
          //   item,
          //   slotIndexType: typeof item.slotIndex,
          //   quantityType: typeof item.quantity,
          // });
          return false;
        }
      }

      // Validate farming data
      for (let i = 0; i < save.farming.length; i++) {
        const crop = save.farming[i];
        if (!crop.position || !crop.cropId || typeof crop.growthStage !== "number") {
          // console.error("Invalid farming crop:", {
          //   index: i,
          //   crop,
          //   hasPosition: !!crop.position,
          //   hasCropId: !!crop.cropId,
          //   growthStageType: typeof crop.growthStage,
          // });
          return false;
        }
        if (!crop.plantedTime || !crop.lastWateredTime) {
          // console.error("Invalid crop timing:", {
          //   index: i,
          //   crop,
          //   hasPlantedTime: !!crop.plantedTime,
          //   hasLastWateredTime: !!crop.lastWateredTime,
          // });
          return false;
        }
      }

      // Validate map changes
      for (let i = 0; i < save.mapChanges.length; i++) {
        const change = save.mapChanges[i];
        if (!change.layer || !change.position || typeof change.tileIndex !== "number") {
          // console.error("Invalid map change:", {
          //   index: i,
          //   change,
          //   hasLayer: !!change.layer,
          //   hasPosition: !!change.position,
          //   tileIndexType: typeof change.tileIndex,
          // });
          return false;
        }
      }



      return true;
    } catch (error) {
      return false;
    }
  }

  private async processOfflineQueue(): Promise<void> {
    if (!this.isConnected || !this.supabase) return;

    while (this.offlineQueue.length > 0) {
      const item = this.offlineQueue[0]; // Peek at the first item

      try {
        switch (item.operation) {
          case "save":
            await this.saveWithRetry(item.data);
            break;
          case "load":
            await this.loadWithRetry(item.data.walletAddress);
            break;
          case "delete":
            await this.deleteWithRetry(item.data.walletAddress);
            break;
        }

        // If successful, remove the item from queue
        this.offlineQueue.shift();
      } catch (error) {
        // console.error("Error processing offline queue item:", {
        //   error: error instanceof Error ? error.message : error,
        //   code: (error as any)?.code || "unknown",
        //   details: (error as any)?.details || "no details",
        //   operation: item.operation,
        //   fullError: error,
        // });

        // If max retries reached, remove and log
        if (item.retryCount >= this.MAX_RETRIES) {
          this.offlineQueue.shift();
        } else {
          // Increment retry count and move to end of queue
          item.retryCount++;
          this.offlineQueue.shift();
          this.offlineQueue.push(item);
        }

        // Stop processing for now
        break;
      }
    }
  }

  private async saveWithRetry(data: any): Promise<boolean> {
    let attempt = 0;
    const maxRetries = this.MAX_RETRIES;

    // Validate input data first
    if (!data) {
      throw new Error("No data provided to saveWithRetry");
    }

    if (!data.walletAddress) {
      throw new Error("No wallet address provided");
    }

    if (!data.gameSave) {
      throw new Error("No game save data provided");
    }

    while (attempt < maxRetries) {
      try {
        if (!this.supabase) throw new Error("Supabase not initialized");

        // Use the comprehensive storage approach instead of RPC
        const walletAddress = data.walletAddress.toLowerCase();
        const gameData = data.gameSave;



        // Store player data
        const { error: playerError } = await this.supabase.from("players").upsert({
          wallet_address: walletAddress,
          position_x: gameData.player.position.x,
          position_y: gameData.player.position.y,
          health: gameData.player.health,
          selected_hotbar_slot: gameData.player.selectedHotbarSlot,
          last_save: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

        if (playerError) {
          throw playerError;
        }

        // Store inventory data - always sync to reflect current state

        // 🔧 FIX: Use UPSERT instead of DELETE+INSERT to preserve earned items
        // This prevents data loss during save operations
        if (gameData.inventory && gameData.inventory.length > 0) {
          const inventoryData = gameData.inventory.map((item: any) => ({
            wallet_address: walletAddress,
            slot_index: item.slotIndex,
            item_id: item.itemId,
            quantity: item.quantity,
            updated_at: new Date().toISOString(),
          }));



          // Use UPSERT to safely update or insert items without deleting existing ones
          const { error: inventoryError } = await this.supabase.from("player_inventory").upsert(inventoryData, {
            onConflict: "wallet_address,slot_index",
          });

          if (inventoryError) {
            throw inventoryError;
          }
        } else {
        }

        // Store farming data - always sync to reflect current state

        // Always clear existing farming data to ensure clean state
        const { error: farmDeleteError } = await this.supabase
          .from("player_farming")
          .delete()
          .eq("wallet_address", walletAddress);

        if (farmDeleteError) throw farmDeleteError;

        // Insert new farming data if there are crops
        if (gameData.farming && gameData.farming.length > 0) {
          const farmingData = gameData.farming.map((crop: any) => ({
            wallet_address: walletAddress,
            position_x: crop.position.x,
            position_y: crop.position.y,
            crop_id: crop.cropId,
            growth_stage: crop.growthStage,
            planted_time: new Date(crop.plantedTime).toISOString(),
            last_watered_time: new Date(crop.lastWateredTime).toISOString(),
          }));

          const { error: farmingError } = await this.supabase.from("player_farming").insert(farmingData);

          if (farmingError) throw farmingError;
        }

        // Store map changes - always sync to reflect current state

        // Always clear existing map changes to ensure clean state
        const { error: mapDeleteError } = await this.supabase
          .from("player_map_changes")
          .delete()
          .eq("wallet_address", walletAddress);

        if (mapDeleteError) {
          // If the error is empty, throw a custom error for clarity
          if (
            typeof mapDeleteError === "object" &&
            mapDeleteError &&
            Object.getOwnPropertyNames(mapDeleteError).length === 0
          ) {
            throw new Error("Supabase map delete failed with empty error object");
          }
          throw mapDeleteError;
        }

        // Insert new map changes if there are any
        if (gameData.mapChanges && gameData.mapChanges.length > 0) {
          const mapData = gameData.mapChanges.map((change: any) => ({
            wallet_address: walletAddress,
            layer_name: change.layer,
            position_x: change.position.x,
            position_y: change.position.y,
            tile_index: change.tileIndex,
          }));

          const { error: mapError } = await this.supabase.from("player_map_changes").insert(mapData);

          if (mapError) throw mapError;
        }

        return true;
      } catch (error) {
        attempt++;
        

        
        // Enhanced error logging to handle non-serializable errors
        let errorDetails = {};
        try {
          errorDetails = {
          error: error instanceof Error ? error.message : String(error),
          errorObject: error,
          code: (error as any)?.code || "unknown",
          details: (error as any)?.details || "no details",
          hint: (error as any)?.hint || "no hint",
          wallet: data.walletAddress,
          errorType: typeof error,
          errorConstructor: error?.constructor?.name || "unknown",
            attempt: attempt,
            maxRetries: maxRetries,
          };
          
          // Try to stringify the error object safely
          try {
            errorDetails.fullError = JSON.stringify(error, Object.getOwnPropertyNames(error));
          } catch (stringifyError) {
            errorDetails.fullError = `Failed to stringify error: ${stringifyError.message}`;
          }
        } catch (detailError) {
          errorDetails = {
            error: "Failed to extract error details",
            originalError: String(error),
            detailError: String(detailError),
            wallet: data.walletAddress,
            attempt: attempt,
          };
        }
        
        // console.error("Error in saveWithRetry:", errorDetails);

        if (attempt === maxRetries) {
          throw error;
        }

        // Exponential backoff
        await new Promise(resolve => setTimeout(resolve, this.RETRY_DELAY * Math.pow(2, attempt - 1)));
      }
    }
    return false;
  }

  private async loadWithRetry(walletAddress: string): Promise<any> {
    let attempt = 0;
    const maxRetries = this.MAX_RETRIES;

    while (attempt < maxRetries) {
      try {
        if (!this.supabase) throw new Error("Supabase not initialized");

        const wallet = walletAddress.toLowerCase();

        // Load player data
        const { data: playerData, error: playerError } = await this.supabase
          .from("players")
          .select("*")
          .eq("wallet_address", wallet)
          .single();

        if (playerError && playerError.code !== "PGRST116") {
          // PGRST116 = no rows found
          throw playerError;
        }

        if (!playerData) {
          return null; // New player
        }

        // Load inventory data
        const { data: inventoryData, error: inventoryError } = await this.supabase
          .from("player_inventory")
          .select("*")
          .eq("wallet_address", wallet)
          .order("slot_index");

        if (inventoryError) throw inventoryError;

        // Load farming data
        const { data: farmingData, error: farmingError } = await this.supabase
          .from("player_farming")
          .select("*")
          .eq("wallet_address", wallet);

        if (farmingError) throw farmingError;

        // Load map changes
        const { data: mapData, error: mapError } = await this.supabase
          .from("player_map_changes")
          .select("*")
          .eq("wallet_address", wallet);

        if (mapError) throw mapError;

        // Reconstruct the GameSave format
        const gameData = {
          version: 1,
          timestamp: new Date(playerData.last_save).getTime(),
          player: {
            position: {
              x: playerData.position_x,
              y: playerData.position_y,
            },
            health: playerData.health,
            selectedHotbarSlot: playerData.selected_hotbar_slot,
          },
          inventory: (inventoryData || []).map((item: any) => ({
            slotIndex: item.slot_index,
            itemId: item.item_id,
            quantity: item.quantity,
          })),
          farming: (farmingData || []).map((crop: any) => ({
            position: {
              x: crop.position_x,
              y: crop.position_y,
            },
            cropId: crop.crop_id,
            growthStage: crop.growth_stage,
            plantedTime: new Date(crop.planted_time).getTime(),
            lastWateredTime: new Date(crop.last_watered_time).getTime(),
          })),
          mapChanges: (mapData || []).map((change: any) => ({
            layer: change.layer_name,
            position: {
              x: change.position_x,
              y: change.position_y,
            },
            tileIndex: change.tile_index,
          })),
        };

        return gameData;
      } catch (error) {
        attempt++;
        // console.error("Error in loadWithRetry:", {
        //   error: error instanceof Error ? error.message : error,
        //   code: (error as any)?.code || "unknown",
        //   details: (error as any)?.details || "no details",
        //   hint: (error as any)?.hint || "no hint",
        //   wallet: walletAddress,
        //   fullError: error,
        // });

        if (attempt === maxRetries) {
          throw error;
        }

        await new Promise(resolve => setTimeout(resolve, this.RETRY_DELAY * Math.pow(2, attempt - 1)));
      }
    }
    return null;
  }

  private async deleteWithRetry(walletAddress: string): Promise<boolean> {
    let attempt = 0;
    const maxRetries = this.MAX_RETRIES;

    while (attempt < maxRetries) {
      try {
        if (!this.supabase) throw new Error("Supabase not initialized");

        const { error } = await this.supabase
          .from("players")
          .delete()
          .eq("wallet_address", walletAddress.toLowerCase());

        if (error) throw error;
        return true;
      } catch (error) {
        attempt++;

        if (attempt === maxRetries) {
          throw error;
        }

        await new Promise(resolve => setTimeout(resolve, this.RETRY_DELAY * Math.pow(2, attempt - 1)));
      }
    }
    return false;
  }

  public async saveGame(walletAddress: string, gameSave: GameSave): Promise<boolean> {


    // Validate save data first
    if (!this.validateGameSave(gameSave)) {
      return false;
    }

    const saveData = {
      walletAddress,
      gameSave,
      timestamp: Date.now(),
    };

    if (!this.isConnected) {
      // Add to offline queue
      this.offlineQueue.push({
        operation: "save",
        data: saveData,
        retryCount: 0,
        timestamp: Date.now(),
      });
      return true;
    }

    try {
      return await this.saveWithRetry(saveData);
    } catch (error) {
      // console.error("Error in saveGame method:", {
      //   error: error,
      //   errorType: typeof error,
      //   errorConstructor: error?.constructor?.name,
      //   errorMessage: error instanceof Error ? error.message : String(error),
      //   errorKeys: error ? Object.keys(error) : "no keys",
      //   errorOwnProps: error ? Object.getOwnPropertyNames(error) : "no own props",
      //   walletAddress,
      //   gameSaveType: typeof gameSave,
      // });
      return false;
    }
  }

  public async loadGame(walletAddress: string): Promise<any> {
    if (!this.isConnected) {
      // Add to offline queue
      this.offlineQueue.push({
        operation: "load",
        data: { walletAddress },
        retryCount: 0,
        timestamp: Date.now(),
      });
      return null;
    }

    try {
      return await this.loadWithRetry(walletAddress);
    } catch (error) {
      return null;
    }
  }

  public async deleteGame(walletAddress: string): Promise<boolean> {
    if (!this.isConnected) {
      // Add to offline queue
      this.offlineQueue.push({
        operation: "delete",
        data: { walletAddress },
        retryCount: 0,
        timestamp: Date.now(),
      });
      return true;
    }

    try {
      return await this.deleteWithRetry(walletAddress);
    } catch (error) {
      return false;
    }
  }

  public getConnectionStatus(): boolean {
    return this.isConnected;
  }

  public getOfflineQueueLength(): number {
    return this.offlineQueue.length;
  }

  public destroy(): void {
    if (this.connectionCheckInterval) {
      clearInterval(this.connectionCheckInterval);
    }
  }

  public async saveMetadata(metadata: any, walletAddress: string): Promise<boolean> {
    if (!this.isConnected || !this.supabase) return false;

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

  public async loadMetadata(walletAddress: string): Promise<any> {
    if (!this.isConnected || !this.supabase) return null;

    try {
      const { data, error } = await this.supabase.rpc("load_game_metadata", {
        p_wallet_address: walletAddress.toLowerCase(),
      });

      if (error) throw error;
      return data;
    } catch (error) {
      return null;
    }
  }

  public async hasSaveData(walletAddress: string): Promise<boolean> {
    if (!this.isConnected || !this.supabase) return false;

    try {
      const { data, error } = await this.supabase
        .from("players")
        .select("wallet_address")
        .eq("wallet_address", walletAddress.toLowerCase())
        .single();

      if (error) return false;
      return !!data;
    } catch (error) {
      return false;
    }
  }

  /**
   * Initialize and test Supabase connection
   * Call this method to verify your setup is working
   */
  public async initializeAndTest(): Promise<boolean> {

    if (!this.supabase) {
      return false;
    }

    try {
      // Test basic connection
      const { data, error } = await this.supabase.from("players").select("count").limit(1);

      if (error) {
        return false;
      }


      // Test table structure
      await this.testTableStructure();

      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Test that all required tables exist with correct structure
   */
  private async testTableStructure(): Promise<void> {
    if (!this.supabase) return;

    const tables = [
      "players",
      "player_inventory",
      "player_farming",
      "player_map_changes",
      "marketplace_listings",
      "chat_messages",
      "player_presence",
    ];


    for (const table of tables) {
      try {
        const { data, error } = await this.supabase.from(table).select("*").limit(1);

        if (error) {
        } else {
        }
      } catch (error) {
      }
    }
  }

  /**
   * Delete all save data for a wallet (use with caution)
   */
  public async deleteSaveData(walletAddress: string): Promise<boolean> {
    if (!this.supabase) {
      return false;
    }

    try {

      const { error } = await this.supabase.rpc("delete_player_data", {
        p_wallet_address: walletAddress.toLowerCase(),
      });

      if (error) {
        return false;
      }

      return true;
    } catch (error) {
      return false;
    }
  }
}

export default SupabaseManager;
