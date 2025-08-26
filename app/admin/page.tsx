"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { AntiCheatService, AntiCheatViolation, CollectionAnalytics } from "~~/lib/anti-cheat-service";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

interface PlayerData {
  wallet_address: string;
  position_x: number;
  position_y: number;
  health: number;
  last_save: string;
  created_at: string;
}

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<"players" | "violations" | "collections" | "audit">("players");
  const [players, setPlayers] = useState<PlayerData[]>([]);
  const [antiCheatViolations, setAntiCheatViolations] = useState<AntiCheatViolation[]>([]);
  const [collectionAnalytics, setCollectionAnalytics] = useState<CollectionAnalytics[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [filterWallet, setFilterWallet] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingAntiCheat, setIsLoadingAntiCheat] = useState(false);

  const loadPlayers = async () => {
    if (!supabase) return;
    setIsLoading(true);
    try {
      const { data, error } = await supabase.from("players").select("*").order("last_save", { ascending: false });

      if (error) throw error;
      setPlayers(data || []);
    } catch (error) {
    } finally {
      setIsLoading(false);
    }
  };

  const loadAntiCheatData = async () => {
    setIsLoadingAntiCheat(true);
    try {
      const antiCheatService = AntiCheatService.getInstance();

      // Load violations
      const violations = await antiCheatService.getViolations(filterWallet || undefined, undefined, 100);
      setAntiCheatViolations(violations);

      // Load collection analytics
      const analytics = await antiCheatService.getCollectionAnalytics(filterWallet || undefined, 24);
      setCollectionAnalytics(analytics);

      // Load audit logs
      const logs = await antiCheatService.getAuditLogs(filterWallet || undefined, undefined, undefined, 50);
      setAuditLogs(logs);

      console.log("Anti-cheat data loaded:", {
        violations: violations.length,
        analytics: analytics.length,
        auditLogs: logs.length,
      });
    } catch (error) {
    } finally {
      setIsLoadingAntiCheat(false);
    }
  };

  useEffect(() => {
    if (activeTab === "players") {
      loadPlayers();
    } else {
      loadAntiCheatData();
    }
  }, [activeTab, filterWallet]);

  const viewPlayerDetails = async (walletAddress: string) => {
    // TODO: Implement player details modal
  };

  if (!supabase) {
    return (
      <div className="min-h-screen bg-gray-900 text-white p-8">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-red-400">⚠️ Supabase Not Connected</h1>
          <p className="mt-4">Please check your environment variables.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-green-400">🛡️ Game Admin Dashboard</h1>
          <a href="/" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded">
            Back to Game
          </a>
        </div>

        {/* Tab Navigation */}
        <div className="flex space-x-4 mb-6">
          {[
            { key: "players" as const, label: `👥 Players (${players.length})`, color: "blue" },
            { key: "violations" as const, label: `🚨 Anti-Cheat (${antiCheatViolations.length})`, color: "red" },
            { key: "collections" as const, label: `📊 Collections (${collectionAnalytics.length})`, color: "green" },
            { key: "audit" as const, label: `📝 Audit Logs (${auditLogs.length})`, color: "purple" },
          ].map(tab => (
            <button
              key={tab.key}
              className={`px-4 py-2 rounded ${
                activeTab === tab.key ? `bg-${tab.color}-600 text-white` : "bg-gray-700 text-gray-300 hover:bg-gray-600"
              }`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Wallet Filter for Anti-Cheat Tabs */}
        {activeTab !== "players" && (
          <div className="mb-6 bg-gray-800 p-4 rounded-lg">
            <div className="flex items-center space-x-4">
              <label className="text-sm font-medium">Filter by Wallet:</label>
              <input
                type="text"
                placeholder="Enter wallet address..."
                className="bg-gray-700 text-white px-3 py-2 rounded flex-1 max-w-md"
                value={filterWallet}
                onChange={e => setFilterWallet(e.target.value)}
              />
              <button
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded"
                onClick={loadAntiCheatData}
                disabled={isLoadingAntiCheat}
              >
                {isLoadingAntiCheat ? "Loading..." : "Filter"}
              </button>
            </div>
          </div>
        )}

        <div className="bg-gray-800 rounded-lg p-6">
          {/* Players Tab */}
          {activeTab === "players" && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">👥 Active Players</h2>
                <button
                  onClick={loadPlayers}
                  className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded"
                  disabled={isLoading}
                >
                  {isLoading ? "Loading..." : "Refresh Players"}
                </button>
              </div>

              {players.length === 0 ? (
                <div className="text-gray-400 text-center py-8">
                  No players found. Players appear here when they connect their wallet and play the game.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-600">
                        <th className="text-left p-2">Wallet Address</th>
                        <th className="text-left p-2">Position</th>
                        <th className="text-left p-2">Health</th>
                        <th className="text-left p-2">Last Active</th>
                        <th className="text-left p-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {players.map(player => (
                        <tr key={player.wallet_address} className="border-b border-gray-700">
                          <td className="p-2 font-mono text-xs">{player.wallet_address}</td>
                          <td className="p-2">
                            ({player.position_x}, {player.position_y})
                          </td>
                          <td className="p-2">
                            <span className="text-green-400">❤️ {player.health}/100</span>
                          </td>
                          <td className="p-2">{new Date(player.last_save).toLocaleString()}</td>
                          <td className="p-2">
                            <button
                              className="bg-blue-600 hover:bg-blue-700 text-white px-2 py-1 rounded text-xs"
                              onClick={() => viewPlayerDetails(player.wallet_address)}
                            >
                              View Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Anti-Cheat Violations Tab */}
          {activeTab === "violations" && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">🚨 Anti-Cheat Violations</h2>
                <div className="bg-yellow-600 text-white px-3 py-1 rounded">
                  {antiCheatViolations.filter(v => !v.reviewed).length} Unreviewed
                </div>
              </div>

              {antiCheatViolations.length === 0 ? (
                <div className="text-gray-400 text-center py-8">
                  ✅ No violations detected! All players are playing fair.
                </div>
              ) : (
                <div className="space-y-4">
                  {antiCheatViolations.map(violation => (
                    <div
                      key={violation.id}
                      className={`p-4 rounded border-l-4 ${
                        violation.severity === "HIGH"
                          ? "border-red-500 bg-red-900/20"
                          : violation.severity === "MEDIUM"
                            ? "border-yellow-500 bg-yellow-900/20"
                            : "border-blue-500 bg-blue-900/20"
                      }`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <h3 className="font-bold flex items-center space-x-2">
                            <span>{violation.violation_type.replace("_", " ")}</span>
                            <span
                              className={`px-2 py-1 rounded text-xs ${
                                violation.severity === "HIGH"
                                  ? "bg-red-600"
                                  : violation.severity === "MEDIUM"
                                    ? "bg-yellow-600"
                                    : "bg-blue-600"
                              }`}
                            >
                              {violation.severity}
                            </span>
                            {!violation.reviewed && (
                              <span className="bg-purple-600 px-2 py-1 rounded text-xs">NEW</span>
                            )}
                          </h3>
                          <p className="text-sm text-gray-400 font-mono">{violation.wallet_address}</p>
                        </div>
                        <div className="text-sm text-gray-400">{new Date(violation.detected_at).toLocaleString()}</div>
                      </div>

                      <div className="mt-4">
                        <h4 className="font-semibold mb-2">Details:</h4>
                        <pre className="bg-gray-700 p-3 rounded text-xs overflow-x-auto">
                          {JSON.stringify(violation.details, null, 2)}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Collection Analytics Tab */}
          {activeTab === "collections" && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">📊 Collection Analytics</h2>
              </div>

              {collectionAnalytics.length === 0 ? (
                <div className="text-gray-400 text-center py-8">No collection data available.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-600">
                        <th className="text-left p-2">Item</th>
                        <th className="text-left p-2">Total Collected</th>
                        <th className="text-left p-2">Unique Locations</th>
                        <th className="text-left p-2">Collections/Hour</th>
                        <th className="text-left p-2">First Collection</th>
                        <th className="text-left p-2">Last Collection</th>
                      </tr>
                    </thead>
                    <tbody>
                      {collectionAnalytics.map((item, index) => (
                        <tr key={index} className="border-b border-gray-700">
                          <td className="p-2 font-semibold">{item.item_id}</td>
                          <td className="p-2">
                            <span className="bg-blue-600 text-white px-2 py-1 rounded">{item.total_collected}</span>
                          </td>
                          <td className="p-2">{item.unique_locations}</td>
                          <td className="p-2">{item.collections_per_hour}</td>
                          <td className="p-2">{new Date(item.first_collection).toLocaleString()}</td>
                          <td className="p-2">{new Date(item.last_collection).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Audit Logs Tab */}
          {activeTab === "audit" && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">📝 Database Audit Logs</h2>
              </div>

              {auditLogs.length === 0 ? (
                <div className="text-gray-400 text-center py-8">No audit logs available.</div>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {auditLogs.map((log, index) => (
                    <div key={index} className="bg-gray-700 p-3 rounded">
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex items-center space-x-2">
                          <span
                            className={`px-2 py-1 rounded text-xs ${
                              log.operation === "INSERT"
                                ? "bg-green-600"
                                : log.operation === "UPDATE"
                                  ? "bg-yellow-600"
                                  : "bg-red-600"
                            }`}
                          >
                            {log.operation}
                          </span>
                          <span className="font-semibold">{log.table_name}</span>
                          <span className="text-sm text-gray-400 font-mono">{log.wallet_address}</span>
                        </div>
                        <div className="text-sm text-gray-400">{new Date(log.change_timestamp).toLocaleString()}</div>
                      </div>

                      {(log.old_data || log.new_data) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                          {log.old_data && (
                            <div>
                              <h5 className="font-semibold mb-1">Old:</h5>
                              <pre className="bg-gray-800 p-2 rounded overflow-x-auto">
                                {JSON.stringify(log.old_data, null, 1)}
                              </pre>
                            </div>
                          )}
                          {log.new_data && (
                            <div>
                              <h5 className="font-semibold mb-1">New:</h5>
                              <pre className="bg-gray-800 p-2 rounded overflow-x-auto">
                                {JSON.stringify(log.new_data, null, 1)}
                              </pre>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
