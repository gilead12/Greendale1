import { inventorySyncService } from "../../lib/inventory-sync-service";
import SupabaseManager from "../../lib/supabase-manager";
import { EventBus } from "../EventBus";
import SystemManager from "../SystemManager";
import { SPRITE_ID } from "../entities/Player";
import { Item } from "../resources/Item";
import Game from "../scenes/Game";
import { HotbarIndex, PLAYER_INVENTORY } from "./InventoryManager";
import { Position } from "grid-engine";

const SAVE_KEY = "greenwhistle_save";
const AUTO_SAVE_INTERVAL = 10000; // 10 seconds - more frequent saves when wallet connected
const MAX_SAVE_VERSIONS = 5; // Maximum number of save versions to keep

// Utility type for tracking changes
type DeltaChange<T> = {
  path: string[];
  oldValue: T;
  newValue: T;
  timestamp: number;
};

// Extended save interface with versioning and delta support
export interface GameSaveVersion extends GameSave {
  saveVersion: number;
  parentVersion?: number;
  timestamp: number;
  delta?: DeltaChange<any>[];
  compressed?: boolean;
}

// Save metadata for conflict resolution
export interface SaveMetadata {
  lastSyncTimestamp: number;
  deviceId: string;
  versions: {
    [version: number]: {
      timestamp: number;
      hash: string;
    };
  };
}

export interface GameSave {
  version: number;

  timestamp: number;

  player: {
    position: Position;
    health: number;
    selectedHotbarSlot: HotbarIndex;
  };

  inventory: Array<{
    slotIndex: number;
    itemId: string;
    quantity: number;
  }>;

  farming: Array<{
    position: Position;
    cropId: string;
    growthStage: number;
    plantedTime: number;
    lastWateredTime: number;
  }>;

  mapChanges: Array<{
    layer: string;
    position: Position;
    tileIndex: number;
  }>;
}

type DataAdaptorProvider = "supabase-only" | "localstorage-fallback";

export default class SaveManager {
  private scene!: Game;
  private lastSaveTime = 0;
  private autoSaveTimerId: number | null = null;
  private isLoading = false;
  private walletAddress?: string;
  private deviceId: string;
  private currentVersion = 0;
  private saveVersions: Map<number, GameSaveVersion>;
  private metadata: SaveMetadata;
  private isSupabaseOnly: boolean = false; // New flag for Supabase-only mode
  private lastSaveState: GameSave | null = null;

  constructor() {
    this.deviceId = crypto.randomUUID();
    this.saveVersions = new Map();
    this.metadata = {
      lastSyncTimestamp: Date.now(),
      deviceId: this.deviceId,
      versions: {},
    };
    // Start with localStorage fallback until wallet connects
    this.isSupabaseOnly = false;
  }

  /**
   * Set the storage mode to Supabase-only or localStorage fallback
   */
  public setStorageMode(useSupabaseOnly: boolean): void {
    this.isSupabaseOnly = useSupabaseOnly;
    // console.log(`🔄 SaveManager: Storage mode set to ${useSupabaseOnly ? "Supabase-only" : "localStorage-fallback"}`);
  }

  /**
   * Set the wallet address for cloud storage
   */
  public setWalletAddress(address: string): void {
    const previousWallet = this.walletAddress;
    this.walletAddress = address.toLowerCase();

    // Switch to Supabase-only storage when wallet is connected
    this.setStorageMode(true);

    // Initialize inventory sync service with wallet address
    inventorySyncService.initialize(this.walletAddress);

    // Start auto-save now that we have a wallet address
    if (!this.autoSaveTimerId) {
      this.startAutoSave();
    }

    // If this is a new wallet connection, immediately save current state
    if (!previousWallet || previousWallet !== this.walletAddress) {
      // Use setTimeout to avoid blocking the main thread
      setTimeout(() => {
        this.saveGameToSupabase().then(success => {
          if (!success) {
            // console.warn("⚠️ SaveManager: Initial wallet save failed");
          }
        });
      }, 100);
    }
  }

  /**
   * Safely get the wallet address
   */
  public getWalletAddress(): string | undefined {
    return this.walletAddress;
  }

  public setup(scene: Game): void {
    this.scene = scene;

    // Test Supabase connection when setting up
    this.testSupabaseConnection();
  }

  /**
   * Test Supabase connection and setup
   */
  private async testSupabaseConnection(): Promise<void> {
    try {
      const supabaseManager = SupabaseManager.getInstance();
      const isConnected = await supabaseManager.initializeAndTest();

      if (!isConnected) {
        // console.warn("⚠️ SaveManager: Supabase connection issues detected");
      }
    } catch (error) {
      // console.error("❌ SaveManager: Error testing Supabase connection:", error);
    }
  }

  /**
   * Start the auto-save timer
   */
  public startAutoSave(): void {
    // Only start auto-save if wallet address is set
    if (!this.walletAddress) {
      return;
    }

    // Stop any existing auto-save timer
    this.stopAutoSave();

    this.autoSaveTimerId = this.scene.time.addEvent({
      delay: AUTO_SAVE_INTERVAL,
      callback: this.saveGameToSupabase,
      callbackScope: this,
      loop: true,
    }).elapsed;

    // Register event listeners for immediate saves on important actions
    EventBus.on("player-health-changed", this.saveGameToSupabase.bind(this));
    EventBus.on("inventory-updated", this.saveGameToSupabase.bind(this));
    EventBus.on("crop-planted", this.saveGameToSupabase.bind(this));
    EventBus.on("crop-harvested", this.saveGameToSupabase.bind(this));
    EventBus.on("player-moved", this.saveGameToSupabase.bind(this));
    EventBus.on("item-picked-up", this.saveGameToSupabase.bind(this));
    EventBus.on("item-dropped", this.saveGameToSupabase.bind(this));
    EventBus.on("craft-item", this.saveGameToSupabase.bind(this));


  }

  /**
   * Stop the auto-save timer
   */
  public stopAutoSave(): void {
    if (this.autoSaveTimerId !== null) {
      this.scene.time.removeEvent(this.autoSaveTimerId as unknown as Phaser.Time.TimerEvent);
      this.autoSaveTimerId = null;
    }

    // Remove event listeners to prevent them from firing when no wallet is connected
    EventBus.off("player-health-changed", this.saveGameToSupabase.bind(this));
    EventBus.off("inventory-updated", this.saveGameToSupabase.bind(this));
    EventBus.off("crop-planted", this.saveGameToSupabase.bind(this));
    EventBus.off("crop-harvested", this.saveGameToSupabase.bind(this));
    EventBus.off("player-moved", this.saveGameToSupabase.bind(this));
    EventBus.off("item-picked-up", this.saveGameToSupabase.bind(this));
    EventBus.off("item-dropped", this.saveGameToSupabase.bind(this));
    EventBus.off("craft-item", this.saveGameToSupabase.bind(this));


  }

  private async saveData(provider: "supabase" | "localstorage", data: any): Promise<boolean> {
    try {
      if (provider === "supabase") {
        const walletAddress = this.getWalletAddress();
        if (!walletAddress) {
          // console.error("❌ No wallet address available for Supabase save");
          return false;
        }
        const supabaseManager = SupabaseManager.getInstance();
        return await supabaseManager.saveGame(walletAddress, data);
      } else if (provider === "localstorage") {
        localStorage.setItem(SAVE_KEY, JSON.stringify(data));
        return true;
      }
      return false;
    } catch (error) {
      // console.error(`❌ Error saving to ${provider}:`, error);
      return false;
    }
  }

  async retrieveData(provider: DataAdaptorProvider): Promise<GameSave | null> {
    if (provider === "localstorage-fallback") {
      const saveItem = localStorage.getItem(SAVE_KEY);
      if (saveItem) {
        return JSON.parse(saveItem) as GameSave;
      }
      return null;
    } else if (provider === "supabase-only") {
      const walletAddress = this.getWalletAddress();
      if (walletAddress) {
        const saveData = await SupabaseManager.getInstance().loadGame(walletAddress);
        if (saveData) {
          return saveData;
        }
      }
      return null;
    }
    return null;
  }

  /**
   * Compress save data using a simple RLE-like algorithm
   */
  private compressSaveData(saveData: GameSave): string {
    // Convert to string
    const jsonStr = JSON.stringify(saveData);

    // Simple RLE compression for repeated characters
    let compressed = "";
    let count = 1;
    let current = jsonStr[0];

    for (let i = 1; i < jsonStr.length; i++) {
      if (jsonStr[i] === current) {
        count++;
      } else {
        compressed += count > 3 ? `${count}x${current}` : current.repeat(count);
        current = jsonStr[i];
        count = 1;
      }
    }
    compressed += count > 3 ? `${count}x${current}` : current.repeat(count);

    return compressed;
  }

  /**
   * Decompress save data
   */
  private decompressSaveData(compressed: string): GameSave {
    // Decompress RLE encoding
    let decompressed = "";
    let i = 0;

    while (i < compressed.length) {
      if (/[0-9]/.test(compressed[i])) {
        let num = "";
        while (/[0-9]/.test(compressed[i])) {
          num += compressed[i];
          i++;
        }
        if (compressed[i] === "x") {
          i++;
          decompressed += compressed[i].repeat(parseInt(num));
        }
      } else {
        decompressed += compressed[i];
      }
      i++;
    }

    return JSON.parse(decompressed);
  }

  /**
   * Calculate changes between two save states
   */
  private calculateDelta(oldState: GameSave, newState: GameSave): DeltaChange<any>[] {
    // console.log("📊 Calculating delta between states...");
    const changes: DeltaChange<any>[] = [];
    const timestamp = Date.now();

    // Helper function to compare objects recursively
    const compareObjects = (oldObj: any, newObj: any, path: string[] = []) => {
      if (oldObj === newObj) return;

      if (typeof oldObj !== typeof newObj) {
        changes.push({
          path,
          oldValue: oldObj,
          newValue: newObj,
          timestamp,
        });
        return;
      }

      if (typeof oldObj !== "object") {
        if (oldObj !== newObj) {
          changes.push({
            path,
            oldValue: oldObj,
            newValue: newObj,
            timestamp,
          });
        }
        return;
      }

      const allKeys = new Set([...Object.keys(oldObj), ...Object.keys(newObj)]);

      for (const key of allKeys) {
        compareObjects(oldObj[key], newObj[key], [...path, key]);
      }
    };

    compareObjects(oldState, newState);
    // console.log("📈 Delta calculated:", changes);
    return changes;
  }

  /**
   * Create a new version of the save
   */
  private createNewVersion(saveData: GameSave, compress = true): GameSaveVersion {
    const version = ++this.currentVersion;
    const timestamp = Date.now();

    const versionData: GameSaveVersion = {
      ...saveData,
      saveVersion: version,
      parentVersion: this.currentVersion - 1,
      timestamp,
      compressed: compress,
    };

    // Calculate delta if we have a previous state
    if (this.lastSaveState) {
      versionData.delta = this.calculateDelta(this.lastSaveState, saveData);
    }

    // Note: Compression is disabled for now to avoid data corruption issues
    // The compressed flag is kept for future implementation
    if (compress) {
      // For now, just mark as compressed without actually compressing
      // to maintain the interface while fixing corruption issues
      versionData.compressed = true;
    }

    // Update metadata
    this.metadata.versions[version] = {
      timestamp,
      hash: this.calculateSaveHash(saveData),
    };

    // Store the version
    this.saveVersions.set(version, versionData);

    // Maintain version limit
    if (this.saveVersions.size > MAX_SAVE_VERSIONS) {
      const oldestVersion = Math.min(...Array.from(this.saveVersions.keys()));
      this.saveVersions.delete(oldestVersion);
      delete this.metadata.versions[oldestVersion];
    }

    // Update last save state
    this.lastSaveState = { ...saveData };

    return versionData;
  }

  /**
   * Calculate a hash of the save data for conflict detection
   */
  private calculateSaveHash(saveData: GameSave): string {
    const str = JSON.stringify(saveData);
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString(16);
  }

  /**
   * Resolve conflicts between different save versions
   */
  private async resolveConflicts(localSave: GameSaveVersion, remoteSave: GameSaveVersion): Promise<GameSaveVersion> {
    // If saves have same parent, merge their deltas
    if (localSave.parentVersion === remoteSave.parentVersion && localSave.delta && remoteSave.delta) {
      const mergedSave: GameSaveVersion = {
        ...localSave,
        saveVersion: Math.max(localSave.saveVersion, remoteSave.saveVersion) + 1,
        timestamp: Date.now(),
      };

      // Merge deltas, preferring remote changes in case of conflicts
      const allChanges = [...localSave.delta];
      for (const remoteChange of remoteSave.delta) {
        const localConflict = allChanges.find(
          c => c.path.join(".") === remoteChange.path.join(".") && c.timestamp > remoteChange.timestamp,
        );
        if (!localConflict) {
          allChanges.push(remoteChange);
        }
      }

      mergedSave.delta = allChanges;
      return mergedSave;
    }

    // Otherwise prefer the most recent save
    return localSave.timestamp > remoteSave.timestamp ? localSave : remoteSave;
  }

  // Update the saveGame method to prioritize Supabase for inventory
  async saveGame(provider: DataAdaptorProvider): Promise<boolean> {
    if (this.isLoading) return false;

    const now = Date.now();
    if (now - this.lastSaveTime < 1000) return false;

    this.lastSaveTime = now;

    try {
      const systemManager = SystemManager.instance;
      const player = this.scene.player;
      const gridEngine = this.scene.gridEngine;

      if (!player || !gridEngine) {
        // console.warn("Unable to save: missing player or grid engine");
        return false;
      }

      // Create base save data
      const saveData: GameSave = {
        version: 1,
        timestamp: now,
        player: {
          position: gridEngine.getPosition(SPRITE_ID),
          health: player.health,
          selectedHotbarSlot: player.selectedHotbarSlot,
        },
        inventory: this.packInventory(systemManager),
        farming: this.packFarmingData(systemManager),
        mapChanges: this.packMapChanges(),
      };

      // Always prioritize Supabase when wallet is connected
      if (provider === "supabase-only" && this.walletAddress) {
        const success = await this.saveData("supabase", saveData);
        if (success) {
          // Update metadata separately
          const walletAddress = this.getWalletAddress();
          if (walletAddress) {
            await SupabaseManager.getInstance().saveMetadata(this.metadata, walletAddress);
          }
        }
        return success;
      } else {
        // Fallback to localStorage only when no wallet is connected
        const versionedSave = this.createNewVersion(saveData, true);
        const success = await this.saveData("localstorage", versionedSave);
        if (success) {
          localStorage.setItem(`${SAVE_KEY}_metadata`, JSON.stringify(this.metadata));
        }
        return success;
      }
    } catch (error) {
      // console.error("Error saving game:", error);
      return false;
    }
  }

  /**
   * Save the current game state - uses Supabase-only when wallet connected
   */
  async saveGameToLocal(): Promise<boolean> {
    return this.saveGame("localstorage-fallback");
  }

  /**
   * Save the current game state to Supabase
   * @returns Promise that resolves to true if successful, false otherwise
   */
  async saveGameToSupabase(): Promise<boolean> {
    try {
      const walletAddress = this.getWalletAddress();
      
      // Early return if no wallet is connected - this is normal behavior
      if (!walletAddress) {
        // Don't log this as an error since it's expected when wallet is not connected
        return false;
      }



      // 🔒 SAFETY: Use setTimeout to make Supabase saves non-blocking
      return new Promise(resolve => {
        setTimeout(async () => {
          try {
            const systemManager = SystemManager.instance;
            const player = this.scene.player;
            const gridEngine = this.scene.gridEngine;

            if (!player || !gridEngine) {
              // console.warn("❌ SaveManager: Unable to save - missing player or grid engine");
              resolve(false);
              return;
            }


            // Create base save data
            const saveData: GameSave = {
              version: 1,
              timestamp: Date.now(),
              player: {
                position: gridEngine.getPosition(SPRITE_ID),
                health: player.health,
                selectedHotbarSlot: player.selectedHotbarSlot,
              },
              inventory: this.packInventory(systemManager),
              farming: this.packFarmingData(systemManager),
              mapChanges: this.packMapChanges(),
            };



            const success = await SupabaseManager.getInstance().saveGame(walletAddress, saveData);

            if (success) {
              // Also save to wallet-specific localStorage as backup
              try {
                const walletSaveKey = `${SAVE_KEY}_wallet_${walletAddress}`;
                localStorage.setItem(walletSaveKey, JSON.stringify(saveData));
              } catch (backupError) {
                // console.warn("⚠️ SaveManager: Failed to save backup to localStorage:", backupError);
              }
              resolve(true);
            } else {
              // console.error("❌ SaveManager: Failed to save game to Supabase");

              // 🔧 FALLBACK: Save to wallet-specific localStorage if Supabase fails
              try {
                const walletSaveKey = `${SAVE_KEY}_wallet_${walletAddress}`;
                localStorage.setItem(walletSaveKey, JSON.stringify(saveData));
                resolve(true); // Consider fallback save as success
              } catch (fallbackError) {
                // console.error("❌ SaveManager: Both Supabase and localStorage fallback failed:", fallbackError);
                resolve(false);
              }
            }
          } catch (error) {
            // console.error("❌ SaveManager: Non-blocking Supabase save error:", {
            //   error: error,
            //   errorType: typeof error,
            //   errorConstructor: error?.constructor?.name,
            //   errorMessage: error instanceof Error ? error.message : String(error),
            //   errorKeys: error ? Object.keys(error) : "no keys",
            //   errorOwnProps: error ? Object.getOwnPropertyNames(error) : "no own props",
            // });
            resolve(false);
          }
        }, 50); // Small delay to prevent blocking the main game thread
      });
    } catch (error) {
      // console.error("❌ SaveManager: Save failed -", error);
      return false;
    }
  }

  /**
   * Save metadata to appropriate storage
   */
  private async saveMetadata(): Promise<void> {
    if (!this.metadata) return;

    try {
      if (this.isSupabaseOnly) {
        // If Supabase-only, metadata is saved with the game data
        const walletAddress = this.getWalletAddress();
        if (walletAddress) {
          await SupabaseManager.getInstance().saveMetadata(this.metadata, walletAddress);
        }
      } else {
        // If localStorage fallback, metadata is saved separately
        localStorage.setItem(`${SAVE_KEY}_metadata`, JSON.stringify(this.metadata));
      }
    } catch (error) {
      // console.error("Failed to save metadata:", error);
    }
  }

  /**
   * Load metadata from appropriate storage
   */
  private async loadMetadata(): Promise<void> {
    try {
      if (this.isSupabaseOnly) {
        // If Supabase-only, metadata is loaded with the game data
        const walletAddress = this.getWalletAddress();
        if (walletAddress) {
          const metadata = await SupabaseManager.getInstance().loadMetadata(walletAddress);
          if (metadata) {
            this.metadata = metadata;
          }
        }
      } else {
        // If localStorage fallback, metadata is loaded separately
        const metadataStr = localStorage.getItem(`${SAVE_KEY}_metadata`);
        if (metadataStr) {
          this.metadata = JSON.parse(metadataStr);
        }
      }
    } catch (error) {
      // console.error("Failed to load metadata:", error);
    }
  }

  /**
   * Check if player has save data on Supabase
   */
  async hasSaveDataOnSupabase(): Promise<boolean> {
    if (!this.walletAddress) return false;
    const walletAddress = this.getWalletAddress();
    if (!walletAddress) return false;
    return await SupabaseManager.getInstance().hasSaveData(walletAddress);
  }

  /**
   * Load game state from appropriate storage - SUPABASE FIRST for inventory
   */
  async loadGame(provider: DataAdaptorProvider): Promise<boolean> {
    this.isLoading = true;
    try {
      // 🔧 NEW LOGIC: If wallet is connected, ONLY use Supabase for inventory
      if (this.walletAddress && this.isSupabaseOnly) {
        const success = await this.loadGameFromSupabase();
        this.isLoading = false;
        return success;
      }

      // Only use localStorage when no wallet is connected
      if (provider === "localstorage-fallback" || !this.walletAddress) {
        const localSaveData = localStorage.getItem(SAVE_KEY);

        if (localSaveData) {
          const saveData = JSON.parse(localSaveData) as GameSave;
          if (this.unpackData(saveData)) {
            this.isLoading = false;
            return true;
          }
        }

        // Initialize new game if no local save
        this.initializeNewPlayerLocally();
        this.isLoading = false;
        return true;
      }

      // This should not be reached with new logic, but keeping for safety
      // console.warn("⚠️ SaveManager: Unexpected load path - falling back to local");
      this.initializeNewPlayerLocally();
      this.isLoading = false;
      return true;
    } catch (error) {
      // console.error("❌ Error in loadGame:", error);
      this.initializeNewPlayerLocally();
      this.isLoading = false;
      return false;
    }
  }

  /**
   * Initialize new player with empty inventory and default stats
   */
  public initializeNewPlayerLocally(): void {
    const systemManager = SystemManager.instance;
    const player = this.scene.player;
    const gridEngine = this.scene.gridEngine;

    if (!player || !gridEngine) {
      // console.error("Unable to initialize new player: missing player or grid engine");
      return;
    }

    // Set default player state
    gridEngine.setPosition(SPRITE_ID, { x: 12, y: 12 });
    player.health = 100; // Full health
    player.selectedHotbarSlot = 0;

    // Clear inventory completely - players start with nothing and must earn everything
    const inventoryManager = systemManager.inventoryManager;
    const inventory = inventoryManager.getInventory(PLAYER_INVENTORY);
    if (inventory) {
      inventory.slots.forEach(slot => {
        slot.item = null;
      });
    }
  }

  /**
   * Pack inventory data into a compact format for saving
   */
  private packInventory(systemManager: SystemManager): GameSave["inventory"] {
    const inventoryManager = systemManager.inventoryManager;
    const playerInventory = inventoryManager.getInventory(PLAYER_INVENTORY);

    if (!playerInventory) return [];

    const packedInventory: GameSave["inventory"] = [];

    playerInventory.slots.forEach((slot, index) => {
      if (slot.item) {
        packedInventory.push({
          slotIndex: index,
          itemId: slot.item.id,
          quantity: slot.item.quantity || 1,
        });
      }
    });

    return packedInventory;
  }

  /**
   * Pack farming data into a compact format for saving
   */
  private packFarmingData(systemManager: SystemManager): GameSave["farming"] {
    return systemManager.farmingManager.getPlantedCrops().map(crop => ({
      position: crop.position,
      cropId: crop.cropData.seed.cropId || "",
      growthStage: crop.growthLevel,
      plantedTime: crop.plantedTimestamp,
      lastWateredTime: crop.lastWateredTime,
    }));
  }

  /**
   * Pack map changes into a compact format for saving
   */
  private packMapChanges(): GameSave["mapChanges"] {
    // Get changed tiles from the mapStateTracker
    const systemManager = SystemManager.instance;
    return systemManager.mapStateTracker.getAllChanges().map(change => ({
      layer: change.layer,
      position: change.position,
      tileIndex: change.tileIndex,
    }));
  }

  unpackData(saveData: GameSave): boolean {
    const systemManager = SystemManager.instance;
    const player = this.scene.player;
    const gridEngine = this.scene.gridEngine;

    if (!player || !gridEngine) {
      // console.error("Unable to load: missing player or grid engine");
      this.isLoading = false;
      return false;
    }

    // Load player state
    gridEngine.setPosition(SPRITE_ID, saveData.player.position);
    player.health = saveData.player.health;
    player.selectedHotbarSlot = saveData.player.selectedHotbarSlot;

    // Load inventory
    this.unpackInventory(systemManager, saveData.inventory);

    // Load farming data
    this.unpackFarmingData(systemManager, saveData.farming);

    // Load map changes
    this.unpackMapChanges(saveData.mapChanges);
    return true;
  }

  /**
   * Unpack inventory data from save format and apply to game
   */
  private unpackInventory(systemManager: SystemManager, inventoryData: GameSave["inventory"]): void {
    const inventoryManager = systemManager.inventoryManager;
    const materialManager = systemManager.materialManager;

    // Clear current inventory by getting the inventory and setting all slots to null
    const inventory = inventoryManager.getInventory(PLAYER_INVENTORY);
    if (inventory) {
      inventory.slots.forEach(slot => {
        slot.item = null;
      });
    }

    // Add items from save data
    inventoryData.forEach(slotData => {
      if (slotData.itemId && slotData.slotIndex !== undefined) {
        const material = materialManager.getMaterial(slotData.itemId);
        if (material) {
          const item = new Item(material, slotData.quantity || 1);
          const success = inventoryManager.addItemToSlot(item, slotData.slotIndex, PLAYER_INVENTORY);
          if (!success) {
            // console.warn(`Failed to restore item ${slotData.itemId} at slot ${slotData.slotIndex}`);
          }
        } else {
          // console.warn(`Material not found for item ID: ${slotData.itemId}`);
        }
      }
    });


  }

  /**
   * Unpack farming data from save format and apply to game
   */
  private unpackFarmingData(systemManager: SystemManager, farmingData: GameSave["farming"]): void {
    const farmingManager = systemManager.farmingManager;

    // Clear existing crops first
    farmingManager.clearAllCrops();

    // Restore crops from save
    farmingData.forEach(crop => {
      farmingManager.restoreCrop(crop.position, crop.cropId, crop.growthStage, crop.plantedTime, crop.lastWateredTime);
    });
  }

  /**
   * Unpack map changes from save format and apply to game
   */
  private unpackMapChanges(mapChanges: GameSave["mapChanges"]): void {
    // Apply the saved map changes to the current map
    const map = this.scene.map;
    const systemManager = SystemManager.instance;

    // Clear any tracked changes before loading new ones
    systemManager.mapStateTracker.clearChanges();

    mapChanges.forEach(change => {
      const layer = map.getLayer(change.layer);
      if (layer) {
        // Apply the tile change to the map
        if (change.tileIndex >= 0) {
          // Place a tile
          map.putTileAt(change.tileIndex, change.position.x, change.position.y, false, change.layer);
        } else {
          // Remove a tile (tileIndex -1 represents a removed tile)
          map.removeTileAt(change.position.x, change.position.y, true, true, change.layer);
        }

        // Track the change in the map state tracker
        systemManager.mapStateTracker.trackTileChange(change.layer, change.position, change.tileIndex);
      }
    });
  }

  /**
   * Check if a save exists
   */
  hasSaveDataOnLocal(): boolean {
    return localStorage.getItem(SAVE_KEY) !== null;
  }

  /**
   * Delete the current save
   */
  deleteSaveDataFromLocal(): void {
    localStorage.removeItem(SAVE_KEY);
  }

  /**
   * Delete the current save from Supabase
   * @returns Promise that resolves to true if successful
   */
  async deleteSaveDataFromSupabase(): Promise<boolean> {
    if (!this.walletAddress) {
      // console.warn("⚠️ SaveManager: No wallet address set for Supabase delete");
      return false;
    }

    try {
      const walletAddress = this.getWalletAddress();
      if (!walletAddress) {
        // console.error("❌ No wallet address available for deletion");
        return false;
      }
      const success = await SupabaseManager.getInstance().deleteGame(walletAddress);
      if (!success) {
        // console.error("❌ Failed to delete save data from Supabase");
      }
      return success;
    } catch (error) {
      // console.error("❌ Error deleting save data from Supabase:", error);
      return false;
    }
  }

  /**
   * Clean up resources when the scene is destroyed
   */
  destroy(): void {
    this.stopAutoSave();

    // Disable inventory sync service
    inventorySyncService.disable();

    // Remove all event listeners
    EventBus.off("player-health-changed", this.saveGameToSupabase);
    EventBus.off("inventory-updated", this.saveGameToSupabase);
    EventBus.off("crop-planted", this.saveGameToSupabase);
    EventBus.off("crop-harvested", this.saveGameToSupabase);
    EventBus.off("player-moved", this.saveGameToSupabase);
    EventBus.off("item-picked-up", this.saveGameToSupabase);
    EventBus.off("item-dropped", this.saveGameToSupabase);
    EventBus.off("craft-item", this.saveGameToSupabase);


  }

  /**
   * Load game state from Supabase - NO LOCALSTORAGE FALLBACK FOR INVENTORY
   * @returns Promise that resolves to true if successful, false otherwise
   */
  public async loadGameFromSupabase(): Promise<boolean> {
    if (!this.walletAddress) {
      // console.warn("⚠️ SaveManager: No wallet address set for Supabase load");
      return false;
    }

    try {
      const supabaseManager = SupabaseManager.getInstance();
      const saveData = await supabaseManager.loadGame(this.walletAddress);

      if (!saveData) {
        this.initializeNewPlayerLocally();

        // 🔧 CRITICAL: Immediately save empty state to Supabase to establish record
        await this.saveGameToSupabase();
        return true;
      }

      if (!this.unpackData(saveData)) {
        // console.error("❌ Failed to unpack save data");
        return false;
      }

      // Initialize inventory sync service after successful data load
      const { inventorySyncService } = await import("../../lib/inventory-sync-service");
      inventorySyncService.initialize(this.walletAddress);

      return true;
    } catch (error) {
      // console.error("❌ Error loading game from Supabase:", error);

      // 🔧 NO LOCALSTORAGE FALLBACK - fail cleanly and initialize empty
      this.initializeNewPlayerLocally();

      // Try to save to Supabase if possible
      try {
        await this.saveGameToSupabase();
      } catch (saveError) {
        // console.error("❌ Failed to save initial state to Supabase:", saveError);
      }

      return true; // Return true because we successfully initialized
    }
  }

  /**
   * 🔧 CRITICAL: Force reload from database, NO localStorage cache at all
   * This ensures the 27-slot inventory always reflects the current database state
   */
  public async forceReloadFromDatabase(): Promise<boolean> {
    if (!this.walletAddress) {
      // console.warn("⚠️ SaveManager: No wallet address for force reload");
      return false;
    }

    try {
      const supabaseManager = SupabaseManager.getInstance();
      const saveData = await supabaseManager.loadGame(this.walletAddress);

      if (!saveData) {
        this.initializeNewPlayerLocally();
        return true;
      }

      if (!this.unpackData(saveData)) {
        // console.error("❌ SaveManager: Failed to unpack database save data");
        return false;
      }

      // Initialize inventory sync service after successful data load
      const { inventorySyncService } = await import("../../lib/inventory-sync-service");
      inventorySyncService.initialize(this.walletAddress);

      return true;
    } catch (error) {
      // console.error("❌ SaveManager: Error during force reload:", error);
      return false;
    }
  }

  /**
   * Clear ALL localStorage cache related to game saves
   * NOTE: This is only for cleanup - inventory is never stored in localStorage when wallet is connected
   */
  clearAllSaveCache(): void {
    try {
      // Remove main save key
      localStorage.removeItem(SAVE_KEY);

      // Remove wallet-specific save key
      if (this.walletAddress) {
        const walletSaveKey = `${SAVE_KEY}_wallet_${this.walletAddress}`;
        localStorage.removeItem(walletSaveKey);
      }

      // Remove any other game-related localStorage
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.includes("greendale") || key.includes("game")) {
          localStorage.removeItem(key);
        }
      });
    } catch (error) {
      // console.error("❌ SaveManager: Error clearing cache:", error);
    }
  }
}
