/**
 * XP Bar Component - Enhanced Experience Point Display
 * Shows current level, XP progress, and handles level-up animations
 */

"use client";

import { useState, useEffect, useRef } from 'react';
import { useXP } from '~~/hooks/useXP';

interface XPBarProps {
  walletAddress: string | null;
  position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  compact?: boolean;
  showNumbers?: boolean;
  showTitle?: boolean;
  animated?: boolean;
}

export const XPBar: React.FC<XPBarProps> = ({
  walletAddress,
  position = 'top-left',
  compact = false,
  showNumbers = true,
  showTitle = true,
  animated = true,
}) => {
  const { xpSummary, isLoading, onXPGained, onLevelUp } = useXP(walletAddress);
  const [isAnimating, setIsAnimating] = useState(false);
  const [showLevelUpAnimation, setShowLevelUpAnimation] = useState(false);
  const [xpGainAnimation, setXpGainAnimation] = useState<number | null>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  // Position classes
  const positionClasses = {
    'top-left': 'fixed top-4 left-4',
    'top-right': 'fixed top-4 right-4', 
    'bottom-left': 'fixed bottom-4 left-4',
    'bottom-right': 'fixed bottom-4 right-4',
  };

  // Handle XP gain animations
  useEffect(() => {
    if (!animated) return;

    const cleanup1 = onXPGained((reward) => {
      setXpGainAnimation(reward.xp_awarded);
      setIsAnimating(true);

      // Clear XP gain animation after 2 seconds
      setTimeout(() => {
        setXpGainAnimation(null);
        setIsAnimating(false);
      }, 2000);
    });

    const cleanup2 = onLevelUp((newLevel, rewards) => {
      setShowLevelUpAnimation(true);
      setIsAnimating(true);

      // Clear level up animation after 3 seconds
      setTimeout(() => {
        setShowLevelUpAnimation(false);
        setIsAnimating(false);
      }, 3000);
    });

    return () => {
      cleanup1?.();
      cleanup2?.();
    };
  }, [onXPGained, onLevelUp, animated]);



  if (!walletAddress) {
    return null;
  }

  // Show loading state while XP data is loading
  if (isLoading || !xpSummary) {
    return (
      <div className={`${positionClasses[position]} z-[60] space-y-2`}>
        <div className="flex items-center space-x-2">
          <div 
            className={`font-bold ${compact ? 'text-sm' : 'text-lg'} flex items-center space-x-2`}
            style={{
              fontFamily: '"PixelHeading", serif',
              color: '#F4E4BC',
              textShadow: '1px 1px 2px rgba(0, 0, 0, 0.8)',
            }}
          >
            <span className="text-purple-400">⭐</span>
            <span>LOADING...</span>
            <div className="w-2 h-2 bg-purple-400 rounded-full animate-pulse"></div>
          </div>
        </div>
        
        <div className="relative">
          <div 
            className={`relative overflow-hidden rounded-lg ${compact ? 'h-3' : 'h-4'}`}
            style={{
              background: `
                linear-gradient(135deg, #1a0f0f 0%, #2d1810 25%, #1a0f0f 50%, #2d1810 75%, #1a0f0f 100%),
                repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(139, 69, 19, 0.1) 10px, rgba(139, 69, 19, 0.1) 20px)
              `,
              border: '2px solid #8B4513',
              boxShadow: `
                inset 0 2px 4px rgba(0, 0, 0, 0.6),
                inset 0 -2px 4px rgba(139, 69, 19, 0.4),
                0 2px 4px rgba(0, 0, 0, 0.8)
              `,
            }}
          >
            <div className="h-full w-1/4 animate-pulse"
              style={{
                background: 'linear-gradient(90deg, #D4AF37 0%, #FFD700 50%, #D4AF37 100%)',
                boxShadow: 'inset 0 1px 2px rgba(255, 255, 255, 0.3), 0 0 8px rgba(212, 175, 55, 0.5)',
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  const progressPercent = Math.min(xpSummary.xp_progress_percent, 100);
  const currentXP = xpSummary.current_xp;
  const xpForNextLevel = xpSummary.xp_for_next_level - xpSummary.xp_for_current_level;

  return (
    <div className={`${positionClasses[position]} z-[60] space-y-2`}>
      {/* Level Up Animation */}
      {showLevelUpAnimation && (
        <div 
          className="absolute inset-0 flex items-center justify-center pointer-events-none z-10"
          style={{
            animation: 'levelUpGlow 3s ease-out',
          }}
        >
          <div 
            className="text-4xl font-bold text-yellow-400 drop-shadow-lg"
            style={{
              fontFamily: '"PixelHeading", serif',
              textShadow: '2px 2px 4px rgba(0, 0, 0, 0.8)',
              animation: 'levelUpBounce 3s ease-out',
            }}
          >
            LEVEL UP!
          </div>
        </div>
      )}

      {/* XP Gain Animation */}
      {xpGainAnimation && (
        <div 
          className="absolute -top-8 left-1/2 transform -translate-x-1/2 pointer-events-none z-10"
          style={{
            animation: 'xpGainFloat 2s ease-out',
          }}
        >
          <div 
            className="text-lg font-bold text-green-400 drop-shadow-lg"
            style={{
              fontFamily: '"PixelGame", serif',
              textShadow: '1px 1px 2px rgba(0, 0, 0, 0.8)',
            }}
          >
            +{xpGainAnimation} XP
          </div>
        </div>
      )}

      {/* Main XP Bar */}
      <div className={compact ? 'space-y-1' : 'space-y-2'}>
        {/* Level and Title Display */}
        {showTitle && (
          <div className="flex items-center space-x-2">
            <div 
              className={`font-bold ${compact ? 'text-sm' : 'text-lg'} flex items-center space-x-2`}
              style={{
                fontFamily: '"PixelHeading", serif',
                color: '#F4E4BC',
                textShadow: '1px 1px 2px rgba(0, 0, 0, 0.8)',
              }}
            >
              <span className="text-purple-400">⭐</span>
              <span>LEVEL {xpSummary.current_level}</span>
              {!compact && (
                <div className="w-2 h-2 bg-purple-400 rounded-full animate-pulse"></div>
              )}
            </div>
            
            {!compact && xpSummary.next_level_title && (
              <div 
                className="text-xs opacity-75"
                style={{
                  color: '#D4AF37',
                  textShadow: '1px 1px 1px rgba(0, 0, 0, 0.6)',
                }}
              >
                Next: {xpSummary.next_level_title}
              </div>
            )}
          </div>
        )}

        {/* Progress Bar Container */}
        <div className="relative">
          {/* Background Bar with Staking Modal Style */}
          <div 
            className={`relative overflow-hidden rounded-lg ${compact ? 'h-3' : 'h-4'}`}
            style={{
              background: `
                linear-gradient(135deg, #1a0f0f 0%, #2d1810 25%, #1a0f0f 50%, #2d1810 75%, #1a0f0f 100%),
                repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(139, 69, 19, 0.1) 10px, rgba(139, 69, 19, 0.1) 20px)
              `,
              border: '2px solid #8B4513',
              boxShadow: `
                inset 0 2px 4px rgba(0, 0, 0, 0.6),
                inset 0 -2px 4px rgba(139, 69, 19, 0.4),
                0 2px 4px rgba(0, 0, 0, 0.8)
              `,
            }}
          >
            {/* Progress Fill */}
            <div
              ref={progressBarRef}
              className={`h-full transition-all duration-1000 ease-out ${isAnimating ? 'animate-pulse' : ''}`}
              style={{
                width: `${progressPercent}%`,
                background: 'linear-gradient(90deg, #D4AF37 0%, #FFD700 50%, #D4AF37 100%)',
                boxShadow: 'inset 0 1px 2px rgba(255, 255, 255, 0.3), 0 0 8px rgba(212, 175, 55, 0.5)',
                animation: isAnimating ? 'xpBarGlow 1s ease-out' : undefined,
              }}
            />

            {/* Segmented Lines for Visual Enhancement */}
            <div className="absolute inset-0 flex">
              {Array.from({ length: 10 }, (_, index) => (
                <div
                  key={index}
                  className="flex-1 border-r border-black/20"
                  style={{ borderRightWidth: index === 9 ? 0 : 1 }}
                />
              ))}
            </div>
          </div>

          {/* XP Numbers Overlay */}
          {showNumbers && (
            <div
              className={`absolute inset-0 flex items-center justify-center ${compact ? 'text-xs' : 'text-sm'} font-bold`}
              style={{
                fontFamily: '"PixelGame", serif',
                color: '#F4E4BC',
                textShadow: '1px 1px 2px rgba(0, 0, 0, 0.8)',
              }}
            >
              {compact ? (
                `${Math.round(progressPercent)}%`
              ) : (
                `${currentXP.toLocaleString()} / ${xpForNextLevel.toLocaleString()}`
              )}
            </div>
          )}
        </div>

        {/* Additional Info for Non-Compact Mode */}
        {!compact && (
          <div className="flex justify-between items-center text-xs opacity-75">
            <div 
              style={{
                color: '#D4AF37',
                textShadow: '1px 1px 1px rgba(0, 0, 0, 0.6)',
              }}
            >
              Total XP: {xpSummary.total_xp_earned.toLocaleString()}
            </div>
            <div 
              style={{
                color: '#D4AF37',
                textShadow: '1px 1px 1px rgba(0, 0, 0, 0.6)',
              }}
            >
              Need: {(xpForNextLevel - currentXP).toLocaleString()} XP
            </div>
          </div>
        )}
      </div>

      {/* CSS Animations */}
      <style jsx>{`
        @keyframes levelUpGlow {
          0% { opacity: 0; transform: scale(0.5); }
          20% { opacity: 1; transform: scale(1.2); }
          80% { opacity: 1; transform: scale(1); }
          100% { opacity: 0; transform: scale(1); }
        }

        @keyframes levelUpBounce {
          0% { transform: translateY(0px); }
          30% { transform: translateY(-20px); }
          50% { transform: translateY(-10px); }
          70% { transform: translateY(-15px); }
          100% { transform: translateY(0px); }
        }

        @keyframes xpGainFloat {
          0% { 
            opacity: 0; 
            transform: translateY(0px) scale(0.8); 
          }
          20% { 
            opacity: 1; 
            transform: translateY(-10px) scale(1.1); 
          }
          80% { 
            opacity: 1; 
            transform: translateY(-25px) scale(1); 
          }
          100% { 
            opacity: 0; 
            transform: translateY(-40px) scale(0.9); 
          }
        }

        @keyframes xpBarGlow {
          0% { box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.3), 0 0 8px rgba(212, 175, 55, 0.5); }
          50% { box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.5), 0 0 16px rgba(212, 175, 55, 0.8); }
          100% { box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.3), 0 0 8px rgba(212, 175, 55, 0.5); }
        }
      `}</style>
    </div>
  );
};