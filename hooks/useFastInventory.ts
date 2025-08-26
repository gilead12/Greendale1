import { useEffect } from "react";
import Resources from "../game/resources/resource.json";
import { supabase } from "../lib/supabase";
import { useWallet } from "@solana/wallet-adapter-react";
import { create } from "zustand";

export interface FastInventoryItem {
  id: string;
  slotIndex: number;
  name: string;
  imageUrl: string;
  quantity: number;
  description?: string;
  rarity?: string;
  source?: "earned" | "purchased";
  purchaseInfo?: {
    purchaseTime: number;
    listingId: number;
  };
}

interface RawInventoryItem {
  slot_index: number;
  item_id: string;
  quantity: number;
}

interface FastInventoryState {
  items: FastInventoryItem[];
  isLoading: boolean;
  error: string | null;
  cache: Map<string, { items: FastInventoryItem[]; timestamp: number }>;

  // Actions
  loadInventory: (address: string) => Promise<void>;
  refreshInventory: (address: string, force?: boolean) => Promise<void>;
  clearCache: () => void;
  getItemsByCategory: (category: string) => FastInventoryItem[];
}

// Cache duration: 30 seconds
const CACHE_DURATION = 30 * 1000;

// Pre-computed resource map for ultra-fast lookups
const RESOURCE_MAP = new Map<string, any>();
Object.entries(Resources.items as Record<string, any>).forEach(([id, resource]) => {
  if (resource && resource.name && resource.icon?.path) {
    RESOURCE_MAP.set(id, {
      name: resource.name,
      imageUrl: `/assets/icons${resource.icon.path}`,
      description: resource.description || "",
      rarity: resource.rarity || "common",
    });
  }
});

// Optimized transformation function
const transformItems = (rawItems: RawInventoryItem[]): FastInventoryItem[] => {
  return rawItems
    .map(item => {
      const resource = RESOURCE_MAP.get(item.item_id);
      return {
        id: item.item_id,
        slotIndex: item.slot_index,
        name: resource?.name || item.item_id,
        imageUrl: resource?.imageUrl || "",
        quantity: item.quantity,
        description: resource?.description || "",
        rarity: resource?.rarity || "common",
        source: "earned" as const,
      };
    })
    .filter(item => item.imageUrl); // Only include items with valid resources
};

// Fast database fetch
const fetchFromDatabase = async (address: string): Promise<RawInventoryItem[]> => {
  const { data, error } = await supabase
    .from("player_inventory")
    .select("slot_index, item_id, quantity")
    .eq("wallet_address", address.toLowerCase())
    .order("slot_index", { ascending: true });

  if (error) throw error;
  return data || [];
};

// NEW: Fetch items from game memory
// Removed: fetchFromGameMemory function - InventorySyncService handles this automatically

// Removed: syncGameMemoryToDatabase function to prevent duplication
// InventorySyncService now handles all game memory syncing automatically

// Add purchased items from localStorage
const addPurchasedItems = (items: FastInventoryItem[], address: string): FastInventoryItem[] => {
  try {
    const purchases = localStorage.getItem(`purchases_${address}`);
    if (!purchases) return items;

    const purchaseData = JSON.parse(purchases);
    const itemMap = new Map(items.map(item => [item.id, item]));

    purchaseData.forEach((purchase: any) => {
      const resource = RESOURCE_MAP.get(purchase.itemId);

      // Don't skip items that aren't in resource map - create fallback data
      let itemName: string;
      let itemImageUrl: string;
      let itemDescription: string;
      let itemRarity: string;

      if (resource) {
        // Use resource data if available
        itemName = resource.name;
        itemImageUrl = resource.imageUrl;
        itemDescription = resource.description || "";
        itemRarity = resource.rarity || "common";
      } else {
        // Create fallback data for marketplace items not in resource.json
        itemName = purchase.itemId
          .replace(/_/g, " ")
          .split(" ")
          .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
          .join(" ");
        itemImageUrl = "/assets/icons/items/pickup/branches.png"; // Default image
        itemDescription = "A unique marketplace item";
        itemRarity = "common";
      }

      const existing = itemMap.get(purchase.itemId);
      if (existing) {
        existing.quantity += Number(purchase.quantity);
      } else {
        items.push({
          id: purchase.itemId,
          slotIndex: items.length,
          name: itemName,
          imageUrl: itemImageUrl,
          quantity: Number(purchase.quantity),
          description: itemDescription,
          rarity: itemRarity,
          source: "purchased",
          purchaseInfo: {
            purchaseTime: purchase.purchaseTime,
            listingId: purchase.listingId,
          },
        });
      }
    });
  } catch (error) {
  }

  return items;
};

// Zustand store
const useFastInventoryStore = create<FastInventoryState>((set, get) => ({
  items: [],
  isLoading: false,
  error: null,
  cache: new Map(),

  loadInventory: async (address: string) => {
    const state = get();
    const startTime = Date.now();

    // Check cache first
    const cached = state.cache.get(address);
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      set({ items: cached.items, isLoading: false, error: null });
      return;
    }

    set({ isLoading: true, error: null });

    try {
      // Fetch directly from database (InventorySyncService handles game memory syncing)
      const rawItems = await fetchFromDatabase(address);

      // Transform items
      let items = transformItems(rawItems);

      // Add purchased items
      items = addPurchasedItems(items, address);

      // Update cache
      const newCache = new Map(state.cache);
      newCache.set(address, { items, timestamp: Date.now() });

      set({
        items,
        isLoading: false,
        error: null,
        cache: newCache,
      });

    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load inventory";
      set({ items: [], isLoading: false, error: message });
    }
  },

  refreshInventory: async (address: string, force = false) => {
    const state = get();

    // Prevent refresh if already loading (unless forced)
    if (state.isLoading && !force) {
      return;
    }

    // Clear cache for this address (always clear on refresh)
    const newCache = new Map(state.cache);
    newCache.delete(address);
    set({ cache: newCache });

    if (force) {
      // Clear all cache for force refresh
      set({ cache: new Map(), isLoading: false });
    }

    // Load fresh data
    await state.loadInventory(address);
  },

  clearCache: () => {
    set({ cache: new Map() });
  },

  getItemsByCategory: (category: string) => {
    const state = get();
    if (category === "all") return state.items;

    return state.items.filter(item => {
      const name = item.name.toLowerCase();
      switch (category) {
        case "weapons":
          return name.includes("sword") || name.includes("axe") || name.includes("bow");
        case "tools":
          return name.includes("pickaxe") || name.includes("shovel") || name.includes("hammer");
        case "materials":
          return name.includes("wood") || name.includes("stone") || name.includes("ore");
        default:
          return true;
      }
    });
  },
}));

export function useFastInventory() {
  const { publicKey } = useWallet();
  const address = publicKey?.toString();
  const store = useFastInventoryStore();

  // Load inventory when address changes
  useEffect(() => {
    if (address) {
      store.loadInventory(address);
    }
  }, [address]);

  // Listen for game inventory updates and refresh automatically
  useEffect(() => {
    if (!address) return;

    let eventBus: any = null;

    const setupEventListener = async () => {
      try {
        const { EventBus } = await import("../game/EventBus");
        eventBus = EventBus;

        const handleInventoryUpdate = (event: any) => {
          // Only refresh on actual item changes, not on load events to prevent loops
          if (event.action === "database-load" || event.action === "supabase-load" || event.action === "initial-load") {
            return;
          }

          // console.log('📦 Inventory update triggered by event:', event);

          // Small delay to let the game finish processing
          setTimeout(() => {
            store.refreshInventory(address, true); // Force refresh for staking events
          }, 200); // Slightly longer delay for database sync
        };

        // Listen for various inventory events
        eventBus.on("inventory-updated", handleInventoryUpdate);
        eventBus.on("item-added", handleInventoryUpdate);
        eventBus.on("item-harvested", handleInventoryUpdate);
        eventBus.on("inventory-staking-changed", handleInventoryUpdate);


        return () => {
          if (eventBus) {
            eventBus.off("inventory-updated", handleInventoryUpdate);
            eventBus.off("item-added", handleInventoryUpdate);
            eventBus.off("item-harvested", handleInventoryUpdate);
            eventBus.off("inventory-staking-changed", handleInventoryUpdate);
          }
        };
      } catch (error) {
      }
    };

    setupEventListener();

    return () => {
      // Cleanup will be handled by the inner function
    };
  }, [address]);

  return {
    items: store.items,
    isLoading: store.isLoading,
    error: store.error,
    refreshInventory: () => address && store.refreshInventory(address),
    getItemsByCategory: store.getItemsByCategory,
    hasItems: store.items.length > 0,
    isConnected: !!address,
  };
}

// Export for direct usage
export const fastInventoryStore = useFastInventoryStore;
