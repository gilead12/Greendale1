/**
 * Level Rewards Service
 * Handles level-up rewards distribution and management
 */

import { xpService } from './xp-service';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

export interface LevelReward {
  green_tokens?: number;
  inventory_slots?: number;
  special_item?: string;
  title?: string;
  unlock_features?: string[];
}

class LevelRewardsService {
  private static instance: LevelRewardsService;

  private constructor() {}

  public static getInstance(): LevelRewardsService {
    if (!LevelRewardsService.instance) {
      LevelRewardsService.instance = new LevelRewardsService();
    }
    return LevelRewardsService.instance;
  }

  /**
   * Process level-up rewards for a player
   */
  public async processLevelUpRewards(
    walletAddress: string,
    newLevel: number,
    rewards: LevelReward
  ): Promise<boolean> {
    try {
      // Award Green tokens if specified
      if (rewards.green_tokens && rewards.green_tokens > 0) {
        await this.awardGreenTokens(walletAddress, rewards.green_tokens, newLevel);
      }

      // Handle inventory slots expansion
      if (rewards.inventory_slots && rewards.inventory_slots > 0) {
        await this.expandInventorySlots(walletAddress, rewards.inventory_slots);
      }

      // Give special items
      if (rewards.special_item) {
        await this.giveSpecialItem(walletAddress, rewards.special_item, newLevel);
      }

      // Update player title
      if (rewards.title) {
        await this.updatePlayerTitle(walletAddress, rewards.title);
      }

      // Unlock features
      if (rewards.unlock_features && rewards.unlock_features.length > 0) {
        await this.unlockFeatures(walletAddress, rewards.unlock_features);
      }

      return true;
    } catch (error) {
      console.error('Error processing level-up rewards:', error);
      return false;
    }
  }

  /**
   * Award Green tokens as level-up reward
   */
  private async awardGreenTokens(
    walletAddress: string,
    amount: number,
    level: number
  ): Promise<void> {
    try {
      const { error } = await supabase.rpc('award_green_tokens', {
        p_wallet_address: walletAddress,
        p_activity_type: 'achievement',
        p_tokens_earned: amount,
        p_activity_subtype: 'level_up',
        p_activity_details: {
          level_reached: level,
          reward_type: 'level_up_bonus',
          timestamp: new Date().toISOString(),
        },
      });

      if (error) {
        console.error('Error awarding Green tokens for level up:', error);
      }
    } catch (error) {
      console.error('Error in awardGreenTokens:', error);
    }
  }

  /**
   * Expand player's inventory slots
   */
  private async expandInventorySlots(
    walletAddress: string,
    slotsToAdd: number
  ): Promise<void> {
    try {
      // This would integrate with your inventory system
      // For now, we'll store it in the player record
      const { error } = await supabase
        .from('players')
        .update({
          // Assuming you add an inventory_slots column to players table
          // inventory_slots: supabase.raw(`COALESCE(inventory_slots, 20) + ${slotsToAdd}`),
          updated_at: new Date().toISOString(),
        })
        .eq('wallet_address', walletAddress);

      if (error) {
        console.error('Error expanding inventory slots:', error);
      }
    } catch (error) {
      console.error('Error in expandInventorySlots:', error);
    }
  }

  /**
   * Give special item to player as reward
   */
  private async giveSpecialItem(
    walletAddress: string,
    itemId: string,
    level: number
  ): Promise<void> {
    try {
      // Find the first available inventory slot
      const { data: inventory, error: inventoryError } = await supabase
        .from('player_inventory')
        .select('slot_index')
        .eq('wallet_address', walletAddress)
        .order('slot_index');

      if (inventoryError) {
        console.error('Error fetching inventory:', inventoryError);
        return;
      }

      // Find first available slot
      let availableSlot = 0;
      const usedSlots = new Set(inventory?.map(item => item.slot_index) || []);
      
      while (usedSlots.has(availableSlot) && availableSlot < 100) {
        availableSlot++;
      }

      if (availableSlot >= 100) {
        console.error('No available inventory slots for special item');
        return;
      }

      // Add the special item to inventory
      const { error } = await supabase
        .from('player_inventory')
        .insert({
          wallet_address: walletAddress,
          slot_index: availableSlot,
          item_id: itemId,
          quantity: 1,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

      if (error) {
        console.error('Error giving special item:', error);
      }
    } catch (error) {
      console.error('Error in giveSpecialItem:', error);
    }
  }

  /**
   * Update player's title
   */
  private async updatePlayerTitle(
    walletAddress: string,
    title: string
  ): Promise<void> {
    try {
      // Add title column to players table if not exists
      const { error } = await supabase
        .from('players')
        .update({
          // current_title: title,
          updated_at: new Date().toISOString(),
        })
        .eq('wallet_address', walletAddress);

      if (error) {
        console.error('Error updating player title:', error);
      }
    } catch (error) {
      console.error('Error in updatePlayerTitle:', error);
    }
  }

  /**
   * Unlock features for player
   */
  private async unlockFeatures(
    walletAddress: string,
    features: string[]
  ): Promise<void> {
    try {
      // Store unlocked features in player record or separate table
      const { error } = await supabase
        .from('players')
        .update({
          // unlocked_features: supabase.raw(`COALESCE(unlocked_features, '[]'::jsonb) || '${JSON.stringify(features)}'::jsonb`),
          updated_at: new Date().toISOString(),
        })
        .eq('wallet_address', walletAddress);

      if (error) {
        console.error('Error unlocking features:', error);
      }
    } catch (error) {
      console.error('Error in unlockFeatures:', error);
    }
  }

  /**
   * Get player's unclaimed level rewards
   */
  public async getUnclaimedRewards(walletAddress: string): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('level_up_rewards')
        .select('*')
        .eq('wallet_address', walletAddress)
        .order('level_reached', { ascending: false });

      if (error) {
        console.error('Error fetching unclaimed rewards:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Error in getUnclaimedRewards:', error);
      return [];
    }
  }

  /**
   * Check if player can receive level rewards
   */
  public async canReceiveLevelRewards(
    walletAddress: string,
    level: number
  ): Promise<boolean> {
    try {
      const { data, error } = await supabase
        .from('level_up_rewards')
        .select('id')
        .eq('wallet_address', walletAddress)
        .eq('level_reached', level)
        .limit(1);

      if (error) {
        console.error('Error checking level rewards eligibility:', error);
        return false;
      }

      // Return true if no reward record exists for this level
      return !data || data.length === 0;
    } catch (error) {
      console.error('Error in canReceiveLevelRewards:', error);
      return false;
    }
  }

  /**
   * Manual reward distribution for special events
   */
  public async distributeSpecialReward(
    walletAddress: string,
    reward: LevelReward,
    eventName: string
  ): Promise<boolean> {
    try {
      // Award XP for special achievement
      await xpService.awardAchievementXP(
        walletAddress,
        eventName,
        'epic',
        500 // Special event XP
      );

      // Process the rewards
      await this.processLevelUpRewards(walletAddress, 0, reward);

      return true;
    } catch (error) {
      console.error('Error distributing special reward:', error);
      return false;
    }
  }
}

export const levelRewardsService = LevelRewardsService.getInstance();
export default levelRewardsService;