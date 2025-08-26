import { useState, useCallback } from 'react';
import { useGreenTokens } from './useGreenTokens';

interface RewardNotification {
  id: string;
  amount: number;
  rarity: string;
  itemId: string;
  timestamp: number;
  type: 'pickup' | 'plant' | 'craft' | 'harvest';
}

export interface UseRewardManagerReturn {
  // State
  notifications: RewardNotification[];
  
  // Actions
  awardPickupReward: (itemId: string, positionX?: number, positionY?: number) => Promise<void>;
  awardPlantReward: (cropType: string, positionX?: number, positionY?: number) => Promise<void>;
  awardCraftingReward: (itemCrafted: string) => Promise<void>;
  awardHarvestReward: (cropType: string, positionX?: number, positionY?: number) => Promise<void>;
  dismissNotification: (id: string) => void;
  clearAllNotifications: () => void;
}

export const useRewardManager = (walletAddress: string | null): UseRewardManagerReturn => {
  const [notifications, setNotifications] = useState<RewardNotification[]>([]);
  const greenTokens = useGreenTokens(walletAddress);

  // Generate unique ID for notifications
  const generateId = useCallback(() => {
    return `reward_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }, []);

  // Add notification to state
  const addNotification = useCallback((notification: Omit<RewardNotification, 'id' | 'timestamp'>) => {
    const newNotification: RewardNotification = {
      ...notification,
      id: generateId(),
      timestamp: Date.now()
    };
    
    setNotifications(prev => [...prev, newNotification]);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== newNotification.id));
    }, 5000);
  }, [generateId]);

  // Award pickup reward with instant notification
  const awardPickupReward = useCallback(async (
    itemId: string,
    positionX?: number,
    positionY?: number
  ): Promise<void> => {
    if (!walletAddress) return;

    try {
      const result = await greenTokens.awardPickupReward(itemId, positionX, positionY);
      
      if (result.success) {
        addNotification({
          amount: result.amount,
          rarity: result.rarity,
          itemId,
          type: 'pickup'
        });
      }
    } catch (error) {
      console.error('Error awarding pickup reward:', error);
    }
  }, [walletAddress, greenTokens, addNotification]);

  // Award plant reward with instant notification
  const awardPlantReward = useCallback(async (
    cropType: string,
    positionX?: number,
    positionY?: number
  ): Promise<void> => {
    if (!walletAddress) return;

    try {
      const success = await greenTokens.awardPlantReward(cropType, positionX, positionY);
      
      if (success) {
        addNotification({
          amount: 400,
          rarity: 'Uncommon',
          itemId: cropType,
          type: 'plant'
        });
      }
    } catch (error) {
      console.error('Error awarding plant reward:', error);
    }
  }, [walletAddress, greenTokens, addNotification]);

  // Award crafting reward with instant notification
  const awardCraftingReward = useCallback(async (
    itemCrafted: string
  ): Promise<void> => {
    if (!walletAddress) return;

    try {
      const success = await greenTokens.awardCraftingReward(itemCrafted);
      
      if (success) {
        addNotification({
          amount: 500,
          rarity: 'Rare',
          itemId: itemCrafted,
          type: 'craft'
        });
      }
    } catch (error) {
      console.error('Error awarding crafting reward:', error);
    }
  }, [walletAddress, greenTokens, addNotification]);

  // Award harvest reward with instant notification
  const awardHarvestReward = useCallback(async (
    cropType: string,
    positionX?: number,
    positionY?: number
  ): Promise<void> => {
    if (!walletAddress) return;

    try {
      const success = await greenTokens.awardHarvestReward(cropType, positionX, positionY);
      
      if (success) {
        addNotification({
          amount: 500,
          rarity: 'Rare',
          itemId: cropType,
          type: 'harvest'
        });
      }
    } catch (error) {
      console.error('Error awarding harvest reward:', error);
    }
  }, [walletAddress, greenTokens, addNotification]);

  // Dismiss specific notification
  const dismissNotification = useCallback((id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  }, []);

  // Clear all notifications
  const clearAllNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  return {
    // State
    notifications,
    
    // Actions
    awardPickupReward,
    awardPlantReward,
    awardCraftingReward,
    awardHarvestReward,
    dismissNotification,
    clearAllNotifications,
  };
};