"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import recipeData from "../../game/resources/recipes.json";
import resourceDataRaw from "../../game/resources/resource.json";
import SystemManager from "../../game/SystemManager";
import { playButtonSound, playCloseSound, playConfirmationSound } from "~~/lib/sound-utils";
import toast from "react-hot-toast";
// import { ProtectedRoute } from "../wallet/ProtectedRoute";

type ResourceItem = {
  name: string;
  type: string;
  icon: { path: string };
  stackable?: boolean;
  description?: string;
  rarity?: string;
};

type ResourceData = {
  items: Record<string, ResourceItem>;
};

const resourceData = resourceDataRaw as ResourceData;

// Helper to get item details from resource.json
const getItemDetails = (id: string): ResourceItem => {
  return (
    resourceData.items[id] || {
      name: id,
      type: "unknown",
      icon: { path: "/images/unknown.png" },
      rarity: "common",
    }
  );
};

const RecipePage: React.FC = () => {
  const [selectedRecipe, setSelectedRecipe] = useState<(typeof recipeData.recipes)[0] | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [showTooltip, setShowTooltip] = useState<{
    recipe: (typeof recipeData.recipes)[0];
    x: number;
    y: number;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [isCrafting, setIsCrafting] = useState(false);
  const [canCraft, setCanCraft] = useState(false);
  const [systemsReady, setSystemsReady] = useState(false);

  const recipes = recipeData.recipes;

  // Check if running in iframe
  useEffect(() => {
    setIsInIframe(window !== window.parent);

    // Set page identifier for CSS targeting
    document.body.setAttribute("data-page", "recipes");
    document.documentElement.setAttribute("data-page", "recipes");

    // Immediately set solid background to prevent parent background showing through
    document.body.style.background = "linear-gradient(135deg, #4A3728, #3D2B1F, #2F1B14)";
    document.body.style.backgroundAttachment = "fixed";
    document.documentElement.style.background = "linear-gradient(135deg, #4A3728, #3D2B1F, #2F1B14)";
    document.documentElement.style.backgroundAttachment = "fixed";

    // Remove any inherited background images
    document.body.style.backgroundImage = "linear-gradient(135deg, #4A3728, #3D2B1F, #2F1B14)";
    document.documentElement.style.backgroundImage = "linear-gradient(135deg, #4A3728, #3D2B1F, #2F1B14)";

    // Check if game systems are ready
    const checkSystemsReady = () => {
      try {
        const systemManager = SystemManager.instance;
        const ready = !!(systemManager.inventoryManager && systemManager.craftingManager);
        setSystemsReady(ready);
      } catch (error) {
        setSystemsReady(false);
      }
    };

    // Check immediately
    checkSystemsReady();

    // Check periodically
    const interval = setInterval(checkSystemsReady, 1000);
    return () => clearInterval(interval);
  }, []);

  // Check if player can craft the selected recipe
  useEffect(() => {
    if (selectedRecipe) {
      checkCanCraft();
    }
  }, [selectedRecipe]);

  const checkCanCraft = async () => {
    if (!selectedRecipe) return;
    
    try {
      const systemManager = SystemManager.instance;
      
      // Check if the system manager is properly initialized
      if (!systemManager.inventoryManager || !systemManager.craftingManager) {
        console.warn("Game systems not yet initialized");
        setCanCraft(false);
        return;
      }
      
      const itemsNotNull = await systemManager.inventoryManager.getAvailableItemsNotNull();
      // Find the index of the selected recipe in the recipes array
      const recipeIndex = recipes.findIndex(recipe => 
        recipe.result.id === selectedRecipe.result.id && 
        JSON.stringify(recipe.ingredients) === JSON.stringify(selectedRecipe.ingredients)
      );
      
      if (recipeIndex === -1) {
        setCanCraft(false);
        return;
      }
      
      const canCraftRecipe = systemManager.craftingManager.canCraft(String(recipeIndex), itemsNotNull);
      setCanCraft(canCraftRecipe);
    } catch (error) {
      console.error("Error checking if can craft:", error);
      setCanCraft(false);
    }
  };

  const handleCraftItem = async () => {
    if (!selectedRecipe || !canCraft || isCrafting) return;

    setIsCrafting(true);
    
    try {
      const systemManager = SystemManager.instance;
      
      // Check if the system manager is properly initialized
      if (!systemManager.inventoryManager || !systemManager.craftingManager) {
        toast.error("Game systems not yet initialized. Please start the game first.");
        return;
      }
      
      // Find the index of the selected recipe in the recipes array
      const recipeIndex = recipes.findIndex(recipe => 
        recipe.result.id === selectedRecipe.result.id && 
        JSON.stringify(recipe.ingredients) === JSON.stringify(selectedRecipe.ingredients)
      );
      
      if (recipeIndex === -1) {
        toast.error("Recipe not found in crafting system.");
        return;
      }
      
      const success = systemManager.craftingManager.craftItem(String(recipeIndex));
      
      if (success) {
        playConfirmationSound();
        toast.success(`Successfully crafted ${getItemDetails(selectedRecipe.result.id).name}!`);
        // Re-check if player can still craft this recipe
        await checkCanCraft();
      } else {
        toast.error("Failed to craft item. Check your inventory and try again.");
      }
    } catch (error) {
      console.error("Error crafting item:", error);
      toast.error("An error occurred while crafting. Please try again.");
    } finally {
      setIsCrafting(false);
    }
  };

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

  // Get unique categories from recipe results
  const categories = Array.from(new Set(recipes.map(recipe => getItemDetails(recipe.result.id).type))).filter(
    type => type !== "unknown",
  );

  // Filter recipes based on search and category
  const filteredRecipes = recipes.filter(recipe => {
    const resultDetails = getItemDetails(recipe.result.id);
    const matchesSearch = searchTerm === "" || resultDetails.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = !activeCategory || resultDetails.type === activeCategory;
    return matchesSearch && matchesCategory;
  });

  const openRecipeModal = (recipe: (typeof recipeData.recipes)[0]) => {
    setSelectedRecipe(recipe);
  };

  const closeRecipeModal = () => {
    setSelectedRecipe(null);
  };

  // Handle mouse events for tooltips
  const handleMouseEnter = (recipe: (typeof recipeData.recipes)[0], event: React.MouseEvent) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setShowTooltip({
      recipe,
      x: rect.right + 10,
      y: rect.top,
    });
  };

  const handleMouseLeave = () => {
    setShowTooltip(null);
  };

  const getRecipesByCategory = (category: string) => {
    if (category === "all") return recipes.length;
    return recipes.filter(recipe => getItemDetails(recipe.result.id).type === category).length;
  };

  // 2D Game Asset Loading Screen
  if (isLoading) {
    return (
      <div>
        <div
          className="min-h-screen flex items-center justify-center"
          style={{
            background: "linear-gradient(135deg, #92400e 0%, #7c2d12 50%, #451a03 100%)",
            backgroundAttachment: "fixed",
          }}
        >
          <div className="text-center">
            <div
              className="w-20 h-20 mb-4 mx-auto"
              style={{
                border: "4px solid #fbbf24",
                borderTop: "4px solid transparent",
                borderRadius: "0px",
                animation: "spin 1s linear infinite",
              }}
            ></div>
            <h2
              className="text-2xl font-bold pixel-font"
              style={{ color: "#fbbf24", textShadow: "2px 2px 0px #451a03" }}
            >
              Loading Recipes...
            </h2>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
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
          background: linear-gradient(135deg, #4a3728, #3d2b1f, #2f1b14) !important;
          background-image: linear-gradient(135deg, #4a3728, #3d2b1f, #2f1b14) !important;
          background-attachment: fixed !important;
        }

        /* Override parent background when in iframe */
        ${isInIframe
          ? `
          html, body {
            background: linear-gradient(135deg, #4A3728, #3D2B1F, #2F1B14) !important;
            background-attachment: fixed !important;
          }
        `
          : ""}
      `}</style>

      <div
        className={`min-h-screen ${isInIframe ? "bg-gradient-to-br from-amber-800 to-amber-900" : "bg-gradient-to-br from-green-700 via-green-800 to-green-900"} flex items-center justify-center p-4`}
        style={{
          background: "linear-gradient(135deg, #92400e 0%, #7c2d12 50%, #451a03 100%)",
          backgroundAttachment: "fixed",
        }}
      >
        {/* Main Container - 2D Game Asset Style */}
        <div className={`relative w-full ${isInIframe ? "h-screen" : "max-w-6xl h-[800px]"}`}>
          {/* Only show border when NOT in iframe */}
          {!isInIframe && (
            <div
              className="absolute inset-0"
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
              <div className="absolute top-0 left-0 w-3 h-3 bg-yellow-600"></div>
              <div className="absolute top-0 right-0 w-3 h-3 bg-yellow-600"></div>
              <div className="absolute bottom-0 left-0 w-3 h-3 bg-yellow-600"></div>
              <div className="absolute bottom-0 right-0 w-3 h-3 bg-yellow-600"></div>

              {/* Header - 2D Game Style */}
              <div
                className="p-4 text-center relative"
                style={{
                  background: "linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)",
                  border: "0px",
                  borderBottom: "2px solid #451a03",
                  borderRadius: "0px",
                  boxShadow: `
                    inset 1px 1px 0px #fcd34d,
                    inset -1px -1px 0px #d97706
                  `,
                  imageRendering: "pixelated",
                }}
              >
                <h1
                  className="text-4xl font-bold pixel-font tracking-widest"
                  style={{
                    color: "#451a03",
                    textShadow: "2px 2px 0px #fcd34d",
                  }}
                >
                  RECIPES
                </h1>
                <button
                  onClick={() => {
                    playCloseSound();
                    handleExit();
                  }}
                  className="absolute top-3 right-3 pixel-font font-bold text-lg"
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

          {/* Main Content - 2D Game Asset Style */}
          <div
            className={`flex h-full overflow-hidden ${!isInIframe ? "relative" : ""}`}
            style={
              isInIframe
                ? {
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
                    border: "2px solid #451a03",
                    borderRadius: "0px",
                    imageRendering: "pixelated",
                  }
                : {}
            }
          >
            {/* Left Sidebar - 2D Game Style */}
            <div
              className="w-80 p-6 overflow-y-auto"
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
                borderRight: "2px solid #451a03",
                imageRendering: "pixelated",
              }}
            >
              {/* Decorative corner pixels for sidebar */}
              <div className="absolute top-0 left-80 w-2 h-2 bg-yellow-600 transform -translate-x-full"></div>

              {/* Show compact title when in iframe */}
              {isInIframe && (
                <div className="mb-4 text-center relative">
                  <h2
                    className="text-2xl font-bold pixel-font"
                    style={{ color: "#fbbf24", textShadow: "1px 1px 0px #451a03" }}
                  >
                    RECIPES
                  </h2>
                  <button
                    onClick={() => {
                      playCloseSound();
                      handleExit();
                    }}
                    className="absolute top-0 right-0 pixel-font font-bold text-lg z-10"
                    style={{
                      background: "linear-gradient(135deg, #dc2626 0%, #991b1b 50%, #7f1d1d 100%)",
                      border: "2px solid #7f1d1d",
                      borderRadius: "0px",
                      padding: "2px 6px",
                      color: "#fef2f2",
                      textShadow: "1px 1px 0px #7f1d1d",
                      boxShadow: `
                        inset 1px 1px 0px #ef4444,
                        inset -1px -1px 0px #7f1d1d,
                        2px 2px 4px rgba(0, 0, 0, 0.5)
                      `,
                      imageRendering: "pixelated",
                    }}
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Crafting Equipment Section - 2D Game Style */}
              <div
                className="p-4 mb-6"
                style={{
                  background: "linear-gradient(135deg, #4b5563 0%, #374151 50%, #1f2937 100%)",
                  border: "2px solid #1f2937",
                  borderRadius: "0px",
                  boxShadow: `
                    inset 1px 1px 0px #6b7280,
                    inset -1px -1px 0px #1f2937,
                    2px 2px 4px rgba(0, 0, 0, 0.3)
                  `,
                  imageRendering: "pixelated",
                }}
              >
                <h3
                  className="text-xl font-bold pixel-font mb-3 text-center"
                  style={{ color: "#fbbf24", textShadow: "1px 1px 0px #1f2937" }}
                >
                  CRAFTING
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {/* Workbench Slot */}
                  <div
                    className="aspect-square flex items-center justify-center cursor-pointer"
                    style={{
                      background: "linear-gradient(135deg, #6b5b73 0%, #574c63 50%, #453953 100%)",
                      border: "2px solid #453953",
                      borderRadius: "0px",
                      boxShadow: `
                        inset 1px 1px 0px #7c6e86,
                        inset -1px -1px 0px #453953,
                        2px 2px 4px rgba(0, 0, 0, 0.3)
                      `,
                      imageRendering: "pixelated",
                      transition: "transform 0.1s",
                    }}
                    onMouseDown={e => (e.currentTarget.style.transform = "scale(0.95)")}
                    onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
                    onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
                  >
                    <span className="text-yellow-400 text-3xl">⚒️</span>
                  </div>
                  {/* Cauldron Slot */}
                  <div
                    className="aspect-square flex items-center justify-center cursor-pointer"
                    style={{
                      background: "linear-gradient(135deg, #6b5b73 0%, #574c63 50%, #453953 100%)",
                      border: "2px solid #453953",
                      borderRadius: "0px",
                      boxShadow: `
                        inset 1px 1px 0px #7c6e86,
                        inset -1px -1px 0px #453953,
                        2px 2px 4px rgba(0, 0, 0, 0.3)
                      `,
                      imageRendering: "pixelated",
                      transition: "transform 0.1s",
                    }}
                    onMouseDown={e => (e.currentTarget.style.transform = "scale(0.95)")}
                    onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
                    onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
                  >
                    <span className="text-yellow-400 text-3xl">⚗️</span>
                  </div>
                </div>
              </div>

              {/* Recipe Stats - 2D Game Style */}
              <div
                className="p-4 mb-6"
                style={{
                  background: "linear-gradient(135deg, #4b5563 0%, #374151 50%, #1f2937 100%)",
                  border: "2px solid #1f2937",
                  borderRadius: "0px",
                  boxShadow: `
                    inset 1px 1px 0px #6b7280,
                    inset -1px -1px 0px #1f2937,
                    2px 2px 4px rgba(0, 0, 0, 0.3)
                  `,
                  imageRendering: "pixelated",
                }}
              >
                <h3
                  className="text-lg font-bold pixel-font mb-3"
                  style={{ color: "#fbbf24", textShadow: "1px 1px 0px #1f2937" }}
                >
                  RECIPE INFO
                </h3>
                <div
                  className="pixel-font space-y-2 text-sm"
                  style={{ color: "#d1d5db", textShadow: "1px 1px 0px #1f2937" }}
                >
                  <div className="flex justify-between">
                    <span>Total:</span>
                    <span style={{ color: "#ffffff" }}>{recipes.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Shown:</span>
                    <span style={{ color: "#ffffff" }}>{filteredRecipes.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Difficulty:</span>
                    <span style={{ color: "#ffffff" }}>Master</span>
                  </div>
                </div>
              </div>

              {/* Search - 2D Game Style */}
              <div className="mb-6">
                <h3
                  className="text-lg font-bold pixel-font mb-3"
                  style={{ color: "#fbbf24", textShadow: "1px 1px 0px #1f2937" }}
                >
                  SEARCH
                </h3>
                <input
                  type="text"
                  placeholder="Search recipes..."
                  className="w-full px-3 py-2 pixel-font text-sm focus:outline-none"
                  style={{
                    background: "linear-gradient(135deg, #4b5563 0%, #374151 50%, #1f2937 100%)",
                    border: "2px solid #1f2937",
                    borderRadius: "0px",
                    color: "#ffffff",
                    textShadow: "1px 1px 0px #1f2937",
                    boxShadow: `
                      inset 1px 1px 0px #6b7280,
                      inset -1px -1px 0px #1f2937,
                      2px 2px 4px rgba(0, 0, 0, 0.3)
                    `,
                    imageRendering: "pixelated",
                  }}
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                />
              </div>

              {/* Category Buttons - 2D Game Style */}
              <div className="space-y-2 mb-6">
                <h3
                  className="text-lg font-bold pixel-font mb-3"
                  style={{ color: "#fbbf24", textShadow: "1px 1px 0px #1f2937" }}
                >
                  CATEGORIES
                </h3>
                <button
                  onClick={() => setActiveCategory(null)}
                  className="w-full p-3 pixel-font text-sm font-bold"
                  style={{
                    background: !activeCategory
                      ? "linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)"
                      : "linear-gradient(135deg, #6b7280 0%, #4b5563 50%, #374151 100%)",
                    border: `2px solid ${!activeCategory ? "#d97706" : "#374151"}`,
                    borderRadius: "0px",
                    color: !activeCategory ? "#451a03" : "#d1d5db",
                    textShadow: `1px 1px 0px ${!activeCategory ? "#fcd34d" : "#374151"}`,
                    boxShadow: `
                      inset 1px 1px 0px ${!activeCategory ? "#fcd34d" : "#9ca3af"},
                      inset -1px -1px 0px ${!activeCategory ? "#d97706" : "#374151"},
                      2px 2px 4px rgba(0, 0, 0, 0.3)
                    `,
                    imageRendering: "pixelated",
                    transform: "scale(1)",
                    transition: "transform 0.1s",
                  }}
                  onMouseDown={e => (e.currentTarget.style.transform = "scale(0.98)")}
                  onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
                  onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
                >
                  <div className="flex justify-between items-center">
                    <span>All Recipes</span>
                    <span
                      className="text-xs px-2 py-1"
                      style={{
                        background: "#1f2937",
                        borderRadius: "0px",
                        border: "1px solid #374151",
                        color: "#ffffff",
                      }}
                    >
                      {recipes.length}
                    </span>
                  </div>
                </button>
                {categories.map(category => (
                  <button
                    key={category}
                    onClick={() => setActiveCategory(category)}
                    className="w-full p-3 pixel-font text-sm font-bold"
                    style={{
                      background:
                        activeCategory === category
                          ? "linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)"
                          : "linear-gradient(135deg, #6b7280 0%, #4b5563 50%, #374151 100%)",
                      border: `2px solid ${activeCategory === category ? "#d97706" : "#374151"}`,
                      borderRadius: "0px",
                      color: activeCategory === category ? "#451a03" : "#d1d5db",
                      textShadow: `1px 1px 0px ${activeCategory === category ? "#fcd34d" : "#374151"}`,
                      boxShadow: `
                        inset 1px 1px 0px ${activeCategory === category ? "#fcd34d" : "#9ca3af"},
                        inset -1px -1px 0px ${activeCategory === category ? "#d97706" : "#374151"},
                        2px 2px 4px rgba(0, 0, 0, 0.3)
                      `,
                      imageRendering: "pixelated",
                      transform: "scale(1)",
                      transition: "transform 0.1s",
                    }}
                    onMouseDown={e => (e.currentTarget.style.transform = "scale(0.98)")}
                    onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
                    onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
                  >
                    <div className="flex justify-between items-center">
                      <span>{category.charAt(0).toUpperCase() + category.slice(1)}</span>
                      <span
                        className="text-xs px-2 py-1"
                        style={{
                          background: "#1f2937",
                          borderRadius: "0px",
                          border: "1px solid #374151",
                          color: "#ffffff",
                        }}
                      >
                        {getRecipesByCategory(category)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Action Buttons - 2D Game Style */}
              <div className="space-y-3">
                <button
                  className="w-full p-3 pixel-font text-sm font-bold text-white"
                  style={{
                    background: "linear-gradient(135deg, #3b82f6 0%, #2563eb 50%, #1d4ed8 100%)",
                    border: "2px solid #1d4ed8",
                    borderRadius: "0px",
                    textShadow: "1px 1px 0px #1d4ed8",
                    boxShadow: `
                      inset 1px 1px 0px #60a5fa,
                      inset -1px -1px 0px #1d4ed8,
                      2px 2px 4px rgba(0, 0, 0, 0.3)
                    `,
                    imageRendering: "pixelated",
                    transform: "scale(1)",
                    transition: "transform 0.1s",
                  }}
                  onMouseDown={e => (e.currentTarget.style.transform = "scale(0.98)")}
                  onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
                  onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
                >
                  CRAFT ALL
                </button>
                <Link
                  href="/inventory"
                  className="block w-full p-3 pixel-font text-center text-sm font-bold text-white"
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
                  onMouseDown={e => (e.currentTarget.style.transform = "scale(0.98)")}
                  onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
                  onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
                >
                  INVENTORY
                </Link>
              </div>
            </div>

            {/* Right Main Area - 2D Game Style */}
            <div className="flex-1 p-6 overflow-hidden">
              {filteredRecipes.length === 0 ? (
                <div className="h-full flex items-center justify-center">
                  <div
                    className="text-center p-12 max-w-md"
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
                    <div className="text-6xl mb-4">📜</div>
                    <h2
                      className="text-3xl font-bold pixel-font mb-4"
                      style={{ color: "#fbbf24", textShadow: "2px 2px 0px #451a03" }}
                    >
                      No Recipes Found
                    </h2>
                    <p className="pixel-font mb-6" style={{ color: "#d1d5db", textShadow: "1px 1px 0px #451a03" }}>
                      {searchTerm || activeCategory
                        ? "No recipes match your current filters. Try adjusting your search or category."
                        : "No crafting recipes are available at the moment."}
                    </p>
                    {(searchTerm || activeCategory) && (
                      <button
                        onClick={() => {
                          setSearchTerm("");
                          setActiveCategory(null);
                        }}
                        className="px-6 py-3 pixel-font font-bold text-white"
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
                        }}
                      >
                        Clear Filters
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Recipe Header */}
                  <div className="flex justify-between items-center mb-4">
                    <h2
                      className="text-xl font-bold pixel-font"
                      style={{ color: "#fbbf24", textShadow: "1px 1px 0px #451a03" }}
                    >
                      {activeCategory ? activeCategory.toUpperCase() : "ALL"} RECIPES
                    </h2>
                    <div className="pixel-font text-sm" style={{ color: "#d1d5db", textShadow: "1px 1px 0px #451a03" }}>
                      {filteredRecipes.length} recipes available
                    </div>
                  </div>

                  {/* Recipe Grid - 2D Game Style */}
                  <div
                    className="p-4 overflow-y-auto"
                    style={{
                      height: isInIframe ? "calc(100vh - 160px)" : "500px",
                      background: `
                        linear-gradient(
                          90deg,
                          rgba(251, 191, 36, 0.1) 0px,
                          rgba(251, 191, 36, 0.1) 1px,
                          transparent 1px,
                          transparent 50px
                        ),
                        linear-gradient(
                          0deg,
                          rgba(251, 191, 36, 0.1) 0px,
                          rgba(251, 191, 36, 0.1) 1px,
                          transparent 1px,
                          transparent 50px
                        ),
                        linear-gradient(135deg, #4b5563 0%, #374151 50%, #1f2937 100%)
                      `,
                      border: "2px solid #1f2937",
                      borderRadius: "0px",
                      boxShadow: `
                        inset 1px 1px 0px #6b7280,
                        inset -1px -1px 0px #1f2937,
                        2px 2px 4px rgba(0, 0, 0, 0.3)
                      `,
                      imageRendering: "pixelated",
                    }}
                  >
                    <div className="grid grid-cols-8 gap-1">
                      {filteredRecipes.map((recipe, index) => {
                        const resultDetails = getItemDetails(recipe.result.id);

                        return (
                          <div
                            key={index}
                            className="aspect-square cursor-pointer relative"
                            style={{
                              background: "linear-gradient(135deg, #6b5b73 0%, #574c63 50%, #453953 100%)",
                              border: "2px solid #453953",
                              borderRadius: "0px",
                              boxShadow: `
                                inset 1px 1px 0px #7c6e86,
                                inset -1px -1px 0px #453953,
                                2px 2px 4px rgba(0, 0, 0, 0.3)
                              `,
                              imageRendering: "pixelated",
                              transform: "scale(1)",
                              transition: "transform 0.1s",
                            }}
                            onMouseEnter={e => {
                              handleMouseEnter(recipe, e);
                              e.currentTarget.style.transform = "scale(1.05)";
                            }}
                            onMouseLeave={() => {
                              handleMouseLeave();
                              const target = event?.currentTarget as HTMLElement;
                              if (target) target.style.transform = "scale(1)";
                            }}
                            onClick={() => {
                              playButtonSound();
                              openRecipeModal(recipe);
                            }}
                          >
                            <div className="relative w-full h-full p-1">
                              <Image
                                src={`/assets/icons${resultDetails.icon.path}`}
                                alt={resultDetails.name}
                                fill
                                className="object-contain drop-shadow-lg"
                                style={{ imageRendering: "pixelated" }}
                              />
                              {recipe.result.quantity > 1 && (
                                <div
                                  className="absolute -bottom-1 -right-1 text-xs font-bold px-1 min-w-[16px] text-center pixel-font"
                                  style={{
                                    background: "#fbbf24",
                                    color: "#451a03",
                                    border: "1px solid #f59e0b",
                                    borderRadius: "0px",
                                    textShadow: "1px 1px 0px #fcd34d",
                                  }}
                                >
                                  {recipe.result.quantity > 99 ? "99+" : recipe.result.quantity}
                                </div>
                              )}
                              {/* Crafting indicator */}
                              <div
                                className="absolute -top-1 -left-1 text-xs font-bold px-1 pixel-font"
                                style={{
                                  background: "#16a34a",
                                  color: "#ffffff",
                                  border: "1px solid #15803d",
                                  borderRadius: "0px",
                                  textShadow: "1px 1px 0px #15803d",
                                }}
                              >
                                ⚒
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Recipe Detail Modal */}
        {selectedRecipe && (
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
            <div className="bg-gradient-to-br from-amber-900 to-stone-900 border-4 border-yellow-600 rounded-lg p-8 max-w-4xl w-full max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold text-yellow-200 logo-font">RECIPE DETAILS</h2>
                <button
                  onClick={() => setSelectedRecipe(null)}
                  className="text-red-400 hover:text-red-300 text-2xl transition-colors"
                >
                  ×
                </button>
              </div>

              <div className="text-center mb-6">
                <div className="w-24 h-24 mx-auto mb-4 border-2 border-yellow-600 rounded p-2 bg-stone-800">
                  <Image
                    src={`/assets/icons${getItemDetails(selectedRecipe.result.id).icon.path}`}
                    alt={getItemDetails(selectedRecipe.result.id).name}
                    width={80}
                    height={80}
                    className="w-full h-full object-contain"
                  />
                </div>
                <h3 className="text-xl font-bold text-yellow-200 pixel-font mb-2">
                  {getItemDetails(selectedRecipe.result.id).name}
                </h3>
                <p className="text-yellow-300 pixel-font">
                  Result: {selectedRecipe.result.quantity}x {getItemDetails(selectedRecipe.result.id).name}
                </p>
              </div>

              {/* Ingredients Section */}
              <div className="bg-gradient-to-br from-stone-800 to-stone-900 border-3 border-yellow-700 rounded-lg p-6 mb-6">
                <h3 className="text-lg font-bold text-yellow-200 logo-font mb-4 text-center">REQUIRED INGREDIENTS</h3>
                <div className="grid grid-cols-4 gap-4">
                  {selectedRecipe.ingredients.map((ingredient, idx) => {
                    const ingDetails = getItemDetails(ingredient.id);
                    return (
                      <div key={idx} className="text-center">
                        <div className="w-16 h-16 mx-auto mb-2 border-2 border-yellow-600 rounded p-1 bg-stone-800">
                          <Image
                            src={`/assets/icons${ingDetails.icon.path}`}
                            alt={ingDetails.name}
                            width={56}
                            height={56}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <p className="text-yellow-300 pixel-font text-sm font-bold">{ingDetails.name}</p>
                        <p className="text-yellow-400 pixel-font text-xs">x{ingredient.quantity}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Craft Button */}
              <div className="text-center">
                {!systemsReady ? (
                  <div className="space-y-2">
                    <button
                      disabled
                      className="bg-gradient-to-r from-gray-600 to-gray-500 border-gray-500 text-gray-300 cursor-not-allowed border-2 rounded px-8 py-3 font-bold pixel-font"
                    >
                      CRAFT ITEM
                    </button>
                    <p className="text-yellow-400 text-sm pixel-font">
                      ⚠️ Please start the game first to enable crafting
                    </p>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={() => {
                        playButtonSound();
                        handleCraftItem();
                      }}
                      disabled={!canCraft || isCrafting}
                      className={`border-2 rounded px-8 py-3 font-bold pixel-font transition-all ${
                        canCraft && !isCrafting
                          ? "bg-gradient-to-r from-green-700 to-green-600 hover:from-green-600 hover:to-green-500 border-green-500 text-green-100"
                          : "bg-gradient-to-r from-gray-600 to-gray-500 border-gray-500 text-gray-300 cursor-not-allowed"
                      }`}
                    >
                      {isCrafting ? "CRAFTING..." : "CRAFT ITEM"}
                    </button>
                    {!canCraft && selectedRecipe && (
                      <p className="text-red-400 text-sm mt-2 pixel-font">
                        ❌ Missing required ingredients or inventory full
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tooltip */}
        {showTooltip && (
          <div
            className="fixed z-50 bg-gradient-to-br from-amber-900 to-stone-900 border-2 border-yellow-600 rounded p-3 max-w-xs pixel-font shadow-xl"
            style={{ left: showTooltip.x, top: showTooltip.y }}
          >
            <div className="flex items-center space-x-2 mb-2">
              <div className="w-8 h-8 border border-yellow-600 rounded p-1 bg-stone-800">
                <Image
                  src={`/assets/icons${getItemDetails(showTooltip.recipe.result.id).icon.path}`}
                  alt={getItemDetails(showTooltip.recipe.result.id).name}
                  width={24}
                  height={24}
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="font-bold text-yellow-200 text-sm">
                {getItemDetails(showTooltip.recipe.result.id).name}
              </span>
            </div>
            <div className="text-yellow-300 text-xs">
              <div>Result: {showTooltip.recipe.result.quantity}x</div>
              <div>Ingredients: {showTooltip.recipe.ingredients.length}</div>
              <div className="capitalize">Click to view recipe</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RecipePage;
