"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import GameChat from "~~/components/GameChat";
import { EventBus } from "~~/game/EventBus";
import { IRefPhaserGame, PhaserGame } from "~~/game/PhaserGame";
import Web3AuthService, { Web3AuthUser } from "~~/services/web3auth/web3authService";

// Preload Supabase connection
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

// Warm up Supabase connection early
if (supabase) {
  (async () => {
    try {
      const result = await supabase.from("players").select("count").limit(1);
    } catch (error: any) {
    }
  })();
}

// Web3Auth Connect Profile
const WalletConnectProfile = () => {
  const [isConnecting, setIsConnecting] = useState(false);

  const handleConnect = async () => {
    if (isConnecting) return;

    setIsConnecting(true);
    try {
      const web3AuthService = Web3AuthService.getInstance();
      await web3AuthService.handleGameWalletRequest();
    } catch (error) {
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <div className="fixed top-4 right-4 z-[60]">
      <button
        onClick={handleConnect}
        disabled={isConnecting}
        className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-500 text-white px-4 py-2 rounded-lg font-semibold shadow-lg transition-all duration-200"
      >
        {isConnecting ? "🔄 Connecting..." : "🔑 Connect Wallet"}
      </button>
    </div>
  );
};

// Compact Game Wallet Interface
const GameWallet = ({
  playerName,
  onPlayerNameChange,
  address,
  user,
}: {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  address: string;
  user: Web3AuthUser | null;
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(playerName);
  const [addressCopied, setAddressCopied] = useState(false);
  const [playerXP, setPlayerXP] = useState(0);
  const [greenTokenBalance, setGreenTokenBalance] = useState(0);
  const [playerLevel, setPlayerLevel] = useState(1);

  if (!address) return null;

  // Load player data from localStorage
  useEffect(() => {
    if (address) {
      const savedXP = localStorage.getItem(`greenwhistle_player_xp_${address}`);
      if (savedXP) {
        setPlayerXP(parseInt(savedXP, 10));
      } else {
        const randomXP = Math.floor(Math.random() * 5000) + 100;
        setPlayerXP(randomXP);
        localStorage.setItem(`greenwhistle_player_xp_${address}`, randomXP.toString());
      }

      const savedTokens = localStorage.getItem(`greenwhistle_green_tokens_${address}`);
      if (savedTokens) {
        setGreenTokenBalance(parseFloat(savedTokens));
      } else {
        const randomTokens = Math.floor(Math.random() * 1000) + 50;
        setGreenTokenBalance(randomTokens);
        localStorage.setItem(`greenwhistle_green_tokens_${address}`, randomTokens.toString());
      }

      // Calculate level from XP
      const level = Math.floor(playerXP / 1000) + 1;
      setPlayerLevel(level);
    }
  }, [address, playerXP]);

  const handleNameSave = () => {
    if (tempName.trim()) {
      onPlayerNameChange(tempName.trim());
      setIsEditingName(false);
    }
  };

  const handleNameCancel = () => {
    setTempName(playerName);
    setIsEditingName(false);
  };

  const handleLogout = async () => {
    try {
      const web3AuthService = Web3AuthService.getInstance();
      await web3AuthService.disconnectWallet();
      setIsExpanded(false);
    } catch (error) {
    }
  };

  const copyToClipboard = async () => {
    if (address) {
      try {
        await navigator.clipboard.writeText(address);
        setAddressCopied(true);
        setTimeout(() => setAddressCopied(false), 2000);
      } catch (err) {
        const textArea = document.createElement("textarea");
        textArea.value = address;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
        setAddressCopied(true);
        setTimeout(() => setAddressCopied(false), 2000);
      }
    }
  };

  return (
    <>
      {/* Game UI Styles - Matching the screenshot */}
      <style jsx global>{`
        @font-face {
          font-family: "PixelHeading";
          src: url("/fonts/Pixel.woff2") format("woff2");
          font-weight: normal;
          font-style: normal;
          font-display: swap;
        }
        @font-face {
          font-family: "PixelGame";
          src: url("/fonts/Redaction.woff2") format("woff2");
          font-weight: normal;
          font-style: normal;
          font-display: swap;
        }

        .game-panel {
          background: linear-gradient(145deg, #8b6f47, #6b5537, #4a3b29);
          border: 3px solid #d4af37;
          border-radius: 8px;
          box-shadow:
            inset 2px 2px 4px rgba(255, 255, 255, 0.2),
            inset -2px -2px 4px rgba(0, 0, 0, 0.3),
            0 4px 12px rgba(0, 0, 0, 0.4);
        }

        .game-panel-header {
          background: linear-gradient(145deg, #a68b5b, #8b6f47);
          border-bottom: 2px solid #d4af37;
          border-radius: 5px 5px 0 0;
          padding: 8px 16px;
          text-align: center;
        }

        .game-slot {
          background: linear-gradient(145deg, #5d4e3a, #4a3b29, #3d2e1c);
          border: 2px solid #8b6f47;
          border-radius: 4px;
          width: 48px;
          height: 48px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow:
            inset 1px 1px 2px rgba(0, 0, 0, 0.4),
            inset -1px -1px 2px rgba(255, 255, 255, 0.1);
        }

        .game-text {
          color: #f4e4bc;
          font-family: "PixelGame", serif;
          font-weight: bold;
          text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.7);
        }

        .game-title-text {
          color: #ffd700;
          font-family: "PixelHeading", serif;
          font-weight: bold;
          text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.7);
        }

        .game-button {
          background: linear-gradient(145deg, #8b6f47, #6b5537);
          border: 2px solid #d4af37;
          border-radius: 4px;
          color: #f4e4bc;
          font-weight: bold;
          text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.7);
          transition: all 0.2s ease;
          box-shadow:
            inset 1px 1px 2px rgba(255, 255, 255, 0.2),
            0 2px 4px rgba(0, 0, 0, 0.3);
        }

        .game-button:hover {
          background: linear-gradient(145deg, #a68b5b, #8b6f47);
          box-shadow:
            inset 1px 1px 2px rgba(255, 255, 255, 0.3),
            0 2px 6px rgba(0, 0, 0, 0.4);
        }

        .game-close-btn {
          position: absolute;
          top: 4px;
          right: 8px;
          background: linear-gradient(145deg, #8b3a3a, #5d2929);
          border: 2px solid #b85450;
          color: #ffe4e1;
          width: 24px;
          height: 24px;
          border-radius: 50%;
          font-size: 12px;
          font-weight: bold;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
        }
      `}</style>

      <div className="fixed top-4 right-4 z-[60]">
        {isExpanded ? (
          /* Expanded Player Profile - Modern Stardew Valley Style */
          <div
            className="space-y-3"
            style={{
              width: "240px",
              background: "linear-gradient(135deg, #F5E6D3 0%, #E8D5B7 50%, #D2B48C 100%)",
              border: "3px solid #8B7355",
              borderRadius: "16px",
              padding: "16px",
              boxShadow: `
                0 8px 32px rgba(139, 115, 85, 0.3),
                0 0 0 1px rgba(255, 255, 255, 0.5),
                inset 0 1px 0 rgba(255, 255, 255, 0.8)
              `,
              backdropFilter: "blur(8px)",
            }}
          >
            {/* Close Button */}
            <button
              onClick={() => setIsExpanded(false)}
              className="absolute top-2 right-2 w-8 h-8 flex items-center justify-center text-lg font-bold"
              style={{
                background: "linear-gradient(135deg, #DC2626 0%, #B91C1C 50%, #991B1B 100%)",
                color: "#FFFFFF",
                border: "2px solid #7F1D1D",
                borderRadius: "12px",
                boxShadow: `
                  0 2px 8px rgba(220, 38, 38, 0.3),
                  inset 0 1px 0 rgba(255, 255, 255, 0.3),
                  inset 0 -1px 0 rgba(127, 29, 29, 0.5)
                `,
                transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                textShadow: "1px 1px 2px rgba(127, 29, 29, 0.8)",
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = "linear-gradient(135deg, #EF4444 0%, #DC2626 50%, #B91C1C 100%)";
                e.currentTarget.style.transform = "scale(1.1)";
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = "linear-gradient(135deg, #DC2626 0%, #B91C1C 50%, #991B1B 100%)";
                e.currentTarget.style.transform = "scale(1)";
              }}
            >
              ✕
            </button>

            {/* Player Name Section */}
            <div
              className="text-center"
              style={{
                background: "linear-gradient(135deg, #DEB887 0%, #D2B48C 50%, #C4A678 100%)",
                border: "2px solid #8B7355",
                borderRadius: "12px",
                padding: "12px",
                boxShadow: `
                  inset 0 2px 0 rgba(255, 255, 255, 0.3),
                  inset 0 -2px 0 rgba(139, 115, 85, 0.3),
                  0 2px 8px rgba(139, 115, 85, 0.2)
                `,
              }}
            >
              {isEditingName ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={tempName}
                    onChange={e => setTempName(e.target.value)}
                    className="w-full text-center text-sm font-bold"
                    style={{
                      background: "rgba(255, 255, 255, 0.9)",
                      border: "2px solid #8B7355",
                      borderRadius: "8px",
                      padding: "6px 8px",
                      color: "#8B4513",
                      fontFamily: "Arial, sans-serif",
                    }}
                    maxLength={20}
                    autoFocus
                  />
                  <div className="flex space-x-2">
                    <button
                      onClick={handleNameSave}
                      className="flex-1 py-1 text-xs font-bold"
                      style={{
                        background: "linear-gradient(135deg, #16A34A 0%, #15803D 50%, #166534 100%)",
                        color: "#FFFFFF",
                        border: "1px solid #166534",
                        borderRadius: "6px",
                        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.3)",
                        textShadow: "1px 1px 1px rgba(22, 101, 52, 0.8)",
                      }}
                    >
                      ✓
                    </button>
                    <button
                      onClick={handleNameCancel}
                      className="flex-1 py-1 text-xs font-bold"
                      style={{
                        background: "linear-gradient(135deg, #9CA3AF 0%, #6B7280 50%, #4B5563 100%)",
                        color: "#FFFFFF",
                        border: "1px solid #4B5563",
                        borderRadius: "6px",
                        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.3)",
                        textShadow: "1px 1px 1px rgba(75, 85, 99, 0.8)",
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setIsEditingName(true)}
                  className="text-lg font-bold hover:opacity-80 transition-opacity"
                  style={{
                    color: "#8B4513",
                    textShadow: "1px 1px 2px rgba(255, 255, 255, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  {playerName} ✏️
                </button>
              )}
            </div>

            {/* Gold Display */}
            <div
              className="flex items-center justify-between"
              style={{
                background: "linear-gradient(135deg, #FFD700 0%, #F4C430 50%, #DAA520 100%)",
                border: "2px solid #B8860B",
                borderRadius: "12px",
                padding: "10px 12px",
                boxShadow: `
                  inset 0 2px 0 rgba(255, 255, 255, 0.4),
                  inset 0 -2px 0 rgba(184, 134, 11, 0.4),
                  0 2px 8px rgba(218, 165, 32, 0.3)
                `,
              }}
            >
              <div
                className="text-sm font-bold"
                style={{
                  color: "#B8860B",
                  textShadow: "1px 1px 2px rgba(255, 255, 255, 0.8)",
                  fontFamily: "Arial, sans-serif",
                }}
              >
                💰 GOLD
              </div>
              <div
                className="text-lg font-bold"
                style={{
                  color: "#8B4513",
                  textShadow: "1px 1px 2px rgba(255, 255, 255, 0.8)",
                  fontFamily: "Arial, sans-serif",
                }}
              >
                {greenTokenBalance}
              </div>
            </div>

            {/* Player Stats Grid */}
            <div className="grid grid-cols-2 gap-3">
              {/* Level */}
              <div
                className="p-3 text-center"
                style={{
                  background: "linear-gradient(135deg, #9370DB 0%, #8A7FCF 50%, #7B68EE 100%)",
                  border: "2px solid #6A5ACD",
                  borderRadius: "12px",
                  boxShadow: `
                    inset 0 2px 0 rgba(255, 255, 255, 0.3),
                    inset 0 -2px 0 rgba(106, 90, 205, 0.3),
                    0 2px 8px rgba(147, 112, 219, 0.3)
                  `,
                }}
              >
                <div
                  className="text-xs font-bold"
                  style={{
                    color: "#4B0082",
                    textShadow: "1px 1px 2px rgba(255, 255, 255, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  📈 LEVEL
                </div>
                <div
                  className="text-lg font-bold mt-1"
                  style={{
                    color: "#FFFFFF",
                    textShadow: "1px 1px 2px rgba(75, 0, 130, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  {playerLevel}
                </div>
              </div>

              {/* XP */}
              <div
                className="p-3"
                style={{
                  background: "linear-gradient(135deg, #32CD32 0%, #28A745 50%, #228B22 100%)",
                  border: "2px solid #228B22",
                  borderRadius: "12px",
                  boxShadow: `
                    inset 0 2px 0 rgba(255, 255, 255, 0.3),
                    inset 0 -2px 0 rgba(34, 139, 34, 0.3),
                    0 2px 8px rgba(50, 205, 50, 0.3)
                  `,
                }}
              >
                <div
                  className="text-xs text-center font-bold"
                  style={{
                    color: "#006400",
                    textShadow: "1px 1px 2px rgba(255, 255, 255, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  ⭐ XP
                </div>
                <div
                  className="text-center text-sm font-bold"
                  style={{
                    color: "#FFFFFF",
                    textShadow: "1px 1px 2px rgba(0, 100, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  {playerXP.toLocaleString()}
                </div>
                <div
                  className="mt-2 h-2"
                  style={{
                    background: "rgba(0, 100, 0, 0.3)",
                    border: "1px solid #006400",
                    borderRadius: "6px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    className="h-full"
                    style={{
                      width: `${((playerXP % 1000) / 1000) * 100}%`,
                      background: "linear-gradient(90deg, #ADFF2F 0%, #7CFC00 100%)",
                      borderRadius: "6px",
                      boxShadow: "inset 0 1px 0px rgba(255, 255, 255, 0.5)",
                    }}
                  ></div>
                </div>
              </div>
            </div>

            {/* Wallet Address */}
            <div
              className="p-3"
              style={{
                background: "linear-gradient(135deg, #4682B4 0%, #5F9EA0 50%, #87CEEB 100%)",
                border: "2px solid #4682B4",
                borderRadius: "12px",
                boxShadow: `
                  inset 0 2px 0 rgba(255, 255, 255, 0.3),
                  inset 0 -2px 0 rgba(70, 130, 180, 0.3),
                  0 2px 8px rgba(70, 130, 180, 0.3)
                `,
              }}
            >
              <div
                className="text-xs text-center mb-2 font-bold"
                style={{
                  color: "#191970",
                  textShadow: "1px 1px 2px rgba(255, 255, 255, 0.8)",
                  fontFamily: "Arial, sans-serif",
                }}
              >
                💼 WALLET
              </div>
              <div
                className="text-xs text-center break-all"
                style={{
                  color: "#FFFFFF",
                  textShadow: "1px 1px 2px rgba(25, 25, 112, 0.8)",
                  fontFamily: "monospace",
                }}
              >
                {address?.slice(0, 12)}...{address?.slice(-4)}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2">
              <button
                onClick={copyToClipboard}
                className={`w-full py-2 text-sm font-bold text-white ${addressCopied ? "opacity-75" : ""}`}
                style={{
                  background: "linear-gradient(135deg, #17A2B8 0%, #138496 50%, #117A8B 100%)",
                  border: "2px solid #117A8B",
                  borderRadius: "10px",
                  textShadow: "1px 1px 2px rgba(17, 122, 139, 0.8)",
                  boxShadow: `
                    0 2px 8px rgba(23, 162, 184, 0.3),
                    inset 0 1px 0 rgba(255, 255, 255, 0.3),
                    inset 0 -1px 0 rgba(17, 122, 139, 0.5)
                  `,
                  fontFamily: "Arial, sans-serif",
                  transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.background = "linear-gradient(135deg, #20C0DB 0%, #17A2B8 50%, #138496 100%)";
                  e.currentTarget.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = "linear-gradient(135deg, #17A2B8 0%, #138496 50%, #117A8B 100%)";
                  e.currentTarget.style.transform = "translateY(0)";
                }}
              >
                {addressCopied ? "✓ COPIED!" : "📋 COPY ADDRESS"}
              </button>
              <button
                onClick={handleLogout}
                className="w-full py-2 text-sm font-bold text-white"
                style={{
                  background: "linear-gradient(135deg, #DC3545 0%, #C82333 50%, #BD2130 100%)",
                  border: "2px solid #BD2130",
                  borderRadius: "10px",
                  textShadow: "1px 1px 2px rgba(189, 33, 48, 0.8)",
                  boxShadow: `
                    0 2px 8px rgba(220, 53, 69, 0.3),
                    inset 0 1px 0 rgba(255, 255, 255, 0.3),
                    inset 0 -1px 0 rgba(189, 33, 48, 0.5)
                  `,
                  fontFamily: "Arial, sans-serif",
                  transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.background = "linear-gradient(135deg, #E3545D 0%, #DC3545 50%, #C82333 100%)";
                  e.currentTarget.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = "linear-gradient(135deg, #DC3545 0%, #C82333 50%, #BD2130 100%)";
                  e.currentTarget.style.transform = "translateY(0)";
                }}
              >
                🚪 DISCONNECT
              </button>
            </div>
          </div>
        ) : (
          /* Collapsed Player Icon - Modern Stardew Valley Style */
          <button
            onClick={() => setIsExpanded(true)}
            className="relative group"
            style={{
              width: "64px",
              height: "64px",
              background: "linear-gradient(135deg, #8B7355 0%, #A68B5B 50%, #DEB887 100%)",
              border: "3px solid #6B5B4F",
              borderRadius: "16px",
              boxShadow: `
                0 4px 12px rgba(139, 115, 85, 0.3),
                inset 0 2px 0px rgba(255, 255, 255, 0.3),
                inset 0 -2px 0px rgba(107, 91, 79, 0.5)
              `,
              transform: "scale(1)",
              transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
              cursor: "pointer",
              position: "relative",
              overflow: "hidden",
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = "linear-gradient(135deg, #A68B5B 0%, #DEB887 50%, #F4E4BC 100%)";
              e.currentTarget.style.boxShadow = `
                0 6px 20px rgba(139, 115, 85, 0.4),
                0 0 0 2px rgba(244, 228, 188, 0.5),
                inset 0 2px 0px rgba(255, 255, 255, 0.4),
                inset 0 -2px 0px rgba(107, 91, 79, 0.3)
              `;
              e.currentTarget.style.transform = "scale(1.1) translateY(-2px)";
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = "linear-gradient(135deg, #8B7355 0%, #A68B5B 50%, #DEB887 100%)";
              e.currentTarget.style.boxShadow = `
                0 4px 12px rgba(139, 115, 85, 0.3),
                inset 0 2px 0px rgba(255, 255, 255, 0.3),
                inset 0 -2px 0px rgba(107, 91, 79, 0.5)
              `;
              e.currentTarget.style.transform = "scale(1)";
            }}
            onMouseDown={e => {
              e.currentTarget.style.transform = "scale(0.95)";
              e.currentTarget.style.boxShadow = `
                0 2px 6px rgba(139, 115, 85, 0.4),
                inset 0 1px 0px rgba(107, 91, 79, 0.6),
                inset 0 -1px 0px rgba(255, 255, 255, 0.2)
              `;
            }}
            onMouseUp={e => {
              e.currentTarget.style.transform = "scale(1.1) translateY(-2px)";
              e.currentTarget.style.boxShadow = `
                0 6px 20px rgba(139, 115, 85, 0.4),
                0 0 0 2px rgba(244, 228, 188, 0.5),
                inset 0 2px 0px rgba(255, 255, 255, 0.4),
                inset 0 -2px 0px rgba(107, 91, 79, 0.3)
              `;
            }}
          >
            <div
              className="text-2xl"
              style={{
                filter: "drop-shadow(1px 1px 2px rgba(107, 91, 79, 0.8))",
                color: "#F5F5DC",
              }}
            >
              👤
            </div>
          </button>
        )}
      </div>
    </>
  );
};

// Player Health and Experience Bars Component
const PlayerBars = () => {
  const { publicKey } = useWallet();
  const address = publicKey?.toString();
  const [health, setHealth] = useState(100);
  const [maxHealth] = useState(100);
  const [experience, setExperience] = useState(650);
  const [maxExperience] = useState(1000);
  const [level, setLevel] = useState(5);

  // Load player stats from localStorage on mount
  useEffect(() => {
    if (address) {
      // Always start with full health (100/100)
      setHealth(100);
      localStorage.setItem(`greenwhistle_player_health_${address}`, "100");

      const savedExp = localStorage.getItem(`greenwhistle_player_exp_${address}`);
      const savedLevel = localStorage.getItem(`greenwhistle_player_level_${address}`);

      if (savedExp) setExperience(parseInt(savedExp, 10));
      if (savedLevel) setLevel(parseInt(savedLevel, 10));
    }
  }, [address]);

  // Create segmented bar component
  const SegmentedBar = ({
    current,
    max,
    color,
    backgroundColor = "#1a1a1a",
    segments = 10,
    height = "16px",
    showNumbers = true,
    label = "",
    labelColor = "#ffffff",
  }: {
    current: number;
    max: number;
    color: string;
    backgroundColor?: string;
    segments?: number;
    height?: string;
    showNumbers?: boolean;
    label?: string;
    labelColor?: string;
  }) => {
    const percentage = (current / max) * 100;
    const filledSegments = Math.floor((current / max) * segments);

    return (
      <div className="relative">
        {label && (
          <div className="text-xs pixel-game-font font-bold mb-1" style={{ color: labelColor }}>
            {label}
          </div>
        )}
        <div className="relative flex items-center">
          <div
            className="flex border-2 border-gray-600 rounded-sm overflow-hidden shadow-lg"
            style={{
              height,
              background: backgroundColor,
              minWidth: "120px",
            }}
          >
            {Array.from({ length: segments }, (_, index) => (
              <div
                key={index}
                className={`flex-1 border-r border-gray-700 last:border-r-0 transition-all duration-200 ${
                  index < filledSegments ? "opacity-100" : "opacity-20"
                }`}
                style={{
                  background:
                    index < filledSegments ? `linear-gradient(180deg, ${color}, ${color}dd)` : backgroundColor,
                  boxShadow: index < filledSegments ? `inset 0 1px 0 ${color}44, inset 0 -1px 0 ${color}22` : "none",
                }}
              />
            ))}
          </div>

          {showNumbers && (
            <div
              className="absolute inset-0 flex items-center justify-center text-xs pixel-game-font font-bold drop-shadow-lg"
              style={{
                color: "#ffffff",
                textShadow: "1px 1px 2px rgba(0,0,0,0.8)",
              }}
            >
              {current}/{max}
            </div>
          )}
        </div>
      </div>
    );
  };

  if (!address) return null;

  return (
    <div className="fixed top-4 left-4 z-[60] space-y-2">
      {/* Health Bar */}
      <SegmentedBar
        current={health}
        max={maxHealth}
        color="#22c55e"
        label="❤️ HEALTH"
        labelColor="#22c55e"
        segments={10}
        height="18px"
      />

      {/* Experience Bar */}
      <div className="mt-3">
        <div className="text-xs pixel-game-font font-bold mb-1 text-purple-400 flex items-center space-x-2">
          <span>⭐ LEVEL {level}</span>
          <div className="w-1 h-1 bg-purple-400 rounded-full animate-pulse"></div>
        </div>
        <SegmentedBar
          current={experience}
          max={maxExperience}
          color="#a855f7"
          backgroundColor="#1a1a1a"
          segments={12}
          height="14px"
          showNumbers={true}
        />
      </div>
    </div>
  );
};

function App() {
  // References to the PhaserGame component (game and scene are exposed)
  const phaserRef = useRef<IRefPhaserGame | null>(null);

  // Web3Auth state
  const [address, setAddress] = useState<string | null>(null);
  const [user, setUser] = useState<Web3AuthUser | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  // Game state for chat integration
  const [playerPosition, setPlayerPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [currentRegion, setCurrentRegion] = useState<string>("starting_area");
  const [playerName, setPlayerName] = useState<string>("");

  // Track when HUD is active (actual gameplay)
  const [isHudActive, setIsHudActive] = useState(false);

  // Load player name from localStorage on mount
  useEffect(() => {
    if (address) {
      const savedName = localStorage.getItem(`greenwhistle_player_name_${address}`);
      if (savedName) {
        setPlayerName(savedName);
      } else {
        // Set default player name from wallet address if no saved name
        const defaultName = `Player ${address.slice(-6)}`;
        setPlayerName(defaultName);
      }
    }
  }, [address]);

  // Handle player name change with localStorage persistence
  const handlePlayerNameChange = (newName: string) => {
    if (address && newName.trim()) {
      setPlayerName(newName);
      localStorage.setItem(`greenwhistle_player_name_${address}`, newName);
    }
  };

  // Event emitted from the PhaserGame component
  const currentScene = (scene: Phaser.Scene) => {
    // Check if the current scene is the Game scene (which also launches HUD)
    // or if HUD scene is active - both indicate actual gameplay
    const isGameplayActive = scene.scene.key === "Game" || scene.scene.key === "HUD";
    setIsHudActive(isGameplayActive);
  };

  // Add cleanup effect to destroy game when component unmounts
  useEffect(() => {
    // Store ref in a variable to avoid closure issues
    const gameInstance = phaserRef.current;
    return () => {
      // Cleanup when component unmounts
      if (gameInstance?.game) {
        gameInstance.game.destroy(true);
      }
    };
  }, []);

  // Wallet integration with game events
  useEffect(() => {
    const handleCheckWalletConnection = () => {
      // Don't respond immediately if wagmi is still trying to reconnect
      if (isReconnecting) {
        // Wait a bit for reconnection to complete, then check again
        setTimeout(() => {
          EventBus.emit("wallet-connection-response", { connected: !!address });
        }, 2000);
      } else {
        EventBus.emit("wallet-connection-response", { connected: !!address });
      }
    };

    const handleRequestWalletConnection = () => {
      setVisible(true);
    };

    // Listen for wallet events from the game
    EventBus.on("check-wallet-connection", handleCheckWalletConnection);
    EventBus.on("request-wallet-connection", handleRequestWalletConnection);

    return () => {
      EventBus.off("check-wallet-connection", handleCheckWalletConnection);
      EventBus.off("request-wallet-connection", handleRequestWalletConnection);
    };
  }, [address, isReconnecting, setVisible]);

  // Listen for wallet connection changes and notify the game
  useEffect(() => {

    if (address) {
      // Store wallet address globally so Game scene can access it
      if (typeof window !== "undefined") {
        (window as any).walletAddress = address;
      }

      // Wallet connected, notify the game
      EventBus.emit("wallet-connection-response", { connected: true });
      // Send wallet address to the game for Supabase saves
      EventBus.emit("wallet-address-updated", { address });

      // 🔧 FIX: Immediately store wallet address at App level
      // This ensures wallet address is stored even if Game scene isn't ready yet

      // Direct Supabase storage without complex imports
      const storeWalletImmediately = async () => {
        try {
          const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
          const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

          if (!supabaseUrl || !supabaseAnonKey) {
            return;
          }

          const { createClient } = await import("@supabase/supabase-js");
          const supabase = createClient(supabaseUrl, supabaseAnonKey);


          // Check if player exists
          const { data: existingPlayer, error: checkError } = await supabase
            .from("players")
            .select("wallet_address")
            .eq("wallet_address", address.toLowerCase())
            .single();

          if (checkError && checkError.code === "PGRST116") {
            // Player doesn't exist, create them with default values

            const defaultGameSave = {
              version: 1,
              timestamp: Date.now(),
              player: {
                position: { x: 12, y: 12 },
                health: 100,
                selectedHotbarSlot: 0,
              },
              inventory: [],
              farming: [],
              mapChanges: [],
            };

            const { data: saveResult, error: saveError } = await supabase.rpc("save_game_state", {
              p_wallet_address: address.toLowerCase(),
              p_save_data: defaultGameSave,
            });

            if (saveError) {
            } else {
            }
          } else if (existingPlayer) {
          } else if (checkError) {
          }
        } catch (error) {
        }
      };

      // Execute with a small delay to ensure everything is ready
      setTimeout(storeWalletImmediately, 100);
    } else {
      // 🔧 FIX: Wallet disconnected - properly reset all game state

      // Clear from window
      if (typeof window !== "undefined") {
        delete (window as any).walletAddress;
      }

      // Notify game about wallet disconnection
      EventBus.emit("wallet-disconnected", {});
      EventBus.emit("wallet-connection-response", { connected: false });

      // Reset game state to force reload when new wallet connects
      EventBus.emit("wallet-address-updated", { address: undefined });

      // Clear any cached inventory or game data
      setTimeout(async () => {
        try {
          // Clear fast inventory cache
          const { fastInventoryStore } = await import("~~/hooks/useFastInventory");
          fastInventoryStore.getState().clearCache();

          // Disable inventory sync service
          const { InventorySyncService } = await import("~~/lib/inventory-sync-service");
          InventorySyncService.getInstance().disable();

        } catch (error: any) {
        }
      }, 0);
    }
  }, [address]);

  // Listen for game events to update chat context
  useEffect(() => {
    const handlePlayerMoved = (data: { position: { x: number; y: number } }) => {
      setPlayerPosition({ x: data.position.x, y: data.position.y });
    };

    // Listen for scene ready events to ensure HUD is active
    const handleSceneReady = (data: { scene: Phaser.Scene }) => {
      if (data.scene.scene.key === "HUD" || data.scene.scene.key === "Game") {
        setIsHudActive(true);
      }
    };

    // Listen for game events
    EventBus.on("player-moved", handlePlayerMoved);
    EventBus.on("current-scene-ready", handleSceneReady);

    return () => {
      EventBus.off("player-moved", handlePlayerMoved);
      EventBus.off("current-scene-ready", handleSceneReady);
    };
  }, []);

  return (
    <>
      {/* Animated Background will be created by MainMenu.ts */}

      {/* Global Styles for Background */}
      <style jsx global>{`
        /* Background fallback color loads immediately, image loads asynchronously */
        html,
        body {
          background: #2d4a2d !important;
          background-size: cover !important;
          background-position: center center !important;
          background-repeat: no-repeat !important;
          background-attachment: fixed !important;
        }

        /* Game container positioning */
        #game-container {
          position: relative !important;
          z-index: 1 !important;
          background: transparent !important;
        }

        /* Ensure Phaser canvas is completely transparent */
        #game-container canvas {
          background: transparent !important;
          background-color: rgba(0, 0, 0, 0) !important;
        }

        /* App container should be transparent */
        #app {
          background: transparent !important;
          position: relative;
          z-index: 1;
        }
      `}</style>

      <div id="app" className="w-screen h-screen overflow-hidden">
        <div className="w-full h-full">
          <div
            id="game-container"
            className="game-container w-full h-full"
            style={{
              width: "100vw",
              height: "100vh",
            }}
          >
            <PhaserGame ref={phaserRef} currentActiveScene={currentScene} />

            {/* Game UI Components - Show when HUD is active */}
            {isHudActive && (
              <>
                {/* Player Health/Mana/Experience Bars */}
                {address && <PlayerBars />}

                {/* Game Chat Component - Only when wallet connected */}
                {address && (
                  <GameChat playerPosition={playerPosition} currentRegion={currentRegion} playerName={playerName} />
                )}

                {/* Game Wallet or Wallet Connect */}
                {address ? (
                  <GameWallet playerName={playerName} onPlayerNameChange={handlePlayerNameChange} />
                ) : (
                  <WalletConnectProfile />
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export default App;
