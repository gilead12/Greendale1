import { AntiCheatService } from "../../lib/anti-cheat-service";
import SystemManager from "../SystemManager";
import Game from "../scenes/Game";
import { Position } from "grid-engine";

export interface CollectedItemRecord {
  layerName: string;
  positionX: number;
  positionY: number;
  tileId: number;
  itemId: string;
  collectedAt: string;
}

/**
 * CollectedItemsManager handles anti-cheat for item collection
 * Ensures items don't reappear after being collected by a player
 */
export default class CollectedItemsManager {
  private game!: Game;
  private antiCheatService = AntiCheatService.getInstance();
  private collectedItems: Set<string> = new Set(); // Store "x:y:layer" keys
  private walletAddress?: string;

  constructor() {
  }

  /**
   * Setup the manager with game scene reference
   */
  public setup(game: Game): void {
    this.game = game;
  }

  /**
   * Set the wallet address and load collected items
   */
  public async setWalletAddress(walletAddress: string): Promise<void> {
    this.walletAddress = walletAddress;

    // Load collected items from database
    await this.loadCollectedItems();

    // Hide already collected items from the map
    this.hideCollectedItems();
  }

  /**
   * Load collected items - simplified without database calls
   */
  private async loadCollectedItems(): Promise<void> {
    if (!this.walletAddress) {
      return;
    }

    // Simple localStorage loading without database validation
    this.loadCollectedItemsFromLocalStorage();
  }

  /**
   * 🔧 TEMPORARY: Load collected items from localStorage as fallback
   * This ensures items don't reappear until database functions are deployed
   */
  private loadCollectedItemsFromLocalStorage(): void {
    if (!this.walletAddress) return;

    try {
      const storageKey = `collected_items_${this.walletAddress}`;
      const storedData = localStorage.getItem(storageKey);

      if (storedData) {
        const collectedArray = JSON.parse(storedData) as string[];
        this.collectedItems = new Set(collectedArray);

      } else {
      }
    } catch (error) {
    }
  }

  /**
   * Hide already collected items from the map
   */
  private hideCollectedItems(): void {
    if (!this.game?.map) {
      return;
    }

    let hiddenCount = 0;

    // Go through all map layers and hide collected items
    this.game.map.layers.forEach(layer => {
      if (layer.tilemapLayer) {
        layer.tilemapLayer.forEachTile((tile: Phaser.Tilemaps.Tile) => {
          if (tile && tile.index !== -1) {
            const key = `${tile.x}:${tile.y}:${layer.name}`;

            if (this.collectedItems.has(key)) {
              // Remove the tile from the map
              this.game.map.removeTileAt(tile.x, tile.y, true, true, layer.name);
              hiddenCount++;

            }
          }
        });
      }
    });


  }

  /**
   * 🚀 IMMEDIATE OFFLINE HIDING: Hide items instantly for offline play using localStorage
   * This prevents cheating by refreshing browser before wallet connects
   */
  public hideCollectedItemsOffline(): void {
    if (!this.game?.map) {
      return;
    }

    // Get all possible wallet collected items from localStorage
    const walletKeys = Object.keys(localStorage).filter(key => key.startsWith("collected_items_"));

    if (walletKeys.length === 0) {
      return;
    }

    const allCollectedItems = new Set<string>();

    // Combine all collected items from all wallets to prevent cross-wallet cheating
    for (const key of walletKeys) {
      try {
        const data = localStorage.getItem(key);
        if (data) {
          const collectedArray = JSON.parse(data) as string[];
          collectedArray.forEach(item => allCollectedItems.add(item));
        }
      } catch (error) {
        // console.error("❌ CollectedItemsManager: Error loading collected items from localStorage:", error);
      }
    }

    if (allCollectedItems.size === 0) {
      return;
    }

    let hiddenCount = 0;

    // Hide all items found in any wallet's collection history
    this.game.map.layers.forEach(layer => {
      if (layer.tilemapLayer) {
        layer.tilemapLayer.forEachTile((tile: Phaser.Tilemaps.Tile) => {
          if (tile && tile.index !== -1) {
            const key = `${tile.x}:${tile.y}:${layer.name}`;

            if (allCollectedItems.has(key)) {
              // Remove the tile from the map
              this.game.map.removeTileAt(tile.x, tile.y, true, true, layer.name);
              hiddenCount++;

            }
          }
        });
      }
    });


  }

  /**
   * 🔧 FORCE REFRESH: Hide collected items immediately (public method for external calls)
   */
  public forceHideCollectedItems(): void {
    this.hideCollectedItems();
  }

  /**
   * Check if an item at a position has already been collected
   */
  public isItemCollected(x: number, y: number, layer: string): boolean {
    const key = `${x}:${y}:${layer}`;
    return this.collectedItems.has(key);
  }

  /**
   * Mark an item as collected (call this after successful collection)
   * 🔧 TEMPORARY: Also saves to localStorage until DB functions are deployed
   */
  public markItemAsCollected(x: number, y: number, layer: string, tileId: number, itemId: string): void {
    const key = `${x}:${y}:${layer}`;
    this.collectedItems.add(key);



    // 🚀 INSTANT HIDE: Immediately remove the item from the map to prevent any visibility
    this.hideSpecificItem(x, y, layer);

    // 🔧 TEMPORARY: Save to localStorage as backup until DB functions are deployed
    this.saveCollectedItemsToLocalStorage();

  }

  /**
   * 🚀 INSTANT HIDE: Immediately hide a specific collected item from the map
   * This ensures no visual delay between collection and hiding
   */
  public hideSpecificItem(x: number, y: number, layer: string): void {
    if (!this.game?.map) {
      return;
    }

    // Remove the specific tile immediately
    const removed = this.game.map.removeTileAt(x, y, true, true, layer);

    // Removed the "already gone" message to reduce console spam
  }

  /**
   * 🚀 ENHANCED VALIDATION: Check if item should be visible and hide it if not
   * This is called before any interaction attempts to ensure collected items aren't visible
   */
  public validateAndHideItem(x: number, y: number, layer: string): boolean {
    const key = `${x}:${y}:${layer}`;

    // Check our local collected items
    if (this.collectedItems.has(key)) {
      // Only try to hide if there's actually a tile there to avoid spam
      const tile = this.game?.map?.getTileAt(x, y, undefined, layer);
      if (tile && tile.index !== -1) {
        this.hideSpecificItem(x, y, layer);
      }
      return false; // Item should not be visible
    }

    // Also check localStorage for cross-wallet validation
    const walletKeys = Object.keys(localStorage).filter(key => key.startsWith("collected_items_"));
    for (const storageKey of walletKeys) {
      try {
        const data = localStorage.getItem(storageKey);
        if (data) {
          const collectedArray = JSON.parse(data) as string[];
          if (collectedArray.includes(key)) {
            // Only try to hide if there's actually a tile there to avoid spam
            const tile = this.game?.map?.getTileAt(x, y, undefined, layer);
            if (tile && tile.index !== -1) {
              this.hideSpecificItem(x, y, layer);
            }
            return false; // Item should not be visible
          }
        }
      } catch (error) {
        // Ignore localStorage parsing errors
      }
    }

    return true; // Item can be visible
  }

  /**
   * 🔧 TEMPORARY: Save collected items to localStorage as backup
   */
  private saveCollectedItemsToLocalStorage(): void {
    if (!this.walletAddress) return;

    try {
      const storageKey = `collected_items_${this.walletAddress}`;
      const collectedArray = Array.from(this.collectedItems);
      localStorage.setItem(storageKey, JSON.stringify(collectedArray));

    } catch (error) {
    }
  }

  /**
   * Get the number of collected items
   */
  public getCollectedItemsCount(): number {
    return this.collectedItems.size;
  }

  /**
   * Clear collected items (for testing or reset)
   */
  public clearCollectedItems(): void {
    this.collectedItems.clear();
  }

  /**
   * Refresh the collected items from database and update map
   */
  public async refreshCollectedItems(): Promise<void> {
    if (this.walletAddress) {
      await this.loadCollectedItems();
      this.hideCollectedItems();
    }
  }

  /**
   * Clean up resources
   */
  public destroy(): void {
    this.collectedItems.clear();
    this.walletAddress = undefined;
  }
}
