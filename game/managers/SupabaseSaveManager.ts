import { GameSave, SaveMetadata } from "./SaveManager";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
}

const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

export default class SupabaseSaveManager {
  /**
   * Initialize a new player with default empty values in Supabase
   */
  static async initializeNewPlayer(walletAddress: string): Promise<boolean> {
    try {
      if (!supabase) {
        return false;
      }

      if (!walletAddress) {
        return false;
      }


      // Create default empty game save for new player
      const defaultGameSave: GameSave = {
        version: 1,
        timestamp: Date.now(),
        player: {
          position: { x: 12, y: 12 }, // Default starting position
          health: 100, // Full health
          selectedHotbarSlot: 0, // First hotbar slot
        },
        inventory: [], // Empty inventory - no starter items
        farming: [], // No crops planted
        mapChanges: [], // No map modifications
      };

      // Call the Supabase function to save the empty state
      const { data, error } = await supabase.rpc("save_game_state", {
        p_wallet_address: walletAddress.toLowerCase(),
        p_save_data: defaultGameSave,
      });

      if (error) {
        return false;
      }

      return data === true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Save game data to Supabase
   */
  static async saveToSupabase(gameSave: GameSave, walletAddress?: string): Promise<boolean> {
    try {
      if (!supabase) {
        return false;
      }

      if (!walletAddress) {
        return false;
      }

      // Call the Supabase function to save game state
      const { data, error } = await supabase.rpc("save_game_state", {
        p_wallet_address: walletAddress.toLowerCase(),
        p_save_data: gameSave,
      });

      if (error) {
        return false;
      }

      return data === true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Load game data from Supabase
   */
  static async loadFromSupabase(walletAddress?: string): Promise<GameSave | null> {
    try {
      if (!supabase) {
        return null;
      }

      if (!walletAddress) {
        return null;
      }

      // Call the Supabase function to load game state
      const { data, error } = await supabase.rpc("load_game_state", {
        p_wallet_address: walletAddress.toLowerCase(),
      });

      if (error) {
        return null;
      }

      if (!data) {
        return null;
      }

      return data as GameSave;
    } catch (error) {
      return null;
    }
  }

  /**
   * Check if player has save data in Supabase
   */
  static async hasSaveData(walletAddress?: string): Promise<boolean> {
    try {
      if (!supabase || !walletAddress) {
        return false;
      }

      const { data, error } = await supabase
        .from("players")
        .select("wallet_address")
        .eq("wallet_address", walletAddress.toLowerCase())
        .single();

      if (error && error.code !== "PGRST116") {
        // PGRST116 = no rows found
        return false;
      }

      return !!data;
    } catch (error) {
      return false;
    }
  }

  /**
   * Delete save data from Supabase
   */
  static async deleteFromSupabase(walletAddress?: string): Promise<boolean> {
    try {
      if (!supabase) {
        return false;
      }

      if (!walletAddress) {
        return false;
      }

      const { error } = await supabase.from("players").delete().eq("wallet_address", walletAddress.toLowerCase());

      if (error) {
        return false;
      }

      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Reset an existing player to default empty state (useful for starting fresh)
   */
  static async resetPlayerToEmpty(walletAddress: string): Promise<boolean> {
    try {
      if (!supabase) {
        return false;
      }

      if (!walletAddress) {
        return false;
      }


      // Create clean empty game save
      const emptyGameSave: GameSave = {
        version: 1,
        timestamp: Date.now(),
        player: {
          position: { x: 12, y: 12 }, // Default starting position
          health: 100, // Full health
          selectedHotbarSlot: 0, // First hotbar slot
        },
        inventory: [], // Empty inventory
        farming: [], // No crops planted
        mapChanges: [], // No map modifications
      };

      // Save the empty state to Supabase
      const { data, error } = await supabase.rpc("save_game_state", {
        p_wallet_address: walletAddress.toLowerCase(),
        p_save_data: emptyGameSave,
      });

      if (error) {
        return false;
      }


      return data === true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Save metadata to Supabase
   */
  static async saveMetadata(metadata: SaveMetadata, walletAddress?: string): Promise<boolean> {
    try {
      if (!supabase) {
        return false;
      }

      if (!walletAddress) {
        return false;
      }

      // Call the Supabase function to save metadata
      const { data, error } = await supabase.rpc("save_game_metadata", {
        p_wallet_address: walletAddress.toLowerCase(),
        p_metadata: metadata,
      });

      if (error) {
        return false;
      }

      return data === true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Load metadata from Supabase
   */
  static async loadMetadata(walletAddress?: string): Promise<SaveMetadata | null> {
    try {
      if (!supabase) {
        return null;
      }

      if (!walletAddress) {
        return null;
      }

      // Call the Supabase function to load metadata
      const { data, error } = await supabase.rpc("load_game_metadata", {
        p_wallet_address: walletAddress.toLowerCase(),
      });

      if (error) {
        return null;
      }

      return data as SaveMetadata;
    } catch (error) {
      return null;
    }
  }
}
