import { useState, useEffect, useCallback } from 'react';
import { stakingService, StakedItem, StakingStats, StakingHistory } from '~~/lib/staking-service';
import { EventBus } from '~~/game/EventBus';

export interface UseStakingReturn {
  // State
  stakedItems: StakedItem[];
  stakingStats: StakingStats | null;
  stakingHistory: StakingHistory[];
  isLoading: boolean;
  isStaking: boolean;
  error: string | null;
  
  // Actions
  stakeItem: (itemId: string, slotIndex: number, apyRate: number, rarity: string) => Promise<boolean>;
  unstakeItem: (itemId: string, slotIndex: number) => Promise<boolean>;
  refreshStakingData: () => Promise<void>;
  getStakedItemIds: () => Set<number>;
  isItemStaked: (itemId: string, slotIndex: number) => boolean;
}

export const useStaking = (walletAddress: string | null): UseStakingReturn => {
  const [stakedItems, setStakedItems] = useState<StakedItem[]>([]);
  const [stakingStats, setStakingStats] = useState<StakingStats | null>(null);
  const [stakingHistory, setStakingHistory] = useState<StakingHistory[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isStaking, setIsStaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load staking data
  const loadStakingData = useCallback(async () => {
    if (!walletAddress) {
      setStakedItems([]);
      setStakingStats(null);
      setStakingHistory([]);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const [activeItems, stats, history] = await Promise.all([
        stakingService.getActiveStakedItems(walletAddress),
        stakingService.getStakingStats(walletAddress),
        stakingService.getStakingHistory(walletAddress, 20) // Load last 20 entries
      ]);

      setStakedItems(activeItems);
      setStakingStats(stats);
      setStakingHistory(history);
    } catch (err) {
      console.error('Error loading staking data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load staking data');
    } finally {
      setIsLoading(false);
    }
  }, [walletAddress]);

  // Load data on mount and when wallet address changes
  useEffect(() => {
    loadStakingData();
  }, [loadStakingData]);

  // Stake an item
  const stakeItem = useCallback(async (
    itemId: string,
    slotIndex: number,
    apyRate: number = 5.00,
    rarity: string = 'Common'
  ): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setIsStaking(true);
    setError(null);

    try {
      const success = await stakingService.stakeItem(
        walletAddress,
        itemId,
        slotIndex,
        apyRate,
        rarity
      );

      if (success) {
        // Refresh staking data after successful stake
        await loadStakingData();
        
        // Trigger inventory refresh to reflect item removal
        try {
          EventBus.emit('inventory-staking-changed', { 
            action: 'stake',
            itemId,
            slotIndex,
            walletAddress
          });
        } catch (error) {
          // EventBus might not be available in some contexts
          console.log('EventBus not available for inventory refresh');
        }
        
        return true;
      } else {
        setError('Failed to stake item');
        return false;
      }
    } catch (err) {
      console.error('Error staking item:', err);
      setError(err instanceof Error ? err.message : 'Failed to stake item');
      return false;
    } finally {
      setIsStaking(false);
    }
  }, [walletAddress, loadStakingData]);

  // Unstake an item
  const unstakeItem = useCallback(async (
    itemId: string,
    slotIndex: number
  ): Promise<boolean> => {
    if (!walletAddress) {
      setError('No wallet connected');
      return false;
    }

    setIsStaking(true);
    setError(null);

    try {
      const success = await stakingService.unstakeItem(
        walletAddress,
        itemId,
        slotIndex
      );

      if (success) {
        // Refresh staking data after successful unstake
        await loadStakingData();
        
        // Trigger inventory refresh to reflect item addition
        try {
          EventBus.emit('inventory-staking-changed', { 
            action: 'unstake',
            itemId,
            slotIndex,
            walletAddress
          });
        } catch (error) {
          // EventBus might not be available in some contexts
          console.log('EventBus not available for inventory refresh');
        }
        
        return true;
      } else {
        setError('Failed to unstake item');
        return false;
      }
    } catch (err) {
      console.error('Error unstaking item:', err);
      setError(err instanceof Error ? err.message : 'Failed to unstake item');
      return false;
    } finally {
      setIsStaking(false);
    }
  }, [walletAddress, loadStakingData]);

  // Refresh staking data
  const refreshStakingData = useCallback(async () => {
    await loadStakingData();
  }, [loadStakingData]);

  // Get staked item IDs for quick lookup
  const getStakedItemIds = useCallback((): Set<number> => {
    return new Set(stakedItems.map(item => item.slot_index));
  }, [stakedItems]);

  // Check if an item is staked
  const isItemStaked = useCallback((itemId: string, slotIndex: number): boolean => {
    return stakedItems.some(item => 
      item.item_id === itemId && item.slot_index === slotIndex
    );
  }, [stakedItems]);

  return {
    // State
    stakedItems,
    stakingStats,
    stakingHistory,
    isLoading,
    isStaking,
    error,
    
    // Actions
    stakeItem,
    unstakeItem,
    refreshStakingData,
    getStakedItemIds,
    isItemStaked,
  };
}; 