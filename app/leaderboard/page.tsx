"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ProtectedRoute } from "../wallet/ProtectedRoute";
import { useAccount } from "wagmi";
import {
  LeaderboardEntry,
  type LeaderboardResponse,
  PlayerDataManager,
  getPlayerDataManager,
} from "~~/lib/player-data-manager";

export default function LeaderboardPage() {
  const [leaderboardData, setLeaderboardData] = useState<LeaderboardResponse>({
    players: [],
    dataSources: [],
    totalResponseTime: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isInIframe, setIsInIframe] = useState(false);
  const [playerRank, setPlayerRank] = useState<number | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  const { address } = useAccount();

  const fetchLeaderboard = async () => {
    try {
      setIsLoading(true);

      const startTime = Date.now();
      const dataManager = new PlayerDataManager();
      const data = await dataManager.getLeaderboard(100);
      const loadTime = Date.now() - startTime;

      setLeaderboardData(data);
    } catch (error) {
      setLeaderboardData({
        players: [],
        dataSources: [{ name: "Error", success: false }],
        totalResponseTime: 0,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const loadLeaderboardData = async () => {
    setIsLoading(true);
    setError(null);

    try {
      await fetchLeaderboard();

      if (address) {
        const currentPlayerEntry = leaderboardData.players.find(
          entry => entry.wallet_address.toLowerCase() === address.toLowerCase(),
        );
        setPlayerRank(currentPlayerEntry?.rank || null);
      }
    } catch (error) {
      setError("Failed to load leaderboard data. Please try again later.");
    } finally {
      setIsLoading(false);
    }
  };

  const getRankIcon = (rank: number) => {
    switch (rank) {
      case 1:
        return "🥇";
      case 2:
        return "🥈";
      case 3:
        return "🥉";
      default:
        return `#${rank}`;
    }
  };

  const handleExit = () => {
    if (isInIframe) {
      window.parent.postMessage({ type: "CLOSE_OVERLAY" }, "*");
    } else {
      window.location.href = "/";
    }
  };

  useEffect(() => {
    setIsMounted(true);
    loadLeaderboardData();
  }, []);

  useEffect(() => {
    setIsInIframe(window !== window.parent);
  }, []);

  if (!isMounted) return null;

  if (isLoading && leaderboardData.players.length === 0) {
    return (
      <ProtectedRoute>
        <div
          className="min-h-screen flex items-center justify-center"
          style={{
            background: "linear-gradient(135deg, #92400e 0%, #7c2d12 50%, #451a03 100%)",
            backgroundAttachment: "fixed",
          }}
        >
          <div className="text-center">
            <div
              className="w-20 h-20 mb-4 mx-auto"
              style={{
                border: "4px solid #fbbf24",
                borderTop: "4px solid transparent",
                borderRadius: "0px",
                animation: "spin 1s linear infinite",
              }}
            ></div>
            <h2
              className="text-2xl font-bold pixel-font"
              style={{ color: "#fbbf24", textShadow: "2px 2px 0px #451a03" }}
            >
              Loading Leaderboard...
            </h2>
            <p className="pixel-font mt-2" style={{ color: "#d1d5db", textShadow: "1px 1px 0px #451a03" }}>
              Fetching player data...
            </p>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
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
        .logo-font {
          font-family: "PixelHeading", serif;
        }
        .pixel-font {
          font-family: "PixelGame", serif;
        }
      `}</style>

      <div
        className={`min-h-screen ${isInIframe ? "bg-transparent" : "bg-gradient-to-br from-green-700 via-green-800 to-green-900"} flex items-center justify-center p-4`}
        style={{
          background: "linear-gradient(135deg, #92400e 0%, #7c2d12 50%, #451a03 100%)",
          backgroundAttachment: "fixed",
        }}
      >
        {error && (
          <div
            className="fixed top-4 right-4 z-50 p-4 pixel-font"
            style={{
              background: "linear-gradient(135deg, #dc2626 0%, #991b1b 50%, #7f1d1d 100%)",
              border: "4px solid #7f1d1d",
              borderRadius: "0px",
              color: "#fef2f2",
              textShadow: "1px 1px 0px #7f1d1d",
              boxShadow: `
                inset 1px 1px 0px #ef4444,
                inset -1px -1px 0px #7f1d1d,
                4px 4px 8px rgba(0, 0, 0, 0.5)
              `,
              imageRendering: "pixelated",
            }}
          >
            ⚠️ {error}
            <button onClick={() => setError(null)} className="ml-2 pixel-font font-bold" style={{ color: "#fca5a5" }}>
              ×
            </button>
          </div>
        )}

        <div className={`relative w-full ${isInIframe ? "h-screen" : "max-w-6xl h-[800px]"}`}>
          {!isInIframe && (
            <div
              className="absolute inset-0"
              style={{
                background: `
                  repeating-linear-gradient(
                    0deg,
                    #7c2d12 0px,
                    #7c2d12 2px,
                    #92400e 2px,
                    #92400e 4px
                  ),
                  linear-gradient(135deg, #92400e 0%, #7c2d12 50%, #451a03 100%)
                `,
                border: "4px solid #451a03",
                borderRadius: "0px",
                boxShadow: `
                  inset 2px 2px 0px #a16207,
                  inset -2px -2px 0px #451a03,
                  4px 4px 8px rgba(0, 0, 0, 0.5)
                `,
                imageRendering: "pixelated",
              }}
            >
              {/* Decorative corner pixels */}
              <div className="absolute top-0 left-0 w-3 h-3 bg-yellow-600"></div>
              <div className="absolute top-0 right-0 w-3 h-3 bg-yellow-600"></div>
              <div className="absolute bottom-0 left-0 w-3 h-3 bg-yellow-600"></div>
              <div className="absolute bottom-0 right-0 w-3 h-3 bg-yellow-600"></div>

              {/* Header - 2D Game Style */}
              <div
                className="p-4 text-center relative"
                style={{
                  background: "linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)",
                  border: "0px",
                  borderBottom: "2px solid #451a03",
                  borderRadius: "0px",
                  boxShadow: `
                    inset 1px 1px 0px #fcd34d,
                    inset -1px -1px 0px #d97706
                  `,
                  imageRendering: "pixelated",
                }}
              >
                <h1
                  className="text-4xl font-bold pixel-font tracking-widest"
                  style={{
                    color: "#451a03",
                    textShadow: "2px 2px 0px #fcd34d",
                  }}
                >
                  🏆 LEADERBOARD
                </h1>
                <button
                  onClick={handleExit}
                  className="absolute top-3 right-3 pixel-font font-bold text-lg"
                  style={{
                    background: "linear-gradient(135deg, #dc2626 0%, #991b1b 50%, #7f1d1d 100%)",
                    border: "2px solid #7f1d1d",
                    borderRadius: "0px",
                    padding: "4px 8px",
                    color: "#fef2f2",
                    textShadow: "1px 1px 0px #7f1d1d",
                    boxShadow: `
                      inset 1px 1px 0px #ef4444,
                      inset -1px -1px 0px #7f1d1d,
                      2px 2px 4px rgba(0, 0, 0, 0.5)
                    `,
                    imageRendering: "pixelated",
                    transform: "scale(1)",
                    transition: "transform 0.1s",
                    cursor: "pointer",
                  }}
                  onMouseDown={e => (e.currentTarget.style.transform = "scale(0.95)")}
                  onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
                  onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          <div
            className={`flex h-full overflow-hidden ${!isInIframe ? "relative" : ""}`}
            style={
              isInIframe
                ? {
                    background: `
                repeating-linear-gradient(
                  0deg,
                  #7c2d12 0px,
                  #7c2d12 2px,
                  #92400e 2px,
                  #92400e 4px
                ),
                linear-gradient(135deg, #92400e 0%, #7c2d12 50%, #451a03 100%)
              `,
                    border: "2px solid #451a03",
                    borderRadius: "0px",
                    imageRendering: "pixelated",
                  }
                : {}
            }
          >
            <div
              className={`${isInIframe ? "w-72" : "w-80"} p-4 overflow-y-auto`}
              style={{
                background: `
                  repeating-linear-gradient(
                    0deg,
                    #7c2d12 0px,
                    #7c2d12 2px,
                    #92400e 2px,
                    #92400e 4px
                  ),
                  linear-gradient(135deg, #92400e 0%, #7c2d12 50%, #451a03 100%)
                `,
                borderRight: "2px solid #451a03",
                imageRendering: "pixelated",
              }}
            >
              {isInIframe && (
                <div className="mb-3 text-center relative">
                  <h2
                    className="text-xl font-bold pixel-font"
                    style={{ color: "#fbbf24", textShadow: "1px 1px 0px #451a03" }}
                  >
                    🏆 LEADERBOARD
                  </h2>
                  <button
                    onClick={handleExit}
                    className="absolute top-0 right-0 pixel-font font-bold text-lg z-10"
                    style={{
                      background: "linear-gradient(135deg, #dc2626 0%, #991b1b 50%, #7f1d1d 100%)",
                      border: "2px solid #7f1d1d",
                      borderRadius: "0px",
                      padding: "2px 6px",
                      color: "#fef2f2",
                      textShadow: "1px 1px 0px #7f1d1d",
                      boxShadow: `
                        inset 1px 1px 0px #ef4444,
                        inset -1px -1px 0px #7f1d1d,
                        2px 2px 4px rgba(0, 0, 0, 0.5)
                      `,
                      imageRendering: "pixelated",
                    }}
                  >
                    ✕
                  </button>
                </div>
              )}

              {address && playerRank && (
                <div
                  className="p-4 mb-4"
                  style={{
                    background: "linear-gradient(135deg, #3b82f6 0%, #2563eb 50%, #1d4ed8 100%)",
                    border: "2px solid #1d4ed8",
                    borderRadius: "0px",
                    boxShadow: `
                      inset 1px 1px 0px #60a5fa,
                      inset -1px -1px 0px #1d4ed8,
                      2px 2px 4px rgba(0, 0, 0, 0.3)
                    `,
                    imageRendering: "pixelated",
                  }}
                >
                  <h3
                    className="text-md font-bold pixel-font mb-2"
                    style={{ color: "#dbeafe", textShadow: "1px 1px 0px #1d4ed8" }}
                  >
                    YOUR RANK
                  </h3>
                  <div className="text-center">
                    <div className="text-3xl mb-2">{getRankIcon(playerRank)}</div>
                    <div className="pixel-font text-sm" style={{ color: "#dbeafe", textShadow: "1px 1px 0px #1d4ed8" }}>
                      <div>
                        Rank #{playerRank} of {leaderboardData.players.length}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div
                className="p-4"
                style={{
                  background: "linear-gradient(135deg, #4b5563 0%, #374151 50%, #1f2937 100%)",
                  border: "2px solid #1f2937",
                  borderRadius: "0px",
                  boxShadow: `
                    inset 1px 1px 0px #6b7280,
                    inset -1px -1px 0px #1f2937,
                    2px 2px 4px rgba(0, 0, 0, 0.3)
                  `,
                  imageRendering: "pixelated",
                }}
              >
                <h3
                  className="text-md font-bold pixel-font mb-2"
                  style={{ color: "#fbbf24", textShadow: "1px 1px 0px #1f2937" }}
                >
                  STATS
                </h3>
                <div
                  className="pixel-font space-y-1 text-xs"
                  style={{ color: "#d1d5db", textShadow: "1px 1px 0px #1f2937" }}
                >
                  <div className="flex justify-between">
                    <span>Active Players:</span>
                    <span style={{ color: "#ffffff" }}>{leaderboardData.players.length}</span>
                  </div>
                </div>
              </div>
            </div>

            <div
              className="flex-1 p-4 overflow-y-auto"
              style={{
                background: "linear-gradient(135deg, #4b5563 0%, #374151 50%, #1f2937 100%)",
              }}
            >
              {isLoading && leaderboardData.players.length === 0 && (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <div
                      className="w-12 h-12 mb-4 mx-auto"
                      style={{
                        border: "4px solid #1d4ed8",
                        borderTop: "4px solid transparent",
                        borderRadius: "0px",
                        animation: "spin 1s linear infinite",
                      }}
                    ></div>
                    <p className="pixel-font" style={{ color: "#fbbf24", textShadow: "1px 1px 0px #1f2937" }}>
                      Loading rankings...
                    </p>
                  </div>
                </div>
              )}

              {!isLoading && leaderboardData.players.length > 0 && (
                <div
                  className="h-96 overflow-y-auto pr-2"
                  style={{
                    background: `
                      linear-gradient(
                        90deg,
                        rgba(251, 191, 36, 0.1) 0px,
                        rgba(251, 191, 36, 0.1) 1px,
                        transparent 1px,
                        transparent 50px
                      ),
                      linear-gradient(
                        0deg,
                        rgba(251, 191, 36, 0.1) 0px,
                        rgba(251, 191, 36, 0.1) 1px,
                        transparent 1px,
                        transparent 50px
                      ),
                      linear-gradient(135deg, #374151 0%, #1f2937 50%, #111827 100%)
                    `,
                    border: "2px solid #1f2937",
                    borderRadius: "0px",
                    padding: "8px",
                    boxShadow: `
                      inset 1px 1px 0px #4b5563,
                      inset -1px -1px 0px #1f2937,
                      2px 2px 4px rgba(0, 0, 0, 0.3)
                    `,
                    imageRendering: "pixelated",
                  }}
                >
                  {leaderboardData.players.map((player, index) => (
                    <div
                      key={player.wallet_address}
                      className="flex items-center justify-between p-3 mb-2 cursor-pointer"
                      style={{
                        background: "linear-gradient(135deg, #6b5b73 0%, #574c63 50%, #453953 100%)",
                        border: "2px solid #453953",
                        borderRadius: "0px",
                        boxShadow: `
                          inset 1px 1px 0px #7c6e86,
                          inset -1px -1px 0px #453953,
                          2px 2px 4px rgba(0, 0, 0, 0.3)
                        `,
                        imageRendering: "pixelated",
                        transform: "scale(1)",
                        transition: "transform 0.1s",
                      }}
                      onMouseEnter={e => (e.currentTarget.style.transform = "scale(1.02)")}
                      onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
                    >
                      <div className="flex items-center space-x-3">
                        <div
                          className="w-8 h-8 flex items-center justify-center text-black font-bold text-sm pixel-font"
                          style={{
                            background: "linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)",
                            border: "1px solid #d97706",
                            borderRadius: "0px",
                            textShadow: "1px 1px 0px #fcd34d",
                          }}
                        >
                          {player.rank || index + 1}
                        </div>
                        <div>
                          <div
                            className="font-medium text-sm pixel-font"
                            style={{ color: "#f3f4f6", textShadow: "1px 1px 0px #453953" }}
                          >
                            {`${player.wallet_address.slice(0, 6)}...${player.wallet_address.slice(-4)}`}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}


            </div>
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
