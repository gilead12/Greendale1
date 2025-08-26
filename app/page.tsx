"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";

// Import the App component with SSR disabled
const AppWithoutSSR = dynamic(() => import("./game/App"), {
  ssr: false,
});

// Global function to hide the loading screen from Phaser
declare global {
  interface Window {
    hideGlobalLoader?: () => void;
  }
}

// Instant loading screen that appears immediately
function InstantLoader({ isVisible }: { isVisible: boolean }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!isVisible) return;

    const progressInterval = setInterval(() => {
      setProgress(prev => {
        const newProgress = prev + 1.5; // Slower progress
        // Cap at 95% and wait for Phaser to signal completion
        return newProgress >= 95 ? 95 : newProgress;
      });
    }, 80);

    return () => clearInterval(progressInterval);
  }, [isVisible]);

  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center preloader-container">
      {/* Dark Background */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat preloader-background"
        style={{
          backgroundImage: "url('/background.png')",
          filter: "brightness(0.4) contrast(1.2)",
        }}
      ></div>

      {/* Dark Overlay for Better Text Visibility */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/50 to-black/70 preloader-overlay"></div>

      {/* Additional Vignette Effect */}
      <div className="absolute inset-0 bg-radial-gradient from-transparent via-black/30 to-black/60 preloader-vignette"></div>

      {/* Main Content */}
      <div className="relative z-10 text-center preloader-content">
        {/* Game Logo */}
        <div className="preloader-logo-container">
          <img 
            src="/logo.png" 
            alt="Game Logo" 
            className="preloader-logo"
            style={{
              filter: "drop-shadow(4px 4px 8px rgba(0, 0, 0, 0.9)) drop-shadow(2px 2px 4px rgba(0, 0, 0, 0.8))",
            }}
          />
        </div>

        {/* Loading Progress Container */}
        <div className="preloader-progress-container">
          {/* Progress Bar Background */}
          <div className="preloader-progress-bar">
            {/* Progress Bar Fill */}
            <div
              className="preloader-progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>

          {/* Progress Percentage */}
          <div className="preloader-progress-text">
            {Math.round(progress)}%
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const [showLoader, setShowLoader] = useState(true);
  const [gameLoaded, setGameLoaded] = useState(false);

  useEffect(() => {
    // Expose the hide function globally so Phaser can call it
    window.hideGlobalLoader = () => {
      setShowLoader(false);
    };

    return () => {
      delete window.hideGlobalLoader;
    };
  }, []);

  return (
    <div className="relative min-h-screen bg-[#2F1B14]">
      {/* Always render the game component but keep it hidden until ready */}
      <div className={showLoader ? "opacity-0 pointer-events-none" : "opacity-100"}>
        <AppWithoutSSR />
      </div>

      {/* Show loader until Phaser signals it's ready */}
      <InstantLoader isVisible={showLoader} />
    </div>
  );
}
