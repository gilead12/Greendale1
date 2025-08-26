import { createClient } from '@supabase/supabase-js';

// Types for staking system
export interface StakedItem {
  id: number;
  item_id: string;
  slot_index: number;
  staked_at: string;
  apy_rate: number;
  rarity: string;
  days_staked: number;
}

export interface StakingStats {
  total_staked_items: number;
  total_apy: number;
  average_apy: number;
  total_days_staked: number;
  total_rewards_earned: number;
}

export interface StakingHistory {
  id: number;
  item_id: string;
  slot_index: number;
  staked_at: string;
  unstaked_at: string | null;
  apy_rate: number;
  rarity: string;
  is_active: boolean;
  days_staked: number;
}

export interface StakingRewards {
  item_id: string;
  apy_rate: number;
  days_staked: number;
  rewards_earned: number;
}

export interface StakingEarning {
  item_id: string;
  slot_index: number;
  earnings_date: string;
  apy_rate: number;
  daily_earnings: number;
  total_earned: number;
}

export interface StakingEarningsSummary {
  total_daily_earnings: number;
  total_lifetime_earnings: number;
  active_stakes_count: number;
  average_apy: number;
  highest_earning_item: string;
}

class StakingService {
  private supabase;

  constructor() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Supabase configuration is missing');
    }
    
    this.supabase = createClient(supabaseUrl, supabaseAnonKey);
  }

  /**
   * Stake an item for a wallet
   */
  async stakeItem(
    walletAddress: string,
    itemId: string,
    slotIndex: number,
    apyRate: number = 5.00,
    rarity: string = 'Common'
  ): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.rpc('stake_item', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_item_id: itemId,
        p_slot_index: slotIndex,
        p_apy_rate: apyRate,
        p_rarity: rarity
      });

      if (error) {
        // console.error('Error staking item:', error);
        throw new Error(error.message);
      }

      return data;
    } catch (error) {
      // console.error('Staking service error:', error);
      throw error;
    }
  }

  /**
   * Unstake an item for a wallet
   */
  async unstakeItem(
    walletAddress: string,
    itemId: string,
    slotIndex: number
  ): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.rpc('unstake_item', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_item_id: itemId,
        p_slot_index: slotIndex
      });

      if (error) {
        // console.error('Error unstaking item:', error);
        throw new Error(error.message);
      }

      return data;
    } catch (error) {
      // console.error('Unstaking service error:', error);
      throw error;
    }
  }

  /**
   * Get all active staked items for a wallet
   */
  async getActiveStakedItems(walletAddress: string): Promise<StakedItem[]> {
    try {
      const { data, error } = await this.supabase.rpc('get_active_staked_items', {
        p_wallet_address: walletAddress.toLowerCase()
      });

      if (error) {
        // console.error('Error getting active staked items:', error);
        throw new Error(error.message);
      }

      return data || [];
    } catch (error) {
      // console.error('Get active staked items service error:', error);
      throw error;
    }
  }

  /**
   * Get staking statistics for a wallet
   */
  async getStakingStats(walletAddress: string): Promise<StakingStats | null> {
    try {
      const { data, error } = await this.supabase.rpc('get_staking_stats', {
        p_wallet_address: walletAddress.toLowerCase()
      });

      if (error) {
        // console.error('Error getting staking stats:', error);
        throw new Error(error.message);
      }

      return data?.[0] || null;
    } catch (error) {
      // console.error('Get staking stats service error:', error);
      throw error;
    }
  }

  /**
   * Get staking history for a wallet
   */
  async getStakingHistory(
    walletAddress: string,
    limit: number = 50
  ): Promise<StakingHistory[]> {
    try {
      const { data, error } = await this.supabase.rpc('get_staking_history', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_limit: limit
      });

      if (error) {
        // console.error('Error getting staking history:', error);
        throw new Error(error.message);
      }

      return data || [];
    } catch (error) {
      // console.error('Get staking history service error:', error);
      throw error;
    }
  }

  /**
   * Calculate rewards for a specific staked item
   */
  async calculateStakingRewards(
    walletAddress: string,
    itemId: string,
    slotIndex: number
  ): Promise<StakingRewards | null> {
    try {
      const { data, error } = await this.supabase.rpc('calculate_staking_rewards', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_item_id: itemId,
        p_slot_index: slotIndex
      });

      if (error) {
        // console.error('Error calculating staking rewards:', error);
        throw new Error(error.message);
      }

      return data?.[0] || null;
    } catch (error) {
      // console.error('Calculate staking rewards service error:', error);
      throw error;
    }
  }

  /**
   * Get all staked items with their rewards calculated
   */
  async getStakedItemsWithRewards(walletAddress: string): Promise<(StakedItem & { rewards_earned: number })[]> {
    try {
      const stakedItems = await this.getActiveStakedItems(walletAddress);
      
      const itemsWithRewards = await Promise.all(
        stakedItems.map(async (item) => {
          const rewards = await this.calculateStakingRewards(
            walletAddress,
            item.item_id,
            item.slot_index
          );
          
          return {
            ...item,
            rewards_earned: rewards?.rewards_earned || 0
          };
        })
      );

      return itemsWithRewards;
    } catch (error) {
      // console.error('Get staked items with rewards service error:', error);
      throw error;
    }
  }

  /**
   * Check if an item is currently staked
   */
  async isItemStaked(
    walletAddress: string,
    itemId: string,
    slotIndex: number
  ): Promise<boolean> {
    try {
      const stakedItems = await this.getActiveStakedItems(walletAddress);
      return stakedItems.some(
        item => item.item_id === itemId && item.slot_index === slotIndex
      );
    } catch (error) {
      // console.error('Check if item staked service error:', error);
      return false;
    }
  }

  /**
   * Get staked item IDs for a wallet (for quick lookup)
   */
  async getStakedItemIds(walletAddress: string): Promise<Set<number>> {
    try {
      const stakedItems = await this.getActiveStakedItems(walletAddress);
      return new Set(stakedItems.map(item => item.slot_index));
    } catch (error) {
      // console.error('Get staked item IDs service error:', error);
      return new Set();
    }
  }

  /**
   * Get staking earnings for a wallet
   */
  async getStakingEarnings(
    walletAddress: string,
    limit: number = 30
  ): Promise<StakingEarning[]> {
    try {
      const { data, error } = await this.supabase.rpc('get_staking_earnings', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_limit: limit
      });

      if (error) {
        console.error('Error getting staking earnings:', error);
        throw new Error(error.message);
      }

      return data || [];
    } catch (error) {
      console.error('Get staking earnings service error:', error);
      throw error;
    }
  }

  /**
   * Get staking earnings summary for a wallet
   */
  async getStakingEarningsSummary(walletAddress: string): Promise<StakingEarningsSummary | null> {
    try {
      const { data, error } = await this.supabase.rpc('get_staking_earnings_summary', {
        p_wallet_address: walletAddress.toLowerCase()
      });

      if (error) {
        console.error('Error getting staking earnings summary:', error);
        throw new Error(error.message);
      }

      return data?.[0] || null;
    } catch (error) {
      console.error('Get staking earnings summary service error:', error);
      throw error;
    }
  }

  /**
   * Manually claim staking rewards for a wallet
   */
  async claimStakingRewards(walletAddress: string): Promise<number> {
    try {
      const { data, error } = await this.supabase.rpc('claim_staking_rewards', {
        p_wallet_address: walletAddress.toLowerCase()
      });

      if (error) {
        console.error('Error claiming staking rewards:', error);
        throw new Error(error.message);
      }

      console.log(`💰 Claimed staking rewards: ${data || 0} items processed for ${walletAddress}`);
      return data || 0;
    } catch (error) {
      console.error('Claim staking rewards service error:', error);
      throw error;
    }
  }

  /**
   * Process daily staking rewards for all active stakes
   */
  async processDailyStakingRewards(): Promise<number> {
    try {
      const { data, error } = await this.supabase.rpc('process_daily_staking_rewards');

      if (error) {
        console.error('Error processing daily staking rewards:', error);
        throw new Error(error.message);
      }

      return data || 0;
    } catch (error) {
      console.error('Process daily staking rewards service error:', error);
      throw error;
    }
  }

  /**
   * Get items available for staking from inventory
   */
  async getStakeableItems(walletAddress: string): Promise<Array<{
    slot_index: number;
    item_id: string;
    quantity: number;
    item_rarity: string;
    is_currently_staked: boolean;
  }>> {
    try {
      const { data, error } = await this.supabase.rpc('get_stakeable_items', {
        p_wallet_address: walletAddress.toLowerCase()
      });

      if (error) {
        console.error('Error getting stakeable items:', error);
        throw new Error(error.message);
      }

      return data || [];
    } catch (error) {
      console.error('Get stakeable items service error:', error);
      throw error;
    }
  }

  /**
   * Get staked items with enhanced details
   */
  async getStakedItemsWithDetails(walletAddress: string): Promise<Array<{
    staking_id: number;
    item_id: string;
    slot_index: number;
    staked_at: string;
    apy_rate: number;
    rarity: string;
    days_staked: number;
    can_unstake: boolean;
  }>> {
    try {
      const { data, error } = await this.supabase.rpc('get_staked_items_with_details', {
        p_wallet_address: walletAddress.toLowerCase()
      });

      if (error) {
        console.error('Error getting staked items with details:', error);
        throw new Error(error.message);
      }

      return data || [];
    } catch (error) {
      console.error('Get staked items with details service error:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const stakingService = new StakingService(); 