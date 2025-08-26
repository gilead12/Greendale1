import React from "react";
import { useAccount, useSwitchChain } from "wagmi";
import { ArrowsRightLeftIcon } from "@heroicons/react/24/solid";
import { useNetworkColor } from "~~/hooks/scaffold-eth";
import { getTargetNetworks } from "~~/utils/scaffold-eth";

const allowedNetworks = getTargetNetworks();

type NetworkSelectorProps = {
  className?: string;
  showCurrentNetwork?: boolean;
};

export const NetworkSelector = ({ className = "", showCurrentNetwork = true }: NetworkSelectorProps) => {
  const { switchChain } = useSwitchChain();
  const { chain } = useAccount();
  const currentNetworkColor = useNetworkColor();

  const handleNetworkSwitch = (chainId: number) => {
    switchChain?.({ chainId });
  };

  const getNetworkDisplayName = (networkName: string) => {
    switch (networkName) {
      case "Arbitrum Sepolia":
        return "Arbitrum";
      case "ApeChain Curtis":
        return "ApeChain";
      default:
        return networkName;
    }
  };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {/* Current Network Display */}
      {showCurrentNetwork && chain && (
        <div className="flex items-center gap-2 px-3 py-2 bg-base-200 rounded-lg">
          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: currentNetworkColor }} />
          <span className="text-sm font-medium">{getNetworkDisplayName(chain.name)}</span>
        </div>
      )}

      {/* Network Switch Buttons */}
      <div className="flex gap-1">
        {allowedNetworks
          .filter(network => network.id !== chain?.id)
          .map(network => (
            <button
              key={network.id}
              onClick={() => handleNetworkSwitch(network.id)}
              className="btn btn-sm btn-outline gap-2 hover:btn-primary"
              title={`Switch to ${network.name}`}
            >
              <ArrowsRightLeftIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Switch to {getNetworkDisplayName(network.name)}</span>
              <span className="sm:hidden">{getNetworkDisplayName(network.name)}</span>
            </button>
          ))}
      </div>
    </div>
  );
};
