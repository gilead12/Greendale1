import { createClient } from '@supabase/supabase-js';

// Type definitions
export interface DailyLoginStreak {
  current_streak: number;
  total_logins: number;
  last_login_date: string | null;
  can_claim_today: boolean;
}

export interface DailyLoginHistory {
  login_date: string;
  reward_amount: number;
  claimed_at: string;
}

/**
 * Service for handling daily login rewards
 */
class DailyLoginService {
  private supabase;

  constructor() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Missing Supabase environment variables');
    }
    
    this.supabase = createClient(supabaseUrl, supabaseAnonKey);
  }

  /**
   * Check if user can claim daily reward
   */
  async canClaimDailyReward(walletAddress: string): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.rpc('can_claim_daily_reward', {
        p_wallet_address: walletAddress.toLowerCase()
      });

      if (error) {
        console.error('Error checking daily reward eligibility:', error);
        throw new Error(error.message);
      }

      return data;
    } catch (error) {
      console.error('Daily login service error:', error);
      throw error;
    }
  }

  /**
   * Claim daily login reward
   */
  async claimDailyReward(
    walletAddress: string, 
    rewardAmount: number = 100
  ): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.rpc('claim_daily_login_reward', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_reward_amount: rewardAmount
      });

      if (error) {
        console.error('Error claiming daily reward:', error);
        throw new Error(error.message);
      }

      return data;
    } catch (error) {
      console.error('Daily login service error:', error);
      throw error;
    }
  }

  /**
   * Get daily login streak information
   */
  async getDailyLoginStreak(walletAddress: string): Promise<DailyLoginStreak | null> {
    try {
      const { data, error } = await this.supabase.rpc('get_daily_login_streak', {
        p_wallet_address: walletAddress.toLowerCase()
      });

      if (error) {
        console.error('Error getting daily login streak:', error);
        throw new Error(error.message);
      }

      return data?.[0] || null;
    } catch (error) {
      console.error('Daily login service error:', error);
      throw error;
    }
  }

  /**
   * Get daily login history
   */
  async getDailyLoginHistory(
    walletAddress: string, 
    limit: number = 30
  ): Promise<DailyLoginHistory[]> {
    try {
      const { data, error } = await this.supabase.rpc('get_daily_login_history', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_limit: limit
      });

      if (error) {
        console.error('Error getting daily login history:', error);
        throw new Error(error.message);
      }

      return data || [];
    } catch (error) {
      console.error('Daily login service error:', error);
      throw error;
    }
  }

  /**
   * Auto-claim daily reward on login (call this when user connects wallet)
   */
  async autoClaimOnLogin(walletAddress: string): Promise<{ claimed: boolean; amount: number }> {
    try {
      // Check if user can claim
      const canClaim = await this.canClaimDailyReward(walletAddress);
      
      if (!canClaim) {
        return { claimed: false, amount: 0 };
      }

      // Claim the reward
      const rewardAmount = 100; // Daily reward amount
      const success = await this.claimDailyReward(walletAddress, rewardAmount);
      
      if (success) {
        console.log(`🎁 Daily login reward claimed: ${rewardAmount} $Green for ${walletAddress}`);
        return { claimed: true, amount: rewardAmount };
      }
      
      return { claimed: false, amount: 0 };
    } catch (error) {
      console.error('Error auto-claiming daily reward:', error);
      return { claimed: false, amount: 0 };
    }
  }
}

// Export singleton instance
export const dailyLoginService = new DailyLoginService();