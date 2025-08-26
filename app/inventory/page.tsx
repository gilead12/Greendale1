"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import toast from "react-hot-toast";
import Resources from "~~/game/resources/resource.json";
import { useFastInventory } from "~~/hooks/useFastInventory";
import { InventoryHelpers, useInventoryStore } from "~~/lib/inventory-store";
import { MarketplaceHelpers, useMarketplaceIntegration } from "~~/lib/marketplace-integration";
import { playButtonSound, playCloseSound, playConfirmationSound } from "~~/lib/sound-utils";

interface InventoryItem {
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

export default function InventoryPage() {
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [listingPrice, setListingPrice] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [listingQuantity, setListingQuantity] = useState(1);
  const [showTooltip, setShowTooltip] = useState<{ item: InventoryItem; x: number; y: number } | null>(null);
  const [activeCategory, setActiveCategory] = useState<"all" | "weapons" | "tools" | "materials">("all");
  const [sortBy, setSortBy] = useState<"name" | "quantity" | "rarity" | "recent">("name");
  const [isInIframe, setIsInIframe] = useState(false);

  const wallet = useWallet();
  const { publicKey, signTransaction } = wallet;
  const address = publicKey?.toString();
  const {
    items: fastInventoryItems,
    isLoading: isFastLoading,
    error: fastError,
    refreshInventory,
    getItemsByCategory,
    hasItems,
    isConnected,
  } = useFastInventory();

  // Solana marketplace integration
  const { service: marketplaceService, programId, solToLamports, lamportsToSol } = useMarketplaceIntegration();

  // Inventory state management
  const { listedItems, addListedItem, removeListedItem, isItemListed, getListedQuantity, clearAllListedItems } =
    useInventoryStore();

  // Solana network info (we're on devnet)
  const networkInfo = { name: "Solana Devnet", currency: "SOL", symbol: "◎", chainId: "devnet" };

  // Convert fast inventory items to display format, adjusting for listed items
  const items: InventoryItem[] = fastInventoryItems
    .map(item => {
      const availableQuantity = InventoryHelpers.getAvailableQuantity(item.quantity, item.id);
      return {
        id: item.id,
        slotIndex: item.slotIndex,
        name: item.name,
        imageUrl: item.imageUrl,
        quantity: availableQuantity, // Show only available quantity
        description: item.description,
        rarity: item.rarity,
        source: item.source,
        purchaseInfo: item.purchaseInfo,
      };
    })
    .filter(item => item.quantity > 0); // Only show items with available quantity

  // Enhanced filtering and sorting
  const getFilteredItems = () => {
    let filteredItems = items;

    // Apply category filter
    if (activeCategory === "weapons") {
      filteredItems = items.filter(
        i =>
          i.name.toLowerCase().includes("sword") ||
          i.name.toLowerCase().includes("axe") ||
          i.name.toLowerCase().includes("bow") ||
          i.name.toLowerCase().includes("weapon"),
      );
    } else if (activeCategory === "tools") {
      filteredItems = items.filter(
        i =>
          i.name.toLowerCase().includes("pickaxe") ||
          i.name.toLowerCase().includes("hoe") ||
          i.name.toLowerCase().includes("hammer") ||
          i.name.toLowerCase().includes("tool"),
      );
    } else if (activeCategory === "materials") {
      filteredItems = items.filter(
        i =>
          i.name.toLowerCase().includes("wood") ||
          i.name.toLowerCase().includes("stone") ||
          i.name.toLowerCase().includes("iron") ||
          i.name.toLowerCase().includes("ore") ||
          i.name.toLowerCase().includes("log") ||
          i.name.toLowerCase().includes("berry"),
      );
    }

    // Apply sorting
    return filteredItems.sort((a, b) => {
      switch (sortBy) {
        case "quantity":
          return b.quantity - a.quantity;
        case "rarity":
          const rarityOrder = { legendary: 5, epic: 4, rare: 3, uncommon: 2, common: 1 };
          return (
            (rarityOrder[b.rarity as keyof typeof rarityOrder] || 1) -
            (rarityOrder[a.rarity as keyof typeof rarityOrder] || 1)
          );
        case "recent":
          return (b.purchaseInfo?.purchaseTime || 0) - (a.purchaseInfo?.purchaseTime || 0);
        case "name":
        default:
          return a.name.localeCompare(b.name);
      }
    });
  };

  const handleListItem = async () => {
    if (!selectedItem || !address || !publicKey) {
      toast.error("Please connect your wallet and select an item");
      return;
    }

    // Prevent double-submission
    if (isLoading) {
      toast.error("Transaction already in progress");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // Parse the listing price
      const priceInSOL = parseFloat(listingPrice);
      if (isNaN(priceInSOL) || priceInSOL <= 0) {
        setError("Please enter a valid price");
        toast.error("Please enter a valid price");
        return;
      }

      // Check if item can be listed (not already listed or insufficient quantity)
      if (!InventoryHelpers.canListQuantity(selectedItem.id, selectedItem.quantity, listingQuantity)) {
        const availableQuantity = InventoryHelpers.getAvailableQuantity(selectedItem.quantity, selectedItem.id);
        toast.error(
          `Only ${availableQuantity} available for listing (${getListedQuantity(selectedItem.id)} already listed)`,
        );
        return;
      }

      // Convert SOL to lamports for the marketplace
      const priceInLamports = solToLamports(priceInSOL);



      toast.loading("Creating transaction...");

      // Set wallet in marketplace service with proper wallet adapter
      if (!signTransaction) {
        throw new Error("Wallet does not support transaction signing");
      }
      marketplaceService.setWallet(wallet);

      // Check wallet balance before proceeding
      const estimatedCost = await marketplaceService.estimateTransactionCost();
      const hasEnoughBalance = await marketplaceService.checkSufficientBalance(estimatedCost);

      if (!hasEnoughBalance) {
        const currentBalance = await marketplaceService.getWalletBalance();
        const requiredSOL = lamportsToSol(estimatedCost);
        throw new Error(
          `Insufficient SOL balance. Required: ${requiredSOL.toFixed(6)} SOL, Available: ${currentBalance.toFixed(6)} SOL`,
        );
      }

      // Generate a mock mint address for the item (in reality, this would be the actual NFT mint)
      const mockMint = new PublicKey("11111111111111111111111111111111"); // Placeholder
      const itemType = selectedItem.name.toLowerCase().replace(/\s+/g, "_");
      const metadataUri = `https://api.greendale.game/items/${selectedItem.id}`;

      // Create the listing transaction with 0.00007 SOL fee
      const transaction = await marketplaceService.createListingTransaction(
        mockMint,
        priceInLamports,
        itemType,
        metadataUri,
      );

      toast.dismiss();
      toast.loading("Please sign the transaction in your wallet...");

      // Attempt to send transaction (user will sign)
      const signature = await marketplaceService.sendTransaction(transaction);


      // Generate listing ID
      const listingId = InventoryHelpers.generateListingId(selectedItem.id);

      // Add item to listed items store (remove from available inventory)
      await addListedItem({
        id: selectedItem.id,
        name: selectedItem.name,
        quantity: listingQuantity,
        price: priceInSOL,
        listingId,
        transactionSignature: signature,
        listedAt: Date.now(),
        mint: mockMint.toString(),
        walletAddress: address, // Add wallet address for database integration
      });

      // 🏪 MARKETPLACE INTEGRATION: Dispatch event to notify in-game inventory
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("marketplace-item-listed", {
            detail: {
              itemId: selectedItem.id,
              quantity: listingQuantity,
              listingId,
              transactionSignature: signature,
            },
          }),
        );
      }

      toast.dismiss();
      playConfirmationSound();
      toast.success(
        `🎉 Successfully listed ${selectedItem.name} (x${listingQuantity}) for ${priceInSOL} SOL!\n` +
          `💸 Network fee: ~0.000005 SOL\n` +
          `📋 Listing ID: ${listingId.slice(-8)}`,
      );

      // Show success message
      setSuccessMessage(
        `You've successfully listed your item on Marketplace`,
      );

      // Clear the form
      setSelectedItem(null);
      setListingPrice("");
      setListingQuantity(1);

      // Refresh inventory to reflect changes
      await refreshInventory();
    } catch (error: any) {
      toast.dismiss();

      if (error.message?.includes("User rejected")) {
        toast.error("Transaction cancelled by user");
      } else if (error.message?.includes("insufficient funds") || error.message?.includes("Insufficient SOL balance")) {
        toast.error(error.message || "Insufficient SOL balance for transaction");
      } else if (error.message?.includes("already been processed")) {
        toast.error("Transaction already processed. Please wait a moment and try again with a different price.");
      } else if (error.message?.includes("Simulation failed")) {
        toast.error("Transaction simulation failed. Please try again in a few seconds.");
      } else if (error.message?.includes("blockhash") || error.message?.includes("Blockhash")) {
        toast.error("Network timing issue. Please try listing again.");
      } else {
        toast.error("Failed to list item on marketplace. Please try again.");
      }

      setError(error.message || "Failed to list item on marketplace. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleMouseEnter = (item: InventoryItem, event: React.MouseEvent) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setShowTooltip({ item, x: rect.right + 10, y: rect.top });
  };

  const handleMouseLeave = () => setShowTooltip(null);

  // Handle cancelling a marketplace listing
  const handleCancelListing = async (listingId: string) => {
    if (!address || !publicKey) {
      toast.error("Please connect your wallet");
      return;
    }

    try {
      const listedItem = listedItems.find(item => item.listingId === listingId);
      if (!listedItem) {
        toast.error("Listing not found");
        return;
      }

      toast.loading("Creating cancel transaction...");

      // Set wallet in marketplace service
      if (!signTransaction) {
        throw new Error("Wallet does not support transaction signing");
      }
      marketplaceService.setWallet(wallet);

      // Create cancel listing transaction
      const mockMint = new PublicKey(listedItem.mint || "11111111111111111111111111111111");
      const transaction = await marketplaceService.createCancelListingTransaction(mockMint);

      toast.dismiss();
      toast.loading("Please sign the cancellation transaction...");

      // Send the cancel transaction
      const signature = await marketplaceService.sendTransaction(transaction);


      // Remove from listed items (returns to inventory)
      removeListedItem(listedItem.id);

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
      toast.success(
        `✅ Listing cancelled successfully!\n` +
          `📦 ${listedItem.name} (x${listedItem.quantity}) returned to inventory\n` +
          `🔗 Signature: ${signature.slice(0, 16)}...${signature.slice(-16)}`,
      );

      // Refresh inventory
      await refreshInventory();
    } catch (error: any) {
      toast.dismiss();

      if (error.message?.includes("User rejected")) {
        toast.error("Cancellation transaction cancelled by user");
      } else {
        toast.error("Failed to cancel listing. Please try again.");
      }
    }
  };

  // Initialize iframe detection and background - like marketplace
  useEffect(() => {
    setIsInIframe(window !== window.parent);

    // Set page identifier for CSS targeting
    document.body.setAttribute("data-page", "inventory");
    document.documentElement.setAttribute("data-page", "inventory");

    // Immediately set solid background to prevent parent background showing through
    document.body.style.background = "linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14)";
    document.body.style.backgroundAttachment = "fixed";
    document.documentElement.style.background = "linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14)";
    document.documentElement.style.backgroundAttachment = "fixed";

    // Remove any inherited background images
    document.body.style.backgroundImage = "linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14)";
    document.documentElement.style.backgroundImage = "linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14)";

    // Listen for purchase events to refresh inventory
    const handleItemPurchased = (event: CustomEvent) => {
      setSuccessMessage(
        `✅ Purchase successful! ${event.detail.itemId} (x${event.detail.quantity}) added to inventory`,
      );
      // Refresh inventory to show new items
      if (address) {
        refreshInventory();
      }
    };

    // 🔧 NEW: Listen for seller inventory updates when items are sold
    const handleItemSold = (event: CustomEvent) => {
      const { sellerAddress, itemId, quantity } = event.detail;

      // Only refresh if this is the seller's inventory
      if (address && sellerAddress.toLowerCase() === address.toLowerCase()) {

        setSuccessMessage(`💰 Sale successful! ${itemId} (x${quantity}) sold from your inventory`);

        // 🔧 CRITICAL: Force complete inventory refresh for seller
        setTimeout(async () => {
          try {
            // Clear fast inventory cache first
            const { useFastInventoryStore } = require("~~/lib/fast-inventory-store");
            const fastStore = useFastInventoryStore.getState();

            // Force refresh from database
            await fastStore.refreshInventory(address);

            // Also refresh the component state
            refreshInventory();

          } catch (refreshError) {
            // Fallback: just do regular refresh
            refreshInventory();
          }
        }, 1000); // Give a moment for database updates to complete
      }
    };

    // Add event listeners
    window.addEventListener("itemPurchased", handleItemPurchased as EventListener);
    window.addEventListener("inventory-item-sold", handleItemSold as EventListener);

    // Cleanup
    return () => {
      window.removeEventListener("itemPurchased", handleItemPurchased as EventListener);
      window.removeEventListener("inventory-item-sold", handleItemSold as EventListener);
    };
  }, [address, refreshInventory]);

  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  // Function to handle exit - like marketplace
  const handleExit = () => {
    if (isInIframe) {
      window.parent.postMessage({ type: "CLOSE_OVERLAY" }, "*");
    } else {
      window.location.href = "/";
    }
  };

  // Simple loading check like marketplace
  if (isFastLoading && items.length === 0) {
    return (
      <>
        <style jsx global>{`
          html,
          body {
            background: linear-gradient(135deg, #4a3729, #3d2b1f, #2f1b14) !important;
            background-attachment: fixed !important;
          }
        `}</style>
        <div className="min-h-screen bg-gradient-to-br from-amber-900 to-stone-900 flex items-center justify-center">
          <div className="text-center">
            <div className="w-20 h-20 border-4 border-yellow-600 rounded-full animate-spin border-t-transparent mb-4"></div>
            <h2 className="text-2xl font-bold text-yellow-400 pixel-font">Loading Inventory...</h2>
          </div>
        </div>
      </>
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
        <div className={`relative w-full ${isInIframe ? "h-screen" : "max-w-full h-screen"}`}>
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
                  INVENTORY
                </h1>
                <button
                  onClick={() => {
                    playCloseSound();
                    handleExit();
                  }}
                  className="absolute top-4 right-4 text-red-400 hover:text-red-300 text-2xl font-bold cursor-pointer"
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
            {/* Left Sidebar - Redesigned as 2D Game Asset */}
            <div
              className={`${isInIframe ? "w-56" : "w-64"} p-2 overflow-hidden relative`}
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

              {/* Show exit button when in iframe - 2D Game Style */}
              {isInIframe && (
                <div className="mb-2 text-right">
                  <button
                    onClick={handleExit}
                    className="relative pixel-font font-bold text-sm"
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

              {/* Inventory Sections - 2D Game Style */}
              <div className="mb-4">
                <h3
                  className="text-md font-bold text-yellow-200 pixel-font mb-2 text-center"
                  style={{ textShadow: "1px 1px 0px #7c2d12" }}
                >
                  INVENTORY SECTIONS
                </h3>
                <div className="space-y-2">
                  <button
                    onClick={() => {
                      playButtonSound();
                      setActiveCategory("all");
                    }}
                    className={`w-full p-2 pixel-font text-xs font-bold transition-all ${
                      activeCategory === "all" ? "text-black" : "text-yellow-100"
                    }`}
                    style={{
                      background:
                        activeCategory === "all"
                          ? "linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)"
                          : "linear-gradient(135deg, #4b5563 0%, #374151 50%, #1f2937 100%)",
                      border: `2px solid ${activeCategory === "all" ? "#d97706" : "#1f2937"}`,
                      borderRadius: "0px",
                      textShadow: `1px 1px 0px ${activeCategory === "all" ? "#d97706" : "#1f2937"}`,
                      boxShadow: `
                        inset 1px 1px 0px ${activeCategory === "all" ? "#fcd34d" : "#6b7280"},
                        inset -1px -1px 0px ${activeCategory === "all" ? "#d97706" : "#1f2937"},
                        2px 2px 4px rgba(0, 0, 0, 0.3)
                      `,
                      imageRendering: "pixelated",
                    }}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center space-x-2">
                        <span>📦</span>
                        <span>All Items</span>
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
                </div>
              </div>

              {/* Item Categories - 2D Game Style */}
              <div className="mb-4">
                <h3
                  className="text-md font-bold text-yellow-200 pixel-font mb-2 text-center"
                  style={{ textShadow: "1px 1px 0px #7c2d12" }}
                >
                  ITEM TYPES
                </h3>
                <div className="space-y-1">
                  {(["weapons", "tools", "materials"] as const).map(category => (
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
                      {
                        items.filter(
                          i =>
                            i.name.toLowerCase().includes(category) ||
                            (category === "weapons" &&
                              (i.name.toLowerCase().includes("sword") ||
                                i.name.toLowerCase().includes("axe") ||
                                i.name.toLowerCase().includes("bow"))) ||
                            (category === "tools" &&
                              (i.name.toLowerCase().includes("pickaxe") ||
                                i.name.toLowerCase().includes("hoe") ||
                                i.name.toLowerCase().includes("hammer"))) ||
                            (category === "materials" &&
                              (i.name.toLowerCase().includes("wood") ||
                                i.name.toLowerCase().includes("stone") ||
                                i.name.toLowerCase().includes("iron"))),
                        ).length
                      }
                      )
                    </button>
                  ))}
                </div>
              </div>

              {/* Sort Options - 2D Game Style */}
              <div className="mb-4">
                <h3
                  className="text-md font-bold text-yellow-200 pixel-font mb-2 text-center"
                  style={{ textShadow: "1px 1px 0px #7c2d12" }}
                >
                  SORT BY
                </h3>
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value as "name" | "quantity" | "rarity" | "recent")}
                  className="w-full p-2 pixel-font text-xs font-bold text-yellow-100 focus:outline-none"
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
                >
                  <option value="name">📝 Name (A-Z)</option>
                  <option value="quantity">🔢 Quantity (High-Low)</option>
                  <option value="rarity">⭐ Rarity (Best First)</option>
                  <option value="recent">🕒 Recently Acquired</option>
                </select>
              </div>

              {/* Action Buttons - 2D Game Style */}
              <div className="space-y-2">
                <button
                  onClick={() => {
                    playButtonSound();
                    refreshInventory();
                  }}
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
                  {isLoading ? "Refreshing..." : "Refresh Inventory"}
                </button>

                <Link
                  href="/marketplace"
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
                  Visit Marketplace
                </Link>
              </div>
            </div>

            {/* Right Main Area */}
            <div className="flex-1 p-2 overflow-hidden">
              {/* Inventory Header */}
              <div className="flex justify-between items-center mb-2">
                <h2 className="text-lg font-bold text-yellow-200 logo-font">INVENTORY ITEMS</h2>
                <div className="text-yellow-300 pixel-font text-xs">{getFilteredItems().length} items available</div>
              </div>

              {/* Items Grid - Responsive and optimized for iframe with visual grid */}
              <div
                className={`grid ${isInIframe ? "grid-cols-10" : "grid-cols-8"} gap-1 p-3 bg-gradient-to-br from-stone-800 to-stone-900 border-4 border-yellow-700 rounded-lg overflow-hidden relative`}
                style={{
                  height: isInIframe ? "calc(100vh - 140px)" : "calc(100vh - 180px)",
                  backgroundImage: `
                    linear-gradient(to right, rgba(161, 98, 7, 0.2) 1px, transparent 1px),
                    linear-gradient(to bottom, rgba(161, 98, 7, 0.2) 1px, transparent 1px)
                  `,
                  backgroundSize: `${100 / (isInIframe ? 10 : 8)}% 10%`,
                }}
              >
                {/* Empty slots for visual grid */}
                {Array.from({ length: isInIframe ? 120 : 80 }).map((_, index) => {
                  const hasItem = getFilteredItems()[index];
                  return !hasItem ? (
                    <div
                      key={`empty-${index}`}
                      className="aspect-square border border-yellow-700/30 rounded bg-stone-900/20 hover:bg-stone-700/30 transition-colors"
                    >
                      <div className="w-full h-full flex items-center justify-center text-yellow-600/20 text-xs">
                        {index + 1}
                      </div>
                    </div>
                  ) : null;
                })}

                {getFilteredItems().map((item, index) => (
                  <div
                    key={`${item.id}-${item.slotIndex}-${index}`}
                    className={`relative aspect-square border-2 rounded cursor-pointer transition-all p-1 ${
                      rarityColors[item.rarity as keyof typeof rarityColors] || rarityColors.common
                    } hover:border-yellow-400 hover:scale-105 hover:shadow-lg z-10`}
                    style={{
                      gridColumn: `${(index % (isInIframe ? 10 : 8)) + 1}`,
                      gridRow: `${Math.floor(index / (isInIframe ? 10 : 8)) + 1}`,
                    }}
                    onMouseEnter={e => handleMouseEnter(item, e)}
                    onMouseLeave={handleMouseLeave}
                    onClick={() => {
                      playButtonSound();
                      setSelectedItem(item);
                    }}
                  >
                    <div className="relative w-full h-full">
                      <Image src={item.imageUrl} alt={item.name} fill className="object-contain drop-shadow-lg" />
                      {item.quantity > 1 && (
                        <div className="absolute -bottom-1 -right-1 bg-yellow-700 text-yellow-100 text-xs font-bold px-1 rounded min-w-[16px] text-center border border-yellow-600 z-20">
                          {item.quantity > 99 ? "99+" : item.quantity}
                        </div>
                      )}
                      {item.source === "earned" && (
                        <div className="absolute top-0 left-0 bg-blue-600 text-white text-xs px-1 rounded-br z-20">
                          Earned
                        </div>
                      )}
                      {item.source === "purchased" && (
                        <div className="absolute top-0 left-0 bg-green-600 text-white text-xs px-1 rounded-br z-20">
                          Bought
                        </div>
                      )}
                      {/* Slot number indicator */}
                      <div className="absolute bottom-0 left-0 bg-black/60 text-yellow-300 text-xs px-1 rounded-tr">
                        {index + 1}
                      </div>
                    </div>
                  </div>
                ))}
                {getFilteredItems().length === 0 && (
                  <div className={`${isInIframe ? "col-span-10" : "col-span-8"} flex items-center justify-center h-64`}>
                    <div className="text-center text-yellow-300 pixel-font">
                      <div className="text-6xl mb-4">📦</div>
                      <h3 className="text-xl font-bold mb-2">No items found</h3>
                      <p>
                        {activeCategory === "all"
                          ? "Your inventory is empty. Go explore to find items!"
                          : `No ${activeCategory} items found. Try a different category.`}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Item Tooltip */}
        {showTooltip && (
          <div
            className="fixed z-50 bg-gradient-to-br from-amber-900 to-stone-900 border-2 border-yellow-600 rounded p-3 max-w-xs pixel-font shadow-xl"
            style={{ left: showTooltip.x, top: showTooltip.y }}
          >
            <div className="flex items-center space-x-2 mb-2">
              <div className="w-8 h-8 border border-yellow-600 rounded p-1 bg-stone-800">
                <Image
                  src={showTooltip.item.imageUrl}
                  alt={showTooltip.item.name}
                  width={24}
                  height={24}
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="font-bold text-yellow-200 text-sm">{showTooltip.item.name}</span>
            </div>
            <div className="text-yellow-300 text-xs">
              <div>Quantity: {showTooltip.item.quantity}</div>
              <div>Source: {showTooltip.item.source === "earned" ? "⚔️ Earned" : "🛒 Bought"}</div>
              {showTooltip.item.rarity && <div className="capitalize">Rarity: {showTooltip.item.rarity}</div>}
              {showTooltip.item.purchaseInfo && (
                <div>Bought: {new Date(showTooltip.item.purchaseInfo.purchaseTime).toLocaleDateString()}</div>
              )}
            </div>
            <div className="mt-2 text-yellow-400 text-xs">Click to list on marketplace</div>
          </div>
        )}

        {/* Item Details Modal */}
        {selectedItem && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-gradient-to-br from-amber-900 to-stone-900 border-4 border-yellow-600 rounded-lg p-6 max-w-md w-full">
              <div className="flex justify-between items-start mb-4">
                <h3 className="text-xl font-bold text-yellow-200 logo-font">{selectedItem.name}</h3>
                <button
                  onClick={() => setSelectedItem(null)}
                  className="text-red-400 hover:text-red-300 text-xl font-bold"
                >
                  ✕
                </button>
              </div>

              <div className="flex items-center mb-4">
                <div className="w-16 h-16 border-2 border-yellow-600 rounded mr-4 p-1 bg-stone-800">
                  <Image
                    src={selectedItem.imageUrl}
                    alt={selectedItem.name}
                    width={60}
                    height={60}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <p className="text-yellow-300 pixel-font">Quantity: {selectedItem.quantity}</p>
                  <p className="text-yellow-400 text-sm pixel-font">
                    Source: {selectedItem.source === "earned" ? "⚔️ Earned in game" : "🛒 Bought from marketplace"}
                  </p>
                  <p className="text-gray-400 text-xs pixel-font">Rarity: {selectedItem.rarity || "common"}</p>
                </div>
              </div>

              {selectedItem.description && (
                <p className="text-gray-300 text-sm pixel-font mb-4">{selectedItem.description}</p>
              )}

              {/* List on Marketplace */}
              <div className="space-y-3">
                <h4 className="text-yellow-300 font-bold pixel-font">List on Marketplace</h4>
                <div className="flex space-x-2">
                  <input
                    type="number"
                    placeholder="Quantity"
                    value={listingQuantity}
                    onChange={e => setListingQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                    max={selectedItem.quantity}
                    className="flex-1 p-2 bg-stone-700 border border-stone-600 rounded text-white pixel-font"
                  />
                  <input
                    type="number"
                    placeholder={`Price (${networkInfo.currency})`}
                    value={listingPrice}
                    onChange={e => setListingPrice(e.target.value)}
                    step="0.001"
                    className="flex-1 p-2 bg-stone-700 border border-stone-600 rounded text-white pixel-font"
                  />
                </div>
                <button
                  onClick={() => {
                    playButtonSound();
                    handleListItem();
                  }}
                  disabled={!listingPrice || isLoading || listingQuantity > selectedItem.quantity}
                  className="w-full p-2 bg-green-700 hover:bg-green-600 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded pixel-font transition-all"
                >
                  {isLoading ? "Creating Transaction..." : "List Item"}
                </button>
                {listingQuantity > selectedItem.quantity && (
                  <p className="text-red-400 text-xs mt-1 pixel-font">
                    Cannot list more than {selectedItem.quantity} items
                  </p>
                )}
                {isLoading && (
                  <p className="text-yellow-400 text-xs mt-1 pixel-font text-center">
                    ⏳ Please wait for transaction to complete...
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
