"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";

interface NegotiationOffer {
  id: string;
  listingId: number;
  buyerAddress: string;
  sellerAddress: string;
  originalPrice: string;
  offeredPrice: string;
  message?: string;
  status: "pending" | "accepted" | "rejected" | "countered";
  createdAt: number;
  expiresAt: number;
}

interface PriceNegotiationProps {
  listingId: number;
  sellerAddress: string;
  currentPrice: string;
  itemName: string;
  onNegotiationSuccess?: () => void;
  onClose: () => void;
}

export default function PriceNegotiation({
  listingId,
  sellerAddress,
  currentPrice,
  itemName,
  onNegotiationSuccess,
  onClose,
}: PriceNegotiationProps) {
  const { address } = useAccount();
  const [offeredPrice, setOfferedPrice] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [existingOffers, setExistingOffers] = useState<NegotiationOffer[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    loadNegotiationHistory();
  }, [address, listingId]);

  const loadNegotiationHistory = () => {
    if (!address) return;

    try {
      const negotiationsKey = `negotiations_${address}`;
      const existingData = localStorage.getItem(negotiationsKey);
      const allNegotiations = existingData ? JSON.parse(existingData) : [];

      // Filter negotiations for this listing
      const listingNegotiations = allNegotiations.filter(
        (n: NegotiationOffer) =>
          n.listingId === listingId && (n.buyerAddress === address || n.sellerAddress === address),
      );

      setExistingOffers(listingNegotiations);
    } catch (error) {
    }
  };

  const submitOffer = async () => {
    if (!address || !offeredPrice || isSubmitting) return;

    const offeredPriceNum = parseFloat(offeredPrice);
    const currentPriceNum = parseFloat(currentPrice);

    if (offeredPriceNum <= 0) {
      alert("Please enter a valid price");
      return;
    }

    if (offeredPriceNum >= currentPriceNum) {
      alert("Your offer should be lower than the current price for negotiation");
      return;
    }

    setIsSubmitting(true);

    try {
      const newOffer: NegotiationOffer = {
        id: `offer_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        listingId,
        buyerAddress: address,
        sellerAddress,
        originalPrice: currentPrice,
        offeredPrice,
        message,
        status: "pending",
        createdAt: Date.now(),
        expiresAt: Date.now() + 24 * 60 * 60 * 1000, // 24 hours
      };

      // Save to buyer's negotiations
      const buyerKey = `negotiations_${address}`;
      const buyerData = localStorage.getItem(buyerKey);
      const buyerNegotiations = buyerData ? JSON.parse(buyerData) : [];
      buyerNegotiations.push(newOffer);
      localStorage.setItem(buyerKey, JSON.stringify(buyerNegotiations));

      // Save to seller's negotiations
      const sellerKey = `negotiations_${sellerAddress}`;
      const sellerData = localStorage.getItem(sellerKey);
      const sellerNegotiations = sellerData ? JSON.parse(sellerData) : [];
      sellerNegotiations.push(newOffer);
      localStorage.setItem(sellerKey, JSON.stringify(sellerNegotiations));

      // Add to global notifications for seller
      const notificationsKey = `notifications_${sellerAddress}`;
      const notificationsData = localStorage.getItem(notificationsKey);
      const notifications = notificationsData ? JSON.parse(notificationsData) : [];
      notifications.push({
        id: `notif_${Date.now()}`,
        type: "negotiation_offer",
        title: "New Price Offer!",
        message: `Someone offered ${offeredPrice} ETH for your ${itemName} (originally ${currentPrice} ETH)`,
        createdAt: Date.now(),
        read: false,
        data: { offerId: newOffer.id, listingId },
      });
      localStorage.setItem(notificationsKey, JSON.stringify(notifications));

      setExistingOffers(prev => [...prev, newOffer]);
      setOfferedPrice("");
      setMessage("");

      alert("Your offer has been sent to the seller!");

      // Dispatch custom event to refresh notifications in other components
      window.dispatchEvent(
        new CustomEvent("negotiationSent", {
          detail: { sellerId: sellerAddress, offerId: newOffer.id },
        }),
      );
    } catch (error) {
      alert("Failed to submit offer. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const getOfferStatusColor = (status: string) => {
    switch (status) {
      case "pending":
        return "text-yellow-400";
      case "accepted":
        return "text-green-400";
      case "rejected":
        return "text-red-400";
      case "countered":
        return "text-blue-400";
      default:
        return "text-gray-400";
    }
  };

  const getOfferStatusText = (status: string) => {
    switch (status) {
      case "pending":
        return "⏳ Pending";
      case "accepted":
        return "✅ Accepted";
      case "rejected":
        return "❌ Rejected";
      case "countered":
        return "🔄 Countered";
      default:
        return status;
    }
  };

  const calculateDiscount = () => {
    if (!offeredPrice) return 0;
    const discount = ((parseFloat(currentPrice) - parseFloat(offeredPrice)) / parseFloat(currentPrice)) * 100;
    return Math.round(discount);
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-gradient-to-b from-gray-800 to-gray-900 p-6 rounded-xl max-w-lg w-full shadow-2xl border border-gray-700/50 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-start mb-6">
          <h2 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
            💬 Negotiate Price
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Item info */}
        <div className="bg-gray-700/50 rounded-lg p-4 mb-6">
          <h3 className="font-semibold text-lg mb-2">{itemName}</h3>
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">Current Price:</span>
            <span className="text-yellow-400 font-medium">{currentPrice} ETH</span>
          </div>
        </div>

        {/* Offer form */}
        <div className="space-y-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Your Offer (ETH)</label>
            <div className="relative">
              <input
                type="number"
                step="0.001"
                value={offeredPrice}
                onChange={e => setOfferedPrice(e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                placeholder="0.001"
              />
              {offeredPrice && (
                <div className="absolute right-3 top-2 text-xs text-gray-400">-{calculateDiscount()}%</div>
              )}
            </div>
            {offeredPrice && (
              <div className="mt-1 text-xs text-gray-400">Discount: {calculateDiscount()}% off original price</div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Message (Optional)</label>
            <textarea
              value={message}
              onChange={e => setMessage(e.target.value)}
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
              rows={3}
              placeholder="Add a message to explain your offer..."
              maxLength={200}
            />
            <div className="text-xs text-gray-400 mt-1">{message.length}/200</div>
          </div>

          {/* Quick offer buttons */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-300">Quick Offers:</label>
            <div className="flex gap-2 flex-wrap">
              {[10, 15, 20, 25, 30].map(discount => {
                const quickPrice = (parseFloat(currentPrice) * (1 - discount / 100)).toFixed(4);
                return (
                  <button
                    key={discount}
                    onClick={() => setOfferedPrice(quickPrice)}
                    className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded text-sm text-white transition-colors"
                  >
                    -{discount}% ({quickPrice})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex space-x-3 mb-4">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-gray-600 hover:bg-gray-700 rounded-lg font-medium text-white transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={submitOffer}
            disabled={!offeredPrice || isSubmitting}
            className="flex-1 px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 disabled:from-gray-600 disabled:to-gray-700 disabled:cursor-not-allowed rounded-lg font-medium text-white transition-colors"
          >
            {isSubmitting ? "Submitting..." : "Send Offer"}
          </button>
        </div>

        {/* Negotiation history */}
        {existingOffers.length > 0 && (
          <div>
            <button
              onClick={() => setShowHistory(!showHistory)}
              className="flex items-center justify-between w-full p-3 bg-gray-700/50 rounded-lg hover:bg-gray-700 transition-colors"
            >
              <span className="font-medium">Previous Offers ({existingOffers.length})</span>
              <svg
                className={`h-5 w-5 transition-transform ${showHistory ? "rotate-180" : ""}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {showHistory && (
              <div className="mt-3 space-y-2 max-h-40 overflow-y-auto">
                {existingOffers.map(offer => (
                  <div key={offer.id} className="bg-gray-800/50 rounded p-3 text-sm">
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-medium">{offer.offeredPrice} ETH</span>
                      <span className={`text-xs ${getOfferStatusColor(offer.status)}`}>
                        {getOfferStatusText(offer.status)}
                      </span>
                    </div>
                    <div className="text-gray-400 text-xs">{new Date(offer.createdAt).toLocaleDateString()}</div>
                    {offer.message && (
                      <div className="text-gray-300 text-xs mt-1 italic">&quot;{offer.message}&quot;</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
