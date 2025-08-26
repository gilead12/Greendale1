"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ProtectedRoute } from "../wallet/ProtectedRoute";
import { parseEther } from "viem";
import { useAccount, useChainId } from "wagmi";
import { useScaffoldWriteContract } from "~~/hooks/scaffold-eth";
import { FastInventoryItem, useFastInventory } from "~~/hooks/useFastInventory";
import { playButtonSound, playCloseSound } from "~~/lib/sound-utils";

export default function FastInventoryPage() {
  const [selectedItem, setSelectedItem] = useState<FastInventoryItem | null>(null);
  const [listingPrice, setListingPrice] = useState("");
  const [listingQuantity, setListingQuantity] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showTooltip, setShowTooltip] = useState<{ item: FastInventoryItem; x: number; y: number } | null>(null);
  const [activeCategory, setActiveCategory] = useState<"all" | "weapons" | "tools" | "materials">("all");
  const [isInIframe, setIsInIframe] = useState(false);

  const { address } = useAccount();
  const chainId = useChainId();

  // Fast inventory with instant loading
  const {
    items,
    isLoading,
    error: inventoryError,
    refreshInventory,
    getItemsByCategory,
    hasItems,
    isConnected,
  } = useFastInventory();

  const { writeContractAsync: listItemOnMarketplace } = useScaffoldWriteContract({
    contractName: "VolatileMarketplace",
  });

  const getNetworkInfo = () => {
    if (chainId === 33111) {
      return { name: "ApeChain Curtis", currency: "APE", symbol: "🍌", chainId: 33111 };
    } else if (chainId === 421614) {
      return { name: "", currency: "", symbol: "", chainId: 421614 };
    }
    return { name: "", currency: "", symbol: "", chainId: 0 };
  };

  const networkInfo = getNetworkInfo();

  const handleListItem = async () => {
    if (!selectedItem || !listItemOnMarketplace || !address) return;
    try {
      const priceInWei = parseEther(listingPrice);
      await listItemOnMarketplace({
        functionName: "listGameItem",
        args: [selectedItem.id, BigInt(listingQuantity), priceInWei],
      });
      setSuccessMessage(`Listed ${selectedItem.name} for ${listingPrice} ${networkInfo.currency}`);
      setSelectedItem(null);
      setListingPrice("");
      setListingQuantity(1);
    } catch (error) {
      setError("Failed to list item on marketplace");
    }
  };

  // Fast filtering using the optimized store method
  const getFilteredItems = () => {
    return getItemsByCategory(activeCategory);
  };

  const handleMouseEnter = (item: FastInventoryItem, event: React.MouseEvent) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setShowTooltip({ item, x: rect.right + 10, y: rect.top });
  };

  const handleMouseLeave = () => setShowTooltip(null);

  const handleExit = () => {
    if (isInIframe) {
      window.parent.postMessage({ type: "CLOSE_OVERLAY" }, "*");
    } else {
      window.location.href = "/";
    }
  };

  // Set error from inventory
  useEffect(() => {
    if (inventoryError) {
      setError(inventoryError);
    }
  }, [inventoryError]);

  // Clear success messages
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  // Check if running in iframe and set styling
  useEffect(() => {
    setIsInIframe(window !== window.parent);
    document.body.setAttribute("data-page", "inventory");
    document.body.style.background = "linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14)";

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

    // Add event listener
    window.addEventListener("itemPurchased", handleItemPurchased as EventListener);

    // Cleanup
    return () => {
      window.removeEventListener("itemPurchased", handleItemPurchased as EventListener);
    };
  }, [address, refreshInventory]);

  // Loading state - much faster now!
  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen bg-[#3E2723] flex items-center justify-center">
          <div className="text-center">
            <div className="w-16 h-16 border-4 border-yellow-600 rounded-full animate-spin border-t-transparent mb-4"></div>
            <h2 className="text-xl font-bold text-yellow-400">Loading...</h2>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  const filteredItems = getFilteredItems();

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gradient-to-br from-[#4A3729] via-[#3D2B1F] to-[#2F1B14] text-white relative overflow-hidden">
        {/* Background pattern */}
        <div className="absolute inset-0 opacity-10">
          <div className="absolute inset-0 bg-[url('/assets/ui/inventory.png')] bg-repeat opacity-20"></div>
        </div>

        {/* Header */}
        <div className="relative z-10 container mx-auto px-4 py-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => {
                  playCloseSound();
                  handleExit();
                }}
                className="flex items-center space-x-2 bg-red-600 hover:bg-red-700 px-4 py-2 rounded-lg transition-colors"
              >
                <span>←</span>
                <span>Exit</span>
              </button>
              <h1 className="text-4xl font-bold text-yellow-400 logo-font">Inventory</h1>
              {hasItems && <div className="bg-green-600 px-3 py-1 rounded-full text-sm">{items.length} items</div>}
            </div>

            <div className="flex items-center space-x-4">
              <button
                onClick={() => {
                  playButtonSound();
                  refreshInventory();
                }}
                className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg transition-colors"
              >
                Refresh
              </button>
              <Link
                href="/marketplace"
                className="bg-purple-600 hover:bg-purple-700 px-4 py-2 rounded-lg transition-colors"
              >
                Marketplace
              </Link>
            </div>
          </div>

          {/* Category filters */}
          <div className="flex space-x-2 mb-6">
            {["all", "weapons", "tools", "materials"].map(category => (
              <button
                key={category}
                onClick={() => {
                  playButtonSound();
                  setActiveCategory(category as any);
                }}
                className={`px-4 py-2 rounded-lg transition-colors capitalize ${
                  activeCategory === category ? "bg-yellow-600 text-black" : "bg-gray-700 hover:bg-gray-600"
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          {/* Error display */}
          {error && (
            <div className="bg-red-600 text-white p-4 rounded-lg mb-6">
              {error}
              <button onClick={() => {
                playButtonSound();
                setError(null);
              }} className="ml-4 underline">
                Dismiss
              </button>
            </div>
          )}

          {/* Success message */}
          {successMessage && <div className="bg-green-600 text-white p-4 rounded-lg mb-6">{successMessage}</div>}

          {/* Inventory grid */}
          {filteredItems.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-4">
              {filteredItems.map((item, index) => (
                <div
                  key={`${item.id}-${index}`}
                  className="bg-gray-800 border-2 border-gray-600 rounded-lg p-3 hover:border-yellow-500 transition-all cursor-pointer relative group"
                  onClick={() => setSelectedItem(item)}
                  onMouseEnter={e => handleMouseEnter(item, e)}
                  onMouseLeave={handleMouseLeave}
                >
                  <div className="aspect-square relative mb-2">
                    <Image
                      src={item.imageUrl}
                      alt={item.name}
                      fill
                      className="object-contain"
                      sizes="(max-width: 768px) 50vw, (max-width: 1200px) 25vw, 12.5vw"
                    />
                  </div>
                  <h3 className="text-sm font-semibold text-center truncate">{item.name}</h3>
                  <p className="text-xs text-gray-300 text-center">x{item.quantity}</p>
                  {item.source === "earned" && (
                    <div className="absolute top-1 right-1 bg-blue-600 text-xs px-1 rounded text-white">Earned</div>
                  )}
                  {item.source === "purchased" && (
                    <div className="absolute top-1 right-1 bg-green-600 text-xs px-1 rounded text-white">Bought</div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">📦</div>
              <h2 className="text-2xl font-bold mb-2">No Items Found</h2>
              <p className="text-gray-300 mb-4">
                {!isConnected ? "Connect your wallet to see your inventory" : "Start playing the game to earn items!"}
              </p>
              <Link href="/game" className="bg-green-600 hover:bg-green-700 px-6 py-3 rounded-lg transition-colors">
                Play Game
              </Link>
            </div>
          )}
        </div>

        {/* Item details modal */}
        {selectedItem && (
          <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
            <div className="bg-gray-800 rounded-lg p-6 max-w-md w-full">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold">{selectedItem.name}</h2>
                <button onClick={() => setSelectedItem(null)} className="text-gray-400 hover:text-white text-2xl">
                  ×
                </button>
              </div>

              <div className="flex items-start space-x-4 mb-4">
                <div className="w-20 h-20 relative">
                  <Image src={selectedItem.imageUrl} alt={selectedItem.name} fill className="object-contain" />
                </div>
                <div>
                  <p className="text-gray-300 mb-2">{selectedItem.description}</p>
                  <p className="text-sm">
                    <span className="text-gray-400">Quantity:</span> {selectedItem.quantity}
                  </p>
                  <p className="text-sm">
                    <span className="text-gray-400">Rarity:</span>
                    <span
                      className={`ml-1 capitalize ${
                        selectedItem.rarity === "rare"
                          ? "text-blue-400"
                          : selectedItem.rarity === "epic"
                            ? "text-purple-400"
                            : selectedItem.rarity === "legendary"
                              ? "text-yellow-400"
                              : "text-gray-300"
                      }`}
                    >
                      {selectedItem.rarity}
                    </span>
                  </p>
                </div>
              </div>

              {/* Marketplace listing */}
              <div className="border-t border-gray-600 pt-4">
                <h3 className="font-semibold mb-3">List on Marketplace</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Quantity</label>
                    <input
                      type="number"
                      min="1"
                      max={selectedItem.quantity}
                      value={listingQuantity}
                      onChange={e => setListingQuantity(Number(e.target.value))}
                      className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Price ({networkInfo.currency})</label>
                    <input
                      type="number"
                      step="0.001"
                      value={listingPrice}
                      onChange={e => setListingPrice(e.target.value)}
                      className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                      placeholder="0.001"
                    />
                  </div>
                  <button
                    onClick={handleListItem}
                    disabled={!listingPrice || listingQuantity <= 0}
                    className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed px-4 py-2 rounded transition-colors"
                  >
                    List Item
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tooltip */}
        {showTooltip && (
          <div
            className="fixed z-50 bg-gray-900 border border-gray-600 rounded-lg p-3 max-w-xs pointer-events-none"
            style={{ left: showTooltip.x, top: showTooltip.y }}
          >
            <h4 className="font-semibold">{showTooltip.item.name}</h4>
            <p className="text-sm text-gray-300">{showTooltip.item.description}</p>
            <p className="text-xs text-gray-400">Quantity: {showTooltip.item.quantity}</p>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
