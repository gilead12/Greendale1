import { createClient } from '@supabase/supabase-js';

// Types for $Green token system
export interface GreenTokenEarning {
  id: number;
  activity_type: string;
  activity_subtype?: string;
  tokens_earned: number;
  activity_details?: any;
  earned_at: string;
}

export interface GreenTokenBalance {
  total_earned: number;
  total_spent: number;
  current_balance: number;
  last_activity_at: string;
}

export interface GreenTokenStats {
  total_earned: number;
  total_spent: number;
  current_balance: number;
  total_activities: number;
  mining_earnings: number;
  farming_earnings: number;
  crafting_earnings: number;
  referral_earnings: number;
  other_earnings: number;
  last_activity_at: string;
}

export interface ReferralStats {
  total_referrals: number;
  completed_referrals: number;
  pending_referrals: number;
  total_tokens_earned: number;
  referral_code: string;
}

export type ActivityType = 
  | 'mining' 
  | 'farming' 
  | 'crafting' 
  | 'harvesting' 
  | 'interaction' 
  | 'referral' 
  | 'daily_bonus' 
  | 'achievement' 
  | 'quest' 
  | 'special_event';

class GreenTokenService {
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
   * Award $Green tokens for gameplay activities
   */
  async awardTokens(
    walletAddress: string,
    activityType: ActivityType,
    tokensEarned: number,
    activitySubtype?: string,
    activityDetails?: any,
    referralCode?: string,
    referredWalletAddress?: string,
    sessionId?: string,
    positionX?: number,
    positionY?: number
  ): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.rpc('award_green_tokens', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_activity_type: activityType,
        p_tokens_earned: tokensEarned,
        p_activity_subtype: activitySubtype,
        p_activity_details: activityDetails,
        p_referral_code: referralCode,
        p_referred_wallet_address: referredWalletAddress?.toLowerCase(),
        p_session_id: sessionId,
        p_position_x: positionX,
        p_position_y: positionY
      });

      if (error) {
        // console.error('Error awarding green tokens:', error);
        throw new Error(error.message);
      }

      return data;
    } catch (error) {
      // console.error('Green token service error:', error);
      throw error;
    }
  }

  /**
   * Get $Green token balance for a wallet
   */
  async getBalance(walletAddress: string): Promise<GreenTokenBalance | null> {
    try {
      const { data, error } = await this.supabase.rpc('get_green_token_balance', {
        p_wallet_address: walletAddress.toLowerCase()
      });

      if (error) {
        // console.error('Error getting green token balance:', error);
        throw new Error(error.message);
      }

      return data?.[0] || null;
    } catch (error) {
      // console.error('Get green token balance service error:', error);
      throw error;
    }
  }

  /**
   * Get $Green token earnings history for a wallet
   */
  async getEarningsHistory(
    walletAddress: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<GreenTokenEarning[]> {
    try {
      const { data, error } = await this.supabase.rpc('get_green_token_earnings_history', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_limit: limit,
        p_offset: offset
      });

      if (error) {
        // console.error('Error getting green token earnings history:', error);
        throw new Error(error.message);
      }

      return data || [];
    } catch (error) {
      // console.error('Get green token earnings history service error:', error);
      throw error;
    }
  }

  /**
   * Get $Green token statistics for a wallet
   */
  async getStats(walletAddress: string): Promise<GreenTokenStats | null> {
    try {
      const { data, error } = await this.supabase.rpc('get_green_token_stats', {
        p_wallet_address: walletAddress.toLowerCase()
      });

      if (error) {
        // console.error('Error getting green token stats:', error);
        throw new Error(error.message);
      }

      return data?.[0] || null;
    } catch (error) {
      // console.error('Get green token stats service error:', error);
      throw error;
    }
  }

  /**
   * Create a referral
   */
  async createReferral(
    referrerWalletAddress: string,
    referredWalletAddress: string,
    referralCode: string
  ): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.rpc('create_referral', {
        p_referrer_wallet_address: referrerWalletAddress.toLowerCase(),
        p_referred_wallet_address: referredWalletAddress.toLowerCase(),
        p_referral_code: referralCode
      });

      if (error) {
        // console.error('Error creating referral:', error);
        throw new Error(error.message);
      }

      return data;
    } catch (error) {
      // console.error('Create referral service error:', error);
      throw error;
    }
  }

  /**
   * Complete a referral and award tokens
   */
  async completeReferral(
    referredWalletAddress: string,
    tokensForReferrer: number = 50.0,
    tokensForReferred: number = 25.0
  ): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.rpc('complete_referral', {
        p_referred_wallet_address: referredWalletAddress.toLowerCase(),
        p_tokens_for_referrer: tokensForReferrer,
        p_tokens_for_referred: tokensForReferred
      });

      if (error) {
        // console.error('Error completing referral:', error);
        throw new Error(error.message);
      }

      return data;
    } catch (error) {
      // console.error('Complete referral service error:', error);
      throw error;
    }
  }

  /**
   * Get referral statistics for a wallet
   */
  async getReferralStats(walletAddress: string): Promise<ReferralStats | null> {
    try {
      const { data, error } = await this.supabase.rpc('get_referral_stats', {
        p_wallet_address: walletAddress.toLowerCase()
      });

      if (error) {
        // console.error('Error getting referral stats:', error);
        throw new Error(error.message);
      }

      return data?.[0] || null;
    } catch (error) {
      // console.error('Get referral stats service error:', error);
      throw error;
    }
  }

  /**
   * Award tokens for mining activities
   */
  async awardMiningTokens(
    walletAddress: string,
    toolUsed: string,
    resourceType: string,
    positionX: number,
    positionY: number,
    sessionId?: string
  ): Promise<boolean> {
    const tokensEarned = this.calculateMiningTokens(toolUsed, resourceType);
    const activityDetails = {
      tool_used: toolUsed,
      resource_type: resourceType,
      position: { x: positionX, y: positionY }
    };

    return this.awardTokens(
      walletAddress,
      'mining',
      tokensEarned,
      `${toolUsed}_${resourceType}`,
      activityDetails,
      undefined,
      undefined,
      sessionId,
      positionX,
      positionY
    );
  }

  /**
   * Award tokens for farming activities
   */
  async awardFarmingTokens(
    walletAddress: string,
    cropType: string,
    action: 'plant' | 'harvest' | 'water',
    positionX: number,
    positionY: number,
    sessionId?: string
  ): Promise<boolean> {
    const tokensEarned = this.calculateFarmingTokens(cropType, action);
    const activityDetails = {
      crop_type: cropType,
      action: action,
      position: { x: positionX, y: positionY }
    };

    return this.awardTokens(
      walletAddress,
      'farming',
      tokensEarned,
      `${action}_${cropType}`,
      activityDetails,
      undefined,
      undefined,
      sessionId,
      positionX,
      positionY
    );
  }

  /**
   * Award tokens for crafting activities
   */
  async awardCraftingTokens(
    walletAddress: string,
    itemCrafted: string,
    recipeUsed: string,
    sessionId?: string
  ): Promise<boolean> {
    const tokensEarned = this.calculateCraftingTokens(itemCrafted);
    const activityDetails = {
      item_crafted: itemCrafted,
      recipe_used: recipeUsed
    };

    return this.awardTokens(
      walletAddress,
      'crafting',
      tokensEarned,
      `craft_${itemCrafted}`,
      activityDetails,
      undefined,
      undefined,
      sessionId
    );
  }

  /**
   * Award tokens for interaction activities
   */
  async awardInteractionTokens(
    walletAddress: string,
    interactionType: string,
    itemCollected: string,
    positionX: number,
    positionY: number,
    sessionId?: string
  ): Promise<boolean> {
    const tokensEarned = this.calculateInteractionTokens(interactionType, itemCollected);
    const activityDetails = {
      interaction_type: interactionType,
      item_collected: itemCollected,
      position: { x: positionX, y: positionY }
    };

    return this.awardTokens(
      walletAddress,
      'interaction',
      tokensEarned,
      `${interactionType}_${itemCollected}`,
      activityDetails,
      undefined,
      undefined,
      sessionId,
      positionX,
      positionY
    );
  }

  /**
   * Calculate tokens for mining activities
   */
  private calculateMiningTokens(toolUsed: string, resourceType: string): number {
    let baseTokens = 2; // Base tokens for any mining activity

    // Bonus for different tools
    if (toolUsed === 'pickaxe') baseTokens += 1;
    if (toolUsed === 'axe') baseTokens += 0.5;

    // Bonus for different resources
    if (resourceType === 'diamond_ore') baseTokens += 5;
    else if (resourceType === 'gold_ore') baseTokens += 3;
    else if (resourceType === 'iron_ore') baseTokens += 2;
    else if (resourceType === 'stone') baseTokens += 1;
    else if (resourceType === 'wood') baseTokens += 0.5;

    return Math.round(baseTokens * 100) / 100; // Round to 2 decimal places
  }

  /**
   * Calculate tokens for farming activities
   */
  private calculateFarmingTokens(cropType: string, action: 'plant' | 'harvest' | 'water'): number {
    let baseTokens = 1; // Base tokens for any farming activity

    // Bonus for different actions
    if (action === 'harvest') baseTokens += 2;
    else if (action === 'plant') baseTokens += 0.5;
    else if (action === 'water') baseTokens += 0.25;

    // Bonus for different crops
    if (cropType === 'carrot') baseTokens += 1;
    else if (cropType === 'wheat') baseTokens += 1.5;
    else if (cropType === 'corn') baseTokens += 2;
    else if (cropType === 'tomato') baseTokens += 2.5;

    return Math.round(baseTokens * 100) / 100; // Round to 2 decimal places
  }

  /**
   * Calculate tokens for crafting activities
   */
  private calculateCraftingTokens(itemCrafted: string): number {
    let baseTokens = 3; // Base tokens for any crafting activity

    // Bonus for different items
    if (itemCrafted.includes('sword')) baseTokens += 5;
    else if (itemCrafted.includes('axe')) baseTokens += 3;
    else if (itemCrafted.includes('pickaxe')) baseTokens += 3;
    else if (itemCrafted.includes('hoe')) baseTokens += 2;
    else if (itemCrafted.includes('chest')) baseTokens += 4;
    else if (itemCrafted.includes('furnace')) baseTokens += 6;

    return Math.round(baseTokens * 100) / 100; // Round to 2 decimal places
  }

  /**
   * Calculate tokens for interaction activities
   */
  private calculateInteractionTokens(interactionType: string, itemCollected: string): number {
    let baseTokens = 1; // Base tokens for any interaction

    // Bonus for different interaction types
    if (interactionType === 'pickup') baseTokens += 0.5;
    else if (interactionType === 'open') baseTokens += 1;
    else if (interactionType === 'break') baseTokens += 1.5;

    // Bonus for different items
    if (itemCollected === 'blueberry') baseTokens += 0.5;
    else if (itemCollected === 'branches') baseTokens += 0.25;
    else if (itemCollected === 'carrot') baseTokens += 1;
    else if (itemCollected === 'diamond_bar') baseTokens += 10;

    return Math.round(baseTokens * 100) / 100; // Round to 2 decimal places
  }

  /**
   * Generate a unique referral code for a wallet
   */
  generateReferralCode(walletAddress: string): string {
    const shortAddress = walletAddress.slice(-6);
    const timestamp = Date.now().toString(36);
    return `GREEN${shortAddress}${timestamp}`.toUpperCase();
  }

  /**
   * Award pickup reward (rarity-based $Green)
   */
  async awardPickupReward(
    walletAddress: string,
    itemId: string,
    positionX?: number,
    positionY?: number
  ): Promise<{ success: boolean; amount: number; rarity: string }> {
    try {
      const { data, error } = await this.supabase.rpc('award_pickup_reward', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_item_id: itemId,
        p_position_x: positionX,
        p_position_y: positionY
      });

      if (error) {
        console.error('Error awarding pickup reward:', error);
        throw new Error(error.message);
      }

      // Get item rarity
      const { data: rarityData, error: rarityError } = await this.supabase.rpc('get_item_rarity', {
        p_item_id: itemId
      });

      const rarity = rarityData || 'Common';
      const amount = data || 0;

      return { 
        success: amount > 0, 
        amount: parseFloat(amount.toFixed(2)), 
        rarity 
      };
    } catch (error) {
      console.error('Green token service error:', error);
      throw error;
    }
  }

  /**
   * Award plant reward (400 $Green)
   */
  async awardPlantReward(
    walletAddress: string,
    cropType: string,
    positionX?: number,
    positionY?: number
  ): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.rpc('award_plant_reward', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_crop_type: cropType,
        p_position_x: positionX,
        p_position_y: positionY
      });

      if (error) {
        console.error('Error awarding plant reward:', error);
        throw new Error(error.message);
      }

      return data > 0;
    } catch (error) {
      console.error('Green token service error:', error);
      throw error;
    }
  }

  /**
   * Award crafting reward (500 $Green)
   */
  async awardCraftingReward(
    walletAddress: string,
    itemCrafted: string
  ): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.rpc('award_crafting_reward', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_item_crafted: itemCrafted
      });

      if (error) {
        console.error('Error awarding crafting reward:', error);
        throw new Error(error.message);
      }

      return data > 0;
    } catch (error) {
      console.error('Green token service error:', error);
      throw error;
    }
  }

  /**
   * Award harvest reward (500 $Green)
   */
  async awardHarvestReward(
    walletAddress: string,
    cropType: string,
    positionX?: number,
    positionY?: number
  ): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.rpc('award_harvest_reward', {
        p_wallet_address: walletAddress.toLowerCase(),
        p_crop_type: cropType,
        p_position_x: positionX,
        p_position_y: positionY
      });

      if (error) {
        console.error('Error awarding harvest reward:', error);
        throw new Error(error.message);
      }

      return data > 0;
    } catch (error) {
      console.error('Green token service error:', error);
      throw error;
    }
  }

  /**
   * Sync balance with localStorage for backward compatibility
   */
  async syncWithLocalStorage(walletAddress: string): Promise<void> {
    try {
      const balance = await this.getBalance(walletAddress);
      if (balance) {
        // Update localStorage with database balance
        localStorage.setItem(`greenwhistle_green_tokens_${walletAddress}`, balance.current_balance.toString());
      }
    } catch (error) {
      // console.error('Error syncing with localStorage:', error);
    }
  }
}

// Export singleton instance
export const greenTokenService = new GreenTokenService(); 