import Resources from "../game/resources/resource.json";
import { supabase } from "./supabase";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface InventoryItem {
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

export interface RawInventoryItem {
  slot_index: number;
  item_id: string;
  quantity: number;
}

interface FastInventoryStore {
  // State
  items: InventoryItem[];
  isLoading: boolean;
  error: string | null;
  lastFetch: number;
  walletAddress: string | null;

  // Cache
  cache: Map<string, { items: InventoryItem[]; timestamp: number }>;

  // Actions
  setItems: (items: InventoryItem[]) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setWalletAddress: (address: string | null) => void;

  // Fast loading methods
  loadInventoryFast: (address: string) => Promise<void>;
  refreshInventory: (address: string) => Promise<void>;

  // Cache management
  getCachedInventory: (address: string) => InventoryItem[] | null;
  setCachedInventory: (address: string, items: InventoryItem[]) => void;
  clearCache: () => void;

  // Utility methods
  getItemById: (id: string) => InventoryItem | null;
  getItemsByCategory: (category: string) => InventoryItem[];
  getTotalQuantity: (itemId: string) => number;
}

// Cache duration: 30 seconds for fast loading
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

// Transform raw database items to UI items (optimized)
const transformInventoryItems = (rawItems: RawInventoryItem[]): InventoryItem[] => {
  const items: InventoryItem[] = [];

  for (const item of rawItems) {
    const resource = RESOURCE_MAP.get(item.item_id);
    if (resource) {
      items.push({
        id: item.item_id,
        slotIndex: item.slot_index,
        name: resource.name,
        imageUrl: resource.imageUrl,
        quantity: item.quantity,
        description: resource.description,
        rarity: resource.rarity,
        source: "earned",
      });
    }
  }

  return items;
};

// Fast database fetch with optimized query
const fetchInventoryFromDB = async (address: string): Promise<RawInventoryItem[]> => {
  const { data, error } = await supabase
    .from("player_inventory")
    .select("slot_index, item_id, quantity")
    .eq("wallet_address", address.toLowerCase())
    .order("slot_index", { ascending: true });

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return data || [];
};

// Add purchased items from localStorage (optimized) - prevents duplication with database items
const addPurchasedItems = (items: InventoryItem[], address: string): InventoryItem[] => {
  try {
    const localPurchases = localStorage.getItem(`purchases_${address}`);
    if (!localPurchases) return items;

    const purchases = JSON.parse(localPurchases);
    const itemMap = new Map<string, InventoryItem>();

    // Create map for O(1) lookups
    items.forEach(item => itemMap.set(item.id, item));

    for (const purchase of purchases) {
      const existingItem = itemMap.get(purchase.itemId);

      // 🔧 FIX: If item already exists from database, mark it as purchased and skip adding duplicate
      if (existingItem) {
        // Item already exists from database - just update its source and purchase info
        if (existingItem.source === "earned") {
          existingItem.source = "purchased";
          existingItem.purchaseInfo = {
            purchaseTime: purchase.purchaseTime,
            listingId: purchase.listingId,
          };
        }
        // Skip adding quantity to prevent duplication
        continue;
      }

      // Item doesn't exist in database, add from localStorage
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

      const newItem: InventoryItem = {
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
      };
      items.push(newItem);
      itemMap.set(purchase.itemId, newItem);
    }
  } catch (error) {
    // console.error('Error adding purchased items:', error);
  }

  return items;
};

export const useFastInventoryStore = create<FastInventoryStore>()(
  persist(
    (set, get) => ({
      // Initial state
      items: [],
      isLoading: false,
      error: null,
      lastFetch: 0,
      walletAddress: null,
      cache: new Map(),

      // Basic setters
      setItems: items => set({ items }),
      setLoading: isLoading => set({ isLoading }),
      setError: error => set({ error }),
      setWalletAddress: walletAddress => set({ walletAddress }),

      // Fast inventory loading with aggressive caching
      loadInventoryFast: async (address: string) => {
        const state = get();
        const startTime = Date.now();

        // Check cache first for instant loading
        const cached = state.getCachedInventory(address);
        if (cached) {
          set({
            items: cached,
            isLoading: false,
            error: null,
            walletAddress: address,
          });
          return;
        }

        // Set loading state
        set({ isLoading: true, error: null, walletAddress: address });

        try {
          // Fetch from database
          const rawItems = await fetchInventoryFromDB(address);

          // Transform to UI items
          let items = transformInventoryItems(rawItems);

          // Add purchased items
          items = addPurchasedItems(items, address);

          // Update state and cache
          const timestamp = Date.now();
          set({
            items,
            isLoading: false,
            error: null,
            lastFetch: timestamp,
          });

          // Cache for next time
          state.setCachedInventory(address, items);

        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : "Failed to load inventory";
          set({
            items: [],
            isLoading: false,
            error: errorMessage,
          });
        }
      },

      // Force refresh (bypasses cache)
      refreshInventory: async (address: string) => {
        const state = get();

        // Clear cache for this address
        const newCache = new Map(state.cache);
        newCache.delete(address);
        set({ cache: newCache });

        // Load fresh data
        await state.loadInventoryFast(address);
      },

      // Cache management
      getCachedInventory: (address: string) => {
        const state = get();
        const cached = state.cache.get(address);

        if (!cached) return null;

        // Check if cache is still valid
        const now = Date.now();
        if (now - cached.timestamp > CACHE_DURATION) {
          // Cache expired, remove it
          const newCache = new Map(state.cache);
          newCache.delete(address);
          set({ cache: newCache });
          return null;
        }

        return cached.items;
      },

      setCachedInventory: (address: string, items: InventoryItem[]) => {
        const state = get();
        const newCache = new Map(state.cache);
        newCache.set(address, {
          items: [...items], // Clone to prevent mutations
          timestamp: Date.now(),
        });
        set({ cache: newCache });
      },

      clearCache: () => {
        set({ cache: new Map() });
      },

      // Utility methods for fast access
      getItemById: (id: string) => {
        const state = get();
        return state.items.find(item => item.id === id) || null;
      },

      getItemsByCategory: (category: string) => {
        const state = get();
        return state.items.filter(item => {
          const itemName = item.name.toLowerCase();
          switch (category) {
            case "weapons":
              return itemName.includes("sword") || itemName.includes("axe") || itemName.includes("bow");
            case "tools":
              return itemName.includes("pickaxe") || itemName.includes("shovel") || itemName.includes("hammer");
            case "materials":
              return itemName.includes("wood") || itemName.includes("stone") || itemName.includes("ore");
            default:
              return true;
          }
        });
      },

      getTotalQuantity: (itemId: string) => {
        const state = get();
        return state.items.filter(item => item.id === itemId).reduce((total, item) => total + item.quantity, 0);
      },
    }),
    {
      name: "fast-inventory-store",
      storage: createJSONStorage(() => localStorage),
      // Only persist essential data, not cache
      partialize: state => ({
        lastFetch: state.lastFetch,
        walletAddress: state.walletAddress,
      }),
    },
  ),
);

// Export convenience hooks
export const useFastInventoryItems = () => useFastInventoryStore(state => state.items);
export const useFastInventoryLoading = () => useFastInventoryStore(state => state.isLoading);
export const useFastInventoryError = () => useFastInventoryStore(state => state.error);

// Export fast loading function for direct use
export const loadInventoryFast = (address: string) => {
  return useFastInventoryStore.getState().loadInventoryFast(address);
};

export const refreshInventory = (address: string) => {
  return useFastInventoryStore.getState().refreshInventory(address);
};

// Export store for advanced usage
export const fastInventoryStore = useFastInventoryStore;
