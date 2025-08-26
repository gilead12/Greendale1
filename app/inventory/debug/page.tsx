"use client";

import { useEffect, useState } from "react";
import { ProtectedRoute } from "../../wallet/ProtectedRoute";
import { useAccount } from "wagmi";
import { useFastInventory } from "~~/hooks/useFastInventory";

export default function InventoryDebugPage() {
  const [isInIframe, setIsInIframe] = useState(false);
  const [debugInfo, setDebugInfo] = useState<any>({});
  const { address, isConnected } = useAccount();
  const {
    items: fastInventoryItems,
    isLoading: isFastLoading,
    error: fastError,
    refreshInventory,
    hasItems,
    isConnected: fastIsConnected,
  } = useFastInventory();

  useEffect(() => {
    setIsInIframe(window !== window.parent);

    // Set simple background
    document.body.style.background = "#2F1B14";
    document.documentElement.style.background = "#2F1B14";

  }, []);

  useEffect(() => {
    setDebugInfo({
      timestamp: new Date().toISOString(),
      isInIframe,
      address,
      isConnected,
      fastIsConnected,
      itemCount: fastInventoryItems.length,
      isFastLoading,
      fastError,
      hasItems,
      userAgent: navigator.userAgent,
      location: window.location.href,
      parentLocation: window !== window.parent ? document.referrer : "same-window",
    });
  }, [
    isInIframe,
    address,
    isConnected,
    fastIsConnected,
    fastInventoryItems.length,
    isFastLoading,
    fastError,
    hasItems,
  ]);

  const handleExit = () => {
    if (isInIframe) {
      window.parent.postMessage({ type: "CLOSE_OVERLAY" }, "*");
    } else {
      window.location.href = "/";
    }
  };

  return (
    <ProtectedRoute>
      <div
        style={{
          minHeight: "100vh",
          background: "linear-gradient(135deg, #4A3729, #3D2B1F, #2F1B14)",
          color: "white",
          padding: "20px",
        }}
      >
        <div style={{ maxWidth: "800px", margin: "0 auto" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "20px",
              padding: "10px",
              backgroundColor: "rgba(0,0,0,0.3)",
              borderRadius: "8px",
            }}
          >
            <h1 style={{ margin: 0, color: "#FFD700" }}>Inventory Debug Page</h1>
            <button
              onClick={handleExit}
              style={{
                background: "#dc2626",
                color: "white",
                border: "none",
                padding: "8px 16px",
                borderRadius: "4px",
                cursor: "pointer",
              }}
            >
              Exit
            </button>
          </div>

          {/* Status Cards */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: "16px",
              marginBottom: "20px",
            }}
          >
            {/* Connection Status */}
            <div
              style={{
                background: "rgba(0,0,0,0.3)",
                padding: "16px",
                borderRadius: "8px",
                border: `2px solid ${isConnected ? "#10b981" : "#ef4444"}`,
              }}
            >
              <h3 style={{ margin: "0 0 8px 0", color: "#FFD700" }}>Connection</h3>
              <p style={{ margin: 0 }}>Wallet: {isConnected ? "✅ Connected" : "❌ Not Connected"}</p>
              <p style={{ margin: 0 }}>Fast Inventory: {fastIsConnected ? "✅ Connected" : "❌ Not Connected"}</p>
            </div>

            {/* Loading Status */}
            <div
              style={{
                background: "rgba(0,0,0,0.3)",
                padding: "16px",
                borderRadius: "8px",
                border: `2px solid ${isFastLoading ? "#f59e0b" : "#10b981"}`,
              }}
            >
              <h3 style={{ margin: "0 0 8px 0", color: "#FFD700" }}>Loading</h3>
              <p style={{ margin: 0 }}>Fast Loading: {isFastLoading ? "⏳ Loading..." : "✅ Ready"}</p>
              <p style={{ margin: 0 }}>Items: {fastInventoryItems.length}</p>
            </div>

            {/* Error Status */}
            <div
              style={{
                background: "rgba(0,0,0,0.3)",
                padding: "16px",
                borderRadius: "8px",
                border: `2px solid ${fastError ? "#ef4444" : "#10b981"}`,
              }}
            >
              <h3 style={{ margin: "0 0 8px 0", color: "#FFD700" }}>Errors</h3>
              <p style={{ margin: 0 }}>Status: {fastError ? "❌ Error" : "✅ No Errors"}</p>
              {fastError && <p style={{ margin: 0, fontSize: "12px", color: "#ef4444" }}>{fastError}</p>}
            </div>
          </div>

          {/* Items Display */}
          <div
            style={{
              background: "rgba(0,0,0,0.3)",
              padding: "16px",
              borderRadius: "8px",
              marginBottom: "20px",
            }}
          >
            <h3 style={{ margin: "0 0 16px 0", color: "#FFD700" }}>Items ({fastInventoryItems.length})</h3>
            {isFastLoading ? (
              <p>Loading items...</p>
            ) : fastInventoryItems.length > 0 ? (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))",
                  gap: "8px",
                }}
              >
                {fastInventoryItems.slice(0, 12).map((item, index) => (
                  <div
                    key={index}
                    style={{
                      background: "rgba(255,255,255,0.1)",
                      padding: "8px",
                      borderRadius: "4px",
                      textAlign: "center",
                      fontSize: "12px",
                    }}
                  >
                    <div style={{ fontSize: "10px", color: "#888" }}>Slot {item.slotIndex}</div>
                    <div style={{ fontWeight: "bold" }}>{item.name}</div>
                    <div style={{ color: "#fbbf24" }}>x{item.quantity}</div>
                  </div>
                ))}
                {fastInventoryItems.length > 12 && (
                  <div
                    style={{
                      background: "rgba(255,255,255,0.1)",
                      padding: "8px",
                      borderRadius: "4px",
                      textAlign: "center",
                      fontSize: "12px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    +{fastInventoryItems.length - 12} more
                  </div>
                )}
              </div>
            ) : (
              <p style={{ color: "#888" }}>No items found</p>
            )}
          </div>

          {/* Refresh Button */}
          <div style={{ textAlign: "center", marginBottom: "20px" }}>
            <button
              onClick={() => refreshInventory()}
              style={{
                background: "#3b82f6",
                color: "white",
                border: "none",
                padding: "12px 24px",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "16px",
              }}
            >
              Refresh Inventory
            </button>
          </div>

          {/* Debug Info */}
          <details
            style={{
              background: "rgba(0,0,0,0.5)",
              padding: "16px",
              borderRadius: "8px",
            }}
          >
            <summary
              style={{
                color: "#FFD700",
                cursor: "pointer",
                marginBottom: "8px",
              }}
            >
              Debug Information
            </summary>
            <pre
              style={{
                fontSize: "11px",
                color: "#ccc",
                whiteSpace: "pre-wrap",
                wordBreak: "break-all",
                margin: 0,
              }}
            >
              {JSON.stringify(debugInfo, null, 2)}
            </pre>
          </details>
        </div>
      </div>
    </ProtectedRoute>
  );
}
