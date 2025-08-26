-- ==========================================
-- BASE TABLES CREATION MIGRATION
-- ==========================================
-- This migration creates the fundamental tables that other migrations depend on

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ==========================================
-- PLAYERS TABLE (Main player data)
-- ==========================================
CREATE TABLE IF NOT EXISTS players (
    wallet_address TEXT PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_login TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_save TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Game Save Data
    save_version INTEGER DEFAULT 1,
    last_save_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Player Position & Status
    position_x INTEGER DEFAULT 0,
    position_y INTEGER DEFAULT 0,
    health INTEGER DEFAULT 100,
    selected_hotbar_slot INTEGER DEFAULT 0 CHECK (selected_hotbar_slot >= 0 AND selected_hotbar_slot <= 4),
    
    -- Activity tracking
    last_action_time TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_action_type VARCHAR(50),
    
    -- Metadata
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ==========================================
-- ENHANCED PLAYER INVENTORY TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS player_inventory (
  id BIGSERIAL PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  slot_index INTEGER NOT NULL,
  item_id VARCHAR(100) NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  
  -- Enhanced metadata
  item_type VARCHAR(50),
  item_rarity VARCHAR(20) DEFAULT 'Common',
  is_stackable BOOLEAN DEFAULT true,
  is_equipped BOOLEAN DEFAULT false,
  durability INTEGER DEFAULT 100 CHECK (durability >= 0 AND durability <= 100),
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Unique constraint for wallet + slot combination
  CONSTRAINT unique_wallet_slot UNIQUE(wallet_address, slot_index),
  
  -- Constraints
  CONSTRAINT valid_wallet_address CHECK (wallet_address != '' AND length(wallet_address) > 10),
  CONSTRAINT valid_slot_index CHECK (slot_index >= 0 AND slot_index < 100),
  CONSTRAINT valid_item_id CHECK (item_id != ''),
  CONSTRAINT valid_item_rarity CHECK (item_rarity IN ('Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'))
);

-- ==========================================
-- PLAYER FARMING TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS player_farming (
  id BIGSERIAL PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  position_x INTEGER NOT NULL,
  position_y INTEGER NOT NULL,
  crop_type VARCHAR(50) NOT NULL,
  planted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  growth_stage INTEGER DEFAULT 0 CHECK (growth_stage >= 0 AND growth_stage <= 4),
  last_watered TIMESTAMP WITH TIME ZONE,
  growth_rate_modifier DECIMAL(3,2) DEFAULT 1.00,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_farming_position UNIQUE(wallet_address, position_x, position_y),
  CONSTRAINT valid_farming_wallet_address CHECK (wallet_address != '' AND length(wallet_address) > 10)
);

-- ==========================================
-- PLAYER MAP CHANGES TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS player_map_changes (
  id BIGSERIAL PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  layer_name VARCHAR(50) NOT NULL,
  position_x INTEGER NOT NULL,
  position_y INTEGER NOT NULL,
  tile_id INTEGER,
  action_type VARCHAR(50) NOT NULL,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  session_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_map_change UNIQUE(wallet_address, layer_name, position_x, position_y),
  CONSTRAINT valid_map_change_wallet_address CHECK (wallet_address != '' AND length(wallet_address) > 10),
  CONSTRAINT valid_map_change_action CHECK (action_type IN ('place', 'remove', 'modify'))
);

-- ==========================================
-- MARKETPLACE LISTINGS TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS marketplace_listings (
  id BIGSERIAL PRIMARY KEY,
  seller_wallet_address TEXT NOT NULL,
  item_id VARCHAR(100) NOT NULL,
  item_type VARCHAR(50),
  item_rarity VARCHAR(20) DEFAULT 'Common',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  price_per_item DECIMAL(20,8) NOT NULL CHECK (price_per_item > 0),
  total_price DECIMAL(20,8) NOT NULL CHECK (total_price > 0),
  currency VARCHAR(10) DEFAULT 'SOL',
  status VARCHAR(20) DEFAULT 'active',
  listed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE,
  sold_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_marketplace_wallet_address CHECK (seller_wallet_address != '' AND length(seller_wallet_address) > 10),
  CONSTRAINT valid_marketplace_item_id CHECK (item_id != ''),
  CONSTRAINT valid_marketplace_status CHECK (status IN ('active', 'sold', 'expired', 'cancelled')),
  CONSTRAINT valid_marketplace_currency CHECK (currency IN ('SOL', 'USDC', 'GREEN'))
);

-- ==========================================
-- MARKETPLACE PURCHASES TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS marketplace_purchases (
  id BIGSERIAL PRIMARY KEY,
  listing_id BIGINT REFERENCES marketplace_listings(id),
  buyer_wallet_address TEXT NOT NULL,
  seller_wallet_address TEXT NOT NULL,
  item_id VARCHAR(100) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  price_per_item DECIMAL(20,8) NOT NULL,
  total_price DECIMAL(20,8) NOT NULL,
  currency VARCHAR(10) DEFAULT 'SOL',
  transaction_signature VARCHAR(255),
  purchased_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_purchase_buyer_wallet CHECK (buyer_wallet_address != '' AND length(buyer_wallet_address) > 10),
  CONSTRAINT valid_purchase_seller_wallet CHECK (seller_wallet_address != '' AND length(seller_wallet_address) > 10),
  CONSTRAINT valid_purchase_currency CHECK (currency IN ('SOL', 'USDC', 'GREEN'))
);

-- ==========================================
-- LEADERBOARD SCORES TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS leaderboard_scores (
  id BIGSERIAL PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  category VARCHAR(50) NOT NULL,
  score BIGINT NOT NULL DEFAULT 0,
  season VARCHAR(20) DEFAULT 'current',
  metadata JSONB DEFAULT '{}',
  achieved_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_leaderboard_entry UNIQUE(wallet_address, category, season),
  CONSTRAINT valid_leaderboard_wallet_address CHECK (wallet_address != '' AND length(wallet_address) > 10),
  CONSTRAINT valid_leaderboard_score CHECK (score >= 0)
);

-- ==========================================
-- CREATE INDEXES FOR PERFORMANCE
-- ==========================================

-- Players table indexes
CREATE INDEX IF NOT EXISTS idx_players_last_save ON players(last_save);
CREATE INDEX IF NOT EXISTS idx_players_position ON players(position_x, position_y);

-- Inventory table indexes
CREATE INDEX IF NOT EXISTS idx_player_inventory_wallet ON player_inventory(wallet_address);
CREATE INDEX IF NOT EXISTS idx_player_inventory_slot ON player_inventory(wallet_address, slot_index);
CREATE INDEX IF NOT EXISTS idx_player_inventory_item ON player_inventory(item_id);
CREATE INDEX IF NOT EXISTS idx_player_inventory_updated ON player_inventory(updated_at);

-- Farming table indexes
CREATE INDEX IF NOT EXISTS idx_player_farming_wallet ON player_farming(wallet_address);
CREATE INDEX IF NOT EXISTS idx_player_farming_position ON player_farming(wallet_address, position_x, position_y);
CREATE INDEX IF NOT EXISTS idx_farming_growth ON player_farming(growth_stage, planted_at);

-- Map changes indexes
CREATE INDEX IF NOT EXISTS idx_player_map_changes_wallet ON player_map_changes(wallet_address);
CREATE INDEX IF NOT EXISTS idx_map_changes_position ON player_map_changes(position_x, position_y);

-- Marketplace indexes
CREATE INDEX IF NOT EXISTS idx_marketplace_listings_wallet ON marketplace_listings(seller_wallet_address);
CREATE INDEX IF NOT EXISTS idx_marketplace_listings_status ON marketplace_listings(status);
CREATE INDEX IF NOT EXISTS idx_marketplace_item ON marketplace_listings(item_id);
CREATE INDEX IF NOT EXISTS idx_purchases_wallet ON marketplace_purchases(buyer_wallet_address);

-- Leaderboard indexes
CREATE INDEX IF NOT EXISTS idx_leaderboard_scores ON leaderboard_scores(category, score DESC);

-- ==========================================
-- ENABLE ROW LEVEL SECURITY
-- ==========================================

-- Enable RLS on all tables
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_farming ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_map_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE leaderboard_scores ENABLE ROW LEVEL SECURITY;

-- Create basic RLS policies (permissive for now)
CREATE POLICY "Public read access" ON players FOR SELECT USING (true);
CREATE POLICY "Players can manage their own data" ON players FOR ALL USING (true);

CREATE POLICY "Public inventory access" ON player_inventory FOR ALL USING (true);

CREATE POLICY "Public farming access" ON player_farming FOR ALL USING (true);

CREATE POLICY "Public map changes access" ON player_map_changes FOR ALL USING (true);

CREATE POLICY "Public marketplace access" ON marketplace_listings FOR ALL USING (true);

CREATE POLICY "Public purchase access" ON marketplace_purchases FOR ALL USING (true);

CREATE POLICY "Public leaderboard access" ON leaderboard_scores FOR ALL USING (true);

-- ==========================================
-- GRANT PERMISSIONS
-- ==========================================

-- Grant permissions to anon and authenticated users
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Success message
DO $$
BEGIN
  RAISE NOTICE '✅ Base tables migration completed successfully!';
  RAISE NOTICE '🏗️  Core tables created: players, player_inventory, player_farming, player_map_changes, marketplace_listings, marketplace_purchases, leaderboard_scores';
  RAISE NOTICE '📊 Database indexes created for optimal performance';
  RAISE NOTICE '🔒 Row Level Security enabled with permissive policies';
  RAISE NOTICE '👥 Permissions granted to anon and authenticated users';
END $$;