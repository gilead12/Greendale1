import { useState, useEffect, useCallback } from 'react';
import { dailyLoginService, DailyLoginStreak, DailyLoginHistory } from '~~/lib/daily-login-service';

export interface UseDailyLoginReturn {
  // State
  streak: DailyLoginStreak | null;
  history: DailyLoginHistory[];
  canClaim: boolean;
  isLoading: boolean;
  isClaimingReward: boolean;
  error: string | null;
  lastClaimedAmount: number;
  
  // Actions
  claimDailyReward: () => Promise<boolean>;
  checkClaimEligibility: () => Promise<boolean>;
  refreshData: () => Promise<void>;
}

export const useDailyLogin = (walletAddress: string | null): UseDailyLoginReturn => {
  const [streak, setStreak] = useState<DailyLoginStreak | null>(null);
  const [history, setHistory] = useState<DailyLoginHistory[]>([]);
  const [canClaim, setCanClaim] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isClaimingReward, setIsClaimingReward] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastClaimedAmount, setLastClaimedAmount] = useState(0);

  // Load daily login data
  const loadDailyLoginData = useCallback(async () => {
    if (!walletAddress) {
      setStreak(null);
      setHistory([]);
      setCanClaim(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const [streakData, historyData, canClaimData] = await Promise.all([
        dailyLoginService.getDailyLoginStreak(walletAddress),
        dailyLoginService.getDailyLoginHistory(walletAddress, 30),
        dailyLoginService.canClaimDailyReward(walletAddress)
      ]);

      setStreak(streakData);
      setHistory(historyData);
      setCanClaim(canClaimData);
    } catch (err) {
      console.error('Error loading daily login data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load daily login data');
    } finally {
      setIsLoading(false);
    }
  }, [walletAddress]);

  // Load data on mount and when wallet address changes
  useEffect(() => {
    loadDailyLoginData();
  }, [loadDailyLoginData]);

  // Auto-claim daily reward on wallet connection
  useEffect(() => {
    if (walletAddress && canClaim) {
      // Auto-claim with a slight delay to ensure UI is ready
      const timer = setTimeout(async () => {
        try {
          const result = await dailyLoginService.autoClaimOnLogin(walletAddress);
          if (result.claimed) {
            setLastClaimedAmount(result.amount);
            
            // Award XP for daily login
            try {
              const { xpService } = await import('~~/lib/xp-service');
              const streakCount = streak?.current_streak || 1;
              await xpService.awardDailyLoginXP(walletAddress, streakCount);
              
              // Emit event for UI updates
              if (typeof window !== 'undefined' && (window as any).EventBus) {
                (window as any).EventBus.emit('daily-login-claimed', {
                  amount: result.amount,
                  streakCount: streakCount
                });
              }
            } catch (xpError) {
              console.error('Error awarding daily login XP:', xpError);
            }
            
            // Refresh data after successful claim
            await loadDailyLoginData();
          }
        } catch (err) {
          console.error('Error auto-claiming daily reward:', err);
        }
      }, 1000);

      return () => clearTimeout(timer);
    }
  }, [walletAddress, canClaim, loadDailyLoginData, streak]);

  // Manual claim daily reward
  const claimDailyReward = useCallback(async (): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setIsClaimingReward(true);
    setError(null);

    try {
      const success = await dailyLoginService.claimDailyReward(walletAddress, 100);

      if (success) {
        setLastClaimedAmount(100);
        
        // Award XP for manual daily login claim
        try {
          const { xpService } = await import('~~/lib/xp-service');
          const streakCount = streak?.current_streak || 1;
          await xpService.awardDailyLoginXP(walletAddress, streakCount);
          
          // Emit event for UI updates
          if (typeof window !== 'undefined' && (window as any).EventBus) {
            (window as any).EventBus.emit('daily-login-claimed', {
              amount: 100,
              streakCount: streakCount
            });
          }
        } catch (xpError) {
          console.error('Error awarding daily login XP:', xpError);
        }
        
        // Refresh data after successful claim
        await loadDailyLoginData();
        return true;
      } else {
        setError('Failed to claim daily reward');
        return false;
      }
    } catch (err) {
      console.error('Error claiming daily reward:', err);
      setError(err instanceof Error ? err.message : 'Failed to claim daily reward');
      return false;
    } finally {
      setIsClaimingReward(false);
    }
  }, [walletAddress, loadDailyLoginData, streak]);

  // Check claim eligibility
  const checkClaimEligibility = useCallback(async (): Promise<boolean> => {
    if (!walletAddress) {
      return false;
    }

    try {
      const eligible = await dailyLoginService.canClaimDailyReward(walletAddress);
      setCanClaim(eligible);
      return eligible;
    } catch (err) {
      console.error('Error checking claim eligibility:', err);
      setError(err instanceof Error ? err.message : 'Failed to check eligibility');
      return false;
    }
  }, [walletAddress]);

  // Refresh all data
  const refreshData = useCallback(async () => {
    await loadDailyLoginData();
  }, [loadDailyLoginData]);

  return {
    // State
    streak,
    history,
    canClaim,
    isLoading,
    isClaimingReward,
    error,
    lastClaimedAmount,
    
    // Actions
    claimDailyReward,
    checkClaimEligibility,
    refreshData,
  };
};