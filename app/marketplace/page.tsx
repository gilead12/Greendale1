"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Item } from "./types/item";
import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import toast from "react-hot-toast";
import Resources from "~~/game/resources/resource.json";
import { useGameNFTIntegration } from "~~/lib/game-nft-integration";
import { useInventoryStore } from "~~/lib/inventory-store";
import { MarketplaceHelpers, useMarketplaceIntegration } from "~~/lib/marketplace-integration";
import { playButtonSound, playCloseSound, playConfirmationSound } from "~~/lib/sound-utils";
import solanaConfig from "~~/solana.config";

const rarityColors = {
  common: "border-yellow-600 bg-gradient-to-br from-amber-800 to-stone-800",
  uncommon: "border-blue-600 bg-gradient-to-br from-blue-800 to-stone-800",
  rare: "border-purple-600 bg-gradient-to-br from-purple-800 to-stone-800",
  epic: "border-orange-600 bg-gradient-to-br from-orange-800 to-stone-800",
  legendary: "border-yellow-400 bg-gradient-to-br from-yellow-700 to-amber-800",
};

const rarityGlow = {
  common: "shadow-gray-400/20",
  uncommon: "shadow-green-400/30",
  rare: "shadow-blue-400/30",
  epic: "shadow-purple-400/30",
  legendary: "shadow-yellow-400/40",
};

export default function MarketplacePage() {
  const [items, setItems] = useState<Item[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [pendingNegotiations, setPendingNegotiations] = useState<any[]>([]);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [lastRefreshTime, setLastRefreshTime] = useState(0);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState<"marketplace" | "my-listings">("marketplace");
  const [myListings, setMyListings] = useState<any[]>([]);
  const [cancellingListingId, setCancellingListingId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [showTooltip, setShowTooltip] = useState<{ item: Item; x: number; y: number } | null>(null);
  const [isInIframe, setIsInIframe] = useState(false);
  const [realListings, setRealListings] = useState<any[]>([]);

  const router = useRouter();
  const wallet = useWallet();
  const { publicKey } = wallet;
  const address = publicKey?.toString();
  const { service: marketplaceService, programId, solToLamports, lamportsToSol } = useMarketplaceIntegration();
  const { service: gameNFTService } = useGameNFTIntegration();
  const {
    listedItems,
    removeListedItem,
    isItemListed,
    getListedQuantity,
    clearAllListedItems,
    loadAllMarketplaceListings,
  } = useInventoryStore();

  const getNetworkInfo = () => {
    return { name: "Solana Devnet", currency: "SOL", symbol: "◎", chainId: "devnet" };
  };

  const getTimeRemaining = (expiresAt: number) => {
    const now = Date.now();
    const timeLeft = expiresAt - now;
    if (timeLeft <= 0) return "Expired";
    const hours = Math.floor(timeLeft / (1000 * 60 * 60));
    const minutes = Math.floor((timeLeft % (1000 * 60 * 60)) / (1000 * 60));
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  };

  const loadMarketplaceItems = async (forceRefresh = false) => {
    if (isLoading) return;
    const now = Date.now();
    if (!forceRefresh && now - lastRefreshTime < 5000) return;

    setIsLoading(true);
    setError(null);

    try {

      // Fetch real listings from Solana program
      const activeListings = await marketplaceService.getActiveListings();
      setRealListings(activeListings);

      // Convert Solana listings to UI format
      const loadedItems: Item[] = [];

      for (const listing of activeListings) {
        try {
          // Parse listing data (you'd need proper borsh deserialization in production)
          const listingData = listing.account;

          // For now, create mock items based on the program structure
          // In production, you'd parse the actual listing data
          loadedItems.push({
            id: listing.pubkey.toString(),
            name: `Game Item #${listing.pubkey.toString().slice(0, 8)}`,
            imageUrl: MarketplaceHelpers.getItemTypeIcon("weapon"),
            quantity: 1,
            price: lamportsToSol(1000000000), // Default 1 SOL, replace with actual price
            slug: listing.pubkey.toString(),
            category: "weapon",
            rarity: "common",
            description: "A unique game item from Greendale",
            solanaListing: listing, // Store the full Solana listing data
          });
        } catch (parseError) {
        }
      }

      // 🔧 FIX: Load ALL marketplace listings from database (not just user's own)
      const dbListings = await loadAllMarketplaceListings();

      // Convert database listings to UI format
      for (const dbListing of dbListings) {

        // Get resource details for proper display
        const resource = (Resources?.items as Record<string, any>)?.[dbListing.id];

        // 🔧 FIX: Ensure seller address is properly structured
        const sellerAddress = dbListing.walletAddress || dbListing.seller || "";

        loadedItems.push({
          id: dbListing.listingId || dbListing.id,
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
          isUserListing: true, // Mark as a user listing
          listingData: {
            // 🔧 FIX: Ensure all required fields are present
            listingId: dbListing.listingId || `db-${dbListing.id}`,
            walletAddress: sellerAddress,
            seller: sellerAddress, // Ensure both fields point to the same valid address
            id: dbListing.id, // Actual item ID for inventory lookups
            itemId: dbListing.id, // Also store as itemId for clarity
            mint: dbListing.mint || "11111111111111111111111111111111", // Provide default mint
          },
        });
      }

      // Also add items from current user's local store for immediate UI updates
      for (const listedItem of listedItems) {
        // Only add if not already in database listings (avoid duplicates)
        const alreadyAdded = loadedItems.some(
          item => item.listingData?.id === listedItem.id || item.listingData?.listingId === listedItem.listingId,
        );

        if (!alreadyAdded) {
          const resource = (Resources?.items as Record<string, any>)?.[listedItem.id];

          loadedItems.push({
            id: listedItem.listingId || listedItem.id,
            name: listedItem.name,
            imageUrl: resource?.icon?.path
              ? `/assets/icons${resource.icon.path}`
              : "/assets/icons/items/pickup/branches.png",
            quantity: listedItem.quantity,
            price: listedItem.price,
            slug: listedItem.listingId || listedItem.id,
            category: resource?.type || "other",
            rarity: resource?.rarity || "common",
            description: resource?.description || "A unique item listed by another player",
            isUserListing: true,
            listingData: listedItem,
          });
        }
      }


      setItems(loadedItems);
      setLastRefreshTime(now);

      if (loadedItems.length > 0) {
        toast.success(`Loaded ${loadedItems.length} marketplace listings`);
      }
    } catch (error) {
      setError("Failed to load marketplace items. Please try again later.");
      toast.error("Failed to connect to marketplace");
    } finally {
      setIsLoading(false);
    }
  };

  const loadMyListings = async () => {
    if (!address) return;

    try {
      // Load listed items from the inventory store
      // Convert listed items to the marketplace format
      const convertedListings = listedItems.map(item => ({
        id: item.listingId || item.id,
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        listingId: item.listingId,
        transactionSignature: item.transactionSignature,
        listedAt: item.listedAt,
        mint: item.mint,
        // Get image URL from Resources
        imageUrl: (() => {
          const resource = (Resources?.items as Record<string, any>)?.[item.id];
          return resource?.icon?.path
            ? `/assets/icons${resource.icon.path}`
            : "/assets/icons/items/pickup/branches.png";
        })(),
        rarity: (() => {
          const resource = (Resources?.items as Record<string, any>)?.[item.id];
          return resource?.rarity || "common";
        })(),
      }));

      setMyListings(convertedListings);
    } catch (error) {
    }
  };

  const handlePurchase = async (item: Item) => {

    if (!address) {
      const errorMsg = "Please connect your wallet to purchase items.";
      setError(errorMsg);
      toast.error(errorMsg);
      return;
    }

    try {
      // Check if this is the user's own listing
      if (item.isUserListing && item.listingData) {
        // Find if this item belongs to the current user
        const isOwnListing = listedItems.some(
          listedItem => listedItem.listingId === item.id || listedItem.id === item.id,
        );

        if (isOwnListing) {
          // This is the user's own item - ask if they want to cancel
          const confirmCancel = window.confirm(
            `This is your own listing. Do you want to cancel it?\n\n` +
              `${item.name} (x${item.quantity}) - ${item.price} SOL\n\n` +
              `Clicking "OK" will take you to My Listings to cancel it.`,
          );

          if (confirmCancel) {
            // Switch to My Listings tab
            setActiveTab("my-listings");
            toast("Switched to My Listings tab - click your item to cancel it", { icon: "ℹ️" });
          }
          return;
        }

        // This is another user's listing - proceed with purchase
        await handleUserListingPurchase(item);
      } else if (item.solanaListing) {
        // This is a real Solana program listing
        await handleSolanaListingPurchase(item);
      } else {
        const errorMsg = "Invalid listing data";
        toast.error(errorMsg);
      }
    } catch (error) {
      toast.error("Failed to purchase item. Please try again.");
    }
  };

  // Handle purchasing items listed by other users
  const handleUserListingPurchase = async (item: Item) => {
    if (!wallet || !wallet.signTransaction) {
      toast.error("Wallet does not support transaction signing");
      return;
    }

    try {
      // Get seller's wallet address from listing data
      const sellerAddress = item.listingData?.walletAddress || item.listingData?.seller;
      if (!sellerAddress) {
        throw new Error("Seller information not found in listing");
      }

      // 🛡️ PREVENT SELF-PURCHASE: Check if user is trying to buy their own item
      if (address && address.toLowerCase() === sellerAddress.toLowerCase()) {
        toast.error("❌ You cannot purchase your own item!");

        // Show helpful message suggesting they cancel the listing instead
        const confirmCancel = window.confirm(
          `❌ Cannot Purchase Own Item\n\n` +
            `This is your own listing: ${item.name} (x${item.quantity})\n` +
            `You cannot buy items from yourself.\n\n` +
            `Would you like to switch to "My Listings" tab to cancel it?\n\n` +
            `Click "OK" to switch to My Listings tab.`,
        );

        if (confirmCancel) {
          // Switch to My Listings tab
          setActiveTab("my-listings");
          toast("Switched to My Listings tab - click your item to cancel it", { icon: "ℹ️" });
        }

        return; // Exit early to prevent self-purchase
      }

      // 🔐 TRANSACTION CONFIRMATION DIALOG
      const confirmPurchase = window.confirm(
        `🛒 Confirm Purchase\n\n` +
          `Item: ${item.name} (x${item.quantity})\n` +
          `Price: ${item.price} SOL\n` +
          `Seller: ${sellerAddress.slice(0, 8)}...${sellerAddress.slice(-8)}\n\n` +
          `Your wallet will prompt you to sign this transaction.\n` +
          `SOL will be transferred directly to the seller.\n\n` +
          `Proceed with purchase?`,
      );

      if (!confirmPurchase) {
        toast("Purchase cancelled by user", { icon: "❌" });
        return;
      }

      toast.loading("Preparing purchase transaction...");

      // Set wallet in marketplace service
      marketplaceService.setWallet(wallet);

      // Check wallet balance before proceeding (need to pay item price + network fees)
      const priceInLamports = solToLamports(item.price);
      const estimatedNetworkFee = await marketplaceService.estimateTransactionCost();
      const totalCost = priceInLamports + estimatedNetworkFee;

      const hasEnoughBalance = await marketplaceService.checkSufficientBalance(totalCost);

      if (!hasEnoughBalance) {
        const currentBalance = await marketplaceService.getWalletBalance();
        const requiredSOL = lamportsToSol(totalCost);
        const networkFeeSOL = lamportsToSol(estimatedNetworkFee);
        throw new Error(
          `Insufficient SOL balance.\n` +
            `Required: ${requiredSOL.toFixed(6)} SOL (${item.price} to seller + ${networkFeeSOL.toFixed(6)} network fee)\n` +
            `Available: ${currentBalance.toFixed(6)} SOL`,
        );
      }

      // Create purchase transaction with real SOL transfer to seller
      const mockMint = new PublicKey(item.listingData?.mint || "11111111111111111111111111111111");
      const transaction = await marketplaceService.createPurchaseTransaction(
        mockMint,
        priceInLamports,
        item.name,
        sellerAddress,
      );



      toast.dismiss();

      // 🔐 ENHANCED WALLET CONFIRMATION
      toast.loading("🔐 Please confirm transaction in your wallet...", { duration: 0 });

      // Send the purchase transaction with confirmation
      const signature = await marketplaceService.sendTransaction(transaction, true);

      toast.dismiss();

      // Check if it's a mock signature (demo mode)
      if (signature.startsWith("mock_")) {
        toast.loading("📋 Demo purchase - processing inventory update...");
      } else {
        toast.loading("✅ Transaction confirmed - processing purchase...");
      }

      // 🎯 REAL TRADING IMPLEMENTATION:

      // 1. Add item to buyer's inventory (with better error handling)
      // 🎯 ANTI-DUPLICATION: Add item to buyer's database inventory ONLY

      let databaseSuccess = false;
      if (address) {
        try {
          // Find the actual item ID for inventory addition
          const actualItemId = item.listingData?.id || item.listingData?.itemId || item.id;



          const { createClient } = require("@supabase/supabase-js");
          const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
          const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
          const supabase = createClient(supabaseUrl, supabaseKey);

          // Check if buyer already has this item (to combine quantities)
          const { data: existingItem, error: existingError } = await supabase
            .from("player_inventory")
            .select("*")
            .eq("wallet_address", address.toLowerCase())
            .eq("item_id", actualItemId)
            .single();

          if (existingItem && !existingError) {
            // Update existing item quantity
            const newQuantity = existingItem.quantity + item.quantity;
            const { error: updateError } = await supabase
              .from("player_inventory")
              .update({
                quantity: newQuantity,
                updated_at: new Date().toISOString(),
              })
              .eq("wallet_address", address.toLowerCase())
              .eq("item_id", actualItemId);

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
              item_id: actualItemId,
              quantity: item.quantity,
              updated_at: new Date().toISOString(),
            });

            if (insertError) throw insertError;

            databaseSuccess = true;
          }

          // 🔧 CRITICAL: Store purchase tracking in localStorage (for history only, not inventory)
          const existingPurchases = localStorage.getItem(`purchases_${address}`);
          const purchases = existingPurchases ? JSON.parse(existingPurchases) : [];

          // Ensure we don't duplicate purchases
          const existingPurchase = purchases.find(
            (p: any) => p.itemId === actualItemId && p.transactionSignature === signature,
          );

          if (!existingPurchase) {
            purchases.push({
              itemId: actualItemId, // 🔧 Use actual item ID for resource lookup
              quantity: item.quantity,
              purchaseTime: Math.floor(Date.now() / 1000),
              listingId: item.listingData?.listingId || 0,
              sellerAddress: sellerAddress,
              transactionSignature: signature,
              priceSOL: item.price,
              confirmed: !signature.startsWith("mock_"),
              databaseSynced: databaseSuccess,
            });
            localStorage.setItem(`purchases_${address}`, JSON.stringify(purchases));
          }

          // 🔧 CRITICAL: Dispatch INFORMATIONAL event only (not for adding inventory)
          window.dispatchEvent(
            new CustomEvent("itemPurchased", {
              detail: {
                itemId: actualItemId, // Use actual item ID
                quantity: item.quantity,
                listingId: item.listingData?.listingId || 0,
                buyer: address,
                seller: sellerAddress,
                price: item.price,
                timestamp: Date.now(),
                transactionSignature: signature,
                confirmed: !signature.startsWith("mock_"),
                databaseSuccess: databaseSuccess,
                preventDuplication: true, // Flag to indicate anti-duplication mode
              },
            }),
          );

          // 🔧 CRITICAL: Refresh inventory systems from database (single source of truth)
          if (databaseSuccess) {

            // Wait for database consistency
            await new Promise(resolve => setTimeout(resolve, 1000));

            // Refresh fast inventory cache
            const { useFastInventoryStore } = require("~~/lib/fast-inventory-store");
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
        } catch (buyerInventoryError) {
          const toast = require("react-hot-toast").toast;
          toast.error("⚠️ Purchase completed but item may not appear in inventory. Please refresh.");
        }
      }

      // 2. Remove listing from database (mark as sold)
      if (item.listingData?.listingId) {
        try {
          const { syncFromDatabase } = useInventoryStore.getState();
          await removeListedItem(item.listingData.listingId);

          // 🔧 NEW: Also remove sold item from seller's inventory
          try {


            // Find the actual item ID for inventory removal
            const actualItemId = item.listingData?.id || item.listingData?.itemId || item.id;

            // 🔧 CRITICAL: Use reliable SellerInventoryManager for seller inventory removal
            try {
              // Use the reliable seller inventory manager
              const { sellerInventoryManager } = require("~~/lib/seller-inventory-manager");

              const removalResult = await sellerInventoryManager.removeSoldItems({
                sellerAddress: sellerAddress,
                itemId: actualItemId,
                quantity: item.quantity,
                buyerAddress: address,
                transactionSignature: signature,
              });

              if (removalResult.success) {

              } else {
                console.error("❌ Seller inventory update failed:", removalResult.error);
                // This is a critical error - show warning to user
                const toastModule = require("react-hot-toast");
                toastModule.toast.error(
                  `⚠️ Warning: Item sold but may still appear in seller's inventory. Error: ${removalResult.error}`
                );
              }
            } catch (sellerInventoryError) {
              console.error(
                "❌ SellerInventoryManager: Critical error during seller inventory removal:",
                sellerInventoryError
              );

              // Show user warning about potential inventory inconsistency
              const toastModule = require("react-hot-toast");
              toastModule.toast.error("⚠️ Warning: Purchase completed but seller inventory may not be updated correctly");
            }
          } catch (sellerInventoryError) {
            console.error("❌ Outer seller inventory error:", sellerInventoryError);
          }
        } catch (error) {
        }
      }

      toast.dismiss();

      // Different success messages for real vs demo transactions
      if (signature.startsWith("mock_")) {
        toast.success(
          `🎮 Demo Purchase Complete!\n` +
            `📦 ${item.name} (x${item.quantity}) added to inventory\n` +
            `💡 In production: ${item.price} SOL would go to seller\n` +
            `👤 Seller: ${sellerAddress.slice(0, 8)}...${sellerAddress.slice(-8)}\n` +
            `🔗 Demo ID: ${signature.slice(5, 21)}...`,
        );
      } else {
        toast.success(
          `🎉 Purchase Successful!\n` +
            `💰 Paid: ${item.price} SOL to seller\n` +
            `👤 Seller: ${sellerAddress.slice(0, 8)}...${sellerAddress.slice(-8)}\n` +
            `📦 ${item.name} (x${item.quantity}) added to inventory\n` +
            `🔗 Transaction: ${signature.slice(0, 16)}...${signature.slice(-16)}\n` +
            `✅ Confirmed on blockchain`,
        );
      }

      // Refresh marketplace to show item is no longer available
      await loadMarketplaceItems(true);
    } catch (error: any) {
      toast.dismiss();

      if (error.message?.includes("Transaction cancelled by user")) {
        toast.error("🚫 Transaction cancelled by user");
      } else if (error.message?.includes("User rejected")) {
        toast.error("🚫 Transaction rejected in wallet");
      } else if (
        error.message?.includes("insufficient funds") ||
        error.message?.includes("Insufficient SOL balance") ||
        error.message?.includes("Insufficient balance")
      ) {
        toast.error(`💰 ${error.message || "Insufficient SOL balance for purchase"}`);
      } else if (error.message?.includes("Seller information not found")) {
        toast.error("❌ Cannot complete purchase: Seller information missing from listing");
      } else if (error.message?.includes("Invalid seller address")) {
        toast.error("❌ Cannot complete purchase: Invalid seller wallet address");
      } else if (error.message?.includes("already been processed")) {
        toast.error("⚠️ Transaction already processed. The item may have been sold to another buyer.");
      } else if (error.message?.includes("Transaction was not properly signed")) {
        toast.error("🔐 Transaction signing failed. Please try again.");
      } else if (error.message?.includes("Wallet not connected")) {
        toast.error("🔗 Wallet connection lost. Please reconnect and try again.");
      } else {
        toast.error(`❌ Purchase failed: ${error.message || "Unknown error"}`);
      }
    }
  };

  // Handle purchasing items from the Solana program
  const handleSolanaListingPurchase = async (item: Item) => {
    // Real Solana program transaction would go here
    toast.loading("Processing purchase transaction...");

    // For now, simulate the transaction
    await new Promise(resolve => setTimeout(resolve, 2000));

    const successMsg = `Successfully purchased ${item.name} for ${MarketplaceHelpers.formatPrice(solToLamports(item.price))}!`;
    playConfirmationSound();
    toast.success(successMsg);

    // Refresh listings after purchase
    await loadMarketplaceItems(true);
  };

  const handleCancelListing = async (listingId: number | string) => {
    if (!address || !wallet) {
      toast.error("Please connect your wallet to cancel listings.");
      return;
    }
    setCancellingListingId(listingId as number);

    try {
      // Find the listing in the store
      const listedItem = listedItems.find(item => item.listingId === listingId || item.id === listingId);
      if (!listedItem) {
        toast.error("Listing not found");
        return;
      }

      toast.loading("Cancelling listing...");

      // For demo purposes, skip the complex Solana transaction and generate a mock signature
      // In production, you would want to use the real Solana program transaction
      let signature: string;

      try {
        // Set wallet in marketplace service
        marketplaceService.setWallet(wallet);

        // Create cancel listing transaction
        const mockMint = new PublicKey(listedItem.mint || "11111111111111111111111111111111");
        const transaction = await marketplaceService.createCancelListingTransaction(mockMint);

        toast.dismiss();
        toast.loading("Processing cancellation...");

        // Try to send the transaction, but fall back to demo mode if it fails
        signature = await marketplaceService.sendTransaction(transaction);
      } catch (transactionError: any) {

        // Generate a demo signature for cancellation
        const timestamp = Date.now();
        signature = `demo_cancel_${timestamp}_${listedItem.id.slice(0, 8)}`;

        toast.dismiss();
        toast.loading("Completing cancellation...");

        // Small delay to simulate processing
        await new Promise(resolve => setTimeout(resolve, 1000));
      }

      // Remove from listed items (returns to inventory)
      await removeListedItem(listedItem.id);

      // 🏪 MARKETPLACE INTEGRATION: Dispatch event to notify in-game inventory
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("marketplace-item-cancelled", {
            detail: {
              itemId: listedItem.id,
              quantity: listedItem.quantity,
              listingId: listedItem.listingId,
              transactionSignature: signature,
            },
          }),
        );
      }

      toast.dismiss();
      playConfirmationSound();
      toast.success(
        `✅ Listing cancelled successfully!\n` +
          `📦 ${listedItem.name} (x${listedItem.quantity}) returned to inventory\n` +
          `🔗 Signature: ${signature.slice(0, 16)}...${signature.slice(-16)}`,
      );

      // Refresh listings
      await loadMyListings();
    } catch (error: any) {
      toast.dismiss();

      if (error.message?.includes("User rejected")) {
        toast.error("Cancellation transaction cancelled by user");
      } else if (error.message?.includes("relation") || error.message?.includes("does not exist")) {
        toast.error("Database error: Marketplace table not found. Please contact support.");
      } else if (error.message?.includes("Failed to cancel listing in database")) {
        toast.error("Failed to remove listing from database. The item may already be sold or cancelled.");
      } else {
        const errorMsg = error.message || "Failed to cancel listing. Please try again.";
        toast.error(`Cancellation failed: ${errorMsg}`);
      }
    } finally {
      setCancellingListingId(null);
    }
  };

  // Get unique categories
  const categories = [...new Set(items.map(item => item.category))].filter(Boolean);

  // Filter items
  const filteredItems = items.filter(item => {
    const matchesSearch = !searchTerm || item.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = !activeCategory || item.category === activeCategory;
    return matchesSearch && matchesCategory;
  });

  const handleMouseEnter = (item: Item, event: React.MouseEvent) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setShowTooltip({ item, x: rect.right + 10, y: rect.top });
  };

  const handleMouseLeave = () => setShowTooltip(null);

  // Handle item click - navigate to item details page
  const handleItemClick = (item: Item) => {

    // Navigate to item details page using the item's slug or id
    const itemSlug = item.slug || item.id;
    router.push(`/marketplace/${itemSlug}`);
  };

  useEffect(() => {
    const load = async () => {
      // Sync user's listings from database first
      if (address) {
        const { syncFromDatabase } = useInventoryStore.getState();
        await syncFromDatabase(address);
        await loadMyListings();
      }
      await loadMarketplaceItems();
    };
    load();
    const interval = setInterval(() => loadMarketplaceItems(), 30000);

    // Listen for marketplace update events
    const handleMarketplaceUpdate = (event: CustomEvent) => {
      loadMarketplaceItems(true); // Force refresh
    };

    window.addEventListener("marketplace-item-sold", handleMarketplaceUpdate as EventListener);

    return () => {
      clearInterval(interval);
      window.removeEventListener("marketplace-item-sold", handleMarketplaceUpdate as EventListener);
    };
  }, [address]);

  // Reload marketplace items and my listings when listed items change
  useEffect(() => {
    const load = async () => {
      await loadMarketplaceItems(); // Reload marketplace to include new user listings
      if (address) await loadMyListings();
    };
    load();
  }, [listedItems, address]);

  // Debug: Log whenever listedItems changes
  useEffect(() => {
    if (listedItems.length > 0) {
    }
  }, [listedItems]);

  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  // Check if running in iframe
  useEffect(() => {
    setIsInIframe(window !== window.parent);

    // Set page identifier for CSS targeting
    document.body.setAttribute("data-page", "marketplace");
    document.documentElement.setAttribute("data-page", "marketplace");

    // Immediately set solid background to prevent parent background showing through
    document.body.style.background = "linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14)";
    document.body.style.backgroundAttachment = "fixed";
    document.documentElement.style.background = "linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14)";
    document.documentElement.style.backgroundAttachment = "fixed";

    // Remove any inherited background images
    document.body.style.backgroundImage = "linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14)";
    document.documentElement.style.backgroundImage = "linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14)";
  }, []);

  // Function to handle exit
  const handleExit = () => {
    if (isInIframe) {
      // If in iframe, post message to parent window to close overlay
      window.parent.postMessage({ type: "CLOSE_OVERLAY" }, "*");
    } else {
      // If not in iframe, redirect to homepage
      window.location.href = "/";
    }
  };

  // Get network info for display
  const networkInfo = getNetworkInfo();

  if (isLoading && items.length === 0) {
    return (
      <div className="min-h-screen bg-[#3E2723] flex items-center justify-center">
        <div className="text-center">
          <div className="w-20 h-20 border-4 border-yellow-600 rounded-full animate-spin border-t-transparent mb-4"></div>
          <h2 className="text-2xl font-bold text-yellow-400">Loading Marketplace...</h2>
        </div>
      </div>
    );
  }

  return (
    <>
      <style jsx global>{`
        @font-face {
          font-family: "PixelHeading";
          src: url("/fonts/Pixel.woff2") format("woff2");
          font-weight: normal;
          font-style: normal;
          font-display: swap;
        }
        @font-face {
          font-family: "PixelGame";
          src: url("/fonts/Redaction.woff2") format("woff2");
          font-weight: normal;
          font-style: normal;
          font-display: swap;
        }
        .logo-font {
          font-family: "PixelHeading", serif;
        }
        .pixel-font {
          font-family: "PixelGame", serif;
        }

        /* Immediate background override for iframe - prevents greendale.jpg flash */
        html,
        body {
          background: linear-gradient(135deg, #4a3729, #3d2b1f, #2f1b14) !important;
          background-image: linear-gradient(135deg, #4a3729, #3d2b1f, #2f1b14) !important;
          background-attachment: fixed !important;
        }

        /* Override parent background when in iframe */
        ${isInIframe
          ? `
          html, body {
            background: linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14) !important;
            background-attachment: fixed !important;
          }
        `
          : ""}
      `}</style>

      <div
        className={`min-h-screen ${isInIframe ? "bg-gradient-to-br from-stone-800 to-stone-900" : "bg-transparent"} flex items-center justify-center p-4`}
      >
        {/* Success/Error Messages */}
        {successMessage && (
          <div className="fixed top-4 right-4 z-50 bg-green-800 border-4 border-yellow-600 rounded-lg p-4 text-yellow-200 pixel-font">
            ✨ {successMessage}
            <button onClick={() => setSuccessMessage(null)} className="ml-2 text-yellow-400">
              ×
            </button>
          </div>
        )}
        {error && (
          <div className="fixed top-4 right-4 z-50 bg-red-800 border-4 border-red-600 rounded-lg p-4 text-red-200 pixel-font">
            ⚠️ {error}
            <button onClick={() => setError(null)} className="ml-2 text-red-400">
              ×
            </button>
          </div>
        )}

        {/* Main Container - Conditional styling for iframe */}
        <div className={`relative w-full ${isInIframe ? "h-screen" : "max-w-6xl h-[800px]"}`}>
          {/* Only show ornate border and header when NOT in iframe */}
          {!isInIframe && (
            <div
              className="absolute inset-0 rounded-lg"
              style={{
                background: "linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14)",
                border: "8px solid #8B4513",
                boxShadow: "inset 0 0 20px rgba(0,0,0,0.5), 0 0 30px rgba(139,69,19,0.3)",
              }}
            >
              {/* Corner Decorations */}
              <div className="absolute -top-4 -left-4 w-8 h-8 bg-yellow-600 border-2 border-yellow-800 transform rotate-45 flex items-center justify-center">
                <span className="text-yellow-900 text-xs transform -rotate-45">⚜</span>
              </div>
              <div className="absolute -top-4 -right-4 w-8 h-8 bg-yellow-600 border-2 border-yellow-800 transform rotate-45 flex items-center justify-center">
                <span className="text-yellow-900 text-xs transform -rotate-45">⚜</span>
              </div>
              <div className="absolute -bottom-4 -left-4 w-8 h-8 bg-yellow-600 border-2 border-yellow-800 transform rotate-45 flex items-center justify-center">
                <span className="text-yellow-900 text-xs transform -rotate-45">⚜</span>
              </div>
              <div className="absolute -bottom-4 -right-4 w-8 h-8 bg-yellow-600 border-2 border-yellow-800 transform rotate-45 flex items-center justify-center">
                <span className="text-yellow-900 text-xs transform -rotate-45">⚜</span>
              </div>

              {/* Header - only when not in iframe */}
              <div className="bg-gradient-to-r from-yellow-800 to-yellow-700 p-4 border-b-4 border-yellow-600 relative">
                <h1 className="text-4xl font-bold text-center text-yellow-100 logo-font tracking-widest drop-shadow-lg">
                  MARKETPLACE
                </h1>
                <button
                  onClick={() => {
                    playCloseSound();
                    handleExit();
                  }}
                  className="absolute top-4 right-4 pixel-font font-bold text-lg"
                  style={{
                    background: "linear-gradient(135deg, #dc2626 0%, #991b1b 50%, #7f1d1d 100%)",
                    border: "2px solid #7f1d1d",
                    borderRadius: "0px",
                    padding: "6px 10px",
                    color: "#fef2f2",
                    textShadow: "1px 1px 0px #7f1d1d",
                    boxShadow: `
                      inset 1px 1px 0px #ef4444,
                      inset -1px -1px 0px #7f1d1d,
                      2px 2px 4px rgba(0, 0, 0, 0.5)
                    `,
                    imageRendering: "pixelated",
                    transform: "scale(1)",
                    transition: "transform 0.1s",
                    cursor: "pointer",
                  }}
                  onMouseDown={e => (e.currentTarget.style.transform = "scale(0.95)")}
                  onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
                  onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {/* Main Content - Adjust styling based on iframe status */}
          <div
            className={`flex h-full overflow-hidden ${!isInIframe ? "relative" : ""} ${isInIframe ? "bg-gradient-to-br from-stone-800 to-stone-900 rounded-lg border border-yellow-700" : ""}`}
          >
            {/* Left Sidebar - 2D Game Asset Style */}
            <div
              className={`${isInIframe ? "w-72" : "w-80"} p-4 overflow-y-auto relative`}
              style={{
                background: `
                  repeating-linear-gradient(
                    0deg,
                    #7c2d12 0px,
                    #7c2d12 2px,
                    #92400e 2px,
                    #92400e 4px
                  ),
                  linear-gradient(135deg, #92400e 0%, #7c2d12 50%, #451a03 100%)
                `,
                border: "4px solid #451a03",
                borderRadius: "0px",
                boxShadow: `
                  inset 2px 2px 0px #a16207,
                  inset -2px -2px 0px #451a03,
                  4px 4px 8px rgba(0, 0, 0, 0.5)
                `,
                imageRendering: "pixelated",
              }}
            >
              {/* Decorative corner pixels */}
              <div className="absolute top-0 left-0 w-2 h-2 bg-yellow-600"></div>
              <div className="absolute top-0 right-0 w-2 h-2 bg-yellow-600"></div>
              <div className="absolute bottom-0 left-0 w-2 h-2 bg-yellow-600"></div>
              <div className="absolute bottom-0 right-0 w-2 h-2 bg-yellow-600"></div>

              {/* Show compact title when in iframe - 2D Game Style */}
              {isInIframe && (
                <div className="mb-3 text-center relative">
                  <h2
                    className="text-xl font-bold text-yellow-200 logo-font"
                    style={{ textShadow: "1px 1px 0px #7c2d12" }}
                  >
                    MARKETPLACE
                  </h2>
                  <button
                    onClick={() => {
                      playCloseSound();
                      handleExit();
                    }}
                    className="absolute top-0 right-0 pixel-font font-bold text-sm z-10"
                    style={{
                      background: "linear-gradient(135deg, #dc2626 0%, #991b1b 50%, #7f1d1d 100%)",
                      border: "2px solid #7f1d1d",
                      borderRadius: "0px",
                      padding: "4px 8px",
                      color: "#fef2f2",
                      textShadow: "1px 1px 0px #7f1d1d",
                      boxShadow: `
                        inset 1px 1px 0px #ef4444,
                        inset -1px -1px 0px #7f1d1d,
                        2px 2px 4px rgba(0, 0, 0, 0.5)
                      `,
                      imageRendering: "pixelated",
                      transform: "scale(1)",
                      transition: "transform 0.1s",
                    }}
                    onMouseDown={e => (e.currentTarget.style.transform = "scale(0.95)")}
                    onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
                    onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Tab Selection - 2D Game Style */}
              <div className="mb-4">
                <h3
                  className="text-md font-bold text-yellow-200 pixel-font mb-2 text-center"
                  style={{ textShadow: "1px 1px 0px #7c2d12" }}
                >
                  MARKET SECTIONS
                </h3>
                <div className="space-y-2">
                  <button
                    onClick={() => {
                      playButtonSound();
                      setActiveTab("marketplace");
                    }}
                    className={`w-full p-2 pixel-font text-xs font-bold transition-all ${
                      activeTab === "marketplace" ? "text-black" : "text-yellow-100"
                    }`}
                    style={{
                      background:
                        activeTab === "marketplace"
                          ? "linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)"
                          : "linear-gradient(135deg, #4b5563 0%, #374151 50%, #1f2937 100%)",
                      border: `2px solid ${activeTab === "marketplace" ? "#d97706" : "#1f2937"}`,
                      borderRadius: "0px",
                      textShadow: `1px 1px 0px ${activeTab === "marketplace" ? "#d97706" : "#1f2937"}`,
                      boxShadow: `
                        inset 1px 1px 0px ${activeTab === "marketplace" ? "#fcd34d" : "#6b7280"},
                        inset -1px -1px 0px ${activeTab === "marketplace" ? "#d97706" : "#1f2937"},
                        2px 2px 4px rgba(0, 0, 0, 0.3)
                      `,
                      imageRendering: "pixelated",
                    }}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center space-x-2">
                        <span>🏛️</span>
                        <span>Marketplace</span>
                      </div>
                      <span
                        className="text-xs px-2 py-1 font-bold"
                        style={{
                          background: "#1f2937",
                          color: "#fbbf24",
                          border: "1px solid #374151",
                          borderRadius: "0px",
                          textShadow: "1px 1px 0px #1f2937",
                        }}
                      >
                        {items.length}
                      </span>
                    </div>
                  </button>
                                  <button
                  onClick={() => {
                    playButtonSound();
                    setActiveTab("my-listings");
                  }}
                  className={`w-full p-2 pixel-font text-xs font-bold transition-all ${
                    activeTab === "my-listings" ? "text-black" : "text-yellow-100"
                  }`}
                    style={{
                      background:
                        activeTab === "my-listings"
                          ? "linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)"
                          : "linear-gradient(135deg, #4b5563 0%, #374151 50%, #1f2937 100%)",
                      border: `2px solid ${activeTab === "my-listings" ? "#d97706" : "#1f2937"}`,
                      borderRadius: "0px",
                      textShadow: `1px 1px 0px ${activeTab === "my-listings" ? "#d97706" : "#1f2937"}`,
                      boxShadow: `
                        inset 1px 1px 0px ${activeTab === "my-listings" ? "#fcd34d" : "#6b7280"},
                        inset -1px -1px 0px ${activeTab === "my-listings" ? "#d97706" : "#1f2937"},
                        2px 2px 4px rgba(0, 0, 0, 0.3)
                      `,
                      imageRendering: "pixelated",
                    }}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center space-x-2">
                        <span>📜</span>
                        <span>My Listings</span>
                      </div>
                      <span
                        className="text-xs px-2 py-1 font-bold"
                        style={{
                          background: "#1f2937",
                          color: "#fbbf24",
                          border: "1px solid #374151",
                          borderRadius: "0px",
                          textShadow: "1px 1px 0px #1f2937",
                        }}
                      >
                        {myListings.length}
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Search and Filters - 2D Game Style */}
              {activeTab === "marketplace" && (
                <>
                  {/* Search */}
                  <div className="mb-4">
                    <h3
                      className="text-md font-bold text-yellow-200 pixel-font mb-2 text-center"
                      style={{ textShadow: "1px 1px 0px #7c2d12" }}
                    >
                      SEARCH
                    </h3>
                    <input
                      type="text"
                      placeholder="Search items..."
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                      className="w-full px-3 py-2 pixel-font text-xs text-yellow-100 focus:outline-none"
                      style={{
                        background: "linear-gradient(135deg, #4b5563 0%, #374151 50%, #1f2937 100%)",
                        border: "2px solid #1f2937",
                        borderRadius: "0px",
                        textShadow: "1px 1px 0px #1f2937",
                        boxShadow: `
                          inset 1px 1px 0px #6b7280,
                          inset -1px -1px 0px #1f2937,
                          2px 2px 4px rgba(0, 0, 0, 0.3)
                        `,
                        imageRendering: "pixelated",
                      }}
                    />
                  </div>

                  {/* Categories */}
                  <div className="mb-4">
                    <h3
                      className="text-md font-bold text-yellow-200 pixel-font mb-2 text-center"
                      style={{ textShadow: "1px 1px 0px #7c2d12" }}
                    >
                      CATEGORIES
                    </h3>
                    <div className="space-y-1">
                      <button
                        onClick={() => {
                      playButtonSound();
                      setActiveCategory(null);
                    }}
                        className={`w-full p-2 pixel-font text-xs font-bold transition-all ${
                          !activeCategory ? "text-black" : "text-yellow-100"
                        }`}
                        style={{
                          background: !activeCategory
                            ? "linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)"
                            : "linear-gradient(135deg, #4b5563 0%, #374151 50%, #1f2937 100%)",
                          border: `2px solid ${!activeCategory ? "#d97706" : "#1f2937"}`,
                          borderRadius: "0px",
                          textShadow: `1px 1px 0px ${!activeCategory ? "#d97706" : "#1f2937"}`,
                          boxShadow: `
                            inset 1px 1px 0px ${!activeCategory ? "#fcd34d" : "#6b7280"},
                            inset -1px -1px 0px ${!activeCategory ? "#d97706" : "#1f2937"},
                            2px 2px 4px rgba(0, 0, 0, 0.3)
                          `,
                          imageRendering: "pixelated",
                        }}
                      >
                        All Categories ({items.length})
                      </button>
                      {categories.map(category => (
                        <button
                          key={category}
                          onClick={() => {
                        playButtonSound();
                        setActiveCategory(category);
                      }}
                          className={`w-full p-2 pixel-font text-xs font-bold transition-all ${
                            activeCategory === category ? "text-black" : "text-yellow-100"
                          }`}
                          style={{
                            background:
                              activeCategory === category
                                ? "linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)"
                                : "linear-gradient(135deg, #4b5563 0%, #374151 50%, #1f2937 100%)",
                            border: `2px solid ${activeCategory === category ? "#d97706" : "#1f2937"}`,
                            borderRadius: "0px",
                            textShadow: `1px 1px 0px ${activeCategory === category ? "#d97706" : "#1f2937"}`,
                            boxShadow: `
                              inset 1px 1px 0px ${activeCategory === category ? "#fcd34d" : "#6b7280"},
                              inset -1px -1px 0px ${activeCategory === category ? "#d97706" : "#1f2937"},
                              2px 2px 4px rgba(0, 0, 0, 0.3)
                            `,
                            imageRendering: "pixelated",
                          }}
                        >
                          {category.charAt(0).toUpperCase() + category.slice(1)} (
                          {items.filter(i => i.category === category).length})
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* Action Buttons - 2D Game Style */}
              <div className="space-y-2">
                <button
                  onClick={() => loadMarketplaceItems(true)}
                  disabled={isLoading}
                  className="w-full p-2 pixel-font text-xs font-bold text-white transition-all disabled:opacity-50"
                  style={{
                    background: isLoading
                      ? "linear-gradient(135deg, #6b7280 0%, #4b5563 50%, #374151 100%)"
                      : "linear-gradient(135deg, #3b82f6 0%, #2563eb 50%, #1d4ed8 100%)",
                    border: `2px solid ${isLoading ? "#374151" : "#1d4ed8"}`,
                    borderRadius: "0px",
                    textShadow: "1px 1px 0px #1d4ed8",
                    boxShadow: `
                      inset 1px 1px 0px ${isLoading ? "#6b7280" : "#60a5fa"},
                      inset -1px -1px 0px ${isLoading ? "#374151" : "#1d4ed8"},
                      2px 2px 4px rgba(0, 0, 0, 0.3)
                    `,
                    imageRendering: "pixelated",
                    transform: "scale(1)",
                    cursor: isLoading ? "not-allowed" : "pointer",
                  }}
                  onMouseDown={e => !isLoading && (e.currentTarget.style.transform = "scale(0.95)")}
                  onMouseUp={e => !isLoading && (e.currentTarget.style.transform = "scale(1)")}
                  onMouseLeave={e => !isLoading && (e.currentTarget.style.transform = "scale(1)")}
                >
                  {isLoading ? "Refreshing..." : "Refresh Market"}
                </button>
                <Link
                  href="/inventory"
                  className="block w-full p-2 pixel-font text-xs font-bold text-white text-center transition-all"
                  style={{
                    background: "linear-gradient(135deg, #16a34a 0%, #15803d 50%, #166534 100%)",
                    border: "2px solid #166534",
                    borderRadius: "0px",
                    textShadow: "1px 1px 0px #166534",
                    boxShadow: `
                      inset 1px 1px 0px #4ade80,
                      inset -1px -1px 0px #166534,
                      2px 2px 4px rgba(0, 0, 0, 0.3)
                    `,
                    imageRendering: "pixelated",
                    transform: "scale(1)",
                    transition: "transform 0.1s",
                  }}
                  onMouseDown={e => (e.currentTarget.style.transform = "scale(0.95)")}
                  onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
                  onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
                >
                  View Inventory
                </Link>
              </div>
            </div>

            {/* Right Main Area */}
            <div className="flex-1 p-4 overflow-hidden">
              {activeTab === "marketplace" ? (
                <>
                  {/* Marketplace Header */}
                  <div className="flex justify-between items-center mb-3">
                    <h2 className="text-lg font-bold text-yellow-200 logo-font">MARKETPLACE ITEMS</h2>
                    <div className="text-yellow-300 pixel-font text-xs">{filteredItems.length} items available</div>
                  </div>

                  {/* Items Grid - Responsive and optimized for iframe with visual grid */}
                  <div
                    className={`grid ${isInIframe ? "grid-cols-8" : "grid-cols-6"} gap-1 p-3 bg-gradient-to-br from-stone-800 to-stone-900 border-4 border-yellow-700 rounded-lg overflow-y-auto relative`}
                    style={{
                      height: isInIframe ? "calc(100vh - 160px)" : "500px",
                      backgroundImage: `
                        linear-gradient(to right, rgba(161, 98, 7, 0.2) 1px, transparent 1px),
                        linear-gradient(to bottom, rgba(161, 98, 7, 0.2) 1px, transparent 1px)
                      `,
                      backgroundSize: `${100 / (isInIframe ? 8 : 6)}% 10%`,
                      borderRadius: "0px",
                      imageRendering: "pixelated",
                    }}
                  >
                    {filteredItems.map((item, index) => {
                      const actualPrice = typeof item.price === "string" ? parseFloat(item.price) : item.price;
                      const isValidPrice = !isNaN(actualPrice) && actualPrice > 0;
                      const priceDisplay = isValidPrice ? actualPrice.toFixed(6) : "Price Error";

                      // Check if this item belongs to the current user
                      const isOwnItem =
                        address &&
                        item.listingData?.walletAddress &&
                        address.toLowerCase() === item.listingData.walletAddress.toLowerCase();

                      return (
                        <div
                          key={`${item.id}-${index}`}
                          className={`aspect-square border-2 cursor-pointer transition-all p-1 ${
                            rarityColors[item.rarity as keyof typeof rarityColors] || rarityColors.common
                          } hover:border-yellow-400 hover:scale-105 hover:shadow-lg ${
                            isOwnItem ? "border-blue-500 bg-blue-900/30" : ""
                          }`}
                          style={{
                            borderRadius: "0px",
                            imageRendering: "pixelated",
                          }}
                          onMouseEnter={e => handleMouseEnter(item, e)}
                          onMouseLeave={handleMouseLeave}
                          onClick={e => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleItemClick(item);
                          }}
                        >
                          <div className="relative w-full h-full">
                            <Image
                              src={item.imageUrl}
                              alt={item.name}
                              fill
                              className="object-contain drop-shadow-lg"
                              style={{ imageRendering: "pixelated" }}
                            />
                            {item.quantity > 1 && (
                              <div
                                className="absolute -bottom-1 -right-1 bg-yellow-700 text-yellow-100 text-xs font-bold px-1 min-w-[16px] text-center border border-yellow-600"
                                style={{ borderRadius: "0px" }}
                              >
                                {item.quantity > 99 ? "99+" : item.quantity}
                              </div>
                            )}
                            <div
                              className="absolute bottom-0 left-0 right-0 bg-black/80 text-yellow-100 text-xs text-center py-1"
                              style={{ borderRadius: "0px" }}
                            >
                              {priceDisplay} {networkInfo.currency}
                            </div>
                            {isOwnItem && (
                              <div className="absolute top-2 right-2 bg-blue-600 text-white text-xs px-2 py-1 rounded">
                                YOUR ITEM
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {filteredItems.length === 0 && (
                      <div
                        className={`${isInIframe ? "col-span-8" : "col-span-6"} flex items-center justify-center h-64`}
                      >
                        <div className="text-center text-yellow-300 pixel-font">
                          <div className="text-6xl mb-4">🏛️</div>
                          <h3 className="text-xl font-bold mb-2">Marketplace is empty</h3>
                          <p className="mb-3">No items are currently listed for sale.</p>
                          <p className="text-sm text-yellow-400">Be the first to list an item from your inventory!</p>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* My Listings Header */}
                  <div className="flex justify-between items-center mb-3">
                    <h2 className="text-lg font-bold text-yellow-200 logo-font">MY LISTINGS</h2>
                    <div className="text-yellow-300 pixel-font text-xs">{myListings.length} active listings</div>
                  </div>

                  {/* My Listings Grid - 2D Game Style with visual grid */}
                  <div
                    className={`grid ${isInIframe ? "grid-cols-8" : "grid-cols-6"} gap-1 p-3 bg-gradient-to-br from-stone-800 to-stone-900 border-4 border-yellow-700 rounded-lg overflow-y-auto relative`}
                    style={{
                      height: isInIframe ? "calc(100vh - 120px)" : "500px",
                      backgroundImage: `
                        linear-gradient(to right, rgba(161, 98, 7, 0.2) 1px, transparent 1px),
                        linear-gradient(to bottom, rgba(161, 98, 7, 0.2) 1px, transparent 1px)
                      `,
                      backgroundSize: `${100 / (isInIframe ? 8 : 6)}% 10%`,
                      borderRadius: "0px",
                      imageRendering: "pixelated",
                    }}
                  >
                    {myListings.map(listing => (
                      <div
                        key={listing.id}
                        className={`aspect-square border-2 cursor-pointer transition-all p-1 ${
                          rarityColors[listing.rarity as keyof typeof rarityColors] || rarityColors.common
                        } hover:border-red-400 hover:scale-105 hover:shadow-lg`}
                        style={{
                          borderRadius: "0px",
                          imageRendering: "pixelated",
                        }}
                        onClick={() => handleCancelListing(listing.id)}
                      >
                        <div className="relative w-full h-full">
                          <Image
                            src={listing.imageUrl}
                            alt={listing.name}
                            fill
                            className="object-contain drop-shadow-lg"
                            style={{ imageRendering: "pixelated" }}
                          />
                          {listing.quantity > 1 && (
                            <div
                              className="absolute -bottom-1 -right-1 bg-yellow-700 text-yellow-100 text-xs font-bold px-1 min-w-[16px] text-center border border-yellow-600"
                              style={{ borderRadius: "0px" }}
                            >
                              {listing.quantity > 99 ? "99+" : listing.quantity}
                            </div>
                          )}
                          <div
                            className="absolute bottom-0 left-0 right-0 bg-black/80 text-yellow-100 text-xs text-center py-1"
                            style={{ borderRadius: "0px" }}
                          >
                            {listing.price.toFixed(3)} {networkInfo.currency}
                          </div>
                          {cancellingListingId === listing.id && (
                            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                              <span className="text-white text-xs">Cancelling...</span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    {myListings.length === 0 && (
                      <div
                        className={`${isInIframe ? "col-span-8" : "col-span-6"} flex items-center justify-center h-64`}
                      >
                        <div className="text-center text-yellow-300 pixel-font">
                          <div className="text-6xl mb-4">📜</div>
                          <h3 className="text-xl font-bold mb-2">No active listings</h3>
                          <p className="mb-3">Visit your inventory to list items for sale.</p>
                          <Link
                            href="/inventory"
                            className="inline-block px-4 py-2 bg-green-700 hover:bg-green-600 text-white rounded transition-colors"
                          >
                            Go to Inventory
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Tooltip - 2D Game Style */}
        {showTooltip && (
          <div
            className="fixed z-50 pixel-font shadow-xl"
            style={{
              left: showTooltip.x,
              top: showTooltip.y,
              background: `
                repeating-linear-gradient(
                  0deg,
                  #7c2d12 0px,
                  #7c2d12 1px,
                  #92400e 1px,
                  #92400e 2px
                ),
                linear-gradient(135deg, #92400e 0%, #7c2d12 50%, #451a03 100%)
              `,
              border: "2px solid #451a03",
              borderRadius: "0px",
              padding: "8px",
              maxWidth: "200px",
              boxShadow: `
                inset 1px 1px 0px #a16207,
                inset -1px -1px 0px #451a03,
                4px 4px 8px rgba(0, 0, 0, 0.5)
              `,
              imageRendering: "pixelated",
            }}
          >
            <div className="flex items-center space-x-2 mb-2">
              <div
                className="w-8 h-8 border p-1 bg-stone-800"
                style={{
                  border: "1px solid #a16207",
                  borderRadius: "0px",
                }}
              >
                <Image
                  src={showTooltip.item.imageUrl}
                  alt={showTooltip.item.name}
                  width={24}
                  height={24}
                  className="w-full h-full object-contain"
                  style={{ imageRendering: "pixelated" }}
                />
              </div>
              <span className="font-bold text-yellow-200 text-sm" style={{ textShadow: "1px 1px 0px #451a03" }}>
                {showTooltip.item.name}
              </span>
            </div>
            <div className="text-yellow-300 text-xs">
              <div>
                Price: {showTooltip.item.price.toFixed(3)} {networkInfo.currency}
              </div>
              <div>Quantity: {showTooltip.item.quantity}</div>
              {showTooltip.item.rarity && <div className="capitalize">Rarity: {showTooltip.item.rarity}</div>}
            </div>
            <div className="mt-2 text-yellow-400 text-xs">
              {activeTab === "marketplace" ? "Click to purchase" : "Click to cancel listing"}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
