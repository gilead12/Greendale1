-- ==========================================
-- ENHANCED ACTIVITY REWARDS MIGRATION
-- ==========================================
-- This migration enhances the green token system with specific activity rewards

-- Update the green token earnings activity types
ALTER TABLE green_token_earnings 
  DROP CONSTRAINT IF EXISTS valid_green_token_activity;

ALTER TABLE green_token_earnings 
  ADD CONSTRAINT valid_green_token_activity CHECK (activity_type IN (
    'mining', 'farming', 'crafting', 'harvesting', 'interaction', 
    'referral', 'daily_bonus', 'achievement', 'quest', 'special_event',
    'pickup', 'plant', 'staking_reward'
  ));

-- Create function for standardized activity rewards
CREATE OR REPLACE FUNCTION award_activity_reward(
  p_wallet_address TEXT,
  p_activity_type TEXT,
  p_item_id TEXT DEFAULT NULL,
  p_position_x INTEGER DEFAULT NULL,
  p_position_y INTEGER DEFAULT NULL,
  p_session_id TEXT DEFAULT NULL
) RETURNS DECIMAL(10,4) AS $$
DECLARE
  reward_amount DECIMAL(10,4);
  award_success BOOLEAN;
BEGIN
  -- Validate inputs
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;
  
  IF p_activity_type IS NULL OR p_activity_type = '' THEN
    RAISE EXCEPTION 'Activity type cannot be empty';
  END IF;

  -- Determine reward amount based on activity type
  CASE p_activity_type
    WHEN 'pickup' THEN
      reward_amount := 200.0000;
    WHEN 'plant' THEN
      reward_amount := 400.0000;
    WHEN 'crafting' THEN
      reward_amount := 500.0000;
    WHEN 'harvesting' THEN
      reward_amount := 500.0000;
    WHEN 'mining' THEN
      reward_amount := 150.0000;
    WHEN 'farming' THEN
      reward_amount := 250.0000;
    WHEN 'interaction' THEN
      reward_amount := 100.0000;
    ELSE
      reward_amount := 50.0000; -- Default reward
  END CASE;

  -- Award the tokens using existing function
  SELECT award_green_tokens(
    p_wallet_address,
    p_activity_type,
    reward_amount,
    p_item_id,
    jsonb_build_object(
      'item_id', p_item_id,
      'position_x', p_position_x,
      'position_y', p_position_y,
      'reward_amount', reward_amount,
      'timestamp', NOW()
    ),
    NULL, -- referral_code
    NULL, -- referred_wallet_address
    p_session_id,
    p_position_x,
    p_position_y
  ) INTO award_success;

  IF NOT award_success THEN
    RAISE EXCEPTION 'Failed to award tokens for activity: %', p_activity_type;
  END IF;

  RETURN reward_amount;
END;
$$ LANGUAGE plpgsql;

-- Create function for rarity-based pickup rewards
CREATE OR REPLACE FUNCTION award_pickup_reward(
  p_wallet_address TEXT,
  p_item_id TEXT,
  p_position_x INTEGER DEFAULT NULL,
  p_position_y INTEGER DEFAULT NULL
) RETURNS DECIMAL(10,4) AS $$
DECLARE
  reward_amount DECIMAL(10,4);
  award_success BOOLEAN;
BEGIN
  -- Calculate reward based on item rarity
  reward_amount := calculate_pickup_reward_by_rarity(p_item_id);

  -- Award the tokens using existing function
  SELECT award_green_tokens(
    p_wallet_address,
    'pickup',
    reward_amount,
    p_item_id,
    jsonb_build_object(
      'item_id', p_item_id,
      'rarity', get_item_rarity(p_item_id),
      'position_x', p_position_x,
      'position_y', p_position_y,
      'reward_amount', reward_amount,
      'timestamp', NOW()
    ),
    NULL,
    NULL,
    NULL,
    p_position_x,
    p_position_y
  ) INTO award_success;

  IF NOT award_success THEN
    RAISE EXCEPTION 'Failed to award pickup reward for item: %', p_item_id;
  END IF;

  RETURN reward_amount;
END;
$$ LANGUAGE plpgsql;

-- Function to determine item rarity
CREATE OR REPLACE FUNCTION get_item_rarity(p_item_id TEXT)
RETURNS TEXT AS $$
BEGIN
  -- Define rarity based on item ID
  CASE p_item_id
    -- Common items (50-100 $Green)
    WHEN 'wood', 'stone', 'branches', 'branches11', 'grass', 'dirt' THEN
      RETURN 'Common';
    
    -- Uncommon items (100-200 $Green)  
    WHEN 'wheat', 'corn', 'carrot', 'potato', 'coal', 'iron_ore', 'blueberry', 'strawberry' THEN
      RETURN 'Uncommon';
    
    -- Rare items (200-400 $Green)
    WHEN 'gold_ore', 'silver_ore', 'diamond_ore', 'ruby', 'emerald', 'magic_seed', 'ancient_wood' THEN
      RETURN 'Rare';
    
    -- Epic items (400-800 $Green)
    WHEN 'dragon_scale', 'phoenix_feather', 'unicorn_horn', 'mithril_ore', 'starfruit', 'golden_apple' THEN
      RETURN 'Epic';
    
    -- Legendary items (800-1500 $Green)
    WHEN 'legendary_crystal', 'divine_essence', 'time_shard', 'reality_gem', 'cosmic_dust' THEN
      RETURN 'Legendary';
    
    ELSE
      RETURN 'Common'; -- Default to common
  END CASE;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate pickup reward based on rarity
CREATE OR REPLACE FUNCTION calculate_pickup_reward_by_rarity(p_item_id TEXT)
RETURNS DECIMAL(10,4) AS $$
DECLARE
  item_rarity TEXT;
  base_reward DECIMAL(10,4);
  random_bonus DECIMAL(10,4);
BEGIN
  item_rarity := get_item_rarity(p_item_id);
  
  -- Base rewards by rarity with some randomization
  CASE item_rarity
    WHEN 'Common' THEN
      base_reward := 75.0000;
      random_bonus := (RANDOM() * 25.0000); -- 75-100 $Green
    WHEN 'Uncommon' THEN
      base_reward := 125.0000;
      random_bonus := (RANDOM() * 75.0000); -- 125-200 $Green
    WHEN 'Rare' THEN
      base_reward := 250.0000;
      random_bonus := (RANDOM() * 150.0000); -- 250-400 $Green
    WHEN 'Epic' THEN
      base_reward := 500.0000;
      random_bonus := (RANDOM() * 300.0000); -- 500-800 $Green
    WHEN 'Legendary' THEN
      base_reward := 1000.0000;
      random_bonus := (RANDOM() * 500.0000); -- 1000-1500 $Green
    ELSE
      base_reward := 50.0000;
      random_bonus := (RANDOM() * 25.0000); -- Default: 50-75 $Green
  END CASE;
  
  RETURN ROUND(base_reward + random_bonus, 2);
END;
$$ LANGUAGE plpgsql;

-- Create function for plant rewards
CREATE OR REPLACE FUNCTION award_plant_reward(
  p_wallet_address TEXT,
  p_crop_type TEXT,
  p_position_x INTEGER DEFAULT NULL,
  p_position_y INTEGER DEFAULT NULL
) RETURNS DECIMAL(10,4) AS $$
BEGIN
  RETURN award_activity_reward(
    p_wallet_address,
    'plant',
    p_crop_type,
    p_position_x,
    p_position_y
  );
END;
$$ LANGUAGE plpgsql;

-- Create function for crafting rewards
CREATE OR REPLACE FUNCTION award_crafting_reward(
  p_wallet_address TEXT,
  p_item_crafted TEXT
) RETURNS DECIMAL(10,4) AS $$
BEGIN
  RETURN award_activity_reward(
    p_wallet_address,
    'crafting',
    p_item_crafted
  );
END;
$$ LANGUAGE plpgsql;

-- Create function for harvest rewards
CREATE OR REPLACE FUNCTION award_harvest_reward(
  p_wallet_address TEXT,
  p_crop_type TEXT,
  p_position_x INTEGER DEFAULT NULL,
  p_position_y INTEGER DEFAULT NULL
) RETURNS DECIMAL(10,4) AS $$
BEGIN
  RETURN award_activity_reward(
    p_wallet_address,
    'harvesting',
    p_crop_type,
    p_position_x,
    p_position_y
  );
END;
$$ LANGUAGE plpgsql;

-- Grant permissions for the new functions
GRANT EXECUTE ON FUNCTION award_activity_reward(TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION award_activity_reward(TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION award_pickup_reward(TEXT, TEXT, INTEGER, INTEGER) TO anon;
GRANT EXECUTE ON FUNCTION award_pickup_reward(TEXT, TEXT, INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION award_plant_reward(TEXT, TEXT, INTEGER, INTEGER) TO anon;
GRANT EXECUTE ON FUNCTION award_plant_reward(TEXT, TEXT, INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION award_crafting_reward(TEXT, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION award_crafting_reward(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION award_harvest_reward(TEXT, TEXT, INTEGER, INTEGER) TO anon;
GRANT EXECUTE ON FUNCTION award_harvest_reward(TEXT, TEXT, INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION get_item_rarity(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION get_item_rarity(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION calculate_pickup_reward_by_rarity(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION calculate_pickup_reward_by_rarity(TEXT) TO authenticated;