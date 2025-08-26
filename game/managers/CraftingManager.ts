import { EventBus } from "../EventBus";
import SystemManager from "../SystemManager";
import { Item } from "../resources/Item";
import Recipes from "../resources/recipes.json";
import InventoryManager from "./InventoryManager";
import MaterialManager from "./MaterialManager";


export interface Recipe {
  id: string;
  ingredients: Item[];
  result: Item;
}

export default class CraftingManager {
  private recipes: Map<string, Recipe> = new Map();

  constructor(private inventoryManager: InventoryManager) {}

  loadRecipes(materialManager: MaterialManager): void {
    const convertItem = (item: { id: string; quantity: number }): Item => {
      return new Item(materialManager.getMaterial(item.id)!, item.quantity);
    };

    try {
      Recipes.recipes.forEach((recipe, index) => {
        this.registerRecipe({
          id: String(index),
          ingredients: recipe.ingredients.map(item => convertItem(item)),
          result: convertItem(recipe.result),
        });
      });

    } catch (error) {
      // console.error("❌ CraftingManager: Error loading recipes:", error);
    }
  }

  // Register a new crafting recipe
  public registerRecipe(recipe: Recipe): void {
    this.recipes.set(recipe.id, recipe);
  }

  // Get all available recipes
  public getRecipes(): Recipe[] {
    return Array.from(this.recipes.values());
  }

  // Check if player has required ingredients for a recipe
  public canCraft(recipeId: string, playerInventory: Item[]): boolean {
    const recipe = this.recipes.get(recipeId);

    if (!recipe) return false;

    // Check if player has all required ingredients
    return recipe.ingredients.every(
      ingredient =>
        playerInventory
          .filter(item => item.type.id === ingredient.type.id)
          .reduce((total, item) => total + item.quantity, 0) >= ingredient.quantity,
    );
  }

  public craftItem(recipeId: string): boolean {
    const recipe = this.recipes.get(recipeId);

    if (!recipe) {
      // console.warn(`⚠️ CraftingManager: Recipe ${recipeId} not found`);
      return false;
    }
    if (!this.canCraft(recipeId, this.inventoryManager.getItemsNotNull())) {
      // console.warn(`⚠️ CraftingManager: Cannot craft recipe ${recipeId} - missing ingredients`);
      return false;
    }
    if (!this.inventoryManager.canAddItem(recipe.result)) {
      // console.warn(`⚠️ CraftingManager: Cannot craft recipe ${recipeId} - inventory full`);
      return false;
    }



    // 🔒 SAFETY: Create backup of current inventory state before crafting
    const inventoryBackup = this.createInventoryBackup();

    try {
      // Consume ingredients
      const success = this.inventoryManager.removeItems(recipe.ingredients);
      if (!success) {
        return false;
      }

      // Add crafted item to inventory immediately
      const addSuccess = this.inventoryManager.addItem(recipe.result);
      if (!addSuccess) {
        // 🔄 ROLLBACK: Restore ingredients if we can't add the result
        this.restoreInventoryBackup(inventoryBackup);
        return false;
      }

      // 💾 SAFETY: Save to blockchain immediately after successful craft
      setTimeout(async () => {
        try {
          const saveSuccess = await SystemManager.instance.saveManager.saveGameToSupabase();
          if (!saveSuccess) {
            // console.warn("⚠️ CraftingManager: Failed to save after crafting");
          }
        } catch (error) {
          // console.error("❌ CraftingManager: Error saving after crafting:", error);
        }
      }, 500); // Quick save after crafting

      // Emit crafting events for visual feedback and sound effects
      EventBus.emit("craft-item", {
        result: recipe.result,
        recipe,
      });



      return true;
    } catch (error) {
      // 🔄 ROLLBACK: Restore inventory on any error
      this.restoreInventoryBackup(inventoryBackup);
      return false;
    }
  }

  /**
   * Create a backup of current inventory state for rollback purposes
   */
  private createInventoryBackup(): any {
    const items = this.inventoryManager.getItemsNotNull();
    return items.map(item => ({
      id: item.id,
      quantity: item.quantity,
      slotIndex: this.inventoryManager.findItemSlot(item.id),
    }));
  }

  /**
   * Restore inventory from backup (rollback mechanism)
   */
  private restoreInventoryBackup(backup: any[]): void {
    try {
      // Clear current inventory
      const inventory = this.inventoryManager.getInventory("player");
      if (inventory) {
        inventory.slots.forEach(slot => {
          slot.item = null;
        });
      }

      // Restore items from backup
      backup.forEach(backupItem => {
        const material = SystemManager.instance.materialManager.getMaterial(backupItem.id);
        if (material) {
          const item = new Item(material, backupItem.quantity);
          this.inventoryManager.addItem(item);
        }
      });

    } catch (error) {
    }
  }

  /**
   * Clean up resources when the manager is destroyed
   */
  destroy(): void {
    // Clear all recipes
    this.recipes.clear();
  }
}
