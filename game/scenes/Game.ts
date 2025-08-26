import { EventBus } from "../EventBus";
import SystemManager from "../SystemManager";
import Player from "../entities/Player";
import { GameSave } from "../managers/SaveManager";
import MapExtension from "../utils/map-extension";
import AIHelper from "./AIHelper";
import AIPopupUI from "./AIPopupUI";
import SoundManager from "../managers/SoundManager";
import GridEngine from "grid-engine";
import { Scene } from "phaser";
import { LayerName, loadLayerMapping } from "~~/game/utils/layer-utils";

export const MAP_SCALE = 3;

export default class Game extends Scene {
  camera!: Phaser.Cameras.Scene2D.Camera;
  map!: Phaser.Tilemaps.Tilemap;
  player!: Player;
  cursor!: Phaser.Types.Input.Keyboard.CursorKeys;
  gridEngine!: GridEngine;
  aiHelper!: AIHelper;
  aiPopupUI!: AIPopupUI;
  private gameData: GameSave | null = null;
  private walletCheckTimeout?: NodeJS.Timeout;
  private hasLoadedPlayerData = false;

  constructor() {
    super("Game");
  }

  init(data: { gameData: GameSave | null }) {
    this.gridEngine = (this as any).gridEngine;
    this.gameData = data.gameData;
  }

  preload() {
    this.camera = this.cameras.main;
    this.camera.setBackgroundColor(0x00ff00);

    try {
      this.load.image("ai_assistant_icon", "assets/ai.png");
    } catch (e) {
    }

    // Initialize SoundManager and load sounds
    SoundManager.getInstance().initialize(this.game);
    SoundManager.getInstance().loadSounds(this);
  }

  create() {

    this.initializeDefaultCursor();
    this.map = this.make.tilemap({ key: "map" });
    const tileset = this.map.addTilesetImage("tileset", "tiles");

    if (tileset) {
      for (let i = 0; i < this.map.layers.length; i++) {
        const layer = this.map.createLayer(i, "tileset", 0, 0)!;
        layer.scale = MAP_SCALE;
        if (layer.name === LayerName.COLLISION_LAYER) {
          layer.visible = false;
        }
      }
    }

    SystemManager.instance.setup(this);
    this.aiHelper = AIHelper.getInstance();



    // Initialize AI popup UI
    this.aiPopupUI = new AIPopupUI(this);

    this.player = new Player(
      {
        scene: this,
        gridEngine: this.gridEngine,
        gridPosition: {
          x: 12,
          y: 12,
        },
        controls: SystemManager.instance.controlsManager.inputComponent,
      },
      {
        maxHealth: 5,
        health: 5,
      },
    );

    loadLayerMapping(this.map);

    // Initialize map change tracking
    MapExtension.init(this);

    this.scene.launch("HUD", {
      player: this.player,
      inventoryManager: SystemManager.instance.inventoryManager,
    });

    // Basic item hiding on game start
    this.hideCollectedItemsImmediately();

    // Listen for wallet address updates from React
    EventBus.on("wallet-address-updated", async (data: { address: string | null | undefined }) => {
      if (this.walletCheckTimeout) {
        clearTimeout(this.walletCheckTimeout);
        this.walletCheckTimeout = undefined;
      }

      // Handle wallet disconnection
      if (!data.address || data.address === null || data.address === undefined) {

        // Reset save manager to local mode
        SystemManager.instance.saveManager.setWalletAddress("");
        SystemManager.instance.saveManager.setStorageMode(true); // Switch to local storage

        // Disable inventory sync service
        const { inventorySyncService } = await import("../../lib/inventory-sync-service");
        inventorySyncService.disable();

        // Clear collected items manager wallet
        await SystemManager.instance.collectedItemsManager.setWalletAddress("");

        // Force UI refresh to show local state
        EventBus.emit("inventory-updated", {
          inventoryId: "player",
          action: "wallet-disconnected",
          items: SystemManager.instance.inventoryManager.getInventory("player")?.slots.map(slot => slot.item) || [],
        });

        return;
      }


      // Set wallet address in SaveManager first
      SystemManager.instance.saveManager.setWalletAddress(data.address);

      // Set wallet address in CollectedItemsManager
      await SystemManager.instance.collectedItemsManager.setWalletAddress(data.address);

      this.hasLoadedPlayerData = true;

      // Load player data now that we have the wallet address
      await this.loadPlayerData(data.address);

      // 🔧 FIX: Ensure wallet address is stored in database
      // Check if player exists, if not initialize them
      const saveManager = SystemManager.instance.saveManager;
      const hasExistingData = await saveManager.hasSaveDataOnSupabase();

      if (!hasExistingData) {
        const { default: SupabaseSaveManager } = await import("../managers/SupabaseSaveManager");
        const initialized = await SupabaseSaveManager.initializeNewPlayer(data.address);
        if (initialized) {
        } else {
        }
      }

      // Force an immediate save to ensure wallet address is stored
      const saveSuccess = await saveManager.saveGameToSupabase();
      if (saveSuccess) {
      } else {
      }

      // InventorySyncService will be initialized automatically in loadPlayerData
      // No need for separate inventory load call to prevent duplication

      // Enable auto-save so player progress is saved
      SystemManager.instance.saveManager.startAutoSave();
    });

    // Listen for wallet disconnection events
    EventBus.on("wallet-disconnected", async () => {

      // Stop auto-save
      SystemManager.instance.saveManager.stopAutoSave();

      // Reset to initial state - this will prompt wallet connection on next action
      this.hasLoadedPlayerData = false;

    });

    // Check if wallet is already connected when scene starts
    EventBus.emit("check-wallet-connection", {});

    // 🔧 FIX: Also check for already connected wallet from React context
    // This handles cases where wallet was connected before Game scene was ready
    setTimeout(() => {
      // Check if there's already a connected wallet that we missed
      if (typeof window !== "undefined" && (window as any).walletAddress) {
        const existingAddress = (window as any).walletAddress;

        // Manually trigger the wallet address updated event
        EventBus.emit("wallet-address-updated", { address: existingAddress });
      }
    }, 500); // Give a bit more time for everything to be ready

    // Handle wallet connection response with timeout fallback
    EventBus.on("wallet-connection-response", async (data: { connected: boolean }) => {
      if (this.walletCheckTimeout) {
        clearTimeout(this.walletCheckTimeout);
        this.walletCheckTimeout = undefined;
      }

      if (!data.connected && !this.hasLoadedPlayerData) {
        this.hasLoadedPlayerData = true;
        await this.loadPlayerData();

        // 🎯 DATABASE-FIRST: Items will be hidden when wallet connects and loads from database
      }
      // If wallet is connected, the wallet-address-updated event will handle loading
    });

    // Fallback: if no wallet response within 5 seconds, assume offline mode
    // Increased timeout to handle wagmi's automatic reconnection on page refresh
    this.walletCheckTimeout = setTimeout(async () => {
      if (!this.hasLoadedPlayerData) {
        this.hasLoadedPlayerData = true;
        await this.loadPlayerData();

        // 🎯 DATABASE-FIRST: Items will be hidden when wallet connects and loads from database
      }
    }, 5000);

    this.events.once("destroy", async () => {
      this.aiPopupUI.destroy();
      this.aiHelper.destroy();

      // Call the SystemManager's destroy method to clean up all managers
      await SystemManager.instance.saveManager.saveGameToSupabase();
      SystemManager.instance.destroy();

      // Clean up event listeners from the HUD scene\
      EventBus.clearEventHistory();
      EventBus.destroy();

      // Destroy any remaining game objects
      this.children.removeAll(true);
    });

    EventBus.emit("current-scene-ready", { scene: this });
  }

  /**
   * Load player data from Supabase or initialize new player
   */
  private async loadPlayerData(walletAddress?: string): Promise<void> {
    try {
      if (walletAddress) {
        // First set the wallet address, then load from Supabase ONLY
        SystemManager.instance.saveManager.setWalletAddress(walletAddress);
        const success = await SystemManager.instance.saveManager.loadGameFromSupabase();

        if (success) {

          // Immediate inventory refresh after successful Supabase load
          EventBus.emit("inventory-updated", {
            inventoryId: "player",
            action: "supabase-load",
            items: SystemManager.instance.inventoryManager.getInventory("player")?.slots.map(slot => slot.item) || [],
          });
          return;
        } else {
          SystemManager.instance.saveManager.initializeNewPlayerLocally();

          // Immediate inventory refresh after initialization
          EventBus.emit("inventory-updated", {
            inventoryId: "player",
            action: "new-player-init",
            items: SystemManager.instance.inventoryManager.getInventory("player")?.slots.map(slot => slot.item) || [],
          });
          return;
        }
      }

      // Only use localStorage when no wallet is connected (offline mode)
      if (!walletAddress) {
        const localLoaded = await SystemManager.instance.saveManager.loadGame("localstorage-fallback");
        if (localLoaded) {
        } else {
          SystemManager.instance.saveManager.initializeNewPlayerLocally();
        }

        // Immediate inventory refresh after local load
        EventBus.emit("inventory-updated", {
          inventoryId: "player",
          action: "local-fallback-load",
          items: SystemManager.instance.inventoryManager.getInventory("player")?.slots.map(slot => slot.item) || [],
        });
      }
    } catch (error) {
      SystemManager.instance.saveManager.initializeNewPlayerLocally();

      // Immediate inventory refresh after error recovery
      EventBus.emit("inventory-updated", {
        inventoryId: "player",
        action: "error-recovery",
        items: SystemManager.instance.inventoryManager.getInventory("player")?.slots.map(slot => slot.item) || [],
      });
    }
  }

  update(time: number, delta: number): void {
    // Prioritize player movement updates for responsive gameplay
    if (this.player && this.player.active) {
      this.player.update();
    }

    // Update systems with delta time for smooth performance
    SystemManager.instance.update(time, delta);
  }

  changeScene() {
    this.scene.start("GameOver");
  }

  /**
   * 🚀 IMMEDIATE ANTI-CHEAT: Hide collected items instantly using localStorage
   * This prevents the brief window where items are visible before wallet connects
   */
  private hideCollectedItemsImmediately(): void {
    // Check if we have any wallet-specific collected items in localStorage
    const walletKeys = Object.keys(localStorage).filter(key => key.startsWith("collected_items_"));

    if (walletKeys.length === 0) {
      return;
    }

    // Try to determine which wallet we're dealing with
    let mostRecentWallet = "";
    let mostRecentData: string[] = [];

    // Check each wallet's data and use the most recent/largest collection
    for (const key of walletKeys) {
      try {
        const data = localStorage.getItem(key);
        if (data) {
          const collectedArray = JSON.parse(data) as string[];
          if (collectedArray.length > mostRecentData.length) {
            mostRecentWallet = key.replace("collected_items_", "");
            mostRecentData = collectedArray;
          }
        }
      } catch (error) {
      }
    }

    if (mostRecentData.length > 0) {

      // Hide these items immediately
      let hiddenCount = 0;

      this.map.layers.forEach(layer => {
        if (layer.tilemapLayer) {
          layer.tilemapLayer.forEachTile((tile: Phaser.Tilemaps.Tile) => {
            if (tile && tile.index !== -1) {
              const key = `${tile.x}:${tile.y}:${layer.name}`;

              if (mostRecentData.includes(key)) {
                // Remove the tile from the map immediately
                this.map.removeTileAt(tile.x, tile.y, true, true, layer.name);
                hiddenCount++;

              }
            }
          });
        }
      });

      if (hiddenCount > 0) {
      }
    }
  }

  private initializeDefaultCursor(): void {
    this.input.setDefaultCursor("url(mouse/middle_pointer.png), auto");
  }
}
