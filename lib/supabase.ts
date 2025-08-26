import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false, // Faster for Web3 games
  },
  global: {
    headers: {
      "x-client-info": "greendale-game/1.0.0",
    },
  },
  db: {
    schema: "public",
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

// Database types for TypeScript
export interface PlayerRecord {
  wallet_address: string;
  rank: number;
  last_activity: string;
  transaction_count: number;
  total_items_traded: number;
  level: number;
  last_position_x: number;
  last_position_y: number;
  created_at: string;
  updated_at: string;
}

export interface PlayerActivity {
  id?: number;
  wallet_address: string;
  activity_type: "save" | "trade" | "login" | "marketplace" | "farming";
  transaction_hash?: string;
  timestamp: string;
  metadata?: any;
}

// Supabase service for player data
export class SupabasePlayerService {
  async getLeaderboard(limit = 100): Promise<PlayerRecord[]> {
    const { data, error } = await supabase.from("players").select("*").order("rank", { ascending: true }).limit(limit);

    if (error) {
      return [];
    }

    return data || [];
  }

  async getTopPlayers(limit = 100): Promise<PlayerRecord[]> {
    const { data, error } = await supabase
      .from("players")
      .select("*")
      .order("last_activity", { ascending: false })
      .order("transaction_count", { ascending: false })
      .limit(limit);

    if (error) {
      return [];
    }

    return data || [];
  }

  async updatePlayer(playerData: Partial<PlayerRecord> & { wallet_address: string }): Promise<boolean> {
    const now = new Date().toISOString();

    const { error } = await supabase.from("players").upsert({
      ...playerData,
      wallet_address: playerData.wallet_address.toLowerCase(),
      updated_at: now,
    });

    if (error) {
      return false;
    }

    return true;
  }

  async upsertPlayer(address: string, data: Partial<PlayerRecord>): Promise<void> {
    const now = new Date().toISOString();

    const { error } = await supabase.from("players").upsert({
      wallet_address: address.toLowerCase(),
      updated_at: now,
      ...data,
    });

    if (error) {
    }
  }

  async logPlayerActivity(activity: PlayerActivity): Promise<void> {
    const { error } = await supabase.from("player_activities").insert({
      ...activity,
      wallet_address: activity.wallet_address.toLowerCase(),
      timestamp: activity.timestamp || new Date().toISOString(),
    });

    if (error) {
    }
  }

  async getPlayerByAddress(address: string): Promise<PlayerRecord | null> {
    const { data, error } = await supabase
      .from("players")
      .select("*")
      .eq("wallet_address", address.toLowerCase())
      .single();

    if (error && error.code !== "PGRST116") {
      // PGRST116 = no rows found
    }

    return data;
  }

  async updatePlayerRanks(): Promise<void> {
    // Update ranks based on activity score
    const { error } = await supabase.rpc("update_player_ranks");

    if (error) {
    }
  }
}
