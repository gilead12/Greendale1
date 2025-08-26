/**
 * Level Up Notification Component
 * Shows animated level up celebration with rewards
 */

"use client";

import { useState, useEffect } from 'react';

interface LevelUpNotificationProps {
  level: number;
  rewards: Record<string, any>;
  isVisible: boolean;
  onClose: () => void;
  duration?: number;
}

export const LevelUpNotification: React.FC<LevelUpNotificationProps> = ({
  level,
  rewards,
  isVisible,
  onClose,
  duration = 5000,
}) => {
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    if (isVisible) {
      // Show details after initial animation
      const detailsTimer = setTimeout(() => {
        setShowDetails(true);
      }, 1000);

      // Auto close after duration
      const closeTimer = setTimeout(() => {
        onClose();
      }, duration);

      return () => {
        clearTimeout(detailsTimer);
        clearTimeout(closeTimer);
      };
    } else {
      setShowDetails(false);
    }
  }, [isVisible, duration, onClose]);

  if (!isVisible) return null;

  // Format rewards for display
  const formatRewards = (rewards: Record<string, any>) => {
    const rewardItems: string[] = [];
    
    if (rewards.green_tokens) {
      rewardItems.push(`+${rewards.green_tokens} $Green`);
    }
    
    if (rewards.inventory_slots) {
      rewardItems.push(`+${rewards.inventory_slots} Inventory Slots`);
    }
    
    if (rewards.special_item) {
      rewardItems.push(`${rewards.special_item.replace(/_/g, ' ')}`);
    }
    
    if (rewards.title) {
      rewardItems.push(`Title: ${rewards.title.replace(/_/g, ' ')}`);
    }

    return rewardItems;
  };

  const rewardItems = formatRewards(rewards);

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center"
        style={{
          animation: isVisible ? 'fadeIn 0.5s ease-out' : 'fadeOut 0.5s ease-out',
        }}
      >
        {/* Main Notification */}
        <div 
          className="relative max-w-lg w-full mx-4"
          style={{
            animation: isVisible ? 'levelUpSlideIn 1s ease-out' : 'levelUpSlideOut 0.5s ease-out',
          }}
        >
          {/* Background with Staking Modal Style */}
          <div 
            className="relative p-8 rounded-2xl border-4"
            style={{
              background: `
                linear-gradient(135deg, #1a0f0f 0%, #2d1810 25%, #1a0f0f 50%, #2d1810 75%, #1a0f0f 100%),
                repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(139, 69, 19, 0.1) 10px, rgba(139, 69, 19, 0.1) 20px)
              `,
              borderColor: '#FFD700',
              boxShadow: `
                inset 0 4px 8px rgba(0, 0, 0, 0.6),
                inset 0 -4px 8px rgba(139, 69, 19, 0.4),
                0 8px 16px rgba(0, 0, 0, 0.8),
                0 0 32px rgba(255, 215, 0, 0.3)
              `,
            }}
          >
            {/* Sparkle Effects */}
            <div className="absolute inset-0 pointer-events-none">
              {Array.from({ length: 12 }, (_, i) => (
                <div
                  key={i}
                  className="absolute text-yellow-400 text-xl"
                  style={{
                    left: `${Math.random() * 80 + 10}%`,
                    top: `${Math.random() * 80 + 10}%`,
                    animation: `sparkle ${2 + Math.random() * 2}s infinite ${Math.random() * 2}s`,
                  }}
                >
                  ✨
                </div>
              ))}
            </div>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center transition-all hover:scale-110"
              style={{
                background: 'linear-gradient(135deg, #8b3a3a, #5d2929)',
                border: '2px solid #b85450',
                color: '#ffe4e1',
                fontSize: '16px',
                fontWeight: 'bold',
              }}
            >
              ×
            </button>

            {/* Main Content */}
            <div className="text-center space-y-6">
              {/* Level Up Title */}
              <div className="space-y-2">
                <div 
                  className="text-6xl font-bold"
                  style={{
                    fontFamily: '"PixelHeading", serif',
                    background: 'linear-gradient(45deg, #FFD700, #FFA500, #FFD700)',
                    backgroundClip: 'text',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    textShadow: '2px 2px 4px rgba(0, 0, 0, 0.8)',
                    animation: 'titleGlow 2s ease-in-out infinite alternate',
                  }}
                >
                  LEVEL UP!
                </div>
                
                <div 
                  className="text-4xl font-bold"
                  style={{
                    fontFamily: '"PixelHeading", serif',
                    color: '#F4E4BC',
                    textShadow: '2px 2px 4px rgba(0, 0, 0, 0.8)',
                  }}
                >
                  LEVEL {level}
                </div>
              </div>

              {/* Rewards Section */}
              {showDetails && rewardItems.length > 0 && (
                <div 
                  className="space-y-4"
                  style={{
                    animation: 'slideUp 0.8s ease-out',
                  }}
                >
                  <div 
                    className="text-xl font-bold"
                    style={{
                      fontFamily: '"PixelGame", serif',
                      color: '#D4AF37',
                      textShadow: '1px 1px 2px rgba(0, 0, 0, 0.8)',
                    }}
                  >
                    Rewards Unlocked!
                  </div>
                  
                  <div className="space-y-2">
                    {rewardItems.map((reward, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-center space-x-2 p-2 rounded-lg"
                        style={{
                          background: 'rgba(212, 175, 55, 0.1)',
                          border: '1px solid rgba(212, 175, 55, 0.3)',
                          color: '#F4E4BC',
                          textShadow: '1px 1px 1px rgba(0, 0, 0, 0.6)',
                          animation: `rewardSlideIn 0.6s ease-out ${index * 0.2}s both`,
                        }}
                      >
                        <span className="text-xl">🎁</span>
                        <span className="font-bold">{reward}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Continue Button */}
              {showDetails && (
                <button
                  onClick={onClose}
                  className="px-8 py-3 rounded-lg font-bold text-lg transition-all hover:scale-105"
                  style={{
                    background: 'linear-gradient(135deg, #D4AF37, #FFD700)',
                    color: '#1a0f0f',
                    textShadow: '1px 1px 1px rgba(0, 0, 0, 0.3)',
                    border: '2px solid #FFD700',
                    boxShadow: '0 4px 8px rgba(0, 0, 0, 0.3)',
                    animation: 'buttonPulse 2s ease-in-out infinite',
                  }}
                >
                  Continue
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* CSS Animations */}
      <style jsx>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes fadeOut {
          from { opacity: 1; }
          to { opacity: 0; }
        }

        @keyframes levelUpSlideIn {
          0% {
            opacity: 0;
            transform: scale(0.5) translateY(-50px);
          }
          60% {
            opacity: 1;
            transform: scale(1.1) translateY(0px);
          }
          100% {
            opacity: 1;
            transform: scale(1) translateY(0px);
          }
        }

        @keyframes levelUpSlideOut {
          from {
            opacity: 1;
            transform: scale(1) translateY(0px);
          }
          to {
            opacity: 0;
            transform: scale(0.8) translateY(20px);
          }
        }

        @keyframes sparkle {
          0%, 100% {
            opacity: 0;
            transform: scale(0.5) rotate(0deg);
          }
          50% {
            opacity: 1;
            transform: scale(1.2) rotate(180deg);
          }
        }

        @keyframes titleGlow {
          0% {
            filter: drop-shadow(0 0 10px rgba(255, 215, 0, 0.5));
          }
          100% {
            filter: drop-shadow(0 0 20px rgba(255, 215, 0, 0.8));
          }
        }

        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(30px);
          }
          to {
            opacity: 1;
            transform: translateY(0px);
          }
        }

        @keyframes rewardSlideIn {
          from {
            opacity: 0;
            transform: translateX(-50px) scale(0.8);
          }
          to {
            opacity: 1;
            transform: translateX(0px) scale(1);
          }
        }

        @keyframes buttonPulse {
          0%, 100% {
            transform: scale(1);
            box-shadow: 0 4px 8px rgba(0, 0, 0, 0.3);
          }
          50% {
            transform: scale(1.05);
            box-shadow: 0 6px 12px rgba(255, 215, 0, 0.4);
          }
        }
      `}</style>
    </>
  );
};