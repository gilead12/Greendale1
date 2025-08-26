import { useEffect, useState } from "react";
import { InventoryItem, inventorySyncService } from "../lib/inventory-sync-service";
import { useWallet } from "@solana/wallet-adapter-react";

export interface InventorySyncStatus {
  enabled: boolean;
  wallet: string | null;
  processing: boolean;
}

export function useInventorySync() {
  const { publicKey } = useWallet();
  const address = publicKey?.toString();
  const [syncStatus, setSyncStatus] = useState<InventorySyncStatus>({
    enabled: false,
    wallet: null,
    processing: false,
  });
  const [inventoryData, setInventoryData] = useState<InventoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize service when wallet connects
  useEffect(() => {
    if (address) {
      inventorySyncService.initialize(address);
      setSyncStatus(inventorySyncService.getStatus());
    } else {
      inventorySyncService.disable();
      setSyncStatus(inventorySyncService.getStatus());
    }
  }, [address]);

  // Fetch inventory data from database
  const fetchInventory = async () => {
    if (!address) {
      setError("No wallet connected");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const data = await inventorySyncService.fetchInventoryFromDatabase();
      setInventoryData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch inventory");
    } finally {
      setIsLoading(false);
    }
  };

  // Refresh sync status
  const refreshStatus = () => {
    setSyncStatus(inventorySyncService.getStatus());
  };

  // Listen for staking events to refresh inventory
  useEffect(() => {
    if (!address) return;

    const handleStakingChange = () => {
      // Refresh inventory when staking status changes
      setTimeout(() => {
        fetchInventory();
      }, 500); // Small delay to ensure database is updated
    };

    try {
      const { EventBus } = require("~~/game/EventBus");
      EventBus.on("inventory-staking-changed", handleStakingChange);

      return () => {
        EventBus.off("inventory-staking-changed", handleStakingChange);
      };
    } catch (error) {
      // EventBus might not be available
    }
  }, [address, fetchInventory]);

  // Auto-fetch inventory when service is enabled
  useEffect(() => {
    if (syncStatus.enabled && address) {
      // Fetch inventory data from database for display
      fetchInventory();

      // Also ensure the game inventory is loaded from database
      const loadGameInventory = async () => {
        try {
          const success = await inventorySyncService.loadInventoryFromDatabaseIntoGame();
          if (success) {
            // Refresh the display data after loading into game
            setTimeout(() => fetchInventory(), 200);
          }
        } catch (error) {
        }
      };

      // Small delay to ensure game systems are ready
      setTimeout(loadGameInventory, 150);
    }
  }, [syncStatus.enabled, address]);

  return {
    // Status
    syncStatus,
    isLoading,
    error,

    // Data
    inventoryData,

    // Actions
    fetchInventory,
    refreshStatus,

    // Utilities
    isConnected: !!address,
    hasInventory: inventoryData.length > 0,
  };
}
