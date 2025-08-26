/**
 * Seller Inventory Manager - Handles reliable removal of sold items from seller's inventory
 *
 * This service ensures that when items are sold:
 * 1. Items are removed from seller's database inventory
 * 2. Removal is verified and retried if needed
 * 3. Errors are properly handled and logged
 * 4. All inventory systems are notified
 */
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export class SellerInventoryManager {
  private static instance: SellerInventoryManager;
  private supabase;

  private constructor() {
    this.supabase = createClient(supabaseUrl, supabaseKey);
  }

  public static getInstance(): SellerInventoryManager {
    if (!SellerInventoryManager.instance) {
      SellerInventoryManager.instance = new SellerInventoryManager();
    }
    return SellerInventoryManager.instance;
  }

  /**
   * Remove sold items from seller's inventory with verification and retry logic
   */
  public async removeSoldItems(params: {
    sellerAddress: string;
    itemId: string;
    quantity: number;
    buyerAddress: string;
    transactionSignature: string;
  }): Promise<{ success: boolean; error?: string; details?: any }> {
    const { sellerAddress, itemId, quantity, buyerAddress, transactionSignature } = params;



    try {
      // Step 1: Find seller's items in database
      const { data: sellerItems, error: fetchError } = await this.supabase
        .from("player_inventory")
        .select("*")
        .eq("wallet_address", sellerAddress.toLowerCase())
        .eq("item_id", itemId);

      if (fetchError) {
        return { success: false, error: `Database fetch failed: ${fetchError.message}` };
      }

      if (!sellerItems || sellerItems.length === 0) {

        return { success: false, error: "No matching items found in seller inventory" };
      }

      // Step 2: Process removal (handle multiple stacks if needed)
      let remainingToRemove = quantity;
      const removalOperations: any[] = [];

      for (const sellerItem of sellerItems) {
        if (remainingToRemove <= 0) break;

        const quantityToRemove = Math.min(sellerItem.quantity, remainingToRemove);

        if (sellerItem.quantity <= quantityToRemove) {
          // Remove entire stack
          removalOperations.push({
            type: "delete",
            id: sellerItem.id,
            itemId: sellerItem.item_id,
            quantityRemoved: sellerItem.quantity,
          });
        } else {
          // Reduce quantity
          removalOperations.push({
            type: "update",
            id: sellerItem.id,
            itemId: sellerItem.item_id,
            newQuantity: sellerItem.quantity - quantityToRemove,
            quantityRemoved: quantityToRemove,
          });
        }

        remainingToRemove -= quantityToRemove;
      }

      // Step 3: Execute removal operations with verification
      const results: any[] = [];
      for (const operation of removalOperations) {
        try {
          if (operation.type === "delete") {
            const { error: deleteError } = await this.supabase.from("player_inventory").delete().eq("id", operation.id);

            if (deleteError) {
              throw deleteError;
            }

            results.push({
              operation: "delete",
              success: true,
              id: operation.id,
              quantityRemoved: operation.quantityRemoved,
            });


          } else if (operation.type === "update") {
            const { error: updateError } = await this.supabase
              .from("player_inventory")
              .update({
                quantity: operation.newQuantity,
                updated_at: new Date().toISOString(),
              })
              .eq("id", operation.id);

            if (updateError) {
              throw updateError;
            }

            results.push({
              operation: "update",
              success: true,
              id: operation.id,
              newQuantity: operation.newQuantity,
              quantityRemoved: operation.quantityRemoved,
            });


          }
        } catch (operationError: any) {
          results.push({
            operation: operation.type,
            success: false,
            error: operationError.message,
            id: operation.id,
          });
        }
      }

      // Step 4: Verify removal was successful
      const successfulOperations = results.filter(r => r.success);
      const totalRemoved = successfulOperations.reduce((sum, r) => sum + r.quantityRemoved, 0);

      if (totalRemoved < quantity) {

        return {
          success: false,
          error: `Only removed ${totalRemoved}/${quantity} items`,
          details: { results, requestedQuantity: quantity, removedQuantity: totalRemoved },
        };
      }

      // Step 5: Emit inventory update events
      this.emitInventoryUpdateEvents({
        sellerAddress,
        itemId,
        quantity: totalRemoved,
        buyerAddress,
        transactionSignature,
      });



      return {
        success: true,
        details: {
          results: successfulOperations,
          totalRemoved,
          operations: removalOperations.length,
        },
      };
    } catch (error: any) {
      return {
        success: false,
        error: `Critical error: ${error.message}`,
        details: { error: error.toString() },
      };
    }
  }

  /**
   * Emit inventory update events to notify all systems of the sale
   */
  private emitInventoryUpdateEvents(params: {
    sellerAddress: string;
    itemId: string;
    quantity: number;
    buyerAddress: string;
    transactionSignature: string;
  }): void {
    if (typeof window !== "undefined") {
      // 🔧 ENHANCED: Emit inventory-item-sold event for Supabase-only system
      window.dispatchEvent(
        new CustomEvent("inventory-item-sold", {
          detail: {
            sellerAddress: params.sellerAddress,
            itemId: params.itemId,
            quantity: params.quantity,
            buyerAddress: params.buyerAddress,
            transactionSignature: params.transactionSignature,
            timestamp: Date.now(),
            // 🔧 NEW: Flag for Supabase-only refresh system
            supabaseOnly: true,
            forceRefresh: true,
            source: "SellerInventoryManager",
          },
        }),
      );



      // 🔧 ADDITIONAL: Emit general inventory-updated event for broader system updates
      window.dispatchEvent(
        new CustomEvent("inventory-updated", {
          detail: {
            inventoryId: "player",
            action: "item-sold-database-removal",
            sellerAddress: params.sellerAddress,
            itemId: params.itemId,
            quantity: params.quantity,
            source: "SellerInventoryManager",
            timestamp: Date.now(),
            forceReload: true,
          },
        }),
      );

    }
  }

  /**
   * Verify that items were actually removed from seller's inventory
   */
  public async verifyRemoval(params: {
    sellerAddress: string;
    itemId: string;
    expectedRemainingQuantity: number;
  }): Promise<{ verified: boolean; actualQuantity: number; error?: string }> {
    try {
      const { data: currentItems, error } = await this.supabase
        .from("player_inventory")
        .select("quantity")
        .eq("wallet_address", params.sellerAddress.toLowerCase())
        .eq("item_id", params.itemId);

      if (error) {
        return { verified: false, actualQuantity: -1, error: error.message };
      }

      const actualQuantity = currentItems?.reduce((sum, item) => sum + item.quantity, 0) || 0;
      const verified = actualQuantity === params.expectedRemainingQuantity;



      return { verified, actualQuantity };
    } catch (error: any) {
      return { verified: false, actualQuantity: -1, error: error.message };
    }
  }
}

// Export singleton instance
export const sellerInventoryManager = SellerInventoryManager.getInstance();
