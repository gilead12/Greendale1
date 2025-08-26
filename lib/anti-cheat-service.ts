import { supabase } from "./supabase";

export interface CollectionEvent {
  walletAddress: string;
  layerName: string;
  positionX: number;
  positionY: number;
  tileId: number;
  itemId: string;
  quantity: number;
}

export interface ValidationResult {
  valid: boolean;
  reason: string;
  violation_logged: boolean;
}

export interface AntiCheatViolation {
  id: number;
  wallet_address: string;
  violation_type: string;
  details: any;
  detected_at: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  reviewed: boolean;
}

export interface CollectionAnalytics {
  item_id: string;
  total_collected: number;
  unique_locations: number;
  first_collection: string;
  last_collection: string;
  collections_per_hour: number;
}

/**
 * Anti-Cheat Service integrates with the special tables to provide
 * collection validation, audit logging, and analytics
 */
export class AntiCheatService {
  private static instance: AntiCheatService;
  private isEnabled = true; // ✅ ENABLED - Database functions successfully deployed via Supabase CLI

  public static getInstance(): AntiCheatService {
    if (!AntiCheatService.instance) {
      AntiCheatService.instance = new AntiCheatService();
    }
    return AntiCheatService.instance;
  }

  /**
   * Record an item collection event
   */
  async recordCollection(event: CollectionEvent): Promise<boolean> {
    if (!this.isEnabled) return true;

    try {
      const { data, error } = await supabase.rpc("record_item_collection", {
        p_wallet_address: event.walletAddress,
        p_layer_name: event.layerName,
        p_position_x: event.positionX,
        p_position_y: event.positionY,
        p_tile_id: event.tileId,
        p_item_id: event.itemId,
        p_quantity: event.quantity,
      });

      if (error) {
        // console.error("Error recording collection:", {
        //   error: error instanceof Error ? error.message : String(error),
        //   errorObject: error,
        //   code: error.code || "unknown",
        //   details: error.details || "no details",
        //   hint: error.hint || "no hint",
        //   fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
        //   errorType: typeof error,
        //   errorConstructor: error?.constructor?.name || "unknown",
        //   event,
        // });
        return false;
      }

      return data === true;
    } catch (error) {
      // console.error("Error in recordCollection:", {
      //   error: error instanceof Error ? error.message : String(error),
      //   errorObject: error,
      //   errorType: typeof error,
      //   errorConstructor: error?.constructor?.name || "unknown",
      //   fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
      //   event,
      // });
      return false;
    }
  }

  /**
   * Validate an item collection before allowing it
   */
  async validateCollection(
    walletAddress: string,
    positionX: number,
    positionY: number,
    itemId: string,
    quantity: number = 1,
  ): Promise<ValidationResult> {
    if (!this.isEnabled) {
      return { valid: true, reason: "", violation_logged: false };
    }

    try {
      const { data, error } = await supabase.rpc("validate_collection", {
        p_wallet_address: walletAddress,
        p_position_x: positionX,
        p_position_y: positionY,
        p_item_id: itemId,
        p_quantity: quantity,
      });

      if (error) {
        // console.error("Error in validateCollection:", {
        //   error: error instanceof Error ? error.message : String(error),
        //   errorObject: error,
        //   code: error.code || "unknown",
        //   details: error.details || "no details",
        //   hint: error.hint || "no hint",
        //   fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
        //   errorType: typeof error,
        //   errorConstructor: error?.constructor?.name || "unknown",
        //   walletAddress,
        //   positionX,
        //   positionY,
        //   itemId,
        //   quantity,
        // });
        return { valid: false, reason: "Validation error", violation_logged: false };
      }

      const result = data as ValidationResult;

      if (!result.valid) {
      }

      return result;
    } catch (error) {
      // console.error("Error in validateCollection catch:", {
      //   error: error instanceof Error ? error.message : String(error),
      //   errorObject: error,
      //   errorType: typeof error,
      //   errorConstructor: error?.constructor?.name || "unknown",
      //   fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
      //   walletAddress,
      //   positionX,
      //   positionY,
      //   itemId,
      //   quantity,
      // });
      return { valid: false, reason: "Validation error", violation_logged: false };
    }
  }

  /**
   * Get collection history for a player
   */
  async getCollectionHistory(walletAddress: string, limit: number = 50) {
    try {
      const { data, error } = await supabase.rpc("get_collection_history", {
        p_wallet_address: walletAddress,
        p_limit: limit,
      });

      if (error) {
        // console.error("Error in getCollectionHistory:", {
        //   error: error instanceof Error ? error.message : String(error),
        //   errorObject: error,
        //   code: error.code || "unknown",
        //   details: error.details || "no details",
        //   hint: error.hint || "no hint",
        //   fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
        //   errorType: typeof error,
        //   errorConstructor: error?.constructor?.name || "unknown",
        //   walletAddress,
        //   limit,
        // });
        return [];
      }

      return data || [];
    } catch (error) {
      // console.error("Error in getCollectionHistory catch:", {
      //   error: error instanceof Error ? error.message : String(error),
      //   errorObject: error,
      //   errorType: typeof error,
      //   errorConstructor: error?.constructor?.name || "unknown",
      //   fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
      //   walletAddress,
      //   limit,
      // });
      return [];
    }
  }

  /**
   * Get anti-cheat violations (admin function)
   */
  async getViolations(walletAddress?: string, severity?: string, limit: number = 100): Promise<AntiCheatViolation[]> {
    try {
      const { data, error } = await supabase.rpc("get_anti_cheat_violations", {
        p_wallet_address: walletAddress || null,
        p_severity: severity || null,
        p_limit: limit,
      });

      if (error) {
        // console.error("Error in getViolations:", {
        //   error: error instanceof Error ? error.message : String(error),
        //   errorObject: error,
        //   code: error.code || "unknown",
        //   details: error.details || "no details",
        //   hint: error.hint || "no hint",
        //   fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
        //   errorType: typeof error,
        //   errorConstructor: error?.constructor?.name || "unknown",
        //   walletAddress,
        //   severity,
        //   limit,
        // });
        return [];
      }

      return data || [];
    } catch (error) {
      // console.error("Error in getViolations catch:", {
      //   error: error instanceof Error ? error.message : String(error),
      //   errorObject: error,
      //   errorType: typeof error,
      //   errorConstructor: error?.constructor?.name || "unknown",
      //   fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
      //   walletAddress,
      //   severity,
      //   limit,
      // });
      return [];
    }
  }

  /**
   * Get audit logs (admin function)
   */
  async getAuditLogs(walletAddress?: string, tableName?: string, operation?: string, limit: number = 100) {
    try {
      const { data, error } = await supabase.rpc("get_audit_logs", {
        p_wallet_address: walletAddress || null,
        p_table_name: tableName || null,
        p_operation: operation || null,
        p_limit: limit,
      });

      if (error) {
        // console.error("Error in getAuditLogs:", {
        //   error: error instanceof Error ? error.message : String(error),
        //   errorObject: error,
        //   code: error.code || "unknown",
        //   details: error.details || "no details",
        //   hint: error.hint || "no hint",
        //   fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
        //   errorType: typeof error,
        //   errorConstructor: error?.constructor?.name || "unknown",
        //   walletAddress,
        //   tableName,
        //   operation,
        //   limit,
        // });
        return [];
      }

      return data || [];
    } catch (error) {
      // console.error("Error in getAuditLogs catch:", {
      //   error: error instanceof Error ? error.message : String(error),
      //   errorObject: error,
      //   errorType: typeof error,
      //   errorConstructor: error?.constructor?.name || "unknown",
      //   fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
      //   walletAddress,
      //   tableName,
      //   operation,
      //   limit,
      // });
      return [];
    }
  }

  /**
   * Get collection analytics
   */
  async getCollectionAnalytics(walletAddress?: string, hours: number = 24): Promise<CollectionAnalytics[]> {
    try {
      const { data, error } = await supabase.rpc("get_collection_analytics", {
        p_wallet_address: walletAddress || null,
        p_hours: hours,
      });

      if (error) {
        // console.error("Error in getCollectionAnalytics:", {
        //   error: error instanceof Error ? error.message : String(error),
        //   errorObject: error,
        //   code: error.code || "unknown",
        //   details: error.details || "no details",
        //   hint: error.hint || "no hint",
        //   fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
        //   errorType: typeof error,
        //   errorConstructor: error?.constructor?.name || "unknown",
        //   walletAddress,
        //   hours,
        // });
        return [];
      }

      return data || [];
    } catch (error) {
      // console.error("Error in getCollectionAnalytics catch:", {
      //   error: error instanceof Error ? error.message : String(error),
      //   errorObject: error,
      //   errorType: typeof error,
      //   errorConstructor: error?.constructor?.name || "unknown",
      //   fullError: JSON.stringify(error, Object.getOwnPropertyNames(error)),
      //   walletAddress,
      //   hours,
      // });
      return [];
    }
  }

  /**
   * Enable/disable anti-cheat validation
   */
  setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
  }

  /**
   * Check if anti-cheat is enabled
   */
  isAntiCheatEnabled(): boolean {
    return this.isEnabled;
  }
}
