import { InventorySyncService } from "./inventory-sync-service";
import { supabase } from "./supabase";

interface InventoryDebugInfo {
  walletAddress: string | null;
  timestamp: string;
  gameMemoryItems: any[];
  databaseItems: any[];
  syncServiceStatus: any;
  suppabaseManagerStatus: any;
  mismatchCount: number;
  recommendations: string[];
}

export class InventoryDebugHelper {
  static async diagnoseInventoryState(walletAddress?: string): Promise<InventoryDebugInfo> {

    const result: InventoryDebugInfo = {
      walletAddress: walletAddress || null,
      timestamp: new Date().toISOString(),
      gameMemoryItems: [],
      databaseItems: [],
      syncServiceStatus: {},
      suppabaseManagerStatus: {},
      mismatchCount: 0,
      recommendations: [],
    };

    try {
      // Get InventorySyncService status
      const syncService = InventorySyncService.getInstance();
      result.syncServiceStatus = syncService.getStatus();

      // Get wallet address from sync service if not provided
      if (!walletAddress && result.syncServiceStatus.wallet) {
        walletAddress = result.syncServiceStatus.wallet;
        result.walletAddress = walletAddress || null;
      }

      if (!walletAddress) {
        result.recommendations.push("❌ No wallet address available - connect wallet first");
        return result;
      }

      // 1. Check game memory inventory
      try {
        const SystemManager = (await import("../game/SystemManager")).default;
        const systemManager = SystemManager.instance;

        if (systemManager?.inventoryManager) {
          const inventory = systemManager.inventoryManager.getInventory("player");
          if (inventory) {
            result.gameMemoryItems = inventory.slots
              .filter(slot => slot.item !== null)
              .map((slot, index) => ({
                slotIndex: index,
                itemId: slot.item?.id || "unknown",
                name: slot.item?.name || "unknown",
                quantity: slot.item?.quantity || 0,
              }));
          }
        } else {
          result.recommendations.push("⚠️ Game SystemManager not ready");
        }
      } catch (error) {
        result.recommendations.push(`❌ Failed to read game memory: ${error}`);
      }

      // 2. Check database inventory
      try {
        const { data: dbInventory, error } = await supabase
          .from("player_inventory")
          .select("*")
          .eq("wallet_address", walletAddress.toLowerCase())
          .order("slot_index");

        if (error) throw error;

        result.databaseItems = (dbInventory || []).map(item => ({
          slotIndex: item.slot_index,
          itemId: item.item_id,
          quantity: item.quantity,
          updated_at: item.updated_at,
        }));
      } catch (error) {
        result.recommendations.push(`❌ Failed to read database: ${error}`);
      }

      // 3. Compare and find mismatches
      const gameItemsMap = new Map();
      result.gameMemoryItems.forEach(item => {
        gameItemsMap.set(item.slotIndex, item);
      });

      const dbItemsMap = new Map();
      result.databaseItems.forEach(item => {
        dbItemsMap.set(item.slotIndex, item);
      });

      // Find mismatches
      const allSlots = new Set([...gameItemsMap.keys(), ...dbItemsMap.keys()]);

      allSlots.forEach(slot => {
        const gameItem = gameItemsMap.get(slot);
        const dbItem = dbItemsMap.get(slot);

        if (!gameItem && dbItem) {
          result.mismatchCount++;
          result.recommendations.push(
            `🔄 Slot ${slot}: Database has ${dbItem.itemId}(${dbItem.quantity}) but game memory is empty`,
          );
        } else if (gameItem && !dbItem) {
          result.mismatchCount++;
          result.recommendations.push(
            `🔄 Slot ${slot}: Game has ${gameItem.itemId}(${gameItem.quantity}) but database is empty`,
          );
        } else if (gameItem && dbItem) {
          if (gameItem.itemId !== dbItem.itemId || gameItem.quantity !== dbItem.quantity) {
            result.mismatchCount++;
            result.recommendations.push(
              `🔄 Slot ${slot}: Mismatch - Game: ${gameItem.itemId}(${gameItem.quantity}), DB: ${dbItem.itemId}(${dbItem.quantity})`,
            );
          }
        }
      });

      // 4. Generate recommendations
      if (result.mismatchCount === 0) {
        result.recommendations.push("✅ Game memory and database are in sync");
      } else {
        result.recommendations.push(`⚠️ Found ${result.mismatchCount} mismatches between game memory and database`);
        result.recommendations.push("🔧 Try running: await InventoryDebugHelper.forceSyncGameToDatabase()");
      }

      if (!result.syncServiceStatus.enabled) {
        result.recommendations.push("⚠️ InventorySyncService is disabled - enable it to keep inventory in sync");
      }
    } catch (error) {
      result.recommendations.push(`❌ Diagnosis failed: ${error}`);
    }

    return result;
  }

  static async forceSyncGameToDatabase(walletAddress?: string): Promise<boolean> {

    try {
      const syncService = InventorySyncService.getInstance();
      const status = syncService.getStatus();

      if (!walletAddress && status.wallet) {
        walletAddress = status.wallet;
      }

      if (!walletAddress) {
        return false;
      }

      if (!status.enabled) {
        return false;
      }

      // Get game inventory
      const SystemManager = (await import("../game/SystemManager")).default;
      const systemManager = SystemManager.instance;

      if (!systemManager?.inventoryManager) {
        return false;
      }

      const inventory = systemManager.inventoryManager.getInventory("player");
      if (!inventory) {
        return false;
      }

      // Clear database inventory
      const { error: deleteError } = await supabase
        .from("player_inventory")
        .delete()
        .eq("wallet_address", walletAddress.toLowerCase());

      if (deleteError) throw deleteError;

      // Insert current game state
      const inventoryData: any[] = [];
      inventory.slots.forEach((slot, index) => {
        if (slot.item !== null) {
          inventoryData.push({
            wallet_address: walletAddress!.toLowerCase(),
            slot_index: index,
            item_id: slot.item.id,
            quantity: slot.item.quantity,
            updated_at: new Date().toISOString(),
          });
        }
      });

      if (inventoryData.length > 0) {
        const { error: insertError } = await supabase.from("player_inventory").insert(inventoryData);

        if (insertError) throw insertError;
      }

      return true;
    } catch (error) {
      return false;
    }
  }

  static async printDebugReport(walletAddress?: string): Promise<void> {
    const report = await this.diagnoseInventoryState(walletAddress);

    if (report.gameMemoryItems.length === 0) {
    } else {
      report.gameMemoryItems.forEach(item => {
      });
    }

    if (report.databaseItems.length === 0) {
    } else {
      report.databaseItems.forEach(item => {
      });
    }

    report.recommendations.forEach(rec => {
    });
  }
}

// Make it globally available for debugging
(window as any).InventoryDebugHelper = InventoryDebugHelper;

export default InventoryDebugHelper;
