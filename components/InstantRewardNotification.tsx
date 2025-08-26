"use client";

import { useState, useEffect } from 'react';

interface RewardNotification {
  id: string;
  amount: number;
  rarity: string;
  itemId: string;
  timestamp: number;
}

interface InstantRewardNotificationProps {
  rewards: RewardNotification[];
  onRewardDismiss: (id: string) => void;
}

const getRarityColor = (rarity: string): string => {
  // Using staking modal color scheme - dark brown background with appropriate rarity accents
  switch (rarity.toLowerCase()) {
    case 'common': return 'text-gray-300 border-gray-500';
    case 'uncommon': return 'text-green-300 border-green-500';
    case 'rare': return 'text-blue-300 border-blue-500';
    case 'epic': return 'text-purple-300 border-purple-500';
    case 'legendary': return 'text-yellow-300 border-yellow-500';
    default: return 'text-gray-300 border-gray-500';
  }
};

const getRarityIcon = (rarity: string): string => {
  switch (rarity.toLowerCase()) {
    case 'common': return '⚪';
    case 'uncommon': return '🟢';
    case 'rare': return '🔵';
    case 'epic': return '🟣';
    case 'legendary': return '🟡';
    default: return '⚪';
  }
};

export const InstantRewardNotification: React.FC<InstantRewardNotificationProps> = ({ 
  rewards, 
  onRewardDismiss 
}) => {
  const [visibleRewards, setVisibleRewards] = useState<RewardNotification[]>([]);

  useEffect(() => {
    setVisibleRewards(rewards);
  }, [rewards]);

  useEffect(() => {
    if (rewards.length > 0) {
      const timer = setTimeout(() => {
        rewards.forEach(reward => {
          onRewardDismiss(reward.id);
        });
      }, 3000);

      return () => clearTimeout(timer);
    }
  }, [rewards, onRewardDismiss]);

  if (visibleRewards.length === 0) {
    return null;
  }

  return (
    <div className="fixed top-24 right-4 z-[80] space-y-2">
      {visibleRewards.map((reward, index) => (
        <div
          key={reward.id}
          className={`
            ${getRarityColor(reward.rarity)}
            border-2 rounded-lg p-3 shadow-2xl min-w-[280px]
            transform transition-all duration-500 ease-out
            animate-in slide-in-from-right
          `}
          style={{
            background: `
              linear-gradient(135deg, #1a0f0f 0%, #2d1810 25%, #1a0f0f 50%, #2d1810 75%, #1a0f0f 100%),
              repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(139, 69, 19, 0.1) 10px, rgba(139, 69, 19, 0.1) 20px)
            `,
            boxShadow: `
              inset 0 2px 4px rgba(0, 0, 0, 0.6),
              inset 0 -2px 4px rgba(139, 69, 19, 0.4),
              0 4px 8px rgba(0, 0, 0, 0.8),
              0 0 0 1px rgba(139, 69, 19, 0.3)
            `,
            animationDelay: `${index * 100}ms`,
            marginTop: `${index * 60}px`
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              {/* Rarity Icon */}
              <div className="w-10 h-10 rounded-full flex items-center justify-center text-xl">
                <span>{getRarityIcon(reward.rarity)}</span>
              </div>
              
              <div>
                <h3 className="font-bold text-sm" style={{ 
                  color: '#F4E4BC', 
                  textShadow: '1px 1px 2px rgba(0, 0, 0, 0.8)' 
                }}>
                  {reward.rarity} Item Pickup!
                </h3>
                <p className="text-xs opacity-90" style={{ 
                  color: '#D4AF37', 
                  textShadow: '1px 1px 1px rgba(0, 0, 0, 0.6)' 
                }}>
                  <span className="font-bold">+{reward.amount.toFixed(2)} $Green</span>
                </p>
                <p className="text-xs opacity-75" style={{ 
                  color: '#F4E4BC', 
                  textShadow: '1px 1px 1px rgba(0, 0, 0, 0.6)' 
                }}>
                  {reward.itemId.replace(/_/g, ' ')}
                </p>
              </div>
            </div>
            
            <button
              onClick={() => onRewardDismiss(reward.id)}
              className="opacity-60 hover:opacity-100 transition-opacity rounded-full w-6 h-6 flex items-center justify-center"
              style={{
                background: 'linear-gradient(135deg, #8b3a3a, #5d2929)',
                border: '1px solid #b85450',
                color: '#ffe4e1',
                fontSize: '12px'
              }}
            >
              ×
            </button>
          </div>
          
          {/* Amount Highlight */}
          <div className="mt-2 text-center">
            <div className="text-2xl font-bold animate-pulse" style={{ 
              color: '#D4AF37', 
              textShadow: '2px 2px 4px rgba(0, 0, 0, 0.8)' 
            }}>
              +{reward.amount.toFixed(0)} $Green
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};