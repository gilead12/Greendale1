/**
 * React Hook for XP Management
 * Provides easy access to XP functions and real-time XP updates
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { xpService, XPReward, PlayerXPSummary, XPActivity, ActivityType, ActivitySubtype } from '~~/lib/xp-service';

export interface UseXPReturn {
  // Player XP Data
  xpSummary: PlayerXPSummary | null;
  recentActivities: XPActivity[];
  isLoading: boolean;
  error: string | null;

  // XP Award Functions
  awardPickupXP: (itemId: string, quantity?: number, rarity?: string, positionX?: number, positionY?: number) => Promise<XPReward | null>;
  awardPlantXP: (cropType: string, positionX?: number, positionY?: number) => Promise<XPReward | null>;
  awardHarvestXP: (cropType: string, quantity?: number, positionX?: number, positionY?: number) => Promise<XPReward | null>;
  awardCraftXP: (itemCrafted: string, isAdvanced?: boolean, quantity?: number) => Promise<XPReward | null>;
  awardDailyLoginXP: (streakCount?: number) => Promise<XPReward | null>;
  awardStakingXP: (action: 'stake' | 'claim', itemId: string, rarity?: string) => Promise<XPReward | null>;
  awardMarketplaceXP: (action: 'list' | 'purchase' | 'sale', itemId: string, price?: number, quantity?: number) => Promise<XPReward | null>;
  awardAchievementXP: (achievementId: string, rarity?: string, customXP?: number) => Promise<XPReward | null>;

  // Utility Functions
  refreshXPData: () => Promise<void>;
  calculateProgressPercent: () => number;
  getXPToNextLevel: () => number;
  getCurrentLevelProgress: () => number;

  // Real-time Events
  onXPGained: (callback: (reward: XPReward) => void) => void;
  onLevelUp: (callback: (newLevel: number, rewards: any) => void) => void;
}

export const useXP = (walletAddress: string | null): UseXPReturn => {
  const [xpSummary, setXpSummary] = useState<PlayerXPSummary | null>(null);
  const [recentActivities, setRecentActivities] = useState<XPActivity[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ref to store callbacks for real-time events
  const xpGainedCallbacks = useRef<Array<(reward: XPReward) => void>>([]);
  const levelUpCallbacks = useRef<Array<(newLevel: number, rewards: any) => void>>([]);

  // Load XP data when wallet address changes
  const loadXPData = useCallback(async () => {
    if (!walletAddress) {
      setXpSummary(null);
      setRecentActivities([]);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const [summary, activities] = await Promise.all([
        xpService.getPlayerXPSummary(walletAddress),
        xpService.getPlayerXPActivities(walletAddress, 20),
      ]);

      setXpSummary(summary);
      setRecentActivities(activities);
    } catch (err) {
      console.error('Error loading XP data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load XP data');
    } finally {
      setIsLoading(false);
    }
  }, [walletAddress]);

  // Refresh XP data
  const refreshXPData = useCallback(async () => {
    await loadXPData();
  }, [loadXPData]);

  // Load data on mount and when wallet changes
  useEffect(() => {
    loadXPData();
  }, [loadXPData]);

  // Helper function to handle XP awards and update state
  const handleXPAward = useCallback(async (
    awardFunction: () => Promise<XPReward | null>
  ): Promise<XPReward | null> => {
    if (!walletAddress) return null;

    try {
      const reward = await awardFunction();
      
      if (reward) {
        // Update local state immediately for responsive UI
        setXpSummary(prev => prev ? {
          ...prev,
          current_level: reward.new_level,
          total_xp_earned: reward.new_total_xp,
          current_xp: reward.new_total_xp - (prev.xp_for_current_level || 0),
        } : null);

        // Trigger callbacks for real-time events
        xpGainedCallbacks.current.forEach(callback => callback(reward));
        
        if (reward.level_up) {
          levelUpCallbacks.current.forEach(callback => callback(reward.new_level, reward.rewards));
        }

        // Refresh data from server to ensure accuracy
        setTimeout(() => refreshXPData(), 1000);
      }

      return reward;
    } catch (err) {
      console.error('Error awarding XP:', err);
      setError(err instanceof Error ? err.message : 'Failed to award XP');
      return null;
    }
  }, [walletAddress, refreshXPData]);

  // ==========================================
  // XP AWARD FUNCTIONS
  // ==========================================

  const awardPickupXP = useCallback(async (
    itemId: string,
    quantity: number = 1,
    rarity: string = 'common',
    positionX?: number,
    positionY?: number
  ): Promise<XPReward | null> => {
    return handleXPAward(() => 
      xpService.awardPickupXP(walletAddress!, itemId, quantity, rarity, positionX, positionY)
    );
  }, [walletAddress, handleXPAward]);

  const awardPlantXP = useCallback(async (
    cropType: string,
    positionX?: number,
    positionY?: number
  ): Promise<XPReward | null> => {
    return handleXPAward(() => 
      xpService.awardPlantXP(walletAddress!, cropType, positionX, positionY)
    );
  }, [walletAddress, handleXPAward]);

  const awardHarvestXP = useCallback(async (
    cropType: string,
    quantity: number = 1,
    positionX?: number,
    positionY?: number
  ): Promise<XPReward | null> => {
    return handleXPAward(() => 
      xpService.awardHarvestXP(walletAddress!, cropType, quantity, positionX, positionY)
    );
  }, [walletAddress, handleXPAward]);

  const awardCraftXP = useCallback(async (
    itemCrafted: string,
    isAdvanced: boolean = false,
    quantity: number = 1
  ): Promise<XPReward | null> => {
    return handleXPAward(() => 
      xpService.awardCraftXP(walletAddress!, itemCrafted, isAdvanced, quantity)
    );
  }, [walletAddress, handleXPAward]);

  const awardDailyLoginXP = useCallback(async (
    streakCount: number = 1
  ): Promise<XPReward | null> => {
    return handleXPAward(() => 
      xpService.awardDailyLoginXP(walletAddress!, streakCount)
    );
  }, [walletAddress, handleXPAward]);

  const awardStakingXP = useCallback(async (
    action: 'stake' | 'claim',
    itemId: string,
    rarity: string = 'common'
  ): Promise<XPReward | null> => {
    return handleXPAward(() => 
      xpService.awardStakingXP(walletAddress!, action, itemId, rarity)
    );
  }, [walletAddress, handleXPAward]);

  const awardMarketplaceXP = useCallback(async (
    action: 'list' | 'purchase' | 'sale',
    itemId: string,
    price?: number,
    quantity: number = 1
  ): Promise<XPReward | null> => {
    return handleXPAward(() => 
      xpService.awardMarketplaceXP(walletAddress!, action, itemId, price, quantity)
    );
  }, [walletAddress, handleXPAward]);

  const awardAchievementXP = useCallback(async (
    achievementId: string,
    rarity: string = 'common',
    customXP?: number
  ): Promise<XPReward | null> => {
    return handleXPAward(() => 
      xpService.awardAchievementXP(walletAddress!, achievementId, rarity, customXP)
    );
  }, [walletAddress, handleXPAward]);

  // ==========================================
  // UTILITY FUNCTIONS
  // ==========================================

  const calculateProgressPercent = useCallback((): number => {
    if (!xpSummary) return 0;
    return xpSummary.xp_progress_percent;
  }, [xpSummary]);

  const getXPToNextLevel = useCallback((): number => {
    if (!xpSummary) return 0;
    return xpSummary.xp_for_next_level - xpSummary.current_xp;
  }, [xpSummary]);

  const getCurrentLevelProgress = useCallback((): number => {
    if (!xpSummary) return 0;
    return xpSummary.current_xp;
  }, [xpSummary]);

  // ==========================================
  // REAL-TIME EVENT HANDLERS
  // ==========================================

  const onXPGained = useCallback((callback: (reward: XPReward) => void) => {
    xpGainedCallbacks.current.push(callback);
    
    // Return cleanup function
    return () => {
      const index = xpGainedCallbacks.current.indexOf(callback);
      if (index > -1) {
        xpGainedCallbacks.current.splice(index, 1);
      }
    };
  }, []);

  const onLevelUp = useCallback((callback: (newLevel: number, rewards: any) => void) => {
    levelUpCallbacks.current.push(callback);
    
    // Return cleanup function
    return () => {
      const index = levelUpCallbacks.current.indexOf(callback);
      if (index > -1) {
        levelUpCallbacks.current.splice(index, 1);
      }
    };
  }, []);

  // Listen for EventBus events from the game
  useEffect(() => {
    if (typeof window !== 'undefined' && (window as any).EventBus) {
      const EventBus = (window as any).EventBus;

      // Listen for item pickup events to award XP
      const handleItemPickup = (event: any) => {
        if (event.items && event.items.length > 0) {
          event.items.forEach((item: any) => {
            awardPickupXP(
              item.id || item.name,
              item.quantity || 1,
              item.rarity || 'common',
              event.positionX,
              event.positionY
            );
          });
        }
      };

      // Listen for crafting events
      const handleItemCrafted = (event: any) => {
        awardCraftXP(
          event.itemId || event.itemCrafted,
          event.isAdvanced || false,
          event.quantity || 1
        );
      };

      // Listen for daily login events
      const handleDailyLogin = (event: any) => {
        awardDailyLoginXP(event.streakCount || 1);
      };

      EventBus.on('item-picked-up', handleItemPickup);
      EventBus.on('item-crafted', handleItemCrafted);
      EventBus.on('daily-login-claimed', handleDailyLogin);

      return () => {
        EventBus.off('item-picked-up', handleItemPickup);
        EventBus.off('item-crafted', handleItemCrafted);
        EventBus.off('daily-login-claimed', handleDailyLogin);
      };
    }
  }, [awardPickupXP, awardCraftXP, awardDailyLoginXP]);

  return {
    // Data
    xpSummary,
    recentActivities,
    isLoading,
    error,

    // Award Functions
    awardPickupXP,
    awardPlantXP,
    awardHarvestXP,
    awardCraftXP,
    awardDailyLoginXP,
    awardStakingXP,
    awardMarketplaceXP,
    awardAchievementXP,

    // Utility Functions
    refreshXPData,
    calculateProgressPercent,
    getXPToNextLevel,
    getCurrentLevelProgress,

    // Event Handlers
    onXPGained,
    onLevelUp,
  };
};