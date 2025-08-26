"use client";

import { useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { createClient } from "@supabase/supabase-js";
import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import GameChat from "~~/components/GameChat";
import { SolanaWalletMultiButton } from "~~/components/SolanaWalletMultiButton";
import { DailyLoginNotification } from "~~/components/DailyLoginNotification";
import { InstantRewardNotification } from "~~/components/InstantRewardNotification";
import { LevelUpNotification } from "~~/components/LevelUpNotification";
import { XPBar } from "~~/components/XPBar";
import { EventBus } from "~~/game/EventBus";
import { IRefPhaserGame, PhaserGame } from "~~/game/PhaserGame";
import { useInventorySync } from "~~/hooks/useInventorySync";
import { useStaking } from "~~/hooks/useStaking";
import { useDailyLogin } from "~~/hooks/useDailyLogin";
import { useGreenTokens } from "~~/hooks/useGreenTokens";
import { useRewardManager } from "~~/hooks/useRewardManager";
import { useXP } from "~~/hooks/useXP";
import { isMobileOrTablet } from "~~/lib/mobile-detection";
import { playButtonSound, playCloseSound, playConfirmationSound } from "~~/lib/sound-utils";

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

// Simple Wallet Connect Profile - Using Solana Multi-Wallet Dropdown
const WalletConnectProfile = () => {
  return (
    <div className="fixed top-4 right-4 z-[60]">
      <SolanaWalletMultiButton />
    </div>
  );
};

// Compact Game Wallet Interface
const GameWallet = () => {
  const { publicKey, disconnect } = useWallet();
  const { inventoryData, isLoading: inventoryLoading } = useInventorySync();
  const [isExpanded, setIsExpanded] = useState(false);
  const [addressCopied, setAddressCopied] = useState(false);
  const [playerXP, setPlayerXP] = useState(0);
  const [greenTokenBalance, setGreenTokenBalance] = useState(0);
  const [playerLevel, setPlayerLevel] = useState(1);
  const [solBalance, setSolBalance] = useState(0);
  
  // Use Green tokens hook for real-time balance
  const greenTokens = useGreenTokens(publicKey?.toString() || null);
  const [showSendModal, setShowSendModal] = useState(false);
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [sendAmount, setSendAmount] = useState("");
  const [sendAddress, setSendAddress] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [receiveAddressCopied, setReceiveAddressCopied] = useState(false);
  const [isLoadingBalance, setIsLoadingBalance] = useState(false);
  const [showStakingModal, setShowStakingModal] = useState(false);
  
  // Use the new staking hook
  const {
    stakedItems,
    stakingStats,
    isLoading: stakingLoading,
    isStaking,
    error: stakingError,
    stakeItem,
    unstakeItem,
    getStakedItemIds,
    isItemStaked
  } = useStaking(publicKey?.toString() || null);

  // Helper function to determine rarity based on item ID
  const getRarityForItem = (itemId: string): string => {
    const rarityMap: { [key: string]: string } = {
      // Common items
      'wood': 'Common',
      'stone': 'Common', 
      'wheat': 'Common',
      'corn': 'Common',
      'tomato': 'Common',
      // Uncommon items  
      'iron_ore': 'Uncommon',
      'coal': 'Uncommon',
      'blueberry': 'Uncommon',
      'strawberry': 'Uncommon',
      'carrot': 'Uncommon',
      // Rare items
      'gold_ore': 'Rare',
      'diamond': 'Rare',
      'magic_essence': 'Rare',
      'crystal': 'Rare',
      // Epic items
      'dragon_scale': 'Epic',
      'phoenix_feather': 'Epic',
      'ancient_relic': 'Epic',
      // Legendary items
      'legendary_sword': 'Legendary',
      'mythical_staff': 'Legendary',
      'divine_armor': 'Legendary',
    };
    
    return rarityMap[itemId] || 'Common';
  };

  // Helper function to determine APY based on item ID
  const getApyForItem = (itemId: string): number => {
    const apyMap: { [key: string]: number } = {
      // Common items: 5% APY
      'wood': 5,
      'stone': 5,
      'wheat': 5,
      'corn': 5,
      'tomato': 5,
      // Uncommon items: 8% APY
      'iron_ore': 8,
      'coal': 8,
      'blueberry': 8,
      'strawberry': 8,
      'carrot': 8,
      // Rare items: 12% APY
      'gold_ore': 12,
      'diamond': 12,
      'magic_essence': 12,
      'crystal': 12,
      // Epic items: 18% APY
      'dragon_scale': 18,
      'phoenix_feather': 18,
      'ancient_relic': 18,
      // Legendary items: 25% APY
      'legendary_sword': 25,
      'mythical_staff': 25,
      'divine_armor': 25,
    };
    
    return apyMap[itemId] || 5;
  };

  // Convert inventory items to stakable items
  const earnedItems = inventoryData.map((item, index) => ({
    id: index + 1,
    name: item.item_id.charAt(0).toUpperCase() + item.item_id.slice(1).replace(/_/g, ' '),
    rarity: getRarityForItem(item.item_id),
    apy: getApyForItem(item.item_id),
    staked: isItemStaked(item.item_id, index),
    originalItem: item,
  }));

  if (!publicKey) return null;

  const address = publicKey.toString();

  // Function to fetch real SOL balance from devnet
  const fetchSolBalance = async (walletAddress: string) => {
    try {
      // Connect to Solana devnet
      const connection = new Connection("https://api.devnet.solana.com", "confirmed");
      const publicKey = new PublicKey(walletAddress);
      
      // Get the balance in lamports
      const balanceInLamports = await connection.getBalance(publicKey);
      
      // Convert lamports to SOL
      const balanceInSol = balanceInLamports / LAMPORTS_PER_SOL;
      
      return balanceInSol;
    } catch (error) {
      console.error("Error fetching SOL balance:", error);
      return 0;
    }
  };

  // Load player data from localStorage and fetch real SOL balance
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

      // Fetch real SOL balance from devnet
      setIsLoadingBalance(true);
      fetchSolBalance(address).then((realBalance) => {
        setSolBalance(realBalance);
        // Update localStorage with real balance
        localStorage.setItem(`greenwhistle_sol_balance_${address}`, realBalance.toString());
        setIsLoadingBalance(false);
      }).catch((error) => {
        console.error("Error fetching initial balance:", error);
        setIsLoadingBalance(false);
      });

      // Calculate level from XP
      const level = Math.floor(playerXP / 1000) + 1;
      setPlayerLevel(level);
    }
  }, [address, playerXP]);



  const handleLogout = () => {
    disconnect();
    setIsExpanded(false);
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

  const handleSendSol = () => {
    setShowSendModal(true);
  };

  const handleSendTransaction = async () => {
    if (!sendAmount || !sendAddress || parseFloat(sendAmount) <= 0 || parseFloat(sendAmount) > solBalance) {
      return;
    }

    setIsSending(true);
    
    try {
      // Simulate transaction delay
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Fetch updated real balance from devnet
      const updatedBalance = await fetchSolBalance(address);
      setSolBalance(updatedBalance);
      localStorage.setItem(`greenwhistle_sol_balance_${address}`, updatedBalance.toString());
      
      // Close modal and reset form
      setShowSendModal(false);
      setSendAmount("");
      setSendAddress("");
      setIsSending(false);
      
      // Show success message (you can implement a toast notification here)
      playConfirmationSound();
      alert(`Successfully sent ${sendAmount} SOL to ${sendAddress}`);
    } catch (error) {
      setIsSending(false);
      alert("Transaction failed. Please try again.");
    }
  };

  // Function to refresh SOL balance
  const refreshSolBalance = async () => {
    if (address) {
      setIsLoadingBalance(true);
      try {
        const updatedBalance = await fetchSolBalance(address);
        setSolBalance(updatedBalance);
        localStorage.setItem(`greenwhistle_sol_balance_${address}`, updatedBalance.toString());
      } catch (error) {
        console.error("Error refreshing balance:", error);
      } finally {
        setIsLoadingBalance(false);
      }
    }
  };

  const handleCloseSendModal = () => {
    setShowSendModal(false);
    setSendAmount("");
    setSendAddress("");
    setIsSending(false);
  };

  const handleReceiveSol = () => {
    setShowReceiveModal(true);
  };

  const handleCloseReceiveModal = () => {
    setShowReceiveModal(false);
    setReceiveAddressCopied(false);
  };

  const copyReceiveAddressToClipboard = async () => {
    if (address) {
      try {
        await navigator.clipboard.writeText(address);
        setReceiveAddressCopied(true);
        setTimeout(() => setReceiveAddressCopied(false), 2000);
      } catch (err) {
        const textArea = document.createElement("textarea");
        textArea.value = address;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
        setReceiveAddressCopied(true);
        setTimeout(() => setReceiveAddressCopied(false), 2000);
      }
    }
  };

  const handleStaking = () => {
    setShowStakingModal(true);
  };

  const handleStakeItem = async (itemId: number) => {
    const itemToStake = earnedItems.find(item => item.id === itemId);
    if (!itemToStake) return;

    try {
      const success = await stakeItem(
        itemToStake.originalItem.item_id,
        itemToStake.originalItem.slot_index,
        itemToStake.apy,
        itemToStake.rarity
      );

      if (success) {
        playConfirmationSound();
        alert(`Successfully staked ${itemToStake.name}!`);
      } else {
        alert("Staking failed. Please try again.");
      }
    } catch (error) {
      alert("Staking failed. Please try again.");
    }
  };

  const handleUnstakeItem = async (itemId: number) => {
    const itemToUnstake = stakedItems.find(item => item.id === itemId);
    if (!itemToUnstake) return;

    try {
      const success = await unstakeItem(
        itemToUnstake.item_id,
        itemToUnstake.slot_index
      );

      if (success) {
        playConfirmationSound();
        alert(`Successfully unstaked ${itemToUnstake.item_id}!`);
      } else {
        alert("Unstaking failed. Please try again.");
      }
    } catch (error) {
      alert("Unstaking failed. Please try again.");
    }
  };

  const closeStakingModal = () => {
    setShowStakingModal(false);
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



            {/* Medieval Torn Dark Background Container */}
            <div
              className="relative"
              style={{
                background: `
                  linear-gradient(135deg, #1a0f0f 0%, #2d1810 25%, #1a0f0f 50%, #2d1810 75%, #1a0f0f 100%),
                  repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(139, 69, 19, 0.1) 10px, rgba(139, 69, 19, 0.1) 20px)
                `,
                border: "2px solid #8B4513",
                borderRadius: "12px",
                padding: "8px",
                boxShadow: `
                  inset 0 2px 4px rgba(0, 0, 0, 0.6),
                  inset 0 -2px 4px rgba(139, 69, 19, 0.4),
                  0 4px 8px rgba(0, 0, 0, 0.8),
                  0 0 0 1px rgba(139, 69, 19, 0.3)
                `,
                position: "relative",
                overflow: "hidden",
              }}
            >
              {/* Torn Paper Effect Overlay */}
              <div
                style={{
                  position: "absolute",
                  top: "0",
                  left: "0",
                  right: "0",
                  bottom: "0",
                  background: `
                    radial-gradient(ellipse at 20% 20%, rgba(255, 255, 255, 0.05) 0%, transparent 50%),
                    radial-gradient(ellipse at 80% 80%, rgba(255, 255, 255, 0.03) 0%, transparent 50%),
                    linear-gradient(45deg, transparent 40%, rgba(139, 69, 19, 0.1) 40%, rgba(139, 69, 19, 0.1) 60%, transparent 60%)
                  `,
                  pointerEvents: "none",
                }}
              />

              {/* SOL Balance Display */}
              <div
                className="mb-2"
                style={{
                  background: "linear-gradient(135deg, #FF6B35 0%, #F7931E 25%, #FF6B35 50%, #F7931E 75%, #FF6B35 100%)",
                  border: "2px solid #E55A2B",
                  borderRadius: "8px",
                  padding: "6px",
                  boxShadow: `
                    inset 0 1px 2px rgba(229, 90, 43, 0.4),
                    inset 0 -1px 2px rgba(255, 107, 53, 0.4),
                    0 2px 4px rgba(0, 0, 0, 0.6)
                  `,
                }}
              >
                <div
                  className="text-xs font-bold text-center mb-1"
                  style={{
                    color: "#FFFFFF",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  SOL BALANCE
                </div>
                <div
                  className="text-sm font-bold text-center"
                  style={{
                    color: "#FFD700",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  {solBalance.toFixed(4)} SOL
                </div>
              </div>

              {/* $Green Token Earnings */}
              <div
                className="mb-2"
                style={{
                  background: "linear-gradient(135deg, #228B22 0%, #32CD32 25%, #228B22 50%, #32CD32 75%, #228B22 100%)",
                  border: "2px solid #006400",
                  borderRadius: "8px",
                  padding: "6px",
                  boxShadow: `
                    inset 0 1px 2px rgba(0, 100, 0, 0.4),
                    inset 0 -1px 2px rgba(34, 139, 34, 0.4),
                    0 2px 4px rgba(0, 0, 0, 0.6)
                  `,
                }}
              >
                <div
                  className="text-xs font-bold text-center mb-1"
                  style={{
                    color: "#FFFFFF",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  $GREEN EARNED
                </div>
                <div
                  className="text-sm font-bold text-center"
                  style={{
                    color: "#ADFF2F",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  {greenTokens.balance?.current_balance?.toFixed(2) || '0.00'}
                </div>
              </div>

              {/* NFT Staking Section */}
              <div
                                  onClick={() => {
                    playButtonSound();
                    handleStaking();
                  }}
                className="mb-2 cursor-pointer"
                style={{
                  background: "linear-gradient(135deg, #4B0082 0%, #8A2BE2 25%, #4B0082 50%, #8A2BE2 75%, #4B0082 100%)",
                  border: "2px solid #6A5ACD",
                  borderRadius: "8px",
                  padding: "6px",
                  boxShadow: `
                    inset 0 1px 2px rgba(75, 0, 130, 0.4),
                    inset 0 -1px 2px rgba(138, 43, 226, 0.4),
                    0 2px 4px rgba(0, 0, 0, 0.6)
                  `,
                  transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-1px)";
                  e.currentTarget.style.boxShadow = `
                    inset 0 1px 2px rgba(75, 0, 130, 0.4),
                    inset 0 -1px 2px rgba(138, 43, 226, 0.4),
                    0 4px 8px rgba(0, 0, 0, 0.8)
                  `;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = `
                    inset 0 1px 2px rgba(75, 0, 130, 0.4),
                    inset 0 -1px 2px rgba(138, 43, 226, 0.4),
                    0 2px 4px rgba(0, 0, 0, 0.6)
                  `;
                }}
              >
                <div
                  className="text-xs font-bold text-center mb-1"
                  style={{
                    color: "#FFFFFF",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  NFT STAKING
                </div>
                <div
                  className="text-center text-xs"
                  style={{
                    color: "#DDA0DD",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  {stakedItems.length} NFTs Staked
                </div>
                <div
                  className="text-center text-xs"
                  style={{
                    color: "#E6E6FA",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  +{stakedItems.length > 0 ? (stakedItems.reduce((total, item) => total + item.apy_rate, 0) / stakedItems.length).toFixed(1) : '0.0'}% APY
                </div>
              </div>

              {/* Referral Bonus Section */}
              <div
                className="mb-2"
                style={{
                  background: "linear-gradient(135deg, #B8860B 0%, #FFD700 25%, #B8860B 50%, #FFD700 75%, #B8860B 100%)",
                  border: "2px solid #DAA520",
                  borderRadius: "8px",
                  padding: "6px",
                  boxShadow: `
                    inset 0 1px 2px rgba(184, 134, 11, 0.4),
                    inset 0 -1px 2px rgba(255, 215, 0, 0.4),
                    0 2px 4px rgba(0, 0, 0, 0.6)
                  `,
                }}
              >
                <div
                  className="text-xs font-bold text-center mb-1"
                  style={{
                    color: "#8B4513",
                    textShadow: "1px 1px 2px rgba(255, 255, 255, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  REFERRAL BONUS
                </div>
                <div
                  className="text-center text-xs"
                  style={{
                    color: "#FFFFFF",
                    textShadow: "1px 1px 2px rgba(139, 69, 19, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  {(Math.random() * 50 + 25).toFixed(0)} $GREEN
                </div>
                <div
                  className="text-center text-xs"
                  style={{
                    color: "#F5DEB3",
                    textShadow: "1px 1px 2px rgba(139, 69, 19, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  {Math.floor(Math.random() * 10) + 1} Referrals
                </div>
              </div>

              {/* Referral Link Section */}
              <div
                className="mb-2"
                style={{
                  background: "linear-gradient(135deg, #2F4F4F 0%, #556B6B 25%, #2F4F4F 50%, #556B6B 75%, #2F4F4F 100%)",
                  border: "2px solid #708090",
                  borderRadius: "8px",
                  padding: "6px",
                  boxShadow: `
                    inset 0 1px 2px rgba(47, 79, 79, 0.4),
                    inset 0 -1px 2px rgba(85, 107, 107, 0.4),
                    0 2px 4px rgba(0, 0, 0, 0.6)
                  `,
                }}
              >
                <div
                  className="text-xs font-bold text-center mb-1"
                  style={{
                    color: "#FFFFFF",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  REFERRAL LINK
                </div>
                <div
                  className="text-xs text-center break-all mb-1"
                  style={{
                    color: "#E0E0E0",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "monospace",
                    background: "rgba(0, 0, 0, 0.3)",
                    padding: "2px",
                    borderRadius: "3px",
                    border: "1px solid #708090",
                  }}
                >
                  greendale.com/ref/{address?.slice(0, 8)}
                </div>
                <button
                  onClick={copyToClipboard}
                  className={`w-full py-1 text-xs font-bold text-white ${addressCopied ? "opacity-75" : ""}`}
                  style={{
                    background: "linear-gradient(135deg, #4682B4 0%, #5F9EA0 50%, #4682B4 100%)",
                    border: "1px solid #4682B4",
                    borderRadius: "4px",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    boxShadow: `
                      0 1px 2px rgba(0, 0, 0, 0.4),
                      inset 0 1px 0 rgba(255, 255, 255, 0.2)
                    `,
                    fontFamily: "Arial, sans-serif",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #5F9EA0 0%, #4682B4 50%, #5F9EA0 100%)";
                    e.currentTarget.style.transform = "translateY(-1px)";
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #4682B4 0%, #5F9EA0 50%, #4682B4 100%)";
                    e.currentTarget.style.transform = "translateY(0)";
                  }}
                >
                  {addressCopied ? "COPIED!" : "COPY LINK"}
                </button>
              </div>

              {/* Send/Receive SOL Section */}
              <div className="grid grid-cols-2 gap-2 mb-2">
                <button
                  onClick={() => {
                    playButtonSound();
                    handleSendSol();
                  }}
                  className="py-1 text-xs font-bold text-white"
                  style={{
                    background: "linear-gradient(135deg, #228B22 0%, #32CD32 50%, #228B22 100%)",
                    border: "2px solid #006400",
                    borderRadius: "6px",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    boxShadow: `
                      0 2px 4px rgba(0, 0, 0, 0.6),
                      inset 0 1px 0 rgba(255, 255, 255, 0.2),
                      inset 0 -1px 0 rgba(0, 100, 0, 0.4)
                    `,
                    fontFamily: "Arial, sans-serif",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #32CD32 0%, #228B22 50%, #32CD32 100%)";
                    e.currentTarget.style.transform = "translateY(-1px)";
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #228B22 0%, #32CD32 50%, #228B22 100%)";
                    e.currentTarget.style.transform = "translateY(0)";
                  }}
                >
                  SEND SOL
                </button>
                <button
                  onClick={() => {
                    playButtonSound();
                    handleReceiveSol();
                  }}
                  className="py-1 text-xs font-bold text-white"
                  style={{
                    background: "linear-gradient(135deg, #8B4513 0%, #D2691E 50%, #8B4513 100%)",
                    border: "2px solid #A0522D",
                    borderRadius: "6px",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    boxShadow: `
                      0 2px 4px rgba(0, 0, 0, 0.6),
                      inset 0 1px 0 rgba(255, 255, 255, 0.2),
                      inset 0 -1px 0 rgba(139, 69, 19, 0.4)
                    `,
                    fontFamily: "Arial, sans-serif",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #D2691E 0%, #8B4513 50%, #D2691E 100%)";
                    e.currentTarget.style.transform = "translateY(-1px)";
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #8B4513 0%, #D2691E 50%, #8B4513 100%)";
                    e.currentTarget.style.transform = "translateY(0)";
                  }}
                >
                  RECEIVE SOL
                </button>
              </div>

              {/* Wallet Address Display */}
              <div
                className="mb-2"
                style={{
                  background: "linear-gradient(135deg, #2F4F4F 0%, #556B6B 25%, #2F4F4F 50%, #556B6B 75%, #2F4F4F 100%)",
                  border: "2px solid #708090",
                  borderRadius: "8px",
                  padding: "6px",
                  boxShadow: `
                    inset 0 1px 2px rgba(47, 79, 79, 0.4),
                    inset 0 -1px 2px rgba(85, 107, 107, 0.4),
                    0 2px 4px rgba(0, 0, 0, 0.6)
                  `,
                }}
              >
                <div
                  className="text-xs text-center mb-1 font-bold"
                  style={{
                    color: "#FFFFFF",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  WALLET ADDRESS
                </div>
                <div
                  className="text-xs text-center break-all"
                  style={{
                    color: "#E0E0E0",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "monospace",
                    background: "rgba(0, 0, 0, 0.3)",
                    padding: "2px",
                    borderRadius: "3px",
                    border: "1px solid #708090",
                  }}
                >
                  {address?.slice(0, 12)}...{address?.slice(-4)}
                </div>
              </div>

              {/* Disconnect Button */}
              <button
                onClick={handleLogout}
                className="w-full py-1 text-xs font-bold text-white"
                style={{
                  background: "linear-gradient(135deg, #8B0000 0%, #DC143C 50%, #8B0000 100%)",
                  border: "2px solid #B22222",
                  borderRadius: "6px",
                  textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                  boxShadow: `
                    0 2px 4px rgba(0, 0, 0, 0.6),
                    inset 0 1px 0 rgba(255, 255, 255, 0.2),
                    inset 0 -1px 0 rgba(139, 0, 0, 0.4)
                  `,
                  fontFamily: "Arial, sans-serif",
                  transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.background = "linear-gradient(135deg, #DC143C 0%, #8B0000 50%, #DC143C 100%)";
                  e.currentTarget.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = "linear-gradient(135deg, #8B0000 0%, #DC143C 50%, #8B0000 100%)";
                  e.currentTarget.style.transform = "translateY(0)";
                }}
              >
                DISCONNECT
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

        {/* Send SOL Modal */}
        {showSendModal && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.8)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
            }}
          >
            <div
              style={{
                background: `
                  linear-gradient(135deg, #1a0f0f 0%, #2d1810 25%, #1a0f0f 50%, #2d1810 75%, #1a0f0f 100%),
                  repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(139, 69, 19, 0.1) 10px, rgba(139, 69, 19, 0.1) 20px)
                `,
                border: "3px solid #8B4513",
                borderRadius: "16px",
                padding: "20px",
                maxWidth: "400px",
                width: "90%",
                boxShadow: `
                  inset 0 4px 8px rgba(0, 0, 0, 0.6),
                  inset 0 -4px 8px rgba(139, 69, 19, 0.4),
                  0 8px 16px rgba(0, 0, 0, 0.8),
                  0 0 0 1px rgba(139, 69, 19, 0.3)
                `,
                position: "relative",
              }}
            >
              {/* Modal Header */}
              <div
                style={{
                  textAlign: "center",
                  marginBottom: "20px",
                }}
              >
                <h3
                  style={{
                    color: "#FFD700",
                    fontSize: "18px",
                    fontWeight: "bold",
                    textShadow: "2px 2px 4px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                    margin: 0,
                  }}
                >
                  SEND SOL
                </h3>
                <div
                  style={{
                    color: "#E0E0E0",
                    fontSize: "14px",
                    marginTop: "8px",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  Available: {solBalance.toFixed(4)} SOL
                </div>
              </div>

              {/* Recipient Address Input */}
              <div style={{ marginBottom: "16px" }}>
                <label
                  style={{
                    display: "block",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    fontWeight: "bold",
                    marginBottom: "6px",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  RECIPIENT ADDRESS
                </label>
                <input
                  type="text"
                  value={sendAddress}
                  onChange={(e) => setSendAddress(e.target.value)}
                  placeholder="Enter Solana address..."
                  style={{
                    width: "100%",
                    padding: "8px",
                    background: "rgba(0, 0, 0, 0.6)",
                    border: "2px solid #708090",
                    borderRadius: "6px",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    fontFamily: "monospace",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Amount Input */}
              <div style={{ marginBottom: "20px" }}>
                <label
                  style={{
                    display: "block",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    fontWeight: "bold",
                    marginBottom: "6px",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  AMOUNT (SOL)
                </label>
                <input
                  type="number"
                  value={sendAmount}
                  onChange={(e) => setSendAmount(e.target.value)}
                  placeholder="0.0"
                  min="0"
                  max={solBalance}
                  step="0.0001"
                  style={{
                    width: "100%",
                    padding: "8px",
                    background: "rgba(0, 0, 0, 0.6)",
                    border: "2px solid #708090",
                    borderRadius: "6px",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    fontFamily: "monospace",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Action Buttons */}
              <div style={{ display: "flex", gap: "12px" }}>
                <button
                  onClick={handleCloseSendModal}
                  style={{
                    flex: 1,
                    padding: "10px",
                    background: "linear-gradient(135deg, #6B7280 0%, #9CA3AF 50%, #6B7280 100%)",
                    border: "2px solid #4B5563",
                    borderRadius: "8px",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    fontWeight: "bold",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                    cursor: "pointer",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #9CA3AF 0%, #6B7280 50%, #9CA3AF 100%)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #6B7280 0%, #9CA3AF 50%, #6B7280 100%)";
                  }}
                >
                  CANCEL
                </button>
                <button
                  onClick={() => {
                    playButtonSound();
                    handleSendTransaction();
                  }}
                  disabled={isSending || !sendAmount || !sendAddress || parseFloat(sendAmount) <= 0 || parseFloat(sendAmount) > solBalance}
                  style={{
                    flex: 1,
                    padding: "10px",
                    background: isSending || !sendAmount || !sendAddress || parseFloat(sendAmount) <= 0 || parseFloat(sendAmount) > solBalance
                      ? "linear-gradient(135deg, #4B5563 0%, #6B7280 50%, #4B5563 100%)"
                      : "linear-gradient(135deg, #228B22 0%, #32CD32 50%, #228B22 100%)",
                    border: "2px solid",
                    borderColor: isSending || !sendAmount || !sendAddress || parseFloat(sendAmount) <= 0 || parseFloat(sendAmount) > solBalance
                      ? "#6B7280"
                      : "#006400",
                    borderRadius: "8px",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    fontWeight: "bold",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                    cursor: isSending || !sendAmount || !sendAddress || parseFloat(sendAmount) <= 0 || parseFloat(sendAmount) > solBalance ? "not-allowed" : "pointer",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                    opacity: isSending || !sendAmount || !sendAddress || parseFloat(sendAmount) <= 0 || parseFloat(sendAmount) > solBalance ? 0.6 : 1,
                  }}
                  onMouseEnter={(e) => {
                    if (!isSending && sendAmount && sendAddress && parseFloat(sendAmount) > 0 && parseFloat(sendAmount) <= solBalance) {
                      e.currentTarget.style.background = "linear-gradient(135deg, #32CD32 0%, #228B22 50%, #32CD32 100%)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isSending && sendAmount && sendAddress && parseFloat(sendAmount) > 0 && parseFloat(sendAmount) <= solBalance) {
                      e.currentTarget.style.background = "linear-gradient(135deg, #228B22 0%, #32CD32 50%, #228B22 100%)";
                    }
                  }}
                >
                  {isSending ? "SENDING..." : "SEND"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Receive SOL Modal */}
        {showReceiveModal && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.8)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
            }}
          >
            <div
              style={{
                background: `
                  linear-gradient(135deg, #1a0f0f 0%, #2d1810 25%, #1a0f0f 50%, #2d1810 75%, #1a0f0f 100%),
                  repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(139, 69, 19, 0.1) 10px, rgba(139, 69, 19, 0.1) 20px)
                `,
                border: "3px solid #8B4513",
                borderRadius: "16px",
                padding: "20px",
                maxWidth: "400px",
                width: "90%",
                boxShadow: `
                  inset 0 4px 8px rgba(0, 0, 0, 0.6),
                  inset 0 -4px 8px rgba(139, 69, 19, 0.4),
                  0 8px 16px rgba(0, 0, 0, 0.8),
                  0 0 0 1px rgba(139, 69, 19, 0.3)
                `,
                position: "relative",
              }}
            >
              {/* Modal Header */}
              <div
                style={{
                  textAlign: "center",
                  marginBottom: "20px",
                }}
              >
                <h3
                  style={{
                    color: "#FFD700",
                    fontSize: "18px",
                    fontWeight: "bold",
                    textShadow: "2px 2px 4px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                    margin: 0,
                  }}
                >
                  RECEIVE SOL
                </h3>
                <div
                  style={{
                    color: "#E0E0E0",
                    fontSize: "14px",
                    marginTop: "8px",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  Share this address to receive SOL
                </div>
              </div>

              {/* Wallet Address Display */}
              <div style={{ marginBottom: "20px" }}>
                <label
                  style={{
                    display: "block",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    fontWeight: "bold",
                    marginBottom: "8px",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  YOUR WALLET ADDRESS
                </label>
                <div
                  style={{
                    background: "rgba(0, 0, 0, 0.6)",
                    border: "2px solid #708090",
                    borderRadius: "8px",
                    padding: "12px",
                    color: "#E0E0E0",
                    fontSize: "12px",
                    fontFamily: "monospace",
                    wordBreak: "break-all",
                    textAlign: "center",
                    minHeight: "60px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                  }}
                >
                  {address}
                </div>
              </div>



              {/* Action Buttons */}
              <div style={{ display: "flex", gap: "12px" }}>
                <button
                  onClick={handleCloseReceiveModal}
                  style={{
                    flex: 1,
                    padding: "10px",
                    background: "linear-gradient(135deg, #6B7280 0%, #9CA3AF 50%, #6B7280 100%)",
                    border: "2px solid #4B5563",
                    borderRadius: "8px",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    fontWeight: "bold",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                    cursor: "pointer",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #9CA3AF 0%, #6B7280 50%, #9CA3AF 100%)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #6B7280 0%, #9CA3AF 50%, #6B7280 100%)";
                  }}
                >
                  CLOSE
                </button>
                <button
                  onClick={copyReceiveAddressToClipboard}
                  style={{
                    flex: 1,
                    padding: "10px",
                    background: "linear-gradient(135deg, #8B4513 0%, #D2691E 50%, #8B4513 100%)",
                    border: "2px solid #A0522D",
                    borderRadius: "8px",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    fontWeight: "bold",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                    cursor: "pointer",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #D2691E 0%, #8B4513 50%, #D2691E 100%)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #8B4513 0%, #D2691E 50%, #8B4513 100%)";
                  }}
                >
                  {receiveAddressCopied ? "COPIED!" : "COPY ADDRESS"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* NFT Staking Modal */}
        {showStakingModal && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.8)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
            }}
          >
            <div
              style={{
                background: `
                  linear-gradient(135deg, #1a0f0f 0%, #2d1810 25%, #1a0f0f 50%, #2d1810 75%, #1a0f0f 100%),
                  repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(139, 69, 19, 0.1) 10px, rgba(139, 69, 19, 0.1) 20px)
                `,
                border: "3px solid #8B4513",
                borderRadius: "16px",
                padding: "20px",
                maxWidth: "600px",
                width: "90%",
                maxHeight: "80vh",
                overflowY: "auto",
                boxShadow: `
                  inset 0 4px 8px rgba(0, 0, 0, 0.6),
                  inset 0 -4px 8px rgba(139, 69, 19, 0.4),
                  0 8px 16px rgba(0, 0, 0, 0.8),
                  0 0 0 1px rgba(139, 69, 19, 0.3)
                `,
                position: "relative",
              }}
            >
              {/* Modal Header */}
              <div
                style={{
                  textAlign: "center",
                  marginBottom: "20px",
                }}
              >
                <h3
                  style={{
                    color: "#8A2BE2",
                    fontSize: "20px",
                    fontWeight: "bold",
                    textShadow: "2px 2px 4px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                    margin: 0,
                  }}
                >
                  NFT STAKING
                </h3>
                <div
                  style={{
                    color: "#E0E0E0",
                    fontSize: "14px",
                    marginTop: "8px",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  Stake your earned items to earn rewards
                </div>
              </div>

              {/* Staked Items Section */}
              {stakedItems.length > 0 && (
                <div style={{ marginBottom: "20px" }}>
                  <h4
                    style={{
                      color: "#32CD32",
                      fontSize: "16px",
                      fontWeight: "bold",
                      marginBottom: "12px",
                      textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                      fontFamily: "Arial, sans-serif",
                    }}
                  >
                    STAKED ITEMS ({stakedItems.length})
                  </h4>
                  <div style={{ display: "grid", gap: "8px" }}>
                    {stakedItems.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          background: "linear-gradient(135deg, #228B22 0%, #32CD32 25%, #228B22 50%, #32CD32 75%, #228B22 100%)",
                          border: "2px solid #006400",
                          borderRadius: "8px",
                          padding: "12px",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <div>
                          <div
                            style={{
                              color: "#FFFFFF",
                              fontSize: "14px",
                              fontWeight: "bold",
                              fontFamily: "Arial, sans-serif",
                            }}
                          >
                            {item.item_id.charAt(0).toUpperCase() + item.item_id.slice(1).replace(/_/g, ' ')}
                          </div>
                          <div
                            style={{
                              color: "#ADFF2F",
                              fontSize: "12px",
                              fontFamily: "Arial, sans-serif",
                            }}
                          >
                            {item.rarity} • +{item.apy_rate}% APY
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            playButtonSound();
                            handleUnstakeItem(item.id);
                          }}
                          disabled={isStaking}
                          style={{
                            background: "linear-gradient(135deg, #DC143C 0%, #FF4500 50%, #DC143C 100%)",
                            border: "2px solid #8B0000",
                            borderRadius: "6px",
                            padding: "6px 12px",
                            color: "#FFFFFF",
                            fontSize: "12px",
                            fontWeight: "bold",
                            fontFamily: "Arial, sans-serif",
                            cursor: isStaking ? "not-allowed" : "pointer",
                            opacity: isStaking ? 0.6 : 1,
                          }}
                        >
                          {isStaking ? "UNSTAKING..." : "UNSTAKE"}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Available Items Section */}
              <div style={{ marginBottom: "20px" }}>
                <h4
                  style={{
                    color: "#FFD700",
                    fontSize: "16px",
                    fontWeight: "bold",
                    marginBottom: "12px",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                  }}
                >
                  AVAILABLE ITEMS ({earnedItems.filter(item => !item.staked).length})
                </h4>
                {inventoryLoading ? (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "20px",
                      color: "#E0E0E0",
                      fontSize: "14px",
                      fontFamily: "Arial, sans-serif",
                    }}
                  >
                    Loading inventory...
                  </div>
                ) : earnedItems.filter(item => !item.staked).length === 0 ? (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "20px",
                      color: "#E0E0E0",
                      fontSize: "14px",
                      fontFamily: "Arial, sans-serif",
                    }}
                  >
                    No items available for staking. Earn items in the game first!
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: "8px" }}>
                    {earnedItems.filter(item => !item.staked).map((item) => (
                      <div
                        key={item.id}
                        style={{
                          background: "linear-gradient(135deg, #4B0082 0%, #8A2BE2 25%, #4B0082 50%, #8A2BE2 75%, #4B0082 100%)",
                          border: "2px solid #6A5ACD",
                          borderRadius: "8px",
                          padding: "12px",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <div>
                          <div
                            style={{
                              color: "#FFFFFF",
                              fontSize: "14px",
                              fontWeight: "bold",
                              fontFamily: "Arial, sans-serif",
                            }}
                          >
                            {item.name}
                          </div>
                          <div
                            style={{
                              color: "#DDA0DD",
                              fontSize: "12px",
                              fontFamily: "Arial, sans-serif",
                            }}
                          >
                            {item.rarity} • +{item.apy}% APY
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            playButtonSound();
                            handleStakeItem(item.id);
                          }}
                          disabled={isStaking}
                          style={{
                            background: "linear-gradient(135deg, #228B22 0%, #32CD32 50%, #228B22 100%)",
                            border: "2px solid #006400",
                            borderRadius: "6px",
                            padding: "6px 12px",
                            color: "#FFFFFF",
                            fontSize: "12px",
                            fontWeight: "bold",
                            fontFamily: "Arial, sans-serif",
                            cursor: isStaking ? "not-allowed" : "pointer",
                            opacity: isStaking ? 0.6 : 1,
                          }}
                        >
                          {isStaking ? "STAKING..." : "STAKE"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Close Button */}
              <div style={{ textAlign: "center" }}>
                <button
                  onClick={() => {
                    playCloseSound();
                    closeStakingModal();
                  }}
                  style={{
                    padding: "10px 20px",
                    background: "linear-gradient(135deg, #6B7280 0%, #9CA3AF 50%, #6B7280 100%)",
                    border: "2px solid #4B5563",
                    borderRadius: "8px",
                    color: "#FFFFFF",
                    fontSize: "14px",
                    fontWeight: "bold",
                    textShadow: "1px 1px 2px rgba(0, 0, 0, 0.8)",
                    fontFamily: "Arial, sans-serif",
                    cursor: "pointer",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #9CA3AF 0%, #6B7280 50%, #9CA3AF 100%)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "linear-gradient(135deg, #6B7280 0%, #9CA3AF 50%, #6B7280 100%)";
                  }}
                >
                  CLOSE
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

// Player Experience Bar Component - Enhanced with Database XP System
const PlayerBars = () => {
  const { publicKey } = useWallet();
  const address = publicKey?.toString();
  const [experience, setExperience] = useState(0);
  const [maxExperience] = useState(1000);
  const [level, setLevel] = useState(1);
  const [showLevelUpNotification, setShowLevelUpNotification] = useState(false);
  const [levelUpData, setLevelUpData] = useState<{ level: number; rewards: any } | null>(null);

  // Load player stats from localStorage on mount (fallback)
  useEffect(() => {
    if (address) {
      const savedExp = localStorage.getItem(`greenwhistle_player_exp_${address}`);
      const savedLevel = localStorage.getItem(`greenwhistle_player_level_${address}`);

      if (savedExp) setExperience(parseInt(savedExp, 10));
      if (savedLevel) setLevel(parseInt(savedLevel, 10));
    }
  }, [address]);

  // Listen for XP gained events (both old and new format)
  useEffect(() => {
    const handleXPGained = (event: any) => {
      // Handle new format from database XP system
      if (event.newTotalXP !== undefined) {
        setExperience(event.newTotalXP);
        setLevel(event.newLevel);
      }
      // Handle old format for backwards compatibility
      else if (event.newTotalXP !== undefined) {
        setExperience(event.newTotalXP);
        setLevel(event.newLevel);
      }
    };

    const handleLevelUp = (event: any) => {
      // Show level up notification
      setLevelUpData({
        level: event.newLevel,
        rewards: event.rewards || {}
      });
      setShowLevelUpNotification(true);
    };

    // Listen for XP gained events from the game
    if (typeof window !== 'undefined' && (window as any).EventBus) {
      (window as any).EventBus.on('xp-gained', handleXPGained);
      (window as any).EventBus.on('level-up', handleLevelUp);
    }

    return () => {
      if (typeof window !== 'undefined' && (window as any).EventBus) {
        (window as any).EventBus.off('xp-gained', handleXPGained);
        (window as any).EventBus.off('level-up', handleLevelUp);
      }
    };
  }, []);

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
    <>
      {/* Enhanced XP Bar Component */}
      <XPBar 
        walletAddress={address}
        position="top-left"
        compact={false}
        showNumbers={true}
        showTitle={true}
        animated={true}
      />

      {/* Level Up Notification */}
      {showLevelUpNotification && levelUpData && (
        <LevelUpNotification
          level={levelUpData.level}
          rewards={levelUpData.rewards}
          isVisible={showLevelUpNotification}
          onClose={() => {
            setShowLevelUpNotification(false);
            setLevelUpData(null);
          }}
          duration={5000}
        />
      )}
    </>
  );
};

function App() {
  // References to the PhaserGame component (game and scene are exposed)
  const phaserRef = useRef<IRefPhaserGame | null>(null);

  // Wallet hooks - Solana wallet
  const { publicKey, connecting, disconnecting } = useWallet();
  const { setVisible } = useWalletModal();
  const address = publicKey?.toString();
  const isReconnecting = connecting || disconnecting;

  // Game state for chat integration
  const [playerPosition, setPlayerPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [currentRegion, setCurrentRegion] = useState<string>("");
  const [playerName, setPlayerName] = useState<string>("");

  // Track when HUD is active (actual gameplay)
  const [isHudActive, setIsHudActive] = useState(false);

  // Daily login and Green tokens hooks
  const dailyLogin = useDailyLogin(address || null);
  const greenTokens = useGreenTokens(address || null);
  const rewardManager = useRewardManager(address || null);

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
      // Don't show wallet connection UI on mobile/tablet devices
      if (isMobileOrTablet()) {

        return;
      }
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

  // Listen for game events to award rewards automatically
  useEffect(() => {
    if (!address) return;

    const handleItemPickup = async (data: { items: any[]; position: { x: number; y: number } }) => {
      // Award reward for each item picked up
      for (const item of data.items) {
        if (item && item.id) {
          await rewardManager.awardPickupReward(
            item.id,
            data.position.x,
            data.position.y
          );
        }
      }
    };

    const handleCropPlanted = async (data: { position: { x: number; y: number }; crop: any }) => {
      if (data.crop && data.crop.cropId) {
        await rewardManager.awardPlantReward(
          data.crop.cropId,
          data.position.x,
          data.position.y
        );
      }
    };

    const handleItemCrafted = async (data: { result: any; recipe: any }) => {
      if (data.result && data.result.id) {
        await rewardManager.awardCraftingReward(data.result.id);
      }
    };

    const handleCropHarvested = async (data: { position: { x: number; y: number }; cropId: string }) => {
      await rewardManager.awardHarvestReward(
        data.cropId,
        data.position.x,
        data.position.y
      );
    };

    const handleItemHarvested = async (data: { item: any }) => {
      if (data.item && data.item.id) {
        await rewardManager.awardHarvestReward(data.item.id);
      }
    };

    // Register event listeners
    EventBus.on("item-picked-up", handleItemPickup);
    EventBus.on("crop-planted", handleCropPlanted);
    EventBus.on("craft-item", handleItemCrafted);
    EventBus.on("crop-harvested", handleCropHarvested);
    EventBus.on("item-harvested", handleItemHarvested);

    return () => {
      EventBus.off("item-picked-up", handleItemPickup);
      EventBus.off("crop-planted", handleCropPlanted);
      EventBus.off("craft-item", handleItemCrafted);
      EventBus.off("crop-harvested", handleCropHarvested);
      EventBus.off("item-harvested", handleItemHarvested);
    };
  }, [address, rewardManager]);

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

          const { createClient } = require("@supabase/supabase-js");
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
          const { fastInventoryStore } = require("~~/hooks/useFastInventory");
          fastInventoryStore.getState().clearCache();

          // Disable inventory sync service
          const { InventorySyncService } = require("~~/lib/inventory-sync-service");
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
                {/* Player Experience Bar */}
                {address && <PlayerBars />}

                {/* Game Chat Component - Only when wallet connected */}
                {address && (
                  <GameChat playerPosition={playerPosition} currentRegion={currentRegion} playerName={playerName} />
                )}

                {/* Game Wallet or Wallet Connect */}
                {address ? (
                  <GameWallet />
                ) : (
                  <WalletConnectProfile />
                )}

                {/* Daily Login Notification */}
                <DailyLoginNotification walletAddress={address || null} />

                {/* Instant Reward Notifications */}
                <InstantRewardNotification 
                  rewards={rewardManager.notifications} 
                  onRewardDismiss={rewardManager.dismissNotification}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export default App;
