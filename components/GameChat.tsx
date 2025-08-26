"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { supabase } from "~~/lib/supabase";
import EmojiPicker from "./EmojiPicker";

interface ChatMessage {
  id: number;
  channel_id: string;
  sender_address: string;
  sender_name: string;
  message_content: string;
  message_type: "text" | "system" | "achievement" | "trade" | "emote";
  sender_x?: number;
  sender_y?: number;
  region_name?: string;
  reply_to_message_id?: number;
  created_at: string;
}

interface ChatChannel {
  id: string;
  name: string;
  description: string;
  channel_type: "global" | "region" | "private" | "system";
}

interface GameChatProps {
  playerPosition?: { x: number; y: number };
  currentRegion?: string;
  playerName?: string;
}

export default function GameChat({ playerPosition, currentRegion, playerName }: GameChatProps) {
  const { publicKey } = useWallet();
  const address = publicKey?.toString();
  const [activeChannel, setActiveChannel] = useState("global");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [channels] = useState<ChatChannel[]>([
    { id: "global", name: "Global", description: "Chat with all players", channel_type: "global" },
    { id: "marketplace", name: "Trade", description: "Trading discussions", channel_type: "global" },
    { id: "farming", name: "Farm Tips", description: "Farming strategies", channel_type: "global" },
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [lastSentMessageId, setLastSentMessageId] = useState<number | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [onlinePlayers, setOnlinePlayers] = useState<number>(0);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom when new messages arrive
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Load messages for active channel
  const loadMessages = useCallback(async () => {
    if (!activeChannel) return;

    setIsLoading(true);
    try {
      const { data, error } = await supabase.rpc("get_channel_messages", {
        p_channel_id: activeChannel,
        p_limit: 50,
        p_offset: 0,
      });

      if (error) {
        return;
      }

      if (data) {
        setMessages(data.reverse()); // Reverse to show oldest first
      }
    } catch (error) {
    } finally {
      setIsLoading(false);
    }
  }, [activeChannel]);

  // Real-time subscription to new messages
  useEffect(() => {
    if (!activeChannel) return;

    // Subscribe to new messages in the active channel
    const channel = supabase
      .channel(`chat:${activeChannel}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
          filter: `channel_id=eq.${activeChannel}`,
        },
        (payload) => {
          const newMessage = payload.new as ChatMessage;
          
          // Don't add our own messages (they're already added optimistically)
          if (newMessage.sender_address !== address) {
            setMessages(prev => [...prev, newMessage]);
          }
        }
      )
      .subscribe((status) => {
        setIsConnected(status === 'SUBSCRIBED');
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeChannel, address]);

  // Load online players count
  const loadOnlinePlayers = useCallback(async () => {
    try {
      const { data, error } = await supabase.rpc('get_online_players', { p_limit: 1000 });
      if (!error && data) {
        setOnlinePlayers(data.length);
      }
    } catch (error) {
    }
  }, []);

  // Update online players count periodically
  useEffect(() => {
    loadOnlinePlayers();
    const interval = setInterval(loadOnlinePlayers, 30000); // Update every 30 seconds
    return () => clearInterval(interval);
  }, [loadOnlinePlayers]);

  // Send message
  const sendMessage = async () => {
    if (!newMessage.trim() || !address || isSending) return;

    setIsSending(true);
    setSendError(null);

    const messageContent = newMessage.trim();
    const tempId = Date.now(); // Temporary ID for immediate display

    // Immediately add message to local state for instant feedback
    const optimisticMessage: ChatMessage = {
      id: tempId,
      channel_id: activeChannel,
      sender_address: address,
      sender_name: playerName || `Player ${address.slice(-6)}`,
      message_content: messageContent,
      message_type: "text",
      sender_x: playerPosition?.x,
      sender_y: playerPosition?.y,
      region_name: currentRegion,
      created_at: new Date().toISOString(),
    };

    // Add message immediately to UI
    setMessages(prev => [...prev, optimisticMessage]);
    setNewMessage("");

    try {

      const { data, error } = await supabase.rpc("send_chat_message", {
        p_channel_id: activeChannel,
        p_sender_address: address,
        p_sender_name: playerName || `Player ${address.slice(-6)}`,
        p_message_content: messageContent,
        p_message_type: "text",
        p_sender_x: playerPosition?.x,
        p_sender_y: playerPosition?.y,
        p_region_name: currentRegion,
      });

      if (error) {
        setSendError("Failed to send message");
        // Remove optimistic message on error
        setMessages(prev => prev.filter(msg => msg.id !== tempId));
        // Restore message to input
        setNewMessage(messageContent);
        return;
      }


      // Replace optimistic message with real one when successful
      if (data) {
        setLastSentMessageId(data);
        setMessages(prev => prev.map(msg => (msg.id === tempId ? { ...msg, id: data } : msg)));

        // Clear the success indicator after 2 seconds
        setTimeout(() => setLastSentMessageId(null), 2000);
      }

      // Focus back to input
      if (inputRef.current) {
        inputRef.current.focus();
      }
    } catch (error) {
      setSendError("Network error");
      // Remove optimistic message on error
      setMessages(prev => prev.filter(msg => msg.id !== tempId));
      // Restore message to input
      setNewMessage(messageContent);
    } finally {
      setIsSending(false);
    }
  };

  // Update player presence
  const updatePresence = useCallback(async () => {
    if (!address) return;

    try {
      await supabase.rpc("update_player_presence", {
        p_wallet_address: address,
        p_status: "online",
        p_current_region: currentRegion,
        p_position_x: playerPosition?.x,
        p_position_y: playerPosition?.y,
        p_activity_description: "Playing Greendale",
      });
    } catch (error) {
    }
  }, [address, currentRegion, playerPosition]);

  // Handle key down for all keyboard events
  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Stop propagation for all keys when chat input is focused
    e.stopPropagation();
    
    // Handle specific keys
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      if (isEmojiPickerOpen) {
        setIsEmojiPickerOpen(false);
      } else {
        setIsChatOpen(false);
      }
      return;
    }
    
    // For all other keys, just stop propagation but allow default behavior for typing
    // This prevents game shortcuts while allowing normal typing
  };

  // Handle key up to prevent any remaining game shortcuts
  const handleKeyUp = (e: React.KeyboardEvent) => {
    e.stopPropagation();
  };

  // Handle input focus to prevent game shortcuts
  const handleInputFocus = (e: React.FocusEvent) => {
    e.stopPropagation();
    setIsInputFocused(true);
  };

  // Handle input blur
  const handleInputBlur = (e: React.FocusEvent) => {
    e.stopPropagation();
    setIsInputFocused(false);
  };

  // Handle emoji selection
  const handleEmojiSelect = (emoji: string) => {
    setNewMessage(prev => prev + emoji);
    // Focus back to input after emoji selection
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
      }
    }, 100);
  };

  // Handle click outside to close emoji picker
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (isEmojiPickerOpen) {
        const target = event.target as Element;
        if (!target.closest('.emoji-picker-container') && !target.closest('.emoji-button')) {
          setIsEmojiPickerOpen(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isEmojiPickerOpen]);

  // Format message timestamp
  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  // Get message style based on type
  const getMessageStyle = (type: string) => {
    switch (type) {
      case "system":
        return "text-yellow-300 font-bold";
      case "achievement":
        return "text-green-300 font-bold";
      case "trade":
        return "text-blue-300 font-semibold";
      case "emote":
        return "text-purple-300 italic font-semibold";
      default:
        return "text-white font-semibold";
    }
  };

  // Get player color based on address
  const getPlayerColor = (address: string) => {
    const colors = [
      "text-cyan-300",
      "text-pink-300",
      "text-green-300",
      "text-yellow-300",
      "text-purple-300",
      "text-orange-300",
      "text-blue-300",
      "text-red-300",
      "text-lime-300",
      "text-indigo-300",
    ];

    // Simple hash function to get consistent color per address
    const hash = address.split("").reduce((a, b) => {
      a = (a << 5) - a + b.charCodeAt(0);
      return a & a;
    }, 0);

    return colors[Math.abs(hash) % colors.length];
  };

  // Load messages when component mounts or channel changes
  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  // Update presence every 30 seconds
  useEffect(() => {
    if (address) {
      updatePresence();
      const interval = setInterval(updatePresence, 30000);
      return () => clearInterval(interval);
    }
  }, [updatePresence]);

  if (!address) {
    return null; // Don't show chat if no wallet connected
  }

  return (
    <div className="fixed bottom-4 right-4 z-50">
      {/* Chat Toggle Button */}
      <button
        onClick={() => setIsChatOpen(!isChatOpen)}
        className={`mb-2 px-4 py-2 rounded-lg font-bold shadow-lg transition-all duration-200 ${
          isChatOpen ? "bg-red-600 hover:bg-red-700 text-white" : "bg-blue-600 hover:bg-blue-700 text-white"
        }`}
      >
        {isChatOpen ? "Close Chat" : "Open Chat"}
      </button>

      {/* Chat Window */}
      {isChatOpen && (
        <div 
          className="bg-gray-900 bg-opacity-95 border border-gray-600 rounded-lg shadow-2xl w-80 h-96 flex flex-col"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-gray-800 px-4 py-2 border-b border-gray-600 rounded-t-lg">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <h3 className="text-white font-bold">Global Chat</h3>
                <div className="flex items-center gap-1">
                  <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400' : 'bg-red-400'}`}></div>
                  <span className="text-xs text-gray-300">
                    {isConnected ? 'Live' : 'Offline'}
                  </span>
                </div>
                <span className="text-xs text-gray-400">
                  {onlinePlayers} online
                </span>
                {isInputFocused && (
                  <span className="text-xs text-green-400 animate-pulse">
                    • Typing
                  </span>
                )}
              </div>
              <div className="flex gap-1">
                {channels.map(channel => (
                  <button
                    key={channel.id}
                    onClick={() => setActiveChannel(channel.id)}
                    className={`px-2 py-1 text-xs rounded transition-colors duration-200 ${
                      activeChannel === channel.id
                        ? "bg-blue-600 text-white"
                        : "bg-gray-700 text-gray-300 hover:bg-gray-600"
                    }`}
                  >
                    {channel.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {isLoading && <div className="text-center text-gray-400 py-4">Loading messages...</div>}

            {messages.map((message, index) => (
              <div
                key={message.id}
                className={`p-2 rounded text-sm transition-all duration-300 ${
                  message.id === lastSentMessageId ? "bg-green-900 bg-opacity-50" : ""
                } ${
                  // Highlight new messages from other users
                  message.sender_address !== address && 
                  Date.now() - new Date(message.created_at).getTime() < 5000 
                    ? "bg-blue-900 bg-opacity-30 animate-pulse" : ""
                }`}
              >
                <div className="flex items-start gap-2">
                  <span className={`font-bold ${getPlayerColor(message.sender_address)}`}>{message.sender_name}:</span>
                  <span className={getMessageStyle(message.message_type)}>{message.message_content}</span>
                </div>
                <div className="text-gray-500 text-xs mt-1">
                  {formatTime(message.created_at)}
                  {message.region_name && ` • ${message.region_name}`}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="p-2 border-t border-gray-600">
            {sendError && <div className="text-red-400 text-xs mb-2">{sendError}</div>}
            <div className="flex gap-2 relative">
              <input
                ref={inputRef}
                type="text"
                value={newMessage}
                onChange={e => setNewMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                onKeyUp={handleKeyUp}
                onFocus={handleInputFocus}
                onBlur={handleInputBlur}
                placeholder="Type a message..."
                className="flex-1 px-3 py-2 bg-gray-800 text-white border border-gray-600 rounded focus:outline-none focus:border-blue-500"
                disabled={isSending}
                maxLength={500}
              />
              <button
                onClick={() => setIsEmojiPickerOpen(!isEmojiPickerOpen)}
                className="emoji-button px-3 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded transition-colors duration-200"
                title="Add emoji"
              >
                😊
              </button>
              <button
                onClick={sendMessage}
                disabled={!newMessage.trim() || isSending}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded transition-colors duration-200"
              >
                {isSending ? "..." : "Send"}
              </button>
              
              {/* Emoji Picker */}
              <EmojiPicker
                isOpen={isEmojiPickerOpen}
                onClose={() => setIsEmojiPickerOpen(false)}
                onEmojiSelect={handleEmojiSelect}
              />
            </div>
            <div className="text-gray-500 text-xs mt-1">Press Enter to send, Escape to close</div>
          </div>
        </div>
      )}
    </div>
  );
}
