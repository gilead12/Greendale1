"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";

interface WalletOption {
  name: string;
  icon: string;
  adapter: string;
  installed?: boolean;
  installUrl?: string;
}

const WALLET_OPTIONS: WalletOption[] = [
  {
    name: "Phantom",
    icon: "👻",
    adapter: "Phantom",
    installUrl: "https://phantom.app/",
  },
  {
    name: "Solflare",
    icon: "🔥",
    adapter: "Solflare",
    installUrl: "https://solflare.com/",
  },
  {
    name: "Torus",
    icon: "🌐",
    adapter: "Torus",
    installUrl: "https://tor.us/",
  },
  {
    name: "Ledger",
    icon: "🔒",
    adapter: "Ledger",
    installUrl: "https://www.ledger.com/",
  },
  {
    name: "Coinbase",
    icon: "🔵",
    adapter: "Coinbase Wallet",
    installUrl: "https://www.coinbase.com/wallet",
  },
  {
    name: "Trust Wallet",
    icon: "🛡️",
    adapter: "Trust Wallet",
    installUrl: "https://trustwallet.com/",
  },
  {
    name: "Coin98",
    icon: "💰",
    adapter: "Coin98",
    installUrl: "https://coin98.com/wallet",
  },
];

export const SolanaWalletMultiButton = () => {
  const { wallet, disconnect, connected, publicKey } = useWallet();
  const { setVisible } = useWalletModal();

  const handleDisconnect = async () => {
    await disconnect();
  };

  if (connected && wallet) {
    return (
      <div className="relative">
        <button
          onClick={handleDisconnect}
          className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors duration-200 border-2 border-green-500 shadow-lg"
        >
          <div className="w-4 h-4 bg-green-400 rounded-full"></div>
          <span className="font-semibold">
            {publicKey?.toString().slice(0, 4)}...{publicKey?.toString().slice(-4)}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        onClick={() => setVisible(true)}
        className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors duration-200 font-semibold border-2 border-blue-500 shadow-lg"
      >
        <span>Connect Wallet</span>
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7 7" />
        </svg>
      </button>
    </div>
  );
};
