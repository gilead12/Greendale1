import { EventBus } from "../game/EventBus";
import { InventoryUpdatedEvent, ItemAddedEvent, ItemHarvestedEvent } from "../game/EventTypes";
import { Item } from "../game/resources/Item";
import { AntiCheatService } from "./anti-cheat-service";
import { supabase } from "./supabase";

export interface InventoryItem {
  slot_index: number;
  item_id: string;
  quantity: number;
}

export class InventorySyncService {
  private static instance: InventorySyncService;
  private walletAddress: string | null = null;
  private isEnabled: boolean = false;
  private syncQueue: InventoryItem[] = [];
  private isProcessing: boolean = false;
  private isLoading: boolean = false; // Prevent simultaneous loads
  private antiCheatService = AntiCheatService.getInstance();

  private constructor() {
    this.setupEventListeners();
  }

  public static getInstance(): InventorySyncService {
    if (!InventorySyncService.instance) {
      InventorySyncService.instance = new InventorySyncService();
    }
    return InventorySyncService.instance;
  }

  /**
   * Initialize the service with wallet address
   */
  public initialize(walletAddress: string): void {
    this.walletAddress = walletAddress.toLowerCase();
    this.isEnabled = true;

    // Load existing inventory from database into game when service is initialized
    this.loadInventoryIntoGame();
  }

  /**
   * Disable the service and clear wallet data
   */
  public disable(): void {
    this.isEnabled = false;
    const previousWallet = this.walletAddress;
    this.walletAddress = null;
    this.isProcessing = false;
    this.syncQueue = [];

    if (previousWallet) {
    } else {
    }
  }

  /**
   * Setup event listeners for inventory changes
   */
  private setupEventListeners(): void {
    // Listen for item additions (when items are earned)
    EventBus.on("item-added", this.handleItemAdded.bind(this));

    // Listen for item harvests (farming, mining, etc.)
    EventBus.on("item-harvested", this.handleItemHarvested.bind(this));

    // Listen for general inventory updates
    EventBus.on("inventory-updated", this.handleInventoryUpdated.bind(this));
  }

  /**
   * Immediately sync a single item to database (for real-time persistence)
   */
  private async syncSingleItemToDatabase(slotIndex: number, itemId: string, quantity: number): Promise<void> {
    if (!this.isEnabled || !this.walletAddress) return;

    try {
      await this.ensurePlayerExists();

      const itemData = {
        wallet_address: this.walletAddress,
        slot_index: slotIndex,
        item_id: itemId,
        quantity: quantity,
        updated_at: new Date().toISOString(),
      };



      // Use UPSERT to safely store the item
      const { error } = await supabase.from("player_inventory").upsert([itemData], {
        onConflict: "wallet_address,slot_index",
      });

      if (error) {
        throw error;
      }
    } catch (error) {
      throw error;
    }
  }

  /**
   * Handle item added events (when items are earned in-game)
   */
  private async handleItemAdded(event: ItemAddedEvent): Promise<void> {
    if (!this.isEnabled || !this.walletAddress) return;



    // Immediately sync earned items to database for persistence
    if (event.item && typeof event.slotIndex === "number") {
      await this.syncSingleItemToDatabase(event.slotIndex, event.item.id, event.item.quantity);
    }

    // Also perform validation and record collection
    if (event.item && typeof event.slotIndex === "number") {
      const inventoryItem: InventoryItem = {
        slot_index: event.slotIndex,
        item_id: event.item.id,
        quantity: event.item.quantity,
      };

      await this.syncInventoryItem(inventoryItem);
    }
  }

  /**
   * Handle item harvested events
   */
  private async handleItemHarvested(event: ItemHarvestedEvent): Promise<void> {
    if (!this.isEnabled || !this.walletAddress) return;



    // Find the slot this item was added to and sync
    await this.syncCurrentInventoryState();
  }

  /**
   * Handle general inventory updates
   */
  private async handleInventoryUpdated(event: InventoryUpdatedEvent): Promise<void> {
    if (!this.isEnabled || !this.walletAddress || event.action !== "add") return;



    // Only sync when items are added, not removed or moved
    if (event.action === "add") {
      await this.syncCurrentInventoryState();
    }
  }

  /**
   * Sync a single inventory item to Supabase
   */
  private async syncInventoryItem(inventoryItem: InventoryItem): Promise<boolean> {
    if (!this.walletAddress) return false;

    try {
      // Ensure player exists before syncing inventory
      await this.ensurePlayerExists();

      const { error } = await supabase.from("player_inventory").upsert({
        wallet_address: this.walletAddress,
        slot_index: inventoryItem.slot_index,
        item_id: inventoryItem.item_id,
        quantity: inventoryItem.quantity,
        updated_at: new Date().toISOString(),
      });

      if (error) {
        return false;
      }



      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Ensure the player record exists in the database
   */
  private async ensurePlayerExists(): Promise<void> {
    if (!this.walletAddress) return;

    try {
      const { data, error } = await supabase.from("players").upsert(
        {
          wallet_address: this.walletAddress,
          last_login: new Date().toISOString(),
          last_save: new Date().toISOString(),
          save_version: 1,
          last_save_timestamp: new Date().toISOString(),
          position_x: 0,
          position_y: 0,
          health: 100,
          selected_hotbar_slot: 0,
          last_action_time: new Date().toISOString(),
          last_action_type: "inventory_sync",
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "wallet_address",
        },
      );

      if (error) {
        return;
      }


    } catch (error) {
    }
  }

  /**
   * Sync the current complete inventory state
   */
  private async syncCurrentInventoryState(): Promise<void> {
    if (!this.walletAddress || this.isProcessing) return;

    this.isProcessing = true;

    try {
      // Ensure player exists before syncing inventory
      await this.ensurePlayerExists();

      // Get current inventory from SystemManager
      const SystemManager = (await import("../game/SystemManager")).default;
      const systemManager = SystemManager.instance;

      if (!systemManager?.inventoryManager) {
        return;
      }

      const currentItems = systemManager.inventoryManager.getItems();

      // Prepare inventory data for Supabase
      const inventoryData: InventoryItem[] = [];

      currentItems.forEach((item, index) => {
        if (item !== null) {
          inventoryData.push({
            slot_index: index,
            item_id: item.id,
            quantity: item.quantity,
          });
        }
      });

      if (inventoryData.length === 0) {
        return;
      }

      // 🔧 FIX: Use UPSERT instead of DELETE+INSERT to preserve data
      // This prevents data loss during concurrent operations
      const upsertData = inventoryData.map(item => ({
        wallet_address: this.walletAddress,
        slot_index: item.slot_index,
        item_id: item.item_id,
        quantity: item.quantity,
        updated_at: new Date().toISOString(),
      }));



      // Use UPSERT to safely update or insert items without data loss
      const { error } = await supabase.from("player_inventory").upsert(upsertData, {
        onConflict: "wallet_address,slot_index",
      });

      if (error) {
        return;
      }


    } catch (error) {
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Fetch inventory data from Supabase
   */
  public async fetchInventoryFromDatabase(): Promise<InventoryItem[]> {
    if (!this.walletAddress) {
      return [];
    }

    try {
      const { data, error } = await supabase
        .from("player_inventory")
        .select("*")
        .eq("wallet_address", this.walletAddress)
        .order("slot_index", { ascending: true });

      if (error) {
        return [];
      }



      return (
        data?.map(item => ({
          slot_index: item.slot_index,
          item_id: item.item_id,
          quantity: item.quantity,
        })) || []
      );
    } catch (error) {
      return [];
    }
  }

  /**
   * Public method to manually load inventory from database into game
   * Useful for ensuring inventory is loaded after wallet connection
   */
  public async loadInventoryFromDatabaseIntoGame(): Promise<boolean> {
    if (!this.isEnabled || !this.walletAddress) {
      return false;
    }

    await this.loadInventoryIntoGame();
    return true;
  }

  /**
   * Get current sync status
   */
  public getStatus(): { enabled: boolean; wallet: string | null; processing: boolean } {
    return {
      enabled: this.isEnabled,
      wallet: this.walletAddress,
      processing: this.isProcessing,
    };
  }

  /**
   * Load existing inventory from database and populate the game's inventory manager
   */
  private async loadInventoryIntoGame(): Promise<void> {
    if (!this.walletAddress) {
      return;
    }

    // Prevent multiple simultaneous loads
    if (this.isLoading) {
      return;
    }

    this.isLoading = true;
    try {

      // Fetch inventory from database
      const inventoryData = await this.fetchInventoryFromDatabase();

      if (inventoryData.length === 0) {
        return;
      }

      // Import SystemManager dynamically to avoid circular dependency
      const SystemManager = (await import("../game/SystemManager")).default;
      const systemManager = SystemManager.instance;

      if (!systemManager?.inventoryManager || !systemManager?.materialManager) {
        // Retry after a short delay
        setTimeout(() => this.loadInventoryIntoGame(), 500);
        return;
      }

      const { Item } = await import("../game/resources/Item");
      const inventoryManager = systemManager.inventoryManager;
      const materialManager = systemManager.materialManager;

      // 🔧 FIX: Clear and reload inventory to prevent duplication
      // Always trust database as source of truth during load
      const inventory = inventoryManager.getInventory("player");
      if (!inventory) {
        return;
      }

      // Clear current inventory completely to prevent accumulation
      inventory.slots.forEach(slot => {
        slot.item = null;
      });


      // Load items from database into empty inventory (no merging to prevent duplication)
      let itemsLoaded = 0;
      for (const dbItem of inventoryData) {
        const material = materialManager.getMaterial(dbItem.item_id);
        if (material) {
          const item = new Item(material, dbItem.quantity);
          const success = inventoryManager.addItemToSlot(item, dbItem.slot_index, "player");
          if (success) {
            itemsLoaded++;

          } else {
          }
        } else {
        }
      }


      // Emit inventory update event to refresh UI
      const { EventBus } = await import("../game/EventBus");
      EventBus.emit("inventory-updated", {
        inventoryId: "player",
        action: "database-load",
        items: inventoryManager.getInventory("player")?.slots.map(slot => slot.item) || [],
      });
    } catch (error) {
    } finally {
      this.isLoading = false; // Always reset loading flag
    }
  }
}

// Export singleton instance
export const inventorySyncService = InventorySyncService.getInstance();
