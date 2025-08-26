"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import toast from "react-hot-toast";
import Resources from "~~/game/resources/resource.json";
import { useInventoryStore } from "~~/lib/inventory-store";
import { useMarketplaceIntegration } from "~~/lib/marketplace-integration";
import { playButtonSound, playCloseSound, playConfirmationSound } from "~~/lib/sound-utils";
import { supabase } from "~~/lib/supabase";
import { Connection, clusterApiUrl, PublicKey } from "@solana/web3.js";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { MarketplaceIntegration } from "~~/lib/marketplace-integration";
import { useFastInventoryStore } from "~~/lib/fast-inventory-store";
import { sellerInventoryManager } from "~~/lib/seller-inventory-manager";
import { getTreasuryWallet, calculateResourceItemPrice } from "~~/lib/game-store-config";
import SystemManager from "~~/game/SystemManager";
import { EventBus } from "~~/game/EventBus";

const formatPrice = (price: number): string => {
  return price.toFixed(4);
};

interface Item {
  id: string;
  name: string;
  imageUrl: string;
  quantity: number;
  price: number;
  slug: string;
  rarity?: string;
  category: string;
  type?: string;
  description?: string;
  isUserListing?: boolean; // Added for enhanced purchase
  listingData?: {
    // Added for enhanced purchase
    listingId: number;
    walletAddress: string;
    seller: string;
    id: string;
    itemId: string;
  };
}

// Add new interfaces
interface WishlistItem extends Item {
  addedAt: number;
}

interface MarketStats {
  totalVolume: number;
  highestPrice: number;
  lowestPrice: number;
  lastSoldPrice: number;
  numberOfSales: number;
  totalListings: number;
  currentListings: number;
  avgSoldPrice: number;
}

interface Listing {
  listingId: number;
  seller: string;
  gameItemId: string;
  quantity: number;
  price: number; // Price per unit in SOL
  listedAt: number; // Timestamp
  active: boolean;
}

interface RecentSale {
  buyer: string;
  price: number;
  timestamp: number;
  quantity: number;
}

// Add this after the other interfaces
interface SaleEvent {
  buyer: string;
  seller: string;
  gameItemId: string;
  quantity: number;
  price: number;
  timestamp: number;
}

interface PriceHistoryRecord {
  timestamp: number;
  price: number;
  quantity: number;
}

export default function ItemDetailPage() {
  const params = useParams();
  const router = useRouter();
  const wallet = useWallet();
  const { publicKey, connected, signTransaction } = wallet;
  const address = publicKey?.toString(); // Extract address correctly
  const [item, setItem] = useState<Item | null>(null);
  const [isInWishlist, setIsInWishlist] = useState(false);
  const [marketStats, setMarketStats] = useState<MarketStats | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [recentSales, setRecentSales] = useState<SaleEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("details");
  const [showQuantityPopup, setShowQuantityPopup] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [totalPrice, setTotalPrice] = useState<string>("0");
  const [mintError, setMintError] = useState<string | null>(null);
  const [showNegotiation, setShowNegotiation] = useState(false);
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const slug = params.slug as string;
  const { loadAllMarketplaceListings } = useInventoryStore();

  // Enhanced slug parsing to handle different formats
  const parseSlugToItemId = (slug: string): string => {
    // Handle database listing IDs like "db-123"
    if (slug.startsWith("db-")) {
      return slug; // Keep the full database ID for lookup
    }

    // Handle complex listing IDs like "branches-1735722067849-a1b2c3d4e"
    if (slug.includes("-") && slug.match(/^\w+-\d+-\w+$/)) {
      return slug.split("-")[0]; // Extract item ID from listing ID format
    }

    // Handle regular item IDs like "branches"
    return slug;
  };

  const itemId = parseSlugToItemId(slug);

  // Update total price when quantity changes
  useEffect(() => {
    if (!listings.length) return;

    let remainingQty = quantity;
    let total = 0;

    for (const listing of listings) {
      if (remainingQty <= 0) break;

      if (listing.quantity <= remainingQty) {
        // We need at least this much, so we'll buy the entire listing
        total += listing.price * listing.quantity;
        remainingQty -= listing.quantity;
      } else {
        // This listing has more than we need, but we must buy the entire listing
        total += listing.price * listing.quantity;
        remainingQty = 0; // We'll get extra items
        break;
      }
    }

    setTotalPrice(total.toFixed(4));
  }, [quantity, listings]);

  // Handle quantity input change
  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!item) return;
    const value = parseInt(e.target.value);
    if (isNaN(value) || value < 1) {
      setQuantity(1);
    } else if (value > item.quantity) {
      setQuantity(item.quantity);
    } else {
      setQuantity(value);
    }
  };

  const handleMint = async () => {
    if (!item) {
      setMintError("Item not found");
      return;
    }
    if (quantity > item.quantity) {
      setMintError(`Only ${item.quantity} items available`);
      return;
    }

    // Enhanced wallet connection validation
    if (!connected || !publicKey || !signTransaction) {
      setMintError("Please connect your wallet to purchase items");
      return;
    }

    try {
      setMintError(null);

      // Check if this is a user listing with seller information
      const isUserListing = item.isUserListing && item.listingData;

      if (isUserListing) {
        // Use enhanced wallet confirmation for user listings
        await handleEnhancedPurchase();
      } else {
        // Handle resource items (demo purchase)
        await handleResourcePurchase();
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to complete purchase";
      setMintError(errorMessage);
    }
  };

  // Enhanced purchase with real wallet confirmation and SOL transfer
  const handleEnhancedPurchase = async () => {
    if (!item || !wallet || !address) return;

    try {
      // 🔐 TRANSACTION CONFIRMATION DIALOG
      const sellerAddress = item.listingData?.walletAddress || item.listingData?.seller;
      if (!sellerAddress) {
        throw new Error("Seller information not found in listing");
      }

      // 🛡️ PREVENT SELF-PURCHASE: Check if user is trying to buy their own item
      if (address.toLowerCase() === sellerAddress.toLowerCase()) {
        // toast is already imported at the top
        toast.error("❌ You cannot purchase your own item!");

        // Show helpful message suggesting they cancel the listing instead
        const confirmCancel = window.confirm(
          `❌ Cannot Purchase Own Item\n\n` +
            `This is your own listing: ${item.name} (x${quantity})\n` +
            `You cannot buy items from yourself.\n\n` +
            `Would you like to cancel this listing instead?\n\n` +
            `Click "OK" to go to marketplace to cancel it.`,
        );

        if (confirmCancel) {
          // Navigate to marketplace page
          router.push("/marketplace");
        }

        return; // Exit early to prevent self-purchase
      }

      const totalPrice = (item.price * quantity).toFixed(6);
      const confirmPurchase = window.confirm(
        `🛒 Confirm Purchase\n\n` +
          `Item: ${item.name} (x${quantity})\n` +
          `Total Price: ${totalPrice} SOL\n` +
          `Seller: ${sellerAddress.slice(0, 8)}...${sellerAddress.slice(-8)}\n\n` +
          `Your wallet will prompt you to sign this transaction.\n` +
          `SOL will be transferred directly to the seller.\n\n` +
          `Proceed with purchase?`,
      );

      if (!confirmPurchase) {
        setMintError("Purchase cancelled by user");
        return;
      }

      setMintError(null);

      // Initialize marketplace service with correct connection
      // Connection, clusterApiUrl, and WalletAdapterNetwork are already imported at the top
      const connection = new Connection(clusterApiUrl(WalletAdapterNetwork.Devnet));

      const marketplaceService = new MarketplaceIntegration(
        connection,
      );
      marketplaceService.setWallet(wallet);

      // Calculate costs
      const priceInLamports = MarketplaceIntegration.solToLamports(
        parseFloat(totalPrice),
      );
      const estimatedNetworkFee = await marketplaceService.estimateTransactionCost();
      const totalCost = priceInLamports + estimatedNetworkFee;

      // Check balance
      const hasEnoughBalance = await marketplaceService.checkSufficientBalance(totalCost);
      if (!hasEnoughBalance) {
        const currentBalance = await marketplaceService.getWalletBalance();
        const requiredSOL = MarketplaceIntegration.lamportsToSol(
          totalCost,
        );
        const networkFeeSOL = MarketplaceIntegration.lamportsToSol(
          estimatedNetworkFee,
        );
        throw new Error(
          `Insufficient SOL balance.\n` +
            `Required: ${requiredSOL.toFixed(6)} SOL (${totalPrice} to seller + ${networkFeeSOL.toFixed(6)} network fee)\n` +
            `Available: ${currentBalance.toFixed(6)} SOL`,
        );
      }

      // Create purchase transaction
      // PublicKey is already imported at the top
      const mockMint = new PublicKey("11111111111111111111111111111111");
      const transaction = await marketplaceService.createPurchaseTransaction(
        mockMint,
        priceInLamports,
        item.name,
        sellerAddress,
      );

      // Show loading and request wallet signature
      // toast is already imported at the top
      toast.loading("🔐 Please confirm transaction in your wallet...", { duration: 0 });

      // Send transaction with confirmation
      const signature = await marketplaceService.sendTransaction(transaction, true);

      toast.dismiss();

      // Check if it's a mock signature (demo mode)
      if (signature.startsWith("mock_")) {
        toast.success(
          `🎮 Demo Purchase Complete!\n` +
            `📦 ${item.name} (x${quantity}) added to inventory\n` +
            `💡 In production: ${totalPrice} SOL would go to seller\n` +
            `👤 Seller: ${sellerAddress.slice(0, 8)}...${sellerAddress.slice(-8)}\n` +
            `🔗 Demo ID: ${signature.slice(5, 21)}...`,
        );
      } else {
        toast.success(
          `🎉 Purchase Successful!\n` +
            `💰 Paid: ${totalPrice} SOL to seller\n` +
            `👤 Seller: ${sellerAddress.slice(0, 8)}...${sellerAddress.slice(-8)}\n` +
            `📦 ${item.name} (x${quantity}) added to inventory\n` +
            `🔗 Transaction: ${signature.slice(0, 16)}...${signature.slice(-16)}\n` +
            `✅ Confirmed on blockchain`,
        );
      }

      // Remove listing from marketplace database if it's a user listing
      if (item.isUserListing && item.listingData?.listingId) {
        try {
          // For purchased items, we need to remove the listing directly from the database
          // since the buyer won't have it in their local store
          // supabase client is already imported at the top

          // Extract the database ID from the listing ID (format: "db-123")
          let dbId: number;
          const listingIdStr = item.listingData.listingId.toString();
          if (listingIdStr.startsWith("db-")) {
            dbId = parseInt(listingIdStr.replace("db-", ""));
          } else {
            dbId = parseInt(listingIdStr);
          }

          // Update the listing status to 'sold' in the database

          const { data, error } = await supabase
            .from("marketplace_listings")
            .update({ status: "sold" })
            .eq("id", dbId)
            .select();

          if (error) {
            throw error;
          }


          // Dispatch marketplace update event for real-time UI updates
          window.dispatchEvent(
            new CustomEvent("marketplace-item-sold", {
              detail: {
                itemId: item.id,
                listingId: item.listingData.listingId,
                buyer: address,
                seller: sellerAddress,
                price: parseFloat(totalPrice),
                timestamp: Date.now(),
              },
            }),
          );

          // 🔧 NEW: Remove sold item from seller's inventory using reliable service
          try {

            // Find the actual item ID for inventory removal
            const actualItemId = item.listingData?.id || item.listingData?.itemId || item.id;

            // Use the reliable seller inventory manager
            // sellerInventoryManager is already imported at the top

            const removalResult = await sellerInventoryManager.removeSoldItems({
              sellerAddress: sellerAddress,
              itemId: actualItemId,
              quantity: quantity,
              buyerAddress: address,
              transactionSignature: signature,
            });

            if (removalResult.success) {

              // Verify the removal worked
              setTimeout(async () => {
                const verification = await sellerInventoryManager.verifyRemoval({
                  sellerAddress: sellerAddress,
                  itemId: actualItemId,
                  expectedRemainingQuantity: 0, // Assuming full stack was sold
                });

                if (verification.verified) {
                } else {
                }
              }, 2000);
            } else {

              // This is a critical error - the item was sold but not removed from seller's inventory
              const toast = (await import("react-hot-toast")).toast;
              toast.error(
                `⚠️ Warning: Item sold but may still appear in seller's inventory. Error: ${removalResult.error}`,
              );
            }
          } catch (sellerInventoryError) {
            // Show user warning about potential inventory inconsistency
            const toast = (await import("react-hot-toast")).toast;
            toast.error("⚠️ Warning: Purchase completed but seller inventory may not be updated correctly");
          }
        } catch (error) {
        }
      }

      // Add to inventory and handle purchase completion
      await completePurchase(signature, sellerAddress, parseFloat(totalPrice));

      // Navigate back to marketplace with refresh
      setTimeout(() => {
        router.push("/marketplace");
      }, 2000);
    } catch (error: any) {
      const toast = (await import("react-hot-toast")).toast;
      if (error.message?.includes("Transaction cancelled by user")) {
        toast.error("🚫 Transaction cancelled by user");
      } else if (error.message?.includes("User rejected")) {
        toast.error("🚫 Transaction rejected in wallet");
      } else if (error.message?.includes("Insufficient SOL balance")) {
        toast.error(`💰 ${error.message}`);
      } else {
        toast.error(`❌ Purchase failed: ${error.message}`);
      }
      throw error;
    }
  };

  // Real purchase for resource items (payment goes to game treasury)
  const handleResourcePurchase = async () => {
    if (!item || !connected || !publicKey || !signTransaction) {
      setMintError("Please connect your wallet to purchase items");
      return;
    }

    try {
      // Import game store configuration
      const { getTreasuryWallet, calculateResourceItemPrice } = await import("~~/lib/game-store-config");

      // Get treasury wallet and calculate dynamic pricing
      const GAME_TREASURY_WALLET = getTreasuryWallet();
      const dynamicPrice = calculateResourceItemPrice(item.category, item.rarity, quantity);
      const totalPrice = dynamicPrice.toFixed(6);

      const confirmPurchase = window.confirm(
        `🏪 Purchase from Game Store\n\n` +
          `Item: ${item.name} (x${quantity})\n` +
          `Category: ${item.category} (${item.rarity})\n` +
          `Price: ${totalPrice} SOL\n` +
          `Treasury: ${GAME_TREASURY_WALLET.slice(0, 8)}...${GAME_TREASURY_WALLET.slice(-8)}\n\n` +
          `Your wallet will be charged ${totalPrice} SOL.\n` +
          `Payment will go to the game treasury.\n\n` +
          `Continue with purchase?`,
      );

      if (!confirmPurchase) return;

      // Initialize marketplace service with correct connection
      // Connection, clusterApiUrl, and WalletAdapterNetwork are already imported at the top
      const connection = new Connection(clusterApiUrl(WalletAdapterNetwork.Devnet));

      const marketplaceService = new MarketplaceIntegration(
        connection,
      );
      marketplaceService.setWallet(wallet);

      // Calculate costs
      const priceInLamports = MarketplaceIntegration.solToLamports(
        parseFloat(totalPrice),
      );
      const estimatedNetworkFee = await marketplaceService.estimateTransactionCost();
      const totalCost = priceInLamports + estimatedNetworkFee;

      // Check buyer balance
      const currentBalance = await marketplaceService.getWalletBalance();
      const requiredSOL = MarketplaceIntegration.lamportsToSol(
        totalCost,
      );

      if (currentBalance < requiredSOL) {
        const networkFeeSOL = MarketplaceIntegration.lamportsToSol(
          estimatedNetworkFee,
        );
        throw new Error(
          `Insufficient SOL balance.\n` +
            `Required: ${requiredSOL.toFixed(6)} SOL (${totalPrice} to game store + ${networkFeeSOL.toFixed(6)} network fee)\n` +
            `Available: ${currentBalance.toFixed(6)} SOL`,
        );
      }

      // Create purchase transaction to game treasury
      // PublicKey is already imported at the top
      const mockMint = new PublicKey("11111111111111111111111111111111");
      const transaction = await marketplaceService.createPurchaseTransaction(
        mockMint,
        priceInLamports,
        item.name,
        GAME_TREASURY_WALLET,
      );

      // Show loading and request wallet signature
      toast.loading("🔐 Please confirm transaction in your wallet...", { duration: 0 });

      // Send transaction with confirmation
      const signature = await marketplaceService.sendTransaction(transaction, true);

      toast.dismiss();

      // Check if it's a mock signature (demo mode)
      if (signature.startsWith("mock_")) {
        toast.success(
          `🎮 Demo Game Store Purchase!\n` +
            `📦 ${item.name} (x${quantity}) added to inventory\n` +
            `💡 In production: ${totalPrice} SOL would go to game treasury\n` +
            `🏦 Treasury: Game Store\n` +
            `🔗 Demo ID: ${signature.slice(5, 21)}...`,
        );
      } else {
        toast.success(
          `🎉 Game Store Purchase Successful!\n` +
            `💰 Paid: ${totalPrice} SOL to game treasury\n` +
            `🏦 Treasury: Game Store\n` +
            `📦 ${item.name} (x${quantity}) added to inventory\n` +
            `🔗 Transaction: ${signature.slice(0, 8)}...${signature.slice(-8)}`,
        );
      }

      // Add to inventory and dispatch inventory update event
      window.dispatchEvent(
        new CustomEvent("inventory-updated", {
          detail: {
            itemId: item.id,
            quantity: quantity,
            action: "add",
          },
        }),
      );

      // Navigate back to marketplace
      setTimeout(() => {
        router.push("/marketplace");
      }, 2000);

      // 🔧 ANTI-DUPLICATION: Add to buyer's database inventory ONLY (game store purchase)

      let databaseSuccess = false;
      if (address) {
        try {
          // supabase client is already imported at the top
          // supabase client is already imported at the top

          // Check if buyer already has this item (to combine quantities)
          const { data: existingItem, error: existingError } = await supabase
            .from("player_inventory")
            .select("*")
            .eq("wallet_address", address.toLowerCase())
            .eq("item_id", item.id) // Game store items use item.id directly
            .single();

          if (existingItem && !existingError) {
            // Update existing item quantity
            const newQuantity = existingItem.quantity + quantity;
            const { error: updateError } = await supabase
              .from("player_inventory")
              .update({
                quantity: newQuantity,
                updated_at: new Date().toISOString(),
              })
              .eq("wallet_address", address.toLowerCase())
              .eq("item_id", item.id);

            if (updateError) throw updateError;
            databaseSuccess = true;
          } else {
            // Find an empty slot for new item
            const { data: existingSlots, error: slotsError } = await supabase
              .from("player_inventory")
              .select("slot_index")
              .eq("wallet_address", address.toLowerCase())
              .order("slot_index", { ascending: true });

            if (slotsError) throw slotsError;

            // Find the first available slot (0-99)
            let availableSlot = 0;
            const usedSlots = (existingSlots || []).map(item => item.slot_index);
            while (usedSlots.includes(availableSlot) && availableSlot < 100) {
              availableSlot++;
            }

            // Add new item to buyer's database inventory
            const { error: insertError } = await supabase.from("player_inventory").insert({
              wallet_address: address.toLowerCase(),
              slot_index: availableSlot,
              item_id: item.id,
              quantity: quantity,
              updated_at: new Date().toISOString(),
            });

            if (insertError) throw insertError;
            databaseSuccess = true;
          }

          // 🔧 CRITICAL: Refresh inventory from database (single source of truth)
          if (databaseSuccess) {

            // Wait for database consistency
            await new Promise(resolve => setTimeout(resolve, 1000));

            // Refresh fast inventory cache
            // useFastInventoryStore is already imported at the top
            const fastStore = useFastInventoryStore.getState();
            await fastStore.refreshInventory(address, true); // Force refresh

            // Refresh game inventory if available
            if (typeof window !== "undefined" && (window as any).SystemManager) {
              const SystemManager = (window as any).SystemManager.instance;
              if (SystemManager?.saveManager) {
                await SystemManager.saveManager.forceReloadFromDatabase();
              }
            }
          }
        } catch (gameStoreError) {
          // toast is already imported at the top
          toast.error("⚠️ Purchase completed but item may not appear in inventory. Please refresh.");
        }
      }

      // 🔧 MODIFIED: Dispatch INFORMATIONAL event only (not for adding inventory)
      window.dispatchEvent(
        new CustomEvent("inventory-updated", {
          detail: {
            itemId: item.id,
            quantity: quantity,
            action: "game-store-purchase-complete",
            preventDuplication: true, // Flag to indicate this is informational only
          },
        }),
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Game store purchase failed";
      setMintError(errorMessage);
      toast.dismiss();
      toast.error(`❌ Purchase failed: ${errorMessage}`);
    }
  };

  // Complete purchase and add to inventory
  const completePurchase = async (signature: string, sellerAddress: string, pricePaid: number) => {
    if (!item || !address) return;

    let databaseSuccess = false;
    let localStorageSuccess = false;

    try {
      // Get the actual item ID (not the listing ID)
      const actualItemId = item.listingData?.id || item.listingData?.itemId || item.id;

      // 🔧 CRITICAL: ONLY ADD TO DATABASE - Database is single source of truth

      const { createClient } = await import("@supabase/supabase-js");
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
      const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
      const supabase = createClient(supabaseUrl, supabaseKey);

      // Check if we can combine with existing items (use actual item ID)
      const { data: existingItem, error: existingError } = await supabase
        .from("player_inventory")
        .select("*")
        .eq("wallet_address", address.toLowerCase())
        .eq("item_id", actualItemId) // 🔧 Use actual item ID
        .single();

      if (existingItem && !existingError) {
        // Update existing item quantity
        const newQuantity = existingItem.quantity + quantity;
        const { error: updateError } = await supabase
          .from("player_inventory")
          .update({
            quantity: newQuantity,
            updated_at: new Date().toISOString(),
          })
          .eq("wallet_address", address.toLowerCase())
          .eq("item_id", actualItemId); // 🔧 Use actual item ID

        if (updateError) throw updateError;
        databaseSuccess = true;
      } else {
        // Find an empty slot in the database
        const { data: existingSlots, error: slotsError } = await supabase
          .from("player_inventory")
          .select("slot_index")
          .eq("wallet_address", address.toLowerCase())
          .order("slot_index", { ascending: true });

        if (slotsError) throw slotsError;

        // Find the first available slot (0-99)
        let availableSlot = 0;
        const usedSlots = (existingSlots || []).map(item => item.slot_index);
        while (usedSlots.includes(availableSlot) && availableSlot < 100) {
          availableSlot++;
        }

        // Add new item to database (use actual item ID)
        const { error: insertError } = await supabase.from("player_inventory").insert({
          wallet_address: address.toLowerCase(),
          slot_index: availableSlot,
          item_id: actualItemId, // 🔧 Use actual item ID for database
          quantity: quantity,
          updated_at: new Date().toISOString(),
        });

        if (insertError) throw insertError;
        databaseSuccess = true;
      }

      // 🔧 CRITICAL: Store purchase in localStorage for tracking ONLY (not for inventory)
      try {
        if (typeof window !== "undefined") {
          const existingPurchases = localStorage.getItem(`purchases_${address}`);
          const purchases = existingPurchases ? JSON.parse(existingPurchases) : [];

          // Ensure we don't duplicate purchases
          const existingPurchase = purchases.find(
            (p: any) => p.itemId === actualItemId && p.transactionSignature === signature,
          );

          if (!existingPurchase) {
            purchases.push({
              itemId: actualItemId,
              quantity: quantity,
              transactionSignature: signature,
              timestamp: Date.now(),
              seller: sellerAddress,
              pricePaid: pricePaid,
            });
            localStorage.setItem(`purchases_${address}`, JSON.stringify(purchases));
            localStorageSuccess = true;
          } else {
          }
        }
      } catch (localStorageError) {
      }

      // 🔧 CRITICAL: NO DIRECT GAME INVENTORY ADDING - Only refresh from database
      if (databaseSuccess) {
        // Wait for database consistency
        await new Promise(resolve => setTimeout(resolve, 1000));


        // Refresh fast inventory store cache from database
        // useFastInventoryStore is already imported at the top
        const fastStore = useFastInventoryStore.getState();
        await fastStore.refreshInventory(address, true); // Force refresh

        // Refresh game inventory from database (NO direct adding)
        // SystemManager is already imported at the top

        if (SystemManager.instance?.inventoryManager) {

          try {
            // Use the SaveManager's force reload method to ensure fresh data
            const saveManager = SystemManager.instance.saveManager;
            const reloadSuccess = await saveManager.forceReloadFromDatabase();

            if (reloadSuccess) {

              // Emit inventory update event to refresh UI
              // EventBus is already imported at the top
              EventBus.emit("inventory-updated", {
                inventoryId: "player",
                action: "purchase-database-reload",
                items:
                  SystemManager.instance.inventoryManager.getInventory("player")?.slots.map(slot => slot.item) || [],
              });
            } else {
            }
          } catch (reloadError) {
          }
        }
      }

      // 🔧 CRITICAL: Dispatch INFORMATIONAL events only (not for inventory adding)
      try {
        // Notify other systems that purchase completed
        window.dispatchEvent(
          new CustomEvent("itemPurchased", {
            detail: {
              itemId: actualItemId, // Use actual item ID
              quantity: quantity,
              listingId: item.listingData?.listingId || 0,
              buyer: address,
              seller: sellerAddress,
              price: pricePaid,
              timestamp: Date.now(),
              transactionSignature: signature,
              databaseSuccess: databaseSuccess,
              localStorageSuccess: localStorageSuccess,
              preventDuplication: true, // Flag to indicate this is anti-duplication mode
            },
          }),
        );

      } catch (eventError) {
      }

      // Final status report
      console.log("Purchase completion status:", {
        databaseSuccess,
        localStorageSuccess,
        methodUsed: "database-only",
        preventedDuplication: true,
        singleSourceOfTruth: "database",
      });

      // Show user message
      // toast is already imported at the top
      if (databaseSuccess) {
        toast.success("✅ Purchase complete! Item added to inventory successfully.");
      } else {
        toast.error("❌ Purchase failed to save to database. Please contact support.");
      }
    } catch (error: any) {
      console.error("Purchase error:", {
        error: error instanceof Error ? error.message : String(error),
        itemId: item.id,
        buyer: address,
        seller: sellerAddress,
      });

      // toast is already imported at the top
      toast.error("❌ Purchase failed to complete. Please contact support with transaction: " + signature.slice(0, 16));
    }

    // Close quantity popup and navigate back
    setShowQuantityPopup(false);
  };

  // Add wishlist management functions
  const toggleWishlist = useCallback(() => {
    if (!item) return;

    const wishlist = JSON.parse(localStorage.getItem("wishlist") || "[]") as WishlistItem[];
    const itemIndex = wishlist.findIndex(i => i.id === item.id);

    if (itemIndex > -1) {
      // Remove from wishlist
      wishlist.splice(itemIndex, 1);
      setIsInWishlist(false);
    } else {
      // Add to wishlist
      wishlist.push({
        ...item,
        addedAt: Date.now(),
      });
      setIsInWishlist(true);
    }

    localStorage.setItem("wishlist", JSON.stringify(wishlist));
  }, [item]);

  // Check if item is in wishlist on load
  useEffect(() => {
    if (!item) return;
    const wishlist = JSON.parse(localStorage.getItem("wishlist") || "[]") as WishlistItem[];
    setIsInWishlist(wishlist.some(i => i.id === item.id));
  }, [item]);

  // Enhanced item loading that checks multiple sources
  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    setError(null);

    const loadItems = async () => {
      try {

        let foundItem: Item | null = null;

        // 🔧 FIX: Check database listings first (most likely source)
        if (slug.startsWith("db-") || itemId) {
          const dbListings = await loadAllMarketplaceListings();

          // Try to find by listing ID first (for db- prefixed slugs)
          if (slug.startsWith("db-")) {
            const dbListing = dbListings.find(
              listing => listing.listingId === slug || `db-${listing.listingId}` === slug,
            );
            if (dbListing) {
              foundItem = await convertDbListingToItem(dbListing);
            }
          }

          // If not found by listing ID, try to find by item ID
          if (!foundItem) {
            const dbListing = dbListings.find(listing => listing.id === itemId);
            if (dbListing) {
              foundItem = await convertDbListingToItem(dbListing);
            }
          }
        }

        // 🔧 FIX: If not found in database, check resources.json
        if (!foundItem && Resources?.items && typeof Resources.items === "object") {
          const resource = (Resources.items as Record<string, any>)[itemId];

          if (resource && resource.name && resource.icon?.path) {

            // Calculate dynamic pricing for resource items
            const { calculateResourceItemPrice } = await import("~~/lib/game-store-config");
            const dynamicPrice = calculateResourceItemPrice(resource.type || "misc", resource.rarity || "common");

            // Create item from resource data (NOT a user listing)
            foundItem = {
              id: itemId,
              name: resource.name,
              imageUrl: `/assets/icons${resource.icon.path}`,
              quantity: 999, // Infinite stock for game store items
              price: dynamicPrice, // Use dynamic pricing
              slug: itemId,
              rarity: resource.rarity || "common",
              category: resource.type || "other",
              description: resource.description || "A mysterious item from the game world.",
              type: resource.type || "Misc",
              isUserListing: false, // NOT a user listing - this is a resource item
              // No listingData for resource items
            };

            console.log("Found resource item:", {
              name: foundItem.name,
              price: foundItem.price,
              category: foundItem.category,
              rarity: foundItem.rarity,
              isUserListing: foundItem.isUserListing,
            });
          }
        }

        if (isMounted) {
          if (foundItem) {
            setItem(foundItem);

            // Set basic market stats
            setMarketStats({
              totalVolume: 0,
              highestPrice: foundItem.price,
              lowestPrice: foundItem.price,
              lastSoldPrice: 0,
              numberOfSales: 0,
              totalListings: foundItem.quantity > 0 ? 1 : 0,
              currentListings: foundItem.quantity > 0 ? 1 : 0,
              avgSoldPrice: 0,
            });

            // Set listings if item has quantity
            if (foundItem.quantity > 0) {
              setListings([
                {
                  listingId: 0,
                  seller: "Unknown",
                  gameItemId: foundItem.id,
                  quantity: foundItem.quantity,
                  price: foundItem.price,
                  listedAt: Date.now() / 1000,
                  active: true,
                },
              ]);
            }
          } else {
            setError("Item not found");
          }
        }
      } catch (err) {
        if (isMounted) {
          setError("Failed to load item details");
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    const convertDbListingToItem = async (dbListing: any): Promise<Item> => {
      // Get resource details for proper display
      const resource = (Resources?.items as Record<string, any>)?.[dbListing.id];

      return {
        id: dbListing.listingId || dbListing.id, // Keep listing ID for UI navigation
        name: resource?.name || dbListing.name || dbListing.id,
        imageUrl: resource?.icon?.path
          ? `/assets/icons${resource.icon.path}`
          : "/assets/icons/items/pickup/branches.png",
        quantity: dbListing.quantity,
        price: dbListing.price,
        slug: dbListing.listingId || dbListing.id,
        category: resource?.type || "other",
        rarity: resource?.rarity || "common",
        description: resource?.description || "A unique item listed by another player",
        type: resource?.type || "Misc",
        isUserListing: true, // Mark as user listing
        listingData: {
          listingId: dbListing.listingId,
          walletAddress: dbListing.walletAddress, // Use the correct field from inventory store
          seller: dbListing.walletAddress, // Use walletAddress for seller too
          id: dbListing.id, // 🔧 CRITICAL: Store the actual item ID here for inventory lookups
          itemId: dbListing.id, // 🔧 Also store as itemId for clarity
        },
      };
    };

    loadItems();

    return () => {
      isMounted = false;
    };
  }, [slug, itemId, loadAllMarketplaceListings]);

  // Add this new useEffect
  useEffect(() => {
    const loadRecentSales = async () => {
      try {
        // Get past events using viem contract instance
        // TODO: Implement Solana program call to get price history
        const events: PriceHistoryRecord[] = []; // Placeholder

        const sales = events.map((event: PriceHistoryRecord) => ({
          buyer: "0x0", // These are not available in price history
          seller: "0x0",
          gameItemId: itemId,
          quantity: event.quantity,
          price: event.price,
          timestamp: Number(event.timestamp), // Convert bigint to number for Date operations
          active: true,
        }));

        setRecentSales(sales.sort((a, b) => b.timestamp - a.timestamp));
      } catch (err) {
      }
    };

    if (itemId) {
      loadRecentSales();
    }
  }, [itemId]);

  // Function to determine rarity color schemes
  const getRarityStyles = (rarity: string | undefined) => {
    switch (rarity) {
      case "common":
        return {
          bg: "bg-gray-800",
          text: "text-gray-300",
          border: "border-gray-600",
          glow: "shadow-[0_0_10px_rgba(156,163,175,0.5)]",
          badge: "bg-gray-700 text-gray-200",
        };
      case "uncommon":
        return {
          bg: "bg-green-800",
          text: "text-green-300",
          border: "border-green-600",
          glow: "shadow-[0_0_10px_rgba(34,197,94,0.5)]",
          badge: "bg-green-700 text-green-200",
        };
      case "rare":
        return {
          bg: "bg-blue-800",
          text: "text-blue-300",
          border: "border-blue-600",
          glow: "shadow-[0_0_10px_rgba(59,130,246,0.5)]",
          badge: "bg-blue-700 text-blue-200",
        };
      case "epic":
        return {
          bg: "bg-purple-800",
          text: "text-purple-300",
          border: "border-purple-600",
          glow: "shadow-[0_0_15px_rgba(168,85,247,0.6)]",
          badge: "bg-purple-700 text-purple-200",
        };
      case "legendary":
        return {
          bg: "bg-amber-800",
          text: "text-amber-300",
          border: "border-amber-600",
          glow: "shadow-[0_0_20px_rgba(245,158,11,0.7)]",
          badge: "bg-amber-700 text-amber-200",
        };
      default:
        return {
          bg: "bg-gray-800",
          text: "text-gray-300",
          border: "border-gray-600",
          glow: "shadow-[0_0_10px_rgba(156,163,175,0.5)]",
          badge: "bg-gray-700 text-gray-200",
        };
    }
  };

  const handleNegotiate = (listing?: Listing) => {
    // Use the cheapest listing if no specific listing is provided
    const targetListing = listing || listings[0];
    if (targetListing) {
      setSelectedListing(targetListing);
      setShowNegotiation(true);
    }
  };

  const handleNegotiationSuccess = () => {
    // Refresh listings after successful negotiation
    setShowNegotiation(false);
    setSelectedListing(null);
    // Could reload listings here
  };

  if (isLoading) {
    return (
      <div className="min-h-screen wood-texture text-yellow-100 medieval-font relative overflow-hidden">
        {/* Dark Medieval Background with Wood Grain */}
        <div className="absolute inset-0 bg-gradient-to-br from-amber-950/60 via-yellow-900/40 to-stone-900/80"></div>

        {/* Weathered Parchment Overlay */}
        <div className="absolute inset-0 parchment opacity-90"></div>

        {/* Medieval Border Decorations */}
        <div className="absolute inset-4 border-4 border-yellow-600/30 rounded-2xl pointer-events-none"></div>
        <div className="absolute inset-8 border-2 border-yellow-700/20 rounded-xl pointer-events-none"></div>

        <div className="relative z-10 p-6">
          {/* Medieval Breadcrumb Skeleton */}
          <div className="max-w-6xl mx-auto mb-6 mt-20">
            <div className="flex items-center manuscript-font">
              <div className="h-4 w-24 bg-amber-800/50 rounded animate-pulse"></div>
              <span className="mx-2 text-yellow-700/50">/</span>
              <div className="h-4 w-32 bg-amber-800/50 rounded animate-pulse"></div>
            </div>
          </div>

          <div className="max-w-6xl mx-auto">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Left Column - Enhanced Item Image Skeleton */}
              <div className="lg:col-span-1">
                <div className="parchment p-6 rounded-xl shadow-lg border-4 border-yellow-600/50 backdrop-blur-sm">
                  {/* Image Skeleton with Medieval Loading */}
                  <div className="relative rounded-lg overflow-hidden mb-4">
                    <div className="bg-amber-900/30 p-6 rounded-lg flex items-center justify-center h-64">
                      <div className="relative">
                        {/* Outer Ring with Ancient Runes */}
                        <div className="w-32 h-32 border-4 border-amber-400/30 rounded-full animate-spin">
                          <div className="absolute top-0 left-1/2 transform -translate-x-1/2 -translate-y-2 text-amber-400 text-sm">
                            ⚜
                          </div>
                          <div className="absolute right-0 top-1/2 transform translate-x-2 -translate-y-1/2 text-amber-400 text-sm">
                            ✦
                          </div>
                          <div className="absolute bottom-0 left-1/2 transform -translate-x-1/2 translate-y-2 text-amber-400 text-sm">
                            ⚜
                          </div>
                          <div className="absolute left-0 top-1/2 transform -translate-x-2 -translate-y-1/2 text-amber-400 text-sm">
                            ✦
                          </div>
                        </div>
                        {/* Inner Ring */}
                        <div
                          className="w-24 h-24 border-4 border-t-amber-400 border-r-transparent border-b-transparent border-l-transparent rounded-full animate-spin absolute top-4 left-4"
                          style={{ animationDirection: "reverse" }}
                        ></div>
                        {/* Core */}
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="w-8 h-8 bg-gradient-to-br from-yellow-600 to-amber-700 rounded-full flex items-center justify-center animate-pulse">
                            <span className="text-xl animate-bounce">🎮</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Rarity Badge Skeleton */}
                  <div className="mb-4 text-center">
                    <div className="h-6 w-20 bg-amber-800/50 rounded-full mx-auto animate-pulse"></div>
                  </div>

                  {/* Quick Stats Skeleton */}
                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <div className="parchment rounded-lg text-center shadow-inner border border-yellow-600/50 p-3">
                      <div className="h-3 w-16 bg-amber-700/50 rounded mb-2 mx-auto animate-pulse"></div>
                      <div className="h-5 w-12 bg-amber-700/50 rounded mx-auto animate-pulse"></div>
                    </div>
                    <div className="parchment rounded-lg text-center shadow-inner border border-yellow-600/50 p-3">
                      <div className="h-3 w-16 bg-amber-700/50 rounded mb-2 mx-auto animate-pulse"></div>
                      <div className="h-5 w-12 bg-amber-700/50 rounded mx-auto animate-pulse"></div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column - Enhanced Item Details Skeleton */}
              <div className="lg:col-span-2 flex flex-col">
                {/* Item Header Skeleton */}
                <div className="parchment p-6 rounded-xl shadow-lg border-4 border-yellow-600/50 mb-6 backdrop-blur-sm">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                    {/* Item Name Skeleton */}
                    <div>
                      <div className="h-8 w-48 bg-amber-800/50 rounded mb-2 animate-pulse"></div>
                      <div className="h-4 w-24 bg-amber-800/50 rounded animate-pulse"></div>
                    </div>

                    {/* Price Box Skeleton */}
                    <div className="parchment border-2 border-yellow-600/50 px-5 py-3 rounded-lg shadow-lg w-full md:w-auto">
                      <div className="h-3 w-20 bg-amber-700/50 rounded mb-2 animate-pulse"></div>
                      <div className="h-6 w-24 bg-amber-700/50 rounded animate-pulse"></div>
                    </div>
                  </div>

                  {/* Action Buttons Skeleton */}
                  <div className="flex flex-wrap gap-4">
                    <div className="h-12 w-32 bg-amber-800/50 rounded-lg animate-pulse"></div>
                    <div className="h-12 w-32 bg-amber-800/50 rounded-lg animate-pulse"></div>
                    <div className="h-12 w-12 bg-amber-800/50 rounded-lg animate-pulse"></div>
                  </div>
                </div>

                {/* Tabs Navigation Skeleton */}
                <div className="flex border-b-4 border-yellow-600/50 mb-6">
                  <div className="h-12 w-24 bg-amber-800/50 rounded-t-lg mr-2 animate-pulse"></div>
                  <div className="h-12 w-32 bg-amber-800/50 rounded-t-lg animate-pulse"></div>
                </div>

                {/* Tab Content Skeleton */}
                <div className="parchment p-6 rounded-xl shadow-lg border-4 border-yellow-600/50 flex-grow backdrop-blur-sm">
                  <div className="space-y-6">
                    <div className="h-6 w-40 bg-amber-800/50 rounded animate-pulse"></div>
                    <div className="space-y-3">
                      <div className="h-4 w-full bg-amber-800/50 rounded animate-pulse"></div>
                      <div className="h-4 w-3/4 bg-amber-800/50 rounded animate-pulse"></div>
                      <div className="h-4 w-1/2 bg-amber-800/50 rounded animate-pulse"></div>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-6">
                      <div className="parchment p-4 rounded-lg shadow-inner border border-yellow-600/50">
                        <div className="h-3 w-12 bg-amber-700/50 rounded mb-2 animate-pulse"></div>
                        <div className="h-4 w-16 bg-amber-700/50 rounded animate-pulse"></div>
                      </div>
                      <div className="parchment p-4 rounded-lg shadow-inner border border-yellow-600/50">
                        <div className="h-3 w-12 bg-amber-700/50 rounded mb-2 animate-pulse"></div>
                        <div className="h-4 w-16 bg-amber-700/50 rounded animate-pulse"></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Enhanced Loading Message */}
            <div className="text-center mt-12">
              <div className="relative mb-8">
                {/* Complex Medieval Loading Animation */}
                <div className="w-20 h-20 border-4 border-amber-400/30 rounded-full animate-spin mx-auto relative">
                  <div className="absolute top-0 left-1/2 transform -translate-x-1/2 -translate-y-1 text-amber-400 text-sm">
                    🔍
                  </div>
                  <div className="absolute right-0 top-1/2 transform translate-x-1 -translate-y-1/2 text-amber-400 text-sm">
                    📜
                  </div>
                  <div className="absolute bottom-0 left-1/2 transform -translate-x-1/2 translate-y-1 text-amber-400 text-sm">
                    ⚗️
                  </div>
                  <div className="absolute left-0 top-1/2 transform -translate-x-1 -translate-y-1/2 text-amber-400 text-sm">
                    🗝️
                  </div>
                </div>
                <div
                  className="w-16 h-16 border-4 border-t-amber-400 border-r-transparent border-b-transparent border-l-transparent rounded-full animate-spin absolute top-2 left-1/2 transform -translate-x-1/2"
                  style={{ animationDirection: "reverse" }}
                ></div>
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-8 h-8 bg-gradient-to-br from-yellow-600 to-amber-700 rounded-full flex items-center justify-center animate-pulse">
                    <span className="text-lg animate-bounce">🔍</span>
                  </div>
                </div>
              </div>
              <h2 className="text-3xl font-bold ornate-font bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 bg-clip-text text-transparent mb-4 animate-pulse">
                Unveiling Ancient Artifact
              </h2>
              <div className="flex items-center justify-center space-x-4 text-yellow-600/80 text-lg manuscript-font italic">
                <span className="animate-pulse">📚</span>
                <span>Deciphering mystical properties from sacred tomes</span>
                <span className="animate-pulse">📚</span>
              </div>

              {/* Ancient Progress Bar */}
              <div className="w-96 mx-auto mt-6">
                <div className="bg-amber-900/40 rounded-full h-3 border-2 border-yellow-600/50 overflow-hidden shadow-inner">
                  <div
                    className="h-full bg-gradient-to-r from-yellow-600 via-amber-500 to-yellow-400 rounded-full animate-pulse shadow-lg"
                    style={{ width: "75%" }}
                  ></div>
                </div>
                <p className="mt-3 text-yellow-500/70 text-sm manuscript-font italic tracking-wide">
                  Communing with the spirits of the ancient bazaar...
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="min-h-screen wood-texture text-yellow-100 medieval-font relative overflow-hidden">
        {/* Dark Medieval Background with Wood Grain */}
        <div className="absolute inset-0 bg-gradient-to-br from-amber-950/60 via-yellow-900/40 to-stone-900/80"></div>

        {/* Weathered Parchment Overlay */}
        <div className="absolute inset-0 parchment opacity-90"></div>

        {/* Medieval Border Decorations */}
        <div className="absolute inset-4 border-4 border-yellow-600/30 rounded-2xl pointer-events-none"></div>
        <div className="absolute inset-8 border-2 border-yellow-700/20 rounded-xl pointer-events-none"></div>

        <div className="relative z-10 p-6 flex items-center justify-center min-h-screen">
          <div className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 p-12 rounded-2xl shadow-lg border-2 border-red-500/50 text-center max-w-md backdrop-blur-sm">
            <div className="relative mb-8">
              <div className="w-24 h-24 bg-red-500/20 rounded-full flex items-center justify-center mx-auto animate-pulse">
                <span className="text-6xl">🔍</span>
              </div>
              <div className="absolute inset-0 border-4 border-red-500/30 rounded-full animate-ping"></div>
            </div>
            <h2 className="text-3xl font-bold bg-gradient-to-r from-red-400 via-red-300 to-red-400 bg-clip-text text-transparent mb-4">
              Item Not Found
            </h2>
            <p className="text-slate-300 text-lg mb-8 leading-relaxed">
              The item you&apos;re looking for doesn&apos;t exist in our marketplace or may have been removed.
            </p>
            <Link
              href="/marketplace"
              className="inline-flex items-center space-x-3 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white px-8 py-4 rounded-xl font-bold text-lg transition-all duration-200 transform hover:scale-105 shadow-lg"
            >
              <span className="text-2xl">🏪</span>
              <span>Return to Marketplace</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const rarityStyles = getRarityStyles(item.rarity);

  return (
    <>
      {/* Medieval Manuscript Fonts */}
      <style jsx global>{`
        @import url("https://fonts.googleapis.com/css2?family=Uncial+Antiqua&family=MedievalSharp&family=Cinzel:wght@400;500;600;700&family=Cinzel+Decorative:wght@400;700&display=swap");
        .medieval-font {
          font-family: "MedievalSharp", cursive;
        }
        .manuscript-font {
          font-family: "Cinzel", serif;
        }
        .ornate-font {
          font-family: "Cinzel Decorative", cursive;
        }

        /* Weathered Wood Texture */
        .wood-texture {
          background-image:
            radial-gradient(circle at 25% 25%, #8b4513 2px, transparent 2px),
            radial-gradient(circle at 75% 75%, #a0522d 1px, transparent 1px),
            linear-gradient(45deg, #654321 25%, transparent 25%), linear-gradient(-45deg, #654321 25%, transparent 25%),
            linear-gradient(90deg, #8b4513 50%, #654321 50%);
          background-size:
            80px 80px,
            60px 60px,
            40px 40px,
            40px 40px,
            20px 20px;
        }

        /* Parchment Effect */
        .parchment {
          background: linear-gradient(45deg, #2c1810 0%, #3d2817 25%, #4a321f 50%, #3d2817 75%, #2c1810 100%);
          position: relative;
        }

        .parchment::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background:
            radial-gradient(circle at 20% 20%, rgba(139, 69, 19, 0.3) 2px, transparent 2px),
            radial-gradient(circle at 80% 80%, rgba(160, 82, 45, 0.2) 1px, transparent 1px);
          background-size:
            50px 50px,
            30px 30px;
          pointer-events: none;
        }
      `}</style>

      <div className="min-h-screen wood-texture text-yellow-100 medieval-font relative overflow-hidden">
        {/* Dark Medieval Background with Wood Grain */}
        <div className="absolute inset-0 bg-gradient-to-br from-amber-950/60 via-yellow-900/40 to-stone-900/80"></div>

        {/* Weathered Parchment Overlay */}
        <div className="absolute inset-0 parchment opacity-90"></div>

        {/* Medieval Border Decorations */}
        <div className="absolute inset-2 border-2 border-yellow-600/20 rounded-xl pointer-events-none"></div>

        <div className="relative z-10 p-3">
          {/* Medieval Breadcrumb - Compact */}
          <div className="max-w-6xl mx-auto mb-3 mt-2">
            <div className="flex items-center manuscript-font">
              <Link
                href="/marketplace"
                className="text-yellow-400 hover:text-yellow-300 transition-colors text-sm tracking-wide"
              >
                Sacred Bazaar
              </Link>
              <span className="mx-2 text-yellow-600">⚔️</span>
              <span className="text-yellow-200 text-sm tracking-wide">{item?.name || "Ancient Relic"}</span>
            </div>
          </div>

          <div className="max-w-7xl mx-auto h-[calc(100vh-120px)]">
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-full">
              {/* Left Column - Item Image & Quick Stats - More Compact */}
              <div className="lg:col-span-1">
                <div
                  className={`bg-gradient-to-br from-slate-800/50 to-slate-900/50 p-4 rounded-lg shadow-lg border-2 ${rarityStyles.border} ${rarityStyles.glow} backdrop-blur-sm h-full flex flex-col`}
                >
                  {/* Item Image - Smaller */}
                  <div className="relative rounded-lg overflow-hidden mb-3">
                    <div className="absolute inset-0 bg-gradient-to-br from-amber-500/20 to-transparent z-10" />
                    <div className="bg-gradient-to-br from-slate-700/30 to-slate-800/30 p-3 rounded-lg flex items-center justify-center">
                      <Image
                        src={item.imageUrl}
                        alt={item.name}
                        width={180}
                        height={180}
                        className="p-1 transition-transform duration-200 hover:scale-105"
                        style={{ imageRendering: "pixelated" }}
                      />
                    </div>
                  </div>

                  {/* Rarity Badge - Smaller */}
                  {item.rarity && (
                    <div className="mb-3 text-center">
                      <span
                        className={`${rarityStyles.badge} px-3 py-1 rounded-full font-bold text-xs uppercase tracking-wider shadow-lg`}
                      >
                        ✨ {item.rarity.charAt(0).toUpperCase() + item.rarity.slice(1)}
                      </span>
                    </div>
                  )}

                  {/* Quick Stats - Compact Grid */}
                  <div className="grid grid-cols-2 gap-2 mt-auto">
                    <div className="bg-gradient-to-br from-slate-700/30 to-slate-800/30 rounded-lg text-center shadow-inner border border-amber-900/50 p-2">
                      <p className="text-xs text-amber-400 mb-1 font-semibold">📦</p>
                      <p className="text-lg font-bold bg-gradient-to-r from-amber-400 to-amber-300 bg-clip-text text-transparent">
                        {item.quantity.toLocaleString()}
                      </p>
                    </div>
                    <div className="bg-gradient-to-br from-slate-700/30 to-slate-800/30 rounded-lg text-center shadow-inner border border-amber-900/50 p-2">
                      <p className="text-xs text-green-400 mb-1 font-semibold">💰</p>
                      <p className="text-lg font-bold bg-gradient-to-r from-green-400 to-emerald-400 bg-clip-text text-transparent">
                        {item.price} SOL
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Middle Column - Item Info & Actions */}
              <div className="lg:col-span-2">
                <div className="h-full flex flex-col">
                  {/* Item Title & Description - Compact */}
                  <div className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 p-4 rounded-lg shadow-lg border-2 border-slate-700/50 backdrop-blur-sm mb-4">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <h1 className="text-2xl font-bold bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 bg-clip-text text-transparent medieval-font mb-2">
                          {item.name}
                        </h1>
                        <p className="text-slate-300 text-sm leading-relaxed">
                          {item.description || "A mysterious item from the game world with untold potential."}
                        </p>
                      </div>
                    </div>

                    {/* Item Properties - Horizontal Layout */}
                    <div className="grid grid-cols-3 gap-3 mt-4">
                      <div className="bg-gradient-to-br from-slate-700/30 to-slate-800/30 p-3 rounded-lg border border-amber-500/20">
                        <p className="text-amber-400 font-semibold text-xs mb-1">🏷️ Type</p>
                        <p className="text-sm font-bold text-amber-300">{item.type || "N/A"}</p>
                      </div>
                      <div className="bg-gradient-to-br from-slate-700/30 to-slate-800/30 p-3 rounded-lg border border-amber-500/20">
                        <p className="text-amber-400 font-semibold text-xs mb-1">📂 Category</p>
                        <p className="text-sm font-bold text-amber-300 capitalize">{item.category}</p>
                      </div>
                      <div className="bg-gradient-to-br from-slate-700/30 to-slate-800/30 p-3 rounded-lg border border-amber-500/20">
                        <p className="text-amber-400 font-semibold text-xs mb-1">⭐ Rarity</p>
                        <p className="text-sm font-bold text-amber-300 capitalize">{item.rarity || "common"}</p>
                      </div>
                    </div>
                  </div>

                  {/* Purchase Section - Compact */}
                  <div className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 p-4 rounded-lg shadow-lg border-2 border-slate-700/50 backdrop-blur-sm">
                    {/* Quantity Selector - Horizontal */}
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-amber-300 font-semibold">Quantity:</span>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => setQuantity(Math.max(1, quantity - 1))}
                          className="bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white p-2 rounded-lg font-bold transition-all duration-200"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="1"
                          max={item.quantity}
                          value={quantity}
                          onChange={handleQuantityChange}
                          className="bg-gradient-to-r from-slate-700/50 to-slate-800/50 border-2 border-amber-500/50 text-amber-300 px-3 py-2 rounded-lg w-20 text-center font-bold backdrop-blur-sm"
                        />
                        <button
                          onClick={() => setQuantity(Math.min(item.quantity, quantity + 1))}
                          className="bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white p-2 rounded-lg font-bold transition-all duration-200"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* Price Display */}
                    <div className="bg-gradient-to-r from-slate-700/30 to-slate-800/30 p-3 rounded-lg mb-4 border border-amber-500/30">
                      <div className="flex justify-between text-amber-300 mb-2">
                        <span>💰 Price per item:</span>
                        <span className="font-bold">{item?.price} SOL</span>
                      </div>
                      <div className="flex justify-between text-lg font-bold bg-gradient-to-r from-amber-400 to-amber-300 bg-clip-text text-transparent">
                        <span>🧮 Total Price:</span>
                        <span>{totalPrice} SOL</span>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-3">
                      <button
                        onClick={() => {
                          playButtonSound();
                          setShowQuantityPopup(true);
                        }}
                        className="flex-1 bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 text-white font-bold py-3 px-4 rounded-lg transition-all duration-200 transform hover:scale-105"
                      >
                        Mint Now
                      </button>
                      <button
                        onClick={() => {
                          playButtonSound();
                          setIsInWishlist(!isInWishlist);
                          // Add wishlist logic here
                        }}
                        className={`px-4 py-3 rounded-lg font-bold transition-all duration-200 ${
                          isInWishlist
                            ? "bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white"
                            : "bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white"
                        }`}
                      >
                        {isInWishlist ? "💔" : "💖"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column - Market Data - Compact */}
              <div className="lg:col-span-1">
                <div className="h-full">
                  {/* Market Stats - Compact */}
                  <div className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 p-4 rounded-lg shadow-lg border-2 border-slate-700/50 backdrop-blur-sm mb-4">
                    <h3 className="text-lg font-bold mb-3 bg-gradient-to-r from-purple-400 to-purple-300 bg-clip-text text-transparent">
                      📊 Market Stats
                    </h3>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-slate-300 text-sm">📈 Highest:</span>
                        <span className="text-green-400 font-bold text-sm">
                          {formatPrice(marketStats?.highestPrice || 0)} SOL
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-300 text-sm">📉 Lowest:</span>
                        <span className="text-red-400 font-bold text-sm">
                          {formatPrice(marketStats?.lowestPrice || 0)} SOL
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-300 text-sm">📋 Listings:</span>
                        <span className="text-amber-400 font-bold text-sm">{marketStats?.currentListings || 0}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-300 text-sm">💹 Volume:</span>
                        <span className="text-blue-400 font-bold text-sm">
                          {formatPrice(marketStats?.totalVolume || 0)} SOL
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Recent Sales - Compact */}
                  <div className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 p-4 rounded-lg shadow-lg border-2 border-slate-700/50 backdrop-blur-sm">
                    <h3 className="text-lg font-bold mb-3 bg-gradient-to-r from-green-400 to-green-300 bg-clip-text text-transparent">
                      🕒 Recent Sales
                    </h3>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {recentSales.length === 0 ? (
                        <div className="text-center text-slate-400 py-4">
                          <span className="text-2xl block mb-1">📊</span>
                          <span className="text-xs">No recent sales</span>
                        </div>
                      ) : (
                        recentSales.slice(0, 6).map((sale, index) => (
                          <div
                            key={index}
                            className="flex justify-between items-center p-2 bg-slate-700/20 rounded border border-slate-600/30"
                          >
                            <div>
                              <div className="text-xs text-slate-300">
                                {new Date(sale.timestamp * 1000).toLocaleDateString()}
                              </div>
                              <div className="text-xs text-green-300">{`${sale.buyer.slice(0, 4)}...${sale.buyer.slice(-4)}`}</div>
                            </div>
                            <div className="text-green-400 font-bold text-sm">{formatPrice(sale.price)} SOL</div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Quantity Purchase Modal */}
        {showQuantityPopup && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-gradient-to-br from-slate-800 to-slate-900 p-6 rounded-xl max-w-md w-full mx-4 border-2 border-amber-500/50">
              <h3 className="text-xl font-bold text-amber-400 mb-4 text-center">Confirm Mint</h3>

              <div className="bg-slate-700/30 p-4 rounded-lg mb-4">
                <div className="flex items-center space-x-3 mb-3">
                  <Image
                    src={item.imageUrl}
                    alt={item.name}
                    width={48}
                    height={48}
                    className="rounded border border-amber-500/30"
                  />
                  <div>
                    <h4 className="font-bold text-amber-300">{item.name}</h4>
                    <p className="text-slate-300 text-sm">Unit Price: {item.price} SOL</p>
                  </div>
                </div>

                <div className="flex items-center justify-between mb-3">
                  <span className="text-slate-300">Quantity:</span>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      className="bg-red-600 hover:bg-red-700 text-white w-8 h-8 rounded font-bold"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min="1"
                      max={item.quantity}
                      value={quantity}
                      onChange={handleQuantityChange}
                      className="bg-slate-700 border border-slate-600 text-amber-300 px-3 py-1 rounded w-16 text-center"
                    />
                    <button
                      onClick={() => setQuantity(Math.min(item.quantity, quantity + 1))}
                      className="bg-amber-600 hover:bg-amber-700 text-white w-8 h-8 rounded font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="border-t border-slate-600 pt-3">
                  <div className="flex justify-between text-lg font-bold text-amber-400">
                    <span>Total:</span>
                    <span>{totalPrice} SOL</span>
                  </div>
                </div>
              </div>

              {mintError && (
                <div className="bg-red-600/20 border border-red-500 text-red-300 p-3 rounded-lg mb-4">{mintError}</div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => {
                    playButtonSound();
                    if (item?.isUserListing) {
                      handleEnhancedPurchase();
                    } else {
                      handleResourcePurchase();
                    }
                  }}
                  className="flex-1 bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 text-white font-bold py-3 px-4 rounded-lg transition-all duration-200"
                >
                  ✅ Confirm Purchase
                </button>
                <button
                  onClick={() => {
                    playCloseSound();
                    setShowQuantityPopup(false);
                    setMintError(null);
                  }}
                  className="flex-1 bg-gradient-to-r from-gray-600 to-gray-700 hover:from-gray-700 hover:to-gray-800 text-white font-bold py-3 px-4 rounded-lg transition-all duration-200"
                >
                  ❌ Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Price Negotiation Modal - TODO: Update for Solana integration */}
        {showNegotiation && selectedListing && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-gray-800 p-6 rounded-lg max-w-md w-full mx-4">
              <h3 className="text-xl font-bold text-white mb-4">Price Negotiation</h3>
              <p className="text-gray-300 mb-4">
                Price negotiation will be available after Solana marketplace integration is complete.
              </p>
              <button
                onClick={() => {
                  playCloseSound();
                  setShowNegotiation(false);
                }}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
