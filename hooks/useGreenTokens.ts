import { useState, useEffect, useCallback } from 'react';
import { greenTokenService, GreenTokenBalance, GreenTokenStats, GreenTokenEarning, ReferralStats } from '~~/lib/green-token-service';

export interface UseGreenTokensReturn {
  // State
  balance: GreenTokenBalance | null;
  stats: GreenTokenStats | null;
  earningsHistory: GreenTokenEarning[];
  referralStats: ReferralStats | null;
  isLoading: boolean;
  error: string | null;
  
  // Actions
  awardTokens: (activityType: string, tokensEarned: number, activitySubtype?: string, activityDetails?: any) => Promise<boolean>;
  awardMiningTokens: (toolUsed: string, resourceType: string, positionX: number, positionY: number) => Promise<boolean>;
  awardFarmingTokens: (cropType: string, action: 'plant' | 'harvest' | 'water', positionX: number, positionY: number) => Promise<boolean>;
  awardCraftingTokens: (itemCrafted: string, recipeUsed: string) => Promise<boolean>;
  awardInteractionTokens: (interactionType: string, itemCollected: string, positionX: number, positionY: number) => Promise<boolean>;
  createReferral: (referredWalletAddress: string, referralCode: string) => Promise<boolean>;
  completeReferral: (referredWalletAddress: string) => Promise<boolean>;
  refreshData: () => Promise<void>;
  generateReferralCode: () => string;
  syncWithLocalStorage: () => Promise<void>;
  
  // New standardized activity rewards
  awardPickupReward: (itemId: string, positionX?: number, positionY?: number) => Promise<{ success: boolean; amount: number; rarity: string }>;
  awardPlantReward: (cropType: string, positionX?: number, positionY?: number) => Promise<boolean>;
  awardCraftingReward: (itemCrafted: string) => Promise<boolean>;
  awardHarvestReward: (cropType: string, positionX?: number, positionY?: number) => Promise<boolean>;
}

export const useGreenTokens = (walletAddress: string | null): UseGreenTokensReturn => {
  const [balance, setBalance] = useState<GreenTokenBalance | null>(null);
  const [stats, setStats] = useState<GreenTokenStats | null>(null);
  const [earningsHistory, setEarningsHistory] = useState<GreenTokenEarning[]>([]);
  const [referralStats, setReferralStats] = useState<ReferralStats | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load green token data
  const loadGreenTokenData = useCallback(async () => {
    if (!walletAddress) {
      setBalance(null);
      setStats(null);
      setEarningsHistory([]);
      setReferralStats(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const [balanceData, statsData, historyData, referralData] = await Promise.all([
        greenTokenService.getBalance(walletAddress),
        greenTokenService.getStats(walletAddress),
        greenTokenService.getEarningsHistory(walletAddress, 20), // Load last 20 earnings
        greenTokenService.getReferralStats(walletAddress)
      ]);

      setBalance(balanceData);
      setStats(statsData);
      setEarningsHistory(historyData);
      setReferralStats(referralData);
    } catch (err) {
      console.error('Error loading green token data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load green token data');
    } finally {
      setIsLoading(false);
    }
  }, [walletAddress]);

  // Load data on mount and when wallet address changes
  useEffect(() => {
    loadGreenTokenData();
  }, [loadGreenTokenData]);

  // Award tokens for general activities
  const awardTokens = useCallback(async (
    activityType: string,
    tokensEarned: number,
    activitySubtype?: string,
    activityDetails?: any
  ): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setError(null);

    try {
      const success = await greenTokenService.awardTokens(
        walletAddress,
        activityType as any,
        tokensEarned,
        activitySubtype,
        activityDetails
      );

      if (success) {
        // Refresh data after successful award
        await loadGreenTokenData();
        return true;
      } else {
        setError('Failed to award tokens');
        return false;
      }
    } catch (err) {
      console.error('Error awarding tokens:', err);
      setError(err instanceof Error ? err.message : 'Failed to award tokens');
      return false;
    }
  }, [walletAddress, loadGreenTokenData]);

  // Award tokens for mining activities
  const awardMiningTokens = useCallback(async (
    toolUsed: string,
    resourceType: string,
    positionX: number,
    positionY: number
  ): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setError(null);

    try {
      const success = await greenTokenService.awardMiningTokens(
        walletAddress,
        toolUsed,
        resourceType,
        positionX,
        positionY
      );

      if (success) {
        // Refresh data after successful award
        await loadGreenTokenData();
        return true;
      } else {
        setError('Failed to award mining tokens');
        return false;
      }
    } catch (err) {
      console.error('Error awarding mining tokens:', err);
      setError(err instanceof Error ? err.message : 'Failed to award mining tokens');
      return false;
    }
  }, [walletAddress, loadGreenTokenData]);

  // Award tokens for farming activities
  const awardFarmingTokens = useCallback(async (
    cropType: string,
    action: 'plant' | 'harvest' | 'water',
    positionX: number,
    positionY: number
  ): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setError(null);

    try {
      const success = await greenTokenService.awardFarmingTokens(
        walletAddress,
        cropType,
        action,
        positionX,
        positionY
      );

      if (success) {
        // Refresh data after successful award
        await loadGreenTokenData();
        return true;
      } else {
        setError('Failed to award farming tokens');
        return false;
      }
    } catch (err) {
      console.error('Error awarding farming tokens:', err);
      setError(err instanceof Error ? err.message : 'Failed to award farming tokens');
      return false;
    }
  }, [walletAddress, loadGreenTokenData]);

  // Award tokens for crafting activities
  const awardCraftingTokens = useCallback(async (
    itemCrafted: string,
    recipeUsed: string
  ): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setError(null);

    try {
      const success = await greenTokenService.awardCraftingTokens(
        walletAddress,
        itemCrafted,
        recipeUsed
      );

      if (success) {
        // Refresh data after successful award
        await loadGreenTokenData();
        return true;
      } else {
        setError('Failed to award crafting tokens');
        return false;
      }
    } catch (err) {
      console.error('Error awarding crafting tokens:', err);
      setError(err instanceof Error ? err.message : 'Failed to award crafting tokens');
      return false;
    }
  }, [walletAddress, loadGreenTokenData]);

  // Award tokens for interaction activities
  const awardInteractionTokens = useCallback(async (
    interactionType: string,
    itemCollected: string,
    positionX: number,
    positionY: number
  ): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setError(null);

    try {
      const success = await greenTokenService.awardInteractionTokens(
        walletAddress,
        interactionType,
        itemCollected,
        positionX,
        positionY
      );

      if (success) {
        // Refresh data after successful award
        await loadGreenTokenData();
        return true;
      } else {
        setError('Failed to award interaction tokens');
        return false;
      }
    } catch (err) {
      console.error('Error awarding interaction tokens:', err);
      setError(err instanceof Error ? err.message : 'Failed to award interaction tokens');
      return false;
    }
  }, [walletAddress, loadGreenTokenData]);

  // Create a referral
  const createReferral = useCallback(async (
    referredWalletAddress: string,
    referralCode: string
  ): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setError(null);

    try {
      const success = await greenTokenService.createReferral(
        walletAddress,
        referredWalletAddress,
        referralCode
      );

      if (success) {
        // Refresh data after successful referral creation
        await loadGreenTokenData();
        return true;
      } else {
        setError('Failed to create referral');
        return false;
      }
    } catch (err) {
      console.error('Error creating referral:', err);
      setError(err instanceof Error ? err.message : 'Failed to create referral');
      return false;
    }
  }, [walletAddress, loadGreenTokenData]);

  // Complete a referral
  const completeReferral = useCallback(async (
    referredWalletAddress: string
  ): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setError(null);

    try {
      const success = await greenTokenService.completeReferral(referredWalletAddress);

      if (success) {
        // Refresh data after successful referral completion
        await loadGreenTokenData();
        return true;
      } else {
        setError('Failed to complete referral');
        return false;
      }
    } catch (err) {
      console.error('Error completing referral:', err);
      setError(err instanceof Error ? err.message : 'Failed to complete referral');
      return false;
    }
  }, [walletAddress, loadGreenTokenData]);

  // Refresh all data
  const refreshData = useCallback(async () => {
    await loadGreenTokenData();
  }, [loadGreenTokenData]);

  // Generate referral code
  const generateReferralCode = useCallback((): string => {
    if (!walletAddress) return '';
    return greenTokenService.generateReferralCode(walletAddress);
  }, [walletAddress]);

  // Sync with localStorage for backward compatibility
  const syncWithLocalStorage = useCallback(async () => {
    if (!walletAddress) return;
    await greenTokenService.syncWithLocalStorage(walletAddress);
  }, [walletAddress]);

  // New standardized activity reward methods
  const awardPickupReward = useCallback(async (
    itemId: string,
    positionX?: number,
    positionY?: number
  ): Promise<{ success: boolean; amount: number; rarity: string }> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return { success: false, amount: 0, rarity: 'Common' };
    }

    setError(null);

    try {
      const result = await greenTokenService.awardPickupReward(
        walletAddress,
        itemId,
        positionX,
        positionY
      );

      if (result.success) {
        // Update balance immediately in local state for instant UI feedback
        if (balance) {
          setBalance({
            ...balance,
            current_balance: balance.current_balance + result.amount,
            total_earned: balance.total_earned + result.amount
          });
        }
        
        // Load fresh data from server (but don't block the UI)
        setTimeout(() => loadGreenTokenData(), 100);
        
        console.log(`🎁 ${result.rarity} pickup reward: ${result.amount} $Green for ${itemId}`);
        return result;
      } else {
        setError('Failed to award pickup reward');
        return { success: false, amount: 0, rarity: 'Common' };
      }
    } catch (err) {
      console.error('Error awarding pickup reward:', err);
      setError(err instanceof Error ? err.message : 'Failed to award pickup reward');
      return { success: false, amount: 0, rarity: 'Common' };
    }
  }, [walletAddress, loadGreenTokenData, balance]);

  const awardPlantReward = useCallback(async (
    cropType: string,
    positionX?: number,
    positionY?: number
  ): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setError(null);

    try {
      const success = await greenTokenService.awardPlantReward(
        walletAddress,
        cropType,
        positionX,
        positionY
      );

      if (success) {
        await loadGreenTokenData();
        console.log(`🌱 Plant reward: 400 $Green for ${cropType}`);
        return true;
      } else {
        setError('Failed to award plant reward');
        return false;
      }
    } catch (err) {
      console.error('Error awarding plant reward:', err);
      setError(err instanceof Error ? err.message : 'Failed to award plant reward');
      return false;
    }
  }, [walletAddress, loadGreenTokenData]);

  const awardCraftingReward = useCallback(async (
    itemCrafted: string
  ): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setError(null);

    try {
      const success = await greenTokenService.awardCraftingReward(
        walletAddress,
        itemCrafted
      );

      if (success) {
        await loadGreenTokenData();
        console.log(`🔨 Crafting reward: 500 $Green for ${itemCrafted}`);
        return true;
      } else {
        setError('Failed to award crafting reward');
        return false;
      }
    } catch (err) {
      console.error('Error awarding crafting reward:', err);
      setError(err instanceof Error ? err.message : 'Failed to award crafting reward');
      return false;
    }
  }, [walletAddress, loadGreenTokenData]);

  const awardHarvestReward = useCallback(async (
    cropType: string,
    positionX?: number,
    positionY?: number
  ): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setError(null);

    try {
      const success = await greenTokenService.awardHarvestReward(
        walletAddress,
        cropType,
        positionX,
        positionY
      );

      if (success) {
        await loadGreenTokenData();
        console.log(`🌾 Harvest reward: 500 $Green for ${cropType}`);
        return true;
      } else {
        setError('Failed to award harvest reward');
        return false;
      }
    } catch (err) {
      console.error('Error awarding harvest reward:', err);
      setError(err instanceof Error ? err.message : 'Failed to award harvest reward');
      return false;
    }
  }, [walletAddress, loadGreenTokenData]);

  return {
    // State
    balance,
    stats,
    earningsHistory,
    referralStats,
    isLoading,
    error,
    
    // Actions
    awardTokens,
    awardMiningTokens,
    awardFarmingTokens,
    awardCraftingTokens,
    awardInteractionTokens,
    createReferral,
    completeReferral,
    refreshData,
    generateReferralCode,
    syncWithLocalStorage,
    
    // New standardized activity rewards
    awardPickupReward,
    awardPlantReward,
    awardCraftingReward,
    awardHarvestReward,
  };
}; 