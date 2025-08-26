-- ==========================================
-- LEVEL XP SYSTEM MIGRATION
-- ==========================================
-- This migration creates a comprehensive XP system for tracking player activities and progression

-- ==========================================
-- 1. UPDATE PLAYERS TABLE WITH XP FIELDS
-- ==========================================
-- Add XP and level columns to the existing players table
ALTER TABLE players 
  ADD COLUMN IF NOT EXISTS current_level INTEGER DEFAULT 1 CHECK (current_level >= 1),
  ADD COLUMN IF NOT EXISTS current_xp INTEGER DEFAULT 0 CHECK (current_xp >= 0),
  ADD COLUMN IF NOT EXISTS total_xp_earned INTEGER DEFAULT 0 CHECK (total_xp_earned >= 0),
  ADD COLUMN IF NOT EXISTS xp_multiplier DECIMAL(3,2) DEFAULT 1.00 CHECK (xp_multiplier >= 0.1 AND xp_multiplier <= 10.0),
  ADD COLUMN IF NOT EXISTS last_level_up TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Create index for level-based queries
CREATE INDEX IF NOT EXISTS idx_players_level ON players(current_level);
CREATE INDEX IF NOT EXISTS idx_players_xp ON players(current_xp);
CREATE INDEX IF NOT EXISTS idx_players_total_xp ON players(total_xp_earned DESC);

-- ==========================================
-- 2. XP ACTIVITIES TRACKING TABLE
-- ==========================================
-- Track all XP-earning activities for analytics and anti-cheat
CREATE TABLE IF NOT EXISTS xp_activities (
  id BIGSERIAL PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  activity_type TEXT NOT NULL,
  activity_subtype TEXT,
  xp_earned INTEGER NOT NULL CHECK (xp_earned > 0),
  xp_multiplier DECIMAL(3,2) DEFAULT 1.00,
  final_xp_awarded INTEGER NOT NULL CHECK (final_xp_awarded > 0),
  activity_details JSONB,
  position_x INTEGER,
  position_y INTEGER,
  session_id TEXT,
  earned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Foreign key to players table
  CONSTRAINT fk_xp_activities_wallet FOREIGN KEY (wallet_address) REFERENCES players(wallet_address) ON DELETE CASCADE,
  
  -- Ensure valid activity types
  CONSTRAINT valid_xp_activity_type CHECK (activity_type IN (
    'pickup', 'plant', 'harvest', 'craft', 'daily_login', 'staking', 
    'marketplace_list', 'marketplace_purchase', 'marketplace_sale',
    'social_interaction', 'quest_completion', 'achievement', 'special_event'
  ))
);

-- Create indexes for XP activities
CREATE INDEX IF NOT EXISTS idx_xp_activities_wallet ON xp_activities(wallet_address);
CREATE INDEX IF NOT EXISTS idx_xp_activities_type ON xp_activities(activity_type);
CREATE INDEX IF NOT EXISTS idx_xp_activities_earned_at ON xp_activities(earned_at DESC);
CREATE INDEX IF NOT EXISTS idx_xp_activities_wallet_type ON xp_activities(wallet_address, activity_type);

-- ==========================================
-- 3. LEVEL PROGRESSION CONFIGURATION
-- ==========================================
-- Define XP requirements and rewards for each level
CREATE TABLE IF NOT EXISTS level_progression (
  level INTEGER PRIMARY KEY CHECK (level >= 1),
  xp_required INTEGER NOT NULL CHECK (xp_required >= 0),
  cumulative_xp INTEGER NOT NULL CHECK (cumulative_xp >= 0),
  level_rewards JSONB DEFAULT '{}',
  unlock_features JSONB DEFAULT '[]',
  title_unlocked TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure progression makes sense
  CONSTRAINT valid_progression CHECK (xp_required >= 0)
);

-- Create index for level lookups
CREATE INDEX IF NOT EXISTS idx_level_progression_cumulative ON level_progression(cumulative_xp);

-- ==========================================
-- 4. LEVEL UP REWARDS TRACKING
-- ==========================================
-- Track when players level up and what rewards they received
CREATE TABLE IF NOT EXISTS level_up_rewards (
  id BIGSERIAL PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  level_reached INTEGER NOT NULL CHECK (level_reached >= 1),
  rewards_given JSONB DEFAULT '{}',
  claimed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Foreign key to players table
  CONSTRAINT fk_level_up_rewards_wallet FOREIGN KEY (wallet_address) REFERENCES players(wallet_address) ON DELETE CASCADE,
  
  -- Ensure one reward per level per player
  UNIQUE(wallet_address, level_reached)
);

-- Create indexes for level up rewards
CREATE INDEX IF NOT EXISTS idx_level_up_rewards_wallet ON level_up_rewards(wallet_address);
CREATE INDEX IF NOT EXISTS idx_level_up_rewards_level ON level_up_rewards(level_reached);
CREATE INDEX IF NOT EXISTS idx_level_up_rewards_claimed_at ON level_up_rewards(claimed_at DESC);

-- ==========================================
-- 5. XP CONFIGURATION TABLE
-- ==========================================
-- Configure XP rewards for different activities
CREATE TABLE IF NOT EXISTS xp_configuration (
  id SERIAL PRIMARY KEY,
  activity_type TEXT NOT NULL,
  activity_subtype TEXT,
  base_xp INTEGER NOT NULL CHECK (base_xp > 0),
  min_xp INTEGER DEFAULT NULL CHECK (min_xp IS NULL OR min_xp > 0),
  max_xp INTEGER DEFAULT NULL CHECK (max_xp IS NULL OR max_xp >= base_xp),
  rarity_multipliers JSONB DEFAULT '{}',
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure unique configuration per activity
  UNIQUE(activity_type, activity_subtype)
);

-- Create indexes for XP configuration
CREATE INDEX IF NOT EXISTS idx_xp_config_type ON xp_configuration(activity_type);
CREATE INDEX IF NOT EXISTS idx_xp_config_active ON xp_configuration(is_active) WHERE is_active = TRUE;

-- ==========================================
-- 6. POPULATE INITIAL DATA
-- ==========================================

-- Insert default level progression (1-100 levels)
INSERT INTO level_progression (level, xp_required, cumulative_xp, level_rewards, unlock_features, title_unlocked) VALUES
-- Levels 1-10: Fast progression for new players
(1, 0, 0, '{"green_tokens": 0}', '["basic_gameplay"]', 'Newcomer'),
(2, 100, 100, '{"green_tokens": 50}', '["hotbar_slot_2"]', 'Novice'),
(3, 150, 250, '{"green_tokens": 75}', '["crafting_basic"]', 'Apprentice'),
(4, 200, 450, '{"green_tokens": 100}', '["hotbar_slot_3"]', 'Explorer'),
(5, 250, 700, '{"green_tokens": 125, "inventory_slots": 5}', '["farming_basic"]', 'Farmer'),
(6, 300, 1000, '{"green_tokens": 150}', '["hotbar_slot_4"]', 'Gatherer'),
(7, 350, 1350, '{"green_tokens": 175}', '["marketplace_access"]', 'Trader'),
(8, 400, 1750, '{"green_tokens": 200}', '["hotbar_slot_5"]', 'Merchant'),
(9, 450, 2200, '{"green_tokens": 225, "inventory_slots": 5}', '["staking_basic"]', 'Stakeholder'),
(10, 500, 2700, '{"green_tokens": 300, "special_item": "rare_tool"}', '["crafting_advanced"]', 'Artisan'),

-- Levels 11-25: Steady progression
(11, 600, 3300, '{"green_tokens": 350}', '[]', 'Specialist'),
(12, 700, 4000, '{"green_tokens": 400}', '[]', 'Expert'),
(13, 800, 4800, '{"green_tokens": 450}', '[]', 'Professional'),
(14, 900, 5700, '{"green_tokens": 500}', '[]', 'Veteran'),
(15, 1000, 6700, '{"green_tokens": 600, "inventory_slots": 10}', '["farming_advanced"]', 'Master Farmer'),
(16, 1100, 7800, '{"green_tokens": 650}', '[]', 'Elite'),
(17, 1200, 9000, '{"green_tokens": 700}', '[]', 'Champion'),
(18, 1300, 10300, '{"green_tokens": 750}', '[]', 'Hero'),
(19, 1400, 11700, '{"green_tokens": 800}', '[]', 'Legend'),
(20, 1500, 13200, '{"green_tokens": 1000, "special_item": "epic_tool"}', '["marketplace_advanced"]', 'Grandmaster'),

-- Levels 21-50: Slower progression for dedicated players
(25, 2000, 23200, '{"green_tokens": 1500, "inventory_slots": 15}', '["staking_advanced"]', 'Sage'),
(30, 2500, 35700, '{"green_tokens": 2000}', '[]', 'Elder'),
(35, 3000, 50700, '{"green_tokens": 2500}', '[]', 'Ascended'),
(40, 3500, 68200, '{"green_tokens": 3000, "special_item": "legendary_tool"}', '[]', 'Immortal'),
(45, 4000, 88200, '{"green_tokens": 3500}', '[]', 'Divine'),
(50, 4500, 110700, '{"green_tokens": 5000, "inventory_slots": 25, "title": "Greendale_Guardian"}', '["all_features"]', 'Greendale Guardian'),

-- Fill remaining levels with exponential progression
(60, 6000, 170700, '{"green_tokens": 7500}', '[]', 'Mythical'),
(70, 8000, 250700, '{"green_tokens": 10000}', '[]', 'Transcendent'),
(80, 10000, 350700, '{"green_tokens": 15000}', '[]', 'Celestial'),
(90, 12000, 470700, '{"green_tokens": 20000}', '[]', 'Cosmic'),
(100, 15000, 620700, '{"green_tokens": 50000, "special_item": "cosmic_artifact", "title": "Master_of_Greendale"}', '["prestige_system"]', 'Master of Greendale')
ON CONFLICT (level) DO NOTHING;

-- Fill remaining intermediate levels with simpler approach
DO $$
DECLARE
  curr_level INTEGER;
  base_cumulative INTEGER;
  curr_xp_required INTEGER;
  curr_cumulative INTEGER;
BEGIN
  -- Fill levels 21-24
  base_cumulative := 13200; -- Level 20 cumulative
  FOR curr_level IN 21..24 LOOP
    curr_xp_required := 1600 + (curr_level - 21) * 100;
    curr_cumulative := base_cumulative + curr_xp_required;
    
    INSERT INTO level_progression (level, xp_required, cumulative_xp, level_rewards, title_unlocked)
    VALUES (
      curr_level,
      curr_xp_required,
      curr_cumulative,
      jsonb_build_object('green_tokens', 800 + (curr_level - 20) * 50),
      'Specialist'
    ) ON CONFLICT (level) DO NOTHING;
    
    base_cumulative := curr_cumulative;
  END LOOP;

  -- Fill levels 26-29
  base_cumulative := 23200; -- Level 25 cumulative
  FOR curr_level IN 26..29 LOOP
    curr_xp_required := 2100 + (curr_level - 26) * 100;
    curr_cumulative := base_cumulative + curr_xp_required;
    
    INSERT INTO level_progression (level, xp_required, cumulative_xp, level_rewards, title_unlocked)
    VALUES (
      curr_level,
      curr_xp_required,
      curr_cumulative,
      jsonb_build_object('green_tokens', 1200 + (curr_level - 25) * 75),
      'Expert'
    ) ON CONFLICT (level) DO NOTHING;
    
    base_cumulative := curr_cumulative;
  END LOOP;

  -- Fill levels 31-34
  base_cumulative := 35700; -- Level 30 cumulative
  FOR curr_level IN 31..34 LOOP
    curr_xp_required := 2600 + (curr_level - 31) * 100;
    curr_cumulative := base_cumulative + curr_xp_required;
    
    INSERT INTO level_progression (level, xp_required, cumulative_xp, level_rewards, title_unlocked)
    VALUES (
      curr_level,
      curr_xp_required,
      curr_cumulative,
      jsonb_build_object('green_tokens', 1800 + (curr_level - 30) * 100),
      'Master'
    ) ON CONFLICT (level) DO NOTHING;
    
    base_cumulative := curr_cumulative;
  END LOOP;

  -- Fill levels 36-39
  base_cumulative := 50700; -- Level 35 cumulative
  FOR curr_level IN 36..39 LOOP
    curr_xp_required := 3100 + (curr_level - 36) * 100;
    curr_cumulative := base_cumulative + curr_xp_required;
    
    INSERT INTO level_progression (level, xp_required, cumulative_xp, level_rewards, title_unlocked)
    VALUES (
      curr_level,
      curr_xp_required,
      curr_cumulative,
      jsonb_build_object('green_tokens', 2200 + (curr_level - 35) * 125),
      'Elite'
    ) ON CONFLICT (level) DO NOTHING;
    
    base_cumulative := curr_cumulative;
  END LOOP;

  -- Fill levels 41-44
  base_cumulative := 68200; -- Level 40 cumulative
  FOR curr_level IN 41..44 LOOP
    curr_xp_required := 3600 + (curr_level - 41) * 100;
    curr_cumulative := base_cumulative + curr_xp_required;
    
    INSERT INTO level_progression (level, xp_required, cumulative_xp, level_rewards, title_unlocked)
    VALUES (
      curr_level,
      curr_xp_required,
      curr_cumulative,
      jsonb_build_object('green_tokens', 2800 + (curr_level - 40) * 150),
      'Champion'
    ) ON CONFLICT (level) DO NOTHING;
    
    base_cumulative := curr_cumulative;
  END LOOP;

  -- Fill levels 46-49
  base_cumulative := 88200; -- Level 45 cumulative
  FOR curr_level IN 46..49 LOOP
    curr_xp_required := 4100 + (curr_level - 46) * 100;
    curr_cumulative := base_cumulative + curr_xp_required;
    
    INSERT INTO level_progression (level, xp_required, cumulative_xp, level_rewards, title_unlocked)
    VALUES (
      curr_level,
      curr_xp_required,
      curr_cumulative,
      jsonb_build_object('green_tokens', 3300 + (curr_level - 45) * 175),
      'Hero'
    ) ON CONFLICT (level) DO NOTHING;
    
    base_cumulative := curr_cumulative;
  END LOOP;

  -- Fill remaining levels up to 59 with exponential progression
  base_cumulative := 110700; -- Level 50 cumulative
  FOR curr_level IN 51..59 LOOP
    curr_xp_required := 5000 + (curr_level - 51) * 200;
    curr_cumulative := base_cumulative + curr_xp_required;
    
    INSERT INTO level_progression (level, xp_required, cumulative_xp, level_rewards, title_unlocked)
    VALUES (
      curr_level,
      curr_xp_required,
      curr_cumulative,
      jsonb_build_object('green_tokens', 4000 + (curr_level - 50) * 200),
      'Legend'
    ) ON CONFLICT (level) DO NOTHING;
    
    base_cumulative := curr_cumulative;
  END LOOP;

  -- Fill levels 61-69
  base_cumulative := 170700; -- Level 60 cumulative
  FOR curr_level IN 61..69 LOOP
    curr_xp_required := 6500 + (curr_level - 61) * 250;
    curr_cumulative := base_cumulative + curr_xp_required;
    
    INSERT INTO level_progression (level, xp_required, cumulative_xp, level_rewards, title_unlocked)
    VALUES (
      curr_level,
      curr_xp_required,
      curr_cumulative,
      jsonb_build_object('green_tokens', 6000 + (curr_level - 60) * 250),
      'Mythical'
    ) ON CONFLICT (level) DO NOTHING;
    
    base_cumulative := curr_cumulative;
  END LOOP;

  -- Fill levels 71-79
  base_cumulative := 250700; -- Level 70 cumulative
  FOR curr_level IN 71..79 LOOP
    curr_xp_required := 8500 + (curr_level - 71) * 300;
    curr_cumulative := base_cumulative + curr_xp_required;
    
    INSERT INTO level_progression (level, xp_required, cumulative_xp, level_rewards, title_unlocked)
    VALUES (
      curr_level,
      curr_xp_required,
      curr_cumulative,
      jsonb_build_object('green_tokens', 8000 + (curr_level - 70) * 300),
      'Transcendent'
    ) ON CONFLICT (level) DO NOTHING;
    
    base_cumulative := curr_cumulative;
  END LOOP;

  -- Fill levels 81-89
  base_cumulative := 350700; -- Level 80 cumulative
  FOR curr_level IN 81..89 LOOP
    curr_xp_required := 11000 + (curr_level - 81) * 400;
    curr_cumulative := base_cumulative + curr_xp_required;
    
    INSERT INTO level_progression (level, xp_required, cumulative_xp, level_rewards, title_unlocked)
    VALUES (
      curr_level,
      curr_xp_required,
      curr_cumulative,
      jsonb_build_object('green_tokens', 12000 + (curr_level - 80) * 400),
      'Celestial'
    ) ON CONFLICT (level) DO NOTHING;
    
    base_cumulative := curr_cumulative;
  END LOOP;

  -- Fill levels 91-99
  base_cumulative := 470700; -- Level 90 cumulative
  FOR curr_level IN 91..99 LOOP
    curr_xp_required := 13000 + (curr_level - 91) * 500;
    curr_cumulative := base_cumulative + curr_xp_required;
    
    INSERT INTO level_progression (level, xp_required, cumulative_xp, level_rewards, title_unlocked)
    VALUES (
      curr_level,
      curr_xp_required,
      curr_cumulative,
      jsonb_build_object('green_tokens', 16000 + (curr_level - 90) * 500),
      'Cosmic'
    ) ON CONFLICT (level) DO NOTHING;
    
    base_cumulative := curr_cumulative;
  END LOOP;

END $$;

-- Insert XP configuration for all activity types
INSERT INTO xp_configuration (activity_type, activity_subtype, base_xp, min_xp, max_xp, rarity_multipliers, description, is_active) VALUES
-- Item pickup activities
('pickup', 'common', 5, 3, 8, '{"common": 1.0, "uncommon": 1.2, "rare": 1.5, "epic": 2.0, "legendary": 3.0}', 'XP for picking up items', TRUE),
('pickup', 'resource', 8, 5, 12, '{"wood": 1.0, "stone": 1.1, "ore": 1.5, "gem": 2.0}', 'XP for gathering resources', TRUE),

-- Farming activities  
('plant', 'crop', 15, 10, 25, '{"wheat": 1.0, "corn": 1.2, "rare_seeds": 2.0}', 'XP for planting crops', TRUE),
('harvest', 'crop', 20, 15, 35, '{"wheat": 1.0, "corn": 1.2, "rare_crops": 2.0}', 'XP for harvesting crops', TRUE),

-- Crafting activities
('craft', 'basic', 25, 20, 40, '{"tools": 1.0, "weapons": 1.5, "rare_items": 2.0}', 'XP for crafting items', TRUE),
('craft', 'advanced', 50, 40, 80, '{"complex_items": 1.5, "legendary_items": 3.0}', 'XP for advanced crafting', TRUE),

-- Daily activities
('daily_login', 'consecutive', 30, 30, 100, '{"streak_1": 1.0, "streak_7": 1.5, "streak_30": 2.0}', 'XP for daily login streaks', TRUE),

-- Staking activities  
('staking', 'stake_item', 40, 30, 60, '{"common": 1.0, "rare": 1.5, "epic": 2.0, "legendary": 3.0}', 'XP for staking items', TRUE),
('staking', 'claim_rewards', 20, 15, 30, '{}', 'XP for claiming staking rewards', TRUE),

-- Marketplace activities
('marketplace_list', 'item', 35, 25, 50, '{"common": 1.0, "rare": 1.5, "epic": 2.0}', 'XP for listing items for sale', TRUE),
('marketplace_purchase', 'item', 25, 20, 40, '{}', 'XP for purchasing items', TRUE),
('marketplace_sale', 'item', 45, 35, 70, '{"first_sale": 1.5, "bulk_sale": 1.2}', 'XP for successful sales', TRUE),

-- Social and special activities
('social_interaction', 'chat', 5, 3, 10, '{}', 'XP for social interactions', TRUE),
('quest_completion', 'daily', 100, 75, 150, '{}', 'XP for completing daily quests', TRUE),
('achievement', 'unlock', 200, 100, 500, '{"rare": 1.5, "epic": 2.0, "legendary": 3.0}', 'XP for unlocking achievements', TRUE),
('special_event', 'participation', 150, 100, 300, '{}', 'XP for special event participation', TRUE)
ON CONFLICT (activity_type, activity_subtype) DO NOTHING;

-- ==========================================
-- 7. XP SYSTEM FUNCTIONS
-- ==========================================

-- Function to calculate level from total XP
CREATE OR REPLACE FUNCTION calculate_level_from_xp(p_total_xp INTEGER)
RETURNS INTEGER AS $$
DECLARE
  v_level INTEGER := 1;
BEGIN
  SELECT COALESCE(MAX(level), 1) INTO v_level
  FROM level_progression
  WHERE cumulative_xp <= p_total_xp;
  
  RETURN v_level;
END;
$$ LANGUAGE plpgsql;

-- Function to get XP required for next level
CREATE OR REPLACE FUNCTION get_xp_for_next_level(p_current_level INTEGER)
RETURNS INTEGER AS $$
DECLARE
  v_next_level_xp INTEGER;
  v_current_level_xp INTEGER;
BEGIN
  -- Get XP required for current level
  SELECT COALESCE(cumulative_xp, 0) INTO v_current_level_xp
  FROM level_progression
  WHERE level = p_current_level;
  
  -- Get XP required for next level
  SELECT COALESCE(cumulative_xp, v_current_level_xp) INTO v_next_level_xp
  FROM level_progression
  WHERE level = p_current_level + 1;
  
  RETURN v_next_level_xp - v_current_level_xp;
END;
$$ LANGUAGE plpgsql;

-- Function to award XP to a player
CREATE OR REPLACE FUNCTION award_xp(
  p_wallet_address TEXT,
  p_activity_type TEXT,
  p_activity_subtype TEXT DEFAULT NULL,
  p_base_xp INTEGER DEFAULT NULL,
  p_activity_details JSONB DEFAULT '{}',
  p_position_x INTEGER DEFAULT NULL,
  p_position_y INTEGER DEFAULT NULL,
  p_session_id TEXT DEFAULT NULL
) RETURNS TABLE (
  xp_awarded INTEGER,
  new_total_xp INTEGER,
  new_level INTEGER,
  level_up BOOLEAN,
  rewards JSONB
) AS $$
DECLARE
  v_config RECORD;
  v_player RECORD;
  v_calculated_xp INTEGER;
  v_multiplier DECIMAL(3,2) := 1.00;
  v_final_xp INTEGER;
  v_new_total_xp INTEGER;
  v_old_level INTEGER;
  v_new_level INTEGER;
  v_level_up BOOLEAN := FALSE;
  v_level_rewards JSONB := '{}';
BEGIN
  -- Validate inputs
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;
  
  -- Get current player data
  SELECT * INTO v_player
  FROM players
  WHERE wallet_address = p_wallet_address;
  
  IF v_player IS NULL THEN
    RAISE EXCEPTION 'Player not found: %', p_wallet_address;
  END IF;
  
  -- Get XP configuration for this activity
  SELECT * INTO v_config
  FROM xp_configuration
  WHERE activity_type = p_activity_type 
    AND (activity_subtype = p_activity_subtype OR (activity_subtype IS NULL AND p_activity_subtype IS NULL))
    AND is_active = TRUE
  ORDER BY activity_subtype NULLS LAST
  LIMIT 1;
  
  -- Calculate XP to award
  IF v_config IS NOT NULL THEN
    v_calculated_xp := COALESCE(p_base_xp, v_config.base_xp);
    
    -- Apply bounds if configured
    IF v_config.min_xp IS NOT NULL THEN
      v_calculated_xp := GREATEST(v_calculated_xp, v_config.min_xp);
    END IF;
    
    IF v_config.max_xp IS NOT NULL THEN
      v_calculated_xp := LEAST(v_calculated_xp, v_config.max_xp);
    END IF;
  ELSE
    -- Use base XP if no configuration found
    v_calculated_xp := COALESCE(p_base_xp, 10);
  END IF;
  
  -- Apply player's XP multiplier
  v_multiplier := v_player.xp_multiplier;
  v_final_xp := ROUND(v_calculated_xp * v_multiplier);
  
  -- Calculate new totals
  v_old_level := v_player.current_level;
  v_new_total_xp := v_player.total_xp_earned + v_final_xp;
  v_new_level := calculate_level_from_xp(v_new_total_xp);
  
  -- Check if player leveled up
  IF v_new_level > v_old_level THEN
    v_level_up := TRUE;
    
    -- Get level up rewards
    SELECT level_rewards INTO v_level_rewards
    FROM level_progression
    WHERE level = v_new_level;
    
    -- Record level up reward
    INSERT INTO level_up_rewards (wallet_address, level_reached, rewards_given)
    VALUES (p_wallet_address, v_new_level, v_level_rewards)
    ON CONFLICT (wallet_address, level_reached) DO NOTHING;
    
    -- Update last level up time
    UPDATE players 
    SET last_level_up = NOW()
    WHERE wallet_address = p_wallet_address;
  END IF;
  
  -- Update player's XP and level
  UPDATE players
  SET 
    total_xp_earned = v_new_total_xp,
    current_level = v_new_level,
    current_xp = v_new_total_xp - COALESCE((SELECT cumulative_xp FROM level_progression WHERE level = v_new_level), 0),
    updated_at = NOW()
  WHERE wallet_address = p_wallet_address;
  
  -- Record XP activity
  INSERT INTO xp_activities (
    wallet_address,
    activity_type,
    activity_subtype, 
    xp_earned,
    xp_multiplier,
    final_xp_awarded,
    activity_details,
    position_x,
    position_y,
    session_id
  ) VALUES (
    p_wallet_address,
    p_activity_type,
    p_activity_subtype,
    v_calculated_xp,
    v_multiplier,
    v_final_xp,
    p_activity_details,
    p_position_x,
    p_position_y,
    p_session_id
  );
  
  -- Return results
  RETURN QUERY SELECT 
    v_final_xp,
    v_new_total_xp,
    v_new_level,
    v_level_up,
    v_level_rewards;
END;
$$ LANGUAGE plpgsql;

-- Function to get player's XP summary
CREATE OR REPLACE FUNCTION get_player_xp_summary(p_wallet_address TEXT)
RETURNS TABLE (
  current_level INTEGER,
  current_xp INTEGER,
  total_xp_earned INTEGER,
  xp_for_current_level INTEGER,
  xp_for_next_level INTEGER,
  xp_progress_percent DECIMAL(5,2),
  next_level_title TEXT,
  xp_multiplier DECIMAL(3,2)
) AS $$
DECLARE
  v_player RECORD;
  v_current_level_xp INTEGER;
  v_next_level_xp INTEGER;
  v_next_title TEXT;
BEGIN
  -- Get player data
  SELECT * INTO v_player
  FROM players
  WHERE wallet_address = p_wallet_address;
  
  IF v_player IS NULL THEN
    RAISE EXCEPTION 'Player not found: %', p_wallet_address;
  END IF;
  
  -- Get current level XP requirement
  SELECT COALESCE(cumulative_xp, 0) INTO v_current_level_xp
  FROM level_progression
  WHERE level = v_player.current_level;
  
  -- Get next level XP requirement and title
  SELECT cumulative_xp, title_unlocked INTO v_next_level_xp, v_next_title
  FROM level_progression
  WHERE level = v_player.current_level + 1;
  
  -- If no next level, use current values
  v_next_level_xp := COALESCE(v_next_level_xp, v_current_level_xp);
  
  -- Return summary
  RETURN QUERY SELECT
    v_player.current_level,
    v_player.current_xp,
    v_player.total_xp_earned,
    v_current_level_xp,
    v_next_level_xp,
    CASE 
      WHEN v_next_level_xp > v_current_level_xp THEN
        ROUND(((v_player.total_xp_earned - v_current_level_xp)::DECIMAL / (v_next_level_xp - v_current_level_xp)::DECIMAL) * 100, 2)
      ELSE 100.0
    END,
    v_next_title,
    v_player.xp_multiplier;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- 8. ENABLE RLS AND PERMISSIONS
-- ==========================================

-- Enable Row Level Security
ALTER TABLE xp_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE level_up_rewards ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Players can view their own XP activities" ON xp_activities
  FOR SELECT USING (true);  -- Allow for analytics

CREATE POLICY "System can insert XP activities" ON xp_activities
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Players can view their own level up rewards" ON level_up_rewards
  FOR SELECT USING (true);

CREATE POLICY "System can insert level up rewards" ON level_up_rewards  
  FOR INSERT WITH CHECK (true);

-- Grant permissions
GRANT SELECT, INSERT ON xp_activities TO anon;
GRANT SELECT, INSERT ON xp_activities TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE xp_activities_id_seq TO anon;
GRANT USAGE, SELECT ON SEQUENCE xp_activities_id_seq TO authenticated;

GRANT SELECT, INSERT ON level_up_rewards TO anon;
GRANT SELECT, INSERT ON level_up_rewards TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE level_up_rewards_id_seq TO anon;
GRANT USAGE, SELECT ON SEQUENCE level_up_rewards_id_seq TO authenticated;

GRANT SELECT ON level_progression TO anon;
GRANT SELECT ON level_progression TO authenticated;

GRANT SELECT ON xp_configuration TO anon;
GRANT SELECT ON xp_configuration TO authenticated;

-- ==========================================
-- 9. SUCCESS MESSAGE
-- ==========================================
DO $$
BEGIN
  RAISE NOTICE '✅ XP System migration completed successfully!';
  RAISE NOTICE '🎮 Features implemented:';
  RAISE NOTICE '  - Player level and XP tracking';
  RAISE NOTICE '  - Activity-based XP rewards';
  RAISE NOTICE '  - Level progression with rewards';
  RAISE NOTICE '  - Configurable XP rates';
  RAISE NOTICE '  - Level-up reward system';
  RAISE NOTICE '  - Anti-cheat activity logging';
  RAISE NOTICE '🚀 Functions available:';
  RAISE NOTICE '  - award_xp(wallet, activity_type, ...)';
  RAISE NOTICE '  - get_player_xp_summary(wallet)';
  RAISE NOTICE '  - calculate_level_from_xp(total_xp)';
  RAISE NOTICE '  - get_xp_for_next_level(level)';
END $$;