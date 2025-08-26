"use client";

import { useState } from "react";

interface PurchaseConfirmationDialogProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  item: {
    name: string;
    quantity: number;
    price: number;
  };
  seller: {
    address: string;
  };
  buyer: {
    address: string;
    balance: number;
  };
  fees: {
    networkFee: number;
    total: number;
  };
}

export default function PurchaseConfirmationDialog({
  isOpen,
  onConfirm,
  onCancel,
  item,
  seller,
  buyer,
  fees,
}: PurchaseConfirmationDialogProps) {
  const [isProcessing, setIsProcessing] = useState(false);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    setIsProcessing(true);
    try {
      await onConfirm();
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full mx-4 p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-gray-900">🛒 Confirm Purchase</h2>
          <button onClick={onCancel} className="text-gray-400 hover:text-gray-600 text-2xl" disabled={isProcessing}>
            ×
          </button>
        </div>

        {/* Item Details */}
        <div className="bg-gray-50 rounded-lg p-4 mb-6">
          <h3 className="font-semibold text-gray-900 mb-2">Item Details</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Item:</span>
              <span className="font-medium">{item.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Quantity:</span>
              <span className="font-medium">{item.quantity}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Price:</span>
              <span className="font-medium text-blue-600">{item.price} SOL</span>
            </div>
          </div>
        </div>

        {/* Transaction Details */}
        <div className="bg-blue-50 rounded-lg p-4 mb-6">
          <h3 className="font-semibold text-gray-900 mb-2">Transaction Details</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">From (You):</span>
              <span className="font-mono text-xs">
                {buyer.address.slice(0, 8)}...{buyer.address.slice(-8)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">To (Seller):</span>
              <span className="font-mono text-xs">
                {seller.address.slice(0, 8)}...{seller.address.slice(-8)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Item Cost:</span>
              <span className="font-medium">{item.price} SOL</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Network Fee:</span>
              <span className="font-medium">{fees.networkFee.toFixed(6)} SOL</span>
            </div>
            <div className="border-t pt-2 mt-2">
              <div className="flex justify-between font-semibold">
                <span>Total Cost:</span>
                <span className="text-red-600">{fees.total.toFixed(6)} SOL</span>
              </div>
            </div>
          </div>
        </div>

        {/* Balance Check */}
        <div className="bg-gray-50 rounded-lg p-4 mb-6">
          <div className="flex justify-between items-center">
            <span className="text-gray-600">Your Balance:</span>
            <span className={`font-medium ${buyer.balance >= fees.total ? "text-green-600" : "text-red-600"}`}>
              {buyer.balance.toFixed(6)} SOL
            </span>
          </div>
          {buyer.balance < fees.total && (
            <div className="mt-2 text-red-600 text-sm">⚠️ Insufficient balance for this transaction</div>
          )}
        </div>

        {/* Warning */}
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
          <div className="flex items-start">
            <span className="text-yellow-600 mr-2">⚠️</span>
            <div className="text-sm text-yellow-800">
              <p className="font-medium mb-1">Important:</p>
              <ul className="space-y-1 text-xs">
                <li>• Your wallet will prompt you to sign this transaction</li>
                <li>• SOL will be transferred directly to the seller</li>
                <li>• The item will be added to your inventory</li>
                <li>• This action cannot be undone</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={isProcessing}
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
            disabled={isProcessing || buyer.balance < fees.total}
          >
            {isProcessing ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Processing...
              </>
            ) : (
              "Confirm Purchase"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
