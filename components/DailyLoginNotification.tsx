"use client";

import { useState, useEffect } from 'react';
import { useDailyLogin } from '~~/hooks/useDailyLogin';

interface DailyLoginNotificationProps {
  walletAddress: string | null;
}

export const DailyLoginNotification: React.FC<DailyLoginNotificationProps> = ({ walletAddress }) => {
  const [showNotification, setShowNotification] = useState(false);
  const [animate, setAnimate] = useState(false);
  const dailyLogin = useDailyLogin(walletAddress);

  useEffect(() => {
    if (dailyLogin.lastClaimedAmount > 0) {
      setShowNotification(true);
      setAnimate(true);
      
      // Auto-hide after 5 seconds
      const timer = setTimeout(() => {
        setAnimate(false);
        setTimeout(() => setShowNotification(false), 300);
      }, 5000);

      return () => clearTimeout(timer);
    }
  }, [dailyLogin.lastClaimedAmount]);

  if (!showNotification || !walletAddress) {
    return null;
  }

  return (
    <div className={`fixed top-20 right-4 z-[70] transition-all duration-300 ${
      animate ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0'
    }`}>
      <div className="bg-gradient-to-r from-green-600 to-green-800 border-2 border-green-400 rounded-lg p-4 shadow-2xl min-w-[280px]">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            {/* Gift Icon */}
            <div className="w-12 h-12 bg-green-500 rounded-full flex items-center justify-center">
              <span className="text-2xl">🎁</span>
            </div>
            
            <div>
              <h3 className="text-white font-bold text-lg">Daily Login Bonus!</h3>
              <p className="text-green-100 text-sm">
                You earned <span className="font-bold text-yellow-300">{dailyLogin.lastClaimedAmount} $Green</span>
              </p>
              {dailyLogin.streak && (
                <p className="text-green-200 text-xs">
                  Login streak: {dailyLogin.streak.current_streak} days
                </p>
              )}
            </div>
          </div>
          
          <button
            onClick={() => {
              setAnimate(false);
              setTimeout(() => setShowNotification(false), 300);
            }}
            className="text-green-200 hover:text-white transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        {/* Progress bar for streak */}
        {dailyLogin.streak && dailyLogin.streak.current_streak > 0 && (
          <div className="mt-3">
            <div className="w-full bg-green-800 rounded-full h-2">
              <div 
                className="bg-yellow-400 h-2 rounded-full transition-all duration-1000"
                style={{ width: `${Math.min((dailyLogin.streak.current_streak % 7) * 14.28, 100)}%` }}
              />
            </div>
            <p className="text-green-200 text-xs mt-1 text-center">
              Next bonus in {7 - (dailyLogin.streak.current_streak % 7)} days
            </p>
          </div>
        )}
      </div>
    </div>
  );
};