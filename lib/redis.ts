import { PlayerRecord } from "./supabase";
import Redis from "ioredis";

// Redis client singleton
let redis: Redis | null = null;

function getRedisClient(): Redis | null {
  if (!process.env.REDIS_URL) {
    return null;
  }

  if (!redis) {
    try {
      redis = new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 3,
        connectTimeout: 10000,
        commandTimeout: 5000,
        lazyConnect: true,
      });

      redis.on("error", error => {
      });

      redis.on("connect", () => {
      });
    } catch (error) {
      return null;
    }
  }

  return redis;
}

export class RedisPlayerCache {
  private redis: Redis | null;
  private readonly CACHE_TTL = 300; // 5 minutes
  private readonly LEADERBOARD_KEY = "leaderboard:players";
  private readonly PLAYER_PREFIX = "player:";

  constructor() {
    this.redis = getRedisClient();
  }

  async cacheLeaderboard(players: PlayerRecord[]): Promise<void> {
    if (!this.redis) return;

    try {
      const pipeline = this.redis.pipeline();

      // Clear existing leaderboard
      pipeline.del(this.LEADERBOARD_KEY);

      // Add players to sorted set (score = negative rank for ascending order)
      players.forEach(player => {
        pipeline.zadd(this.LEADERBOARD_KEY, -player.rank, player.wallet_address);
      });

      // Set TTL for leaderboard
      pipeline.expire(this.LEADERBOARD_KEY, this.CACHE_TTL);

      await pipeline.exec();

      // Cache individual player data
      await this.cachePlayersData(players);
    } catch (error) {
    }
  }

  async getCachedLeaderboard(limit = 100): Promise<PlayerRecord[]> {
    if (!this.redis) return [];

    try {
      // Get wallet addresses from sorted set
      const addresses = await this.redis.zrange(this.LEADERBOARD_KEY, 0, limit - 1);

      if (addresses.length === 0) return [];

      // Get player data for each address
      const pipeline = this.redis.pipeline();
      addresses.forEach(address => {
        pipeline.hgetall(`${this.PLAYER_PREFIX}${address}`);
      });

      const results = await pipeline.exec();

      const players: PlayerRecord[] = [];
      results?.forEach((result, index) => {
        if (result && result[1] && typeof result[1] === "object") {
          const playerData = result[1] as Record<string, string>;
          if (playerData.wallet_address) {
            players.push({
              wallet_address: playerData.wallet_address,
              rank: parseInt(playerData.rank) || index + 1,
              last_activity: playerData.last_activity,
              transaction_count: parseInt(playerData.transaction_count) || 0,
              total_items_traded: parseInt(playerData.total_items_traded) || 0,
              level: parseInt(playerData.level) || 1,
              last_position_x: parseInt(playerData.last_position_x) || 0,
              last_position_y: parseInt(playerData.last_position_y) || 0,
              created_at: playerData.created_at,
              updated_at: playerData.updated_at,
            });
          }
        }
      });

      return players;
    } catch (error) {
      return [];
    }
  }

  async cachePlayerData(player: PlayerRecord): Promise<void> {
    if (!this.redis) return;

    try {
      const key = `${this.PLAYER_PREFIX}${player.wallet_address}`;

      await this.redis.hmset(key, {
        wallet_address: player.wallet_address,
        rank: player.rank.toString(),
        last_activity: player.last_activity,
        transaction_count: player.transaction_count.toString(),
        total_items_traded: player.total_items_traded.toString(),
        level: player.level.toString(),
        last_position_x: player.last_position_x.toString(),
        last_position_y: player.last_position_y.toString(),
        created_at: player.created_at,
        updated_at: player.updated_at,
      });

      await this.redis.expire(key, this.CACHE_TTL);
    } catch (error) {
    }
  }

  async getCachedPlayerData(address: string): Promise<PlayerRecord | null> {
    if (!this.redis) return null;

    try {
      const key = `${this.PLAYER_PREFIX}${address.toLowerCase()}`;
      const data = await this.redis.hgetall(key);

      if (!data.wallet_address) return null;

      return {
        wallet_address: data.wallet_address,
        rank: parseInt(data.rank) || 0,
        last_activity: data.last_activity,
        transaction_count: parseInt(data.transaction_count) || 0,
        total_items_traded: parseInt(data.total_items_traded) || 0,
        level: parseInt(data.level) || 1,
        last_position_x: parseInt(data.last_position_x) || 0,
        last_position_y: parseInt(data.last_position_y) || 0,
        created_at: data.created_at,
        updated_at: data.updated_at,
      };
    } catch (error) {
      return null;
    }
  }

  private async cachePlayersData(players: PlayerRecord[]): Promise<void> {
    if (!this.redis) return;

    try {
      const pipeline = this.redis.pipeline();

      players.forEach(player => {
        const key = `${this.PLAYER_PREFIX}${player.wallet_address}`;
        pipeline.hmset(key, {
          wallet_address: player.wallet_address,
          rank: player.rank.toString(),
          last_activity: player.last_activity,
          transaction_count: player.transaction_count.toString(),
          total_items_traded: player.total_items_traded.toString(),
          level: player.level.toString(),
          last_position_x: player.last_position_x.toString(),
          last_position_y: player.last_position_y.toString(),
          created_at: player.created_at,
          updated_at: player.updated_at,
        });
        pipeline.expire(key, this.CACHE_TTL);
      });

      await pipeline.exec();
    } catch (error) {
    }
  }

  async invalidateCache(): Promise<void> {
    if (!this.redis) return;

    try {
      // Clear leaderboard
      await this.redis.del(this.LEADERBOARD_KEY);

      // Clear all player data (get keys first, then delete)
      const keys = await this.redis.keys(`${this.PLAYER_PREFIX}*`);
      if (keys.length > 0) {
        await this.redis.del(...keys);
      }
    } catch (error) {
    }
  }

  async updatePlayerRank(address: string, newRank: number): Promise<void> {
    if (!this.redis) return;

    try {
      // Update in sorted set
      await this.redis.zadd(this.LEADERBOARD_KEY, -newRank, address.toLowerCase());

      // Update in player data
      const key = `${this.PLAYER_PREFIX}${address.toLowerCase()}`;
      await this.redis.hset(key, "rank", newRank.toString());
    } catch (error) {
    }
  }
}
