/**
 * XP Service - Comprehensive Experience Point System
 * Handles all XP-related operations including activity tracking, level calculations, and rewards
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

// ==========================================
// TYPES AND INTERFACES
// ==========================================

export interface XPActivityType {
  pickup: 'common' | 'resource';
  plant: 'crop';
  harvest: 'crop';
  craft: 'basic' | 'advanced';
  daily_login: 'consecutive';
  staking: 'stake_item' | 'claim_rewards';
  marketplace_list: 'item';
  marketplace_purchase: 'item';
  marketplace_sale: 'item';
  social_interaction: 'chat';
  quest_completion: 'daily';
  achievement: 'unlock';
  special_event: 'participation';
}

export type ActivityType = keyof XPActivityType;
export type ActivitySubtype<T extends ActivityType> = XPActivityType[T];

export interface XPReward {
  xp_awarded: number;
  new_total_xp: number;
  new_level: number;
  level_up: boolean;
  rewards: Record<string, any>;
}

export interface PlayerXPSummary {
  current_level: number;
  current_xp: number;
  total_xp_earned: number;
  xp_for_current_level: number;
  xp_for_next_level: number;
  xp_progress_percent: number;
  next_level_title: string | null;
  xp_multiplier: number;
}

export interface XPActivity {
  id: number;
  wallet_address: string;
  activity_type: string;
  activity_subtype?: string;
  xp_earned: number;
  xp_multiplier: number;
  final_xp_awarded: number;
  activity_details: Record<string, any>;
  position_x?: number;
  position_y?: number;
  session_id?: string;
  earned_at: string;
}

export interface LevelProgression {
  level: number;
  xp_required: number;
  cumulative_xp: number;
  level_rewards: Record<string, any>;
  unlock_features: string[];
  title_unlocked: string;
}

export interface LevelUpReward {
  id: number;
  wallet_address: string;
  level_reached: number;
  rewards_given: Record<string, any>;
  claimed_at: string;
}

// ==========================================
// XP SERVICE CLASS
// ==========================================

class XPService {
  private static instance: XPService;

  private constructor() {}

  public static getInstance(): XPService {
    if (!XPService.instance) {
      XPService.instance = new XPService();
    }
    return XPService.instance;
  }

  // ==========================================
  // CORE XP AWARDING FUNCTIONS
  // ==========================================

  /**
   * Award XP for any activity type
   */
  public async awardXP<T extends ActivityType>(
    walletAddress: string,
    activityType: T,
    activitySubtype?: ActivitySubtype<T>,
    options: {
      baseXP?: number;
      activityDetails?: Record<string, any>;
      positionX?: number;
      positionY?: number;
      sessionId?: string;
    } = {}
  ): Promise<XPReward | null> {
    try {
      const { data, error } = await supabase.rpc('award_xp', {
        p_wallet_address: walletAddress,
        p_activity_type: activityType,
        p_activity_subtype: activitySubtype || null,
        p_base_xp: options.baseXP || null,
        p_activity_details: options.activityDetails || {},
        p_position_x: options.positionX || null,
        p_position_y: options.positionY || null,
        p_session_id: options.sessionId || null,
      });

      if (error) {
        console.error('Error awarding XP:', error);
        return null;
      }

      return data[0] as XPReward;
    } catch (error) {
      console.error('Error in awardXP:', error);
      return null;
    }
  }

  // ==========================================
  // ACTIVITY-SPECIFIC XP FUNCTIONS
  // ==========================================

  /**
   * Award XP for item pickup
   */
  public async awardPickupXP(
    walletAddress: string,
    itemId: string,
    quantity: number = 1,
    rarity: string = 'common',
    positionX?: number,
    positionY?: number
  ): Promise<XPReward | null> {
    const subtype: ActivitySubtype<'pickup'> = itemId.includes('wood') || 
      itemId.includes('stone') || itemId.includes('ore') ? 'resource' : 'common';

    return this.awardXP(walletAddress, 'pickup', subtype, {
      activityDetails: {
        item_id: itemId,
        quantity,
        rarity,
        timestamp: new Date().toISOString(),
      },
      positionX,
      positionY,
    });
  }

  /**
   * Award XP for planting crops
   */
  public async awardPlantXP(
    walletAddress: string,
    cropType: string,
    positionX?: number,
    positionY?: number
  ): Promise<XPReward | null> {
    return this.awardXP(walletAddress, 'plant', 'crop', {
      activityDetails: {
        crop_type: cropType,
        timestamp: new Date().toISOString(),
      },
      positionX,
      positionY,
    });
  }

  /**
   * Award XP for harvesting crops
   */
  public async awardHarvestXP(
    walletAddress: string,
    cropType: string,
    quantity: number = 1,
    positionX?: number,
    positionY?: number
  ): Promise<XPReward | null> {
    return this.awardXP(walletAddress, 'harvest', 'crop', {
      activityDetails: {
        crop_type: cropType,
        quantity,
        timestamp: new Date().toISOString(),
      },
      positionX,
      positionY,
    });
  }

  /**
   * Award XP for crafting items
   */
  public async awardCraftXP(
    walletAddress: string,
    itemCrafted: string,
    isAdvanced: boolean = false,
    quantity: number = 1
  ): Promise<XPReward | null> {
    const subtype: ActivitySubtype<'craft'> = isAdvanced ? 'advanced' : 'basic';

    return this.awardXP(walletAddress, 'craft', subtype, {
      activityDetails: {
        item_crafted: itemCrafted,
        quantity,
        is_advanced: isAdvanced,
        timestamp: new Date().toISOString(),
      },
    });
  }

  /**
   * Award XP for daily login
   */
  public async awardDailyLoginXP(
    walletAddress: string,
    streakCount: number = 1
  ): Promise<XPReward | null> {
    // Calculate bonus XP based on streak
    let baseXP = 30;
    if (streakCount >= 30) baseXP = 60; // 30+ day streak
    else if (streakCount >= 7) baseXP = 45; // 7+ day streak

    return this.awardXP(walletAddress, 'daily_login', 'consecutive', {
      baseXP,
      activityDetails: {
        streak_count: streakCount,
        timestamp: new Date().toISOString(),
      },
    });
  }

  /**
   * Award XP for staking activities
   */
  public async awardStakingXP(
    walletAddress: string,
    action: 'stake' | 'claim',
    itemId: string,
    rarity: string = 'common'
  ): Promise<XPReward | null> {
    const subtype: ActivitySubtype<'staking'> = action === 'stake' ? 'stake_item' : 'claim_rewards';

    return this.awardXP(walletAddress, 'staking', subtype, {
      activityDetails: {
        action,
        item_id: itemId,
        rarity,
        timestamp: new Date().toISOString(),
      },
    });
  }

  /**
   * Award XP for marketplace activities
   */
  public async awardMarketplaceXP(
    walletAddress: string,
    action: 'list' | 'purchase' | 'sale',
    itemId: string,
    price?: number,
    quantity: number = 1
  ): Promise<XPReward | null> {
    let activityType: ActivityType;
    
    switch (action) {
      case 'list':
        activityType = 'marketplace_list';
        break;
      case 'purchase':
        activityType = 'marketplace_purchase';
        break;
      case 'sale':
        activityType = 'marketplace_sale';
        break;
    }

    return this.awardXP(walletAddress, activityType, 'item', {
      activityDetails: {
        action,
        item_id: itemId,
        price,
        quantity,
        timestamp: new Date().toISOString(),
      },
    });
  }

  /**
   * Award XP for achievements
   */
  public async awardAchievementXP(
    walletAddress: string,
    achievementId: string,
    rarity: string = 'common',
    customXP?: number
  ): Promise<XPReward | null> {
    // Base XP varies by achievement rarity
    let baseXP = customXP || 200;
    if (rarity === 'rare') baseXP = 300;
    else if (rarity === 'epic') baseXP = 400;
    else if (rarity === 'legendary') baseXP = 600;

    return this.awardXP(walletAddress, 'achievement', 'unlock', {
      baseXP,
      activityDetails: {
        achievement_id: achievementId,
        rarity,
        timestamp: new Date().toISOString(),
      },
    });
  }

  // ==========================================
  // PLAYER XP INFORMATION FUNCTIONS
  // ==========================================

  /**
   * Get comprehensive XP summary for a player
   */
  public async getPlayerXPSummary(walletAddress: string): Promise<PlayerXPSummary | null> {
    try {
      const { data, error } = await supabase.rpc('get_player_xp_summary', {
        p_wallet_address: walletAddress,
      });

      if (error) {
        console.error('Error getting XP summary:', error);
        return null;
      }

      return data[0] as PlayerXPSummary;
    } catch (error) {
      console.error('Error in getPlayerXPSummary:', error);
      return null;
    }
  }

  /**
   * Get player's recent XP activities
   */
  public async getPlayerXPActivities(
    walletAddress: string,
    limit: number = 50
  ): Promise<XPActivity[]> {
    try {
      const { data, error } = await supabase
        .from('xp_activities')
        .select('*')
        .eq('wallet_address', walletAddress)
        .order('earned_at', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Error getting XP activities:', error);
        return [];
      }

      return data as XPActivity[];
    } catch (error) {
      console.error('Error in getPlayerXPActivities:', error);
      return [];
    }
  }

  /**
   * Get player's level up rewards
   */
  public async getPlayerLevelUpRewards(walletAddress: string): Promise<LevelUpReward[]> {
    try {
      const { data, error } = await supabase
        .from('level_up_rewards')
        .select('*')
        .eq('wallet_address', walletAddress)
        .order('level_reached', { ascending: false });

      if (error) {
        console.error('Error getting level up rewards:', error);
        return [];
      }

      return data as LevelUpReward[];
    } catch (error) {
      console.error('Error in getPlayerLevelUpRewards:', error);
      return [];
    }
  }

  // ==========================================
  // LEVEL PROGRESSION FUNCTIONS
  // ==========================================

  /**
   * Get level progression data
   */
  public async getLevelProgression(level?: number): Promise<LevelProgression[]> {
    try {
      let query = supabase.from('level_progression').select('*');
      
      if (level) {
        query = query.eq('level', level);
      } else {
        query = query.order('level');
      }

      const { data, error } = await query;

      if (error) {
        console.error('Error getting level progression:', error);
        return [];
      }

      return data as LevelProgression[];
    } catch (error) {
      console.error('Error in getLevelProgression:', error);
      return [];
    }
  }

  /**
   * Calculate level from total XP
   */
  public async calculateLevelFromXP(totalXP: number): Promise<number> {
    try {
      const { data, error } = await supabase.rpc('calculate_level_from_xp', {
        p_total_xp: totalXP,
      });

      if (error) {
        console.error('Error calculating level:', error);
        return 1;
      }

      return data as number;
    } catch (error) {
      console.error('Error in calculateLevelFromXP:', error);
      return 1;
    }
  }

  /**
   * Get XP required for next level
   */
  public async getXPForNextLevel(currentLevel: number): Promise<number> {
    try {
      const { data, error } = await supabase.rpc('get_xp_for_next_level', {
        p_current_level: currentLevel,
      });

      if (error) {
        console.error('Error getting XP for next level:', error);
        return 1000;
      }

      return data as number;
    } catch (error) {
      console.error('Error in getXPForNextLevel:', error);
      return 1000;
    }
  }

  // ==========================================
  // ANALYTICS FUNCTIONS
  // ==========================================

  /**
   * Get XP analytics for a player
   */
  public async getPlayerXPAnalytics(
    walletAddress: string,
    days: number = 30
  ): Promise<{
    total_activities: number;
    total_xp_earned: number;
    activities_by_type: Record<string, number>;
    xp_by_type: Record<string, number>;
    daily_xp: Array<{ date: string; xp: number }>;
  }> {
    try {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const { data, error } = await supabase
        .from('xp_activities')
        .select('*')
        .eq('wallet_address', walletAddress)
        .gte('earned_at', startDate.toISOString());

      if (error) {
        console.error('Error getting XP analytics:', error);
        return {
          total_activities: 0,
          total_xp_earned: 0,
          activities_by_type: {},
          xp_by_type: {},
          daily_xp: [],
        };
      }

      const activities = data as XPActivity[];
      
      // Calculate analytics
      const total_activities = activities.length;
      const total_xp_earned = activities.reduce((sum, activity) => sum + activity.final_xp_awarded, 0);
      
      const activities_by_type: Record<string, number> = {};
      const xp_by_type: Record<string, number> = {};
      const daily_xp_map: Record<string, number> = {};

      activities.forEach(activity => {
        // Activities by type
        activities_by_type[activity.activity_type] = (activities_by_type[activity.activity_type] || 0) + 1;
        
        // XP by type
        xp_by_type[activity.activity_type] = (xp_by_type[activity.activity_type] || 0) + activity.final_xp_awarded;
        
        // Daily XP
        const date = new Date(activity.earned_at).toISOString().split('T')[0];
        daily_xp_map[date] = (daily_xp_map[date] || 0) + activity.final_xp_awarded;
      });

      const daily_xp = Object.entries(daily_xp_map)
        .map(([date, xp]) => ({ date, xp }))
        .sort((a, b) => a.date.localeCompare(b.date));

      return {
        total_activities,
        total_xp_earned,
        activities_by_type,
        xp_by_type,
        daily_xp,
      };
    } catch (error) {
      console.error('Error in getPlayerXPAnalytics:', error);
      return {
        total_activities: 0,
        total_xp_earned: 0,
        activities_by_type: {},
        xp_by_type: {},
        daily_xp: [],
      };
    }
  }

  // ==========================================
  // LEADERBOARD FUNCTIONS
  // ==========================================

  /**
   * Get XP leaderboard
   */
  public async getXPLeaderboard(limit: number = 100): Promise<Array<{
    wallet_address: string;
    current_level: number;
    total_xp_earned: number;
    rank: number;
  }>> {
    try {
      const { data, error } = await supabase
        .from('players')
        .select('wallet_address, current_level, total_xp_earned')
        .order('total_xp_earned', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Error getting XP leaderboard:', error);
        return [];
      }

      // Add rank to each player
      return data.map((player, index) => ({
        ...player,
        rank: index + 1,
      }));
    } catch (error) {
      console.error('Error in getXPLeaderboard:', error);
      return [];
    }
  }
}

// ==========================================
// EXPORT SINGLETON INSTANCE
// ==========================================

export const xpService = XPService.getInstance();
export default xpService;