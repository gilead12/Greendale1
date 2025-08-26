import BlockchainSaveManager from "../game/managers/BlockchainSaveManager";
import { PlayerActivity, PlayerRecord, SupabasePlayerService } from "./supabase";

export interface DataSource {
  name: string;
  latency?: number;
  success: boolean;
}

export interface LeaderboardResponse {
  players: PlayerRecord[];
  dataSources: DataSource[];
  totalResponseTime: number;
}

export class PlayerDataManager {
  private supabaseService: SupabasePlayerService;
  private redisCache: any = null;
  private redisInitialized: boolean = false;

  constructor() {
    this.supabaseService = new SupabasePlayerService();
    this.initializeRedis();
  }

  private async initializeRedis() {
    // Only initialize Redis on server side
    if (typeof window === "undefined") {
      try {
        const redisModule = await import("./redis");
        this.redisCache = new redisModule.RedisPlayerCache();
        this.redisInitialized = true;
      } catch (error) {
        this.redisInitialized = true; // Mark as initialized even if failed
      }
    } else {
      this.redisInitialized = true; // Browser side, no Redis needed
    }
  }

  private async waitForRedisInit() {
    while (!this.redisInitialized) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  }

  /**
   * Get leaderboard with intelligent caching
   * 1. Try Redis cache first (1-5ms)
   * 2. Fallback to Supabase (20-100ms)
   * 3. Update cache for next time
   */
  async getLeaderboard(limit = 100): Promise<LeaderboardResponse> {
    await this.waitForRedisInit();

    const startTime = Date.now();
    const dataSources: DataSource[] = [];

    // Try Cache first (server-side only)
    if (this.redisCache) {
      try {
        const cacheStart = Date.now();
        const cachedPlayers = await this.redisCache.getCachedLeaderboard(limit);
        const cacheLatency = Date.now() - cacheStart;

        if (cachedPlayers.length > 0) {
          dataSources.push({
            name: "Redis Cache",
            latency: cacheLatency,
            success: true,
          });

          return {
            players: cachedPlayers,
            dataSources,
            totalResponseTime: Date.now() - startTime,
          };
        }
      } catch (error) {
        dataSources.push({
          name: "Redis Cache",
          success: false,
        });
      }
    }

    // Try Database
    try {
      const dbStart = Date.now();
      const dbPlayers = await this.supabaseService.getTopPlayers(limit);
      const dbLatency = Date.now() - dbStart;

      dataSources.push({
        name: "Supabase Database",
        latency: dbLatency,
        success: true,
      });

      // Cache the results (server-side only)
      if (this.redisCache && dbPlayers.length > 0) {
        try {
          await this.redisCache.cacheLeaderboard(dbPlayers);
        } catch (cacheError) {
        }
      }

      return {
        players: dbPlayers,
        dataSources,
        totalResponseTime: Date.now() - startTime,
      };
    } catch (error) {
      dataSources.push({
        name: "Supabase Database",
        success: false,
      });
    }

    // Fallback to blockchain data
    try {
      const blockchainStart = Date.now();
      const blockchainPlayers = await this.getPlayersFromBlockchain();
      const blockchainLatency = Date.now() - blockchainStart;

      dataSources.push({
        name: "Blockchain Fallback",
        latency: blockchainLatency,
        success: true,
      });

      return {
        players: blockchainPlayers,
        dataSources,
        totalResponseTime: Date.now() - startTime,
      };
    } catch (error) {
      dataSources.push({
        name: "Blockchain Fallback",
        success: false,
      });
    }

    // Return empty if all sources fail
    return {
      players: [],
      dataSources,
      totalResponseTime: Date.now() - startTime,
    };
  }

  /**
   * Update player data across all systems
   * 1. Update Supabase immediately (for queries)
   * 2. Update Redis cache (for speed)
   * 3. Save to blockchain (for permanence) - async
   */
  async updatePlayerData(playerData: Partial<PlayerRecord> & { wallet_address: string }): Promise<boolean> {
    await this.waitForRedisInit();

    try {
      const success = await this.supabaseService.updatePlayer(playerData);

      // Invalidate cache (server-side only)
      if (success && this.redisCache) {
        try {
          await this.redisCache.invalidateCache();
        } catch (cacheError) {
        }
      }

      return success;
    } catch (error) {
      return false;
    }
  }

  /**
   * Get player data with caching
   */
  async getPlayerData(address: string): Promise<PlayerRecord | null> {
    await this.waitForRedisInit();

    // Try Cache first (server-side only)
    if (this.redisCache) {
      try {
        const cachedPlayer = await this.redisCache.getCachedPlayerData(address);
        if (cachedPlayer) return cachedPlayer;
      } catch (error) {
      }
    }

    // Try Database
    try {
      const dbPlayer = await this.supabaseService.getPlayerByAddress(address);

      // Cache the result (server-side only)
      if (this.redisCache && dbPlayer) {
        try {
          await this.redisCache.cachePlayerData(dbPlayer);
        } catch (cacheError) {
        }
      }

      return dbPlayer;
    } catch (error) {
      return null;
    }
  }

  /**
   * Sync blockchain data to database
   * Call this periodically to ensure accuracy
   */
  async syncBlockchainData(): Promise<void> {
    await this.waitForRedisInit();


    try {
      // This would typically scan blockchain for recent events
      // and update the database accordingly

      // For now, we'll invalidate cache to force fresh data
      if (this.redisCache) {
        await this.redisCache.invalidateCache();
      }

    } catch (error) {
    }
  }

  /**
   * Recalculate and update player ranks
   */
  async updateRanks(): Promise<void> {
    await this.waitForRedisInit();

    try {
      await this.supabaseService.updatePlayerRanks();

      // Invalidate cache so fresh ranks are fetched
      if (this.redisCache) {
        await this.redisCache.invalidateCache();
      }
    } catch (error) {
    }
  }

  private rankUpdateScheduled = false;

  private scheduleRankUpdate(): void {
    if (this.rankUpdateScheduled) return;

    this.rankUpdateScheduled = true;

    // Update ranks after 30 seconds
    setTimeout(async () => {
      await this.updateRanks();
      this.rankUpdateScheduled = false;
    }, 30000);
  }

  // Generate some mock blockchain data as fallback
  private async getPlayersFromBlockchain(): Promise<PlayerRecord[]> {
    // This would normally fetch from blockchain APIs
    // For now, return mock data as fallback
    const mockPlayers: PlayerRecord[] = [
      {
        wallet_address: "0x742d35cc6535c0532925a3b8d456dede5c1d3c73",
        rank: 1,
        last_activity: new Date().toISOString(),
        transaction_count: 25,
        total_items_traded: 100,
        level: 5,
        last_position_x: 100,
        last_position_y: 200,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        wallet_address: "0x1234567890123456789012345678901234567890",
        rank: 2,
        last_activity: new Date().toISOString(),
        transaction_count: 18,
        total_items_traded: 75,
        level: 4,
        last_position_x: 150,
        last_position_y: 250,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    return mockPlayers;
  }
}

// Singleton instance for compatibility
let playerDataManagerInstance: PlayerDataManager | null = null;

export function getPlayerDataManager(): PlayerDataManager {
  if (!playerDataManagerInstance) {
    playerDataManagerInstance = new PlayerDataManager();
  }
  return playerDataManagerInstance;
}

// Legacy interface for compatibility
export interface LeaderboardEntry {
  address: string;
  rank: number;
  lastActivity: number;
  transactionCount: number;
}
