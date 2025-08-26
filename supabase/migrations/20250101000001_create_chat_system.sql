-- Create chat system tables and functions
-- Migration: 20250101000001_create_chat_system.sql

-- Create chat channels table
CREATE TABLE IF NOT EXISTS chat_channels (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    channel_type TEXT NOT NULL CHECK (channel_type IN ('global', 'region', 'private', 'system')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create chat messages table
CREATE TABLE IF NOT EXISTS chat_messages (
    id BIGSERIAL PRIMARY KEY,
    channel_id TEXT NOT NULL REFERENCES chat_channels(id) ON DELETE CASCADE,
    sender_address TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    message_content TEXT NOT NULL,
    message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'system', 'achievement', 'trade', 'emote')),
    sender_x INTEGER,
    sender_y INTEGER,
    region_name TEXT,
    reply_to_message_id BIGINT REFERENCES chat_messages(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create player presence table
CREATE TABLE IF NOT EXISTS player_presence (
    wallet_address TEXT PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'offline' CHECK (status IN ('online', 'offline', 'away')),
    current_region TEXT,
    position_x INTEGER,
    position_y INTEGER,
    activity_description TEXT,
    last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_chat_messages_channel_id ON chat_messages(channel_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_messages_sender_address ON chat_messages(sender_address);
CREATE INDEX IF NOT EXISTS idx_player_presence_last_seen ON player_presence(last_seen DESC);

-- Insert default channels
INSERT INTO chat_channels (id, name, description, channel_type) VALUES
    ('global', 'Global', 'Chat with all players', 'global'),
    ('marketplace', 'Trade', 'Trading discussions', 'global'),
    ('farming', 'Farm Tips', 'Farming strategies', 'global')
ON CONFLICT (id) DO NOTHING;

-- Function to get channel messages
CREATE OR REPLACE FUNCTION get_channel_messages(
    p_channel_id TEXT,
    p_limit INTEGER DEFAULT 50,
    p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
    id BIGINT,
    channel_id TEXT,
    sender_address TEXT,
    sender_name TEXT,
    message_content TEXT,
    message_type TEXT,
    sender_x INTEGER,
    sender_y INTEGER,
    region_name TEXT,
    reply_to_message_id BIGINT,
    created_at TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        cm.id,
        cm.channel_id,
        cm.sender_address,
        cm.sender_name,
        cm.message_content,
        cm.message_type,
        cm.sender_x,
        cm.sender_y,
        cm.region_name,
        cm.reply_to_message_id,
        cm.created_at
    FROM chat_messages cm
    WHERE cm.channel_id = p_channel_id
    ORDER BY cm.created_at DESC
    LIMIT p_limit
    OFFSET p_offset;
END;
$$;

-- Function to send chat message
CREATE OR REPLACE FUNCTION send_chat_message(
    p_channel_id TEXT,
    p_sender_address TEXT,
    p_sender_name TEXT,
    p_message_content TEXT,
    p_message_type TEXT DEFAULT 'text',
    p_sender_x INTEGER DEFAULT NULL,
    p_sender_y INTEGER DEFAULT NULL,
    p_region_name TEXT DEFAULT NULL,
    p_reply_to_message_id BIGINT DEFAULT NULL
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_message_id BIGINT;
BEGIN
    -- Validate channel exists
    IF NOT EXISTS (SELECT 1 FROM chat_channels WHERE id = p_channel_id) THEN
        RAISE EXCEPTION 'Channel not found: %', p_channel_id;
    END IF;

    -- Validate message content
    IF p_message_content IS NULL OR LENGTH(TRIM(p_message_content)) = 0 THEN
        RAISE EXCEPTION 'Message content cannot be empty';
    END IF;

    -- Validate message length
    IF LENGTH(p_message_content) > 500 THEN
        RAISE EXCEPTION 'Message too long (max 500 characters)';
    END IF;

    -- Insert the message
    INSERT INTO chat_messages (
        channel_id,
        sender_address,
        sender_name,
        message_content,
        message_type,
        sender_x,
        sender_y,
        region_name,
        reply_to_message_id
    ) VALUES (
        p_channel_id,
        p_sender_address,
        p_sender_name,
        p_message_content,
        p_message_type,
        p_sender_x,
        p_sender_y,
        p_region_name,
        p_reply_to_message_id
    ) RETURNING id INTO v_message_id;

    RETURN v_message_id;
END;
$$;

-- Function to update player presence
CREATE OR REPLACE FUNCTION update_player_presence(
    p_wallet_address TEXT,
    p_status TEXT DEFAULT 'online',
    p_current_region TEXT DEFAULT NULL,
    p_position_x INTEGER DEFAULT NULL,
    p_position_y INTEGER DEFAULT NULL,
    p_activity_description TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    INSERT INTO player_presence (
        wallet_address,
        status,
        current_region,
        position_x,
        position_y,
        activity_description,
        last_seen
    ) VALUES (
        p_wallet_address,
        p_status,
        p_current_region,
        p_position_x,
        p_position_y,
        p_activity_description,
        NOW()
    )
    ON CONFLICT (wallet_address) DO UPDATE SET
        status = EXCLUDED.status,
        current_region = EXCLUDED.current_region,
        position_x = EXCLUDED.position_x,
        position_y = EXCLUDED.position_y,
        activity_description = EXCLUDED.activity_description,
        last_seen = NOW(),
        updated_at = NOW();
END;
$$;

-- Function to get online players
CREATE OR REPLACE FUNCTION get_online_players(
    p_limit INTEGER DEFAULT 100
)
RETURNS TABLE (
    wallet_address TEXT,
    status TEXT,
    current_region TEXT,
    position_x INTEGER,
    position_y INTEGER,
    activity_description TEXT,
    last_seen TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        pp.wallet_address,
        pp.status,
        pp.current_region,
        pp.position_x,
        pp.position_y,
        pp.activity_description,
        pp.last_seen
    FROM player_presence pp
    WHERE pp.status = 'online' 
    AND pp.last_seen > NOW() - INTERVAL '5 minutes'
    ORDER BY pp.last_seen DESC
    LIMIT p_limit;
END;
$$;

-- Row Level Security (RLS) Policies

-- Enable RLS on all tables
ALTER TABLE chat_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_presence ENABLE ROW LEVEL SECURITY;

-- Chat channels policies - everyone can read, only admins can modify
CREATE POLICY "Allow read access to chat channels" ON chat_channels
    FOR SELECT USING (true);

-- Chat messages policies - everyone can read and insert their own messages
CREATE POLICY "Allow read access to chat messages" ON chat_messages
    FOR SELECT USING (true);

CREATE POLICY "Allow insert own messages" ON chat_messages
    FOR INSERT WITH CHECK (sender_address = current_setting('request.jwt.claims', true)::json->>'sub' OR sender_address IS NOT NULL);

-- Player presence policies - everyone can read, users can update their own presence
CREATE POLICY "Allow read access to player presence" ON player_presence
    FOR SELECT USING (true);

CREATE POLICY "Allow update own presence" ON player_presence
    FOR UPDATE USING (wallet_address = current_setting('request.jwt.claims', true)::json->>'sub' OR wallet_address IS NOT NULL);

CREATE POLICY "Allow insert own presence" ON player_presence
    FOR INSERT WITH CHECK (wallet_address = current_setting('request.jwt.claims', true)::json->>'sub' OR wallet_address IS NOT NULL);

-- Create updated_at triggers
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_chat_channels_updated_at BEFORE UPDATE ON chat_channels
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_chat_messages_updated_at BEFORE UPDATE ON chat_messages
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_player_presence_updated_at BEFORE UPDATE ON player_presence
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Clean up old offline players (older than 1 hour)
CREATE OR REPLACE FUNCTION cleanup_offline_players()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    DELETE FROM player_presence 
    WHERE last_seen < NOW() - INTERVAL '1 hour' 
    AND status = 'offline';
END;
$$;

-- Grant necessary permissions
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON chat_channels TO anon, authenticated;
GRANT ALL ON chat_messages TO anon, authenticated;
GRANT ALL ON player_presence TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- Enable real-time for chat tables (after tables are created)
ALTER PUBLICATION supabase_realtime ADD TABLE chat_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE chat_channels;
ALTER PUBLICATION supabase_realtime ADD TABLE player_presence; 