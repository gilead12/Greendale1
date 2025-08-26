"use client";

import { createClient } from "@supabase/supabase-js";
import { create } from "zustand";
import { persist } from "zustand/middleware";

interface ListedItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  listingId?: string;
  transactionSignature?: string;
  listedAt: number;
  mint?: string;
  walletAddress?: string; // Add wallet address to track owner
  seller?: string; // Add seller field for consistency
}

interface InventoryStore {
  listedItems: ListedItem[];

  // Actions
  addListedItem: (item: ListedItem) => Promise<void>;
  removeListedItem: (itemId: string) => Promise<void>;
  updateListedItem: (itemId: string, updates: Partial<ListedItem>) => void;
  getListedItem: (itemId: string) => ListedItem | undefined;
  isItemListed: (itemId: string) => boolean;
  getListedQuantity: (itemId: string) => number;

  // Database integration
  syncFromDatabase: (walletAddress: string) => Promise<void>;
  loadAllMarketplaceListings: () => Promise<ListedItem[]>;

  // Clear all listed items (for testing)
  clearAllListedItems: () => void;
}

// Initialize Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

export const useInventoryStore = create<InventoryStore>()(
  persist(
    (set, get) => ({
      listedItems: [],

      addListedItem: async (item: ListedItem) => {
        try {
          // Add to local state immediately for responsive UI
          set(state => ({
            listedItems: [...state.listedItems, item],
          }));

          // Save to database for other users to see
          if (item.walletAddress) {
            const { error } = await supabase.from("marketplace_listings").insert({
              wallet_address: item.walletAddress.toLowerCase(),
              item_id: item.id,
              quantity: item.quantity,
              price: item.price.toString(),
              seller: item.walletAddress,
              status: "active",
            });

            if (error) {
              // Don't remove from local state - let it work offline
            } else {
            }
          }
        } catch (error) {
        }
      },

      removeListedItem: async (itemId: string) => {
        const item = get().getListedItem(itemId);

        try {
          // Remove from local state immediately
          set(state => ({
            listedItems: state.listedItems.filter(item => item.id !== itemId),
          }));

          // Remove from database - handle both listing formats
          if (item?.walletAddress) {

            // Try different approaches to cancel the listing
            let updateResult;

            // First try: Update by exact match of wallet + item_id
            const { error: updateError1 } = await supabase
              .from("marketplace_listings")
              .update({ status: "cancelled" })
              .eq("wallet_address", item.walletAddress.toLowerCase())
              .eq("item_id", item.id);

            if (updateError1) {

              // Second try: If item has a database listing ID (format: db-123)
              if (item.listingId && item.listingId.startsWith("db-")) {
                const dbId = item.listingId.replace("db-", "");
                const { error: updateError2 } = await supabase
                  .from("marketplace_listings")
                  .update({ status: "cancelled" })
                  .eq("id", parseInt(dbId))
                  .eq("wallet_address", item.walletAddress.toLowerCase());

                if (updateError2) {

                  // Third try: Delete by exact match
                  const { error: deleteError } = await supabase
                    .from("marketplace_listings")
                    .delete()
                    .eq("wallet_address", item.walletAddress.toLowerCase())
                    .eq("item_id", item.id)
                    .eq("status", "active");

                  if (deleteError) {
                    throw deleteError;
                  } else {
                  }
                } else {
                }
              } else {
                throw updateError1;
              }
            } else {
            }
          }
        } catch (error) {
          // Re-add the item to local state if database operation failed
          if (item) {
            set(state => ({
              listedItems: [...state.listedItems, item],
            }));
          }
          throw error; // Re-throw to let the UI handle the error
        }
      },

      updateListedItem: (itemId: string, updates: Partial<ListedItem>) => {
        set(state => ({
          listedItems: state.listedItems.map(item => (item.id === itemId ? { ...item, ...updates } : item)),
        }));
      },

      getListedItem: (itemId: string) => {
        return get().listedItems.find(item => item.id === itemId);
      },

      isItemListed: (itemId: string) => {
        return get().listedItems.some(item => item.id === itemId);
      },

      getListedQuantity: (itemId: string) => {
        const listedItem = get().getListedItem(itemId);
        return listedItem?.quantity || 0;
      },

      syncFromDatabase: async (walletAddress: string) => {
        try {
          // Load user's own listings from database
          const { data, error } = await supabase
            .from("marketplace_listings")
            .select("*")
            .eq("wallet_address", walletAddress.toLowerCase())
            .eq("status", "active");

          if (error) {
            return;
          }

          // Convert database format to store format
          const dbListings: ListedItem[] = (data || []).map(dbItem => ({
            id: dbItem.item_id,
            name: dbItem.item_id, // This will be enhanced with real name later
            quantity: dbItem.quantity,
            price: parseFloat(dbItem.price),
            listingId: `db-${dbItem.id}`,
            listedAt: new Date(dbItem.created_at).getTime(),
            walletAddress: dbItem.wallet_address,
          }));

          // Update store with database listings (replace local ones)
          set({ listedItems: dbListings });
        } catch (error) {
        }
      },

      loadAllMarketplaceListings: async () => {
        try {
          // Load ALL active listings from database (for marketplace display)

          const { data, error } = await supabase
            .from("marketplace_listings")
            .select("*")
            .eq("status", "active")
            .order("created_at", { ascending: false });

          if (error) {
            return [];
          }

          if (data && data.length > 0) {
          }

          // 🔧 NEW: Clean up corrupted listings with invalid seller addresses
          const cleanedData = [];
          const corruptedListings = [];

          for (const dbItem of data || []) {
            const sellerAddress = dbItem.wallet_address || dbItem.seller || "";

            // Check if seller address contains error text
            const invalidPatterns = [
              "prompt wallet",
              "confirm transactions",
              "error",
              "failed",
              "invalid",
              "undefined",
              "null",
              "does",
              "doesn't",
              "can't",
              "cannot",
            ];

            const containsErrorText = invalidPatterns.some(pattern =>
              sellerAddress.toLowerCase().includes(pattern.toLowerCase()),
            );

            if (containsErrorText || sellerAddress.length < 32 || sellerAddress.length > 44) {
              // console.error("Invalid seller address detected:", {
              //   listingId: dbItem.id,
              //   itemId: dbItem.item_id,
              //   sellerAddress: sellerAddress.slice(0, 50) + "...",
              //   issue: containsErrorText ? "contains error text" : "invalid length",
              // });
              corruptedListings.push(dbItem.id);
            } else {
              cleanedData.push(dbItem);
            }
          }

          // Remove corrupted listings from database
          if (corruptedListings.length > 0) {

            try {
              const { error: deleteError } = await supabase
                .from("marketplace_listings")
                .delete()
                .in("id", corruptedListings);

              if (deleteError) {
              } else {
              }
            } catch (cleanupError) {
            }
          }

          // Convert database format to store format (only clean listings)
          const allListings: ListedItem[] = cleanedData.map(dbItem => ({
            id: dbItem.item_id,
            name: dbItem.item_id, // This will be enhanced with real name later
            quantity: dbItem.quantity,
            price: parseFloat(dbItem.price),
            listingId: `db-${dbItem.id}`,
            listedAt: new Date(dbItem.created_at).getTime(),
            walletAddress: dbItem.wallet_address,
            seller: dbItem.seller || dbItem.wallet_address, // Ensure seller field is populated
          }));


          return allListings;
        } catch (error) {
          return [];
        }
      },

      clearAllListedItems: () => {
        set({ listedItems: [] });
      },
    }),
    {
      name: "greendale-inventory-store",
      version: 2, // Increment version for the new structure
    },
  ),
);

// Helper functions for inventory management
export const InventoryHelpers = {
  // Calculate available quantity for an item (total - listed)
  getAvailableQuantity: (totalQuantity: number, itemId: string): number => {
    const store = useInventoryStore.getState();
    const listedQuantity = store.getListedQuantity(itemId);
    return Math.max(0, totalQuantity - listedQuantity);
  },

  // Check if an item can be listed with the specified quantity
  canListQuantity: (itemId: string, totalQuantity: number, requestedQuantity: number): boolean => {
    const availableQuantity = InventoryHelpers.getAvailableQuantity(totalQuantity, itemId);
    return requestedQuantity <= availableQuantity;
  },

  // Generate a unique listing ID
  generateListingId: (itemId: string): string => {
    return `${itemId}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  },
};
