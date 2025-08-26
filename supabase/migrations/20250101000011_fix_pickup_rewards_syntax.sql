-- ==========================================
-- FIX PICKUP REWARDS SYNTAX ERROR
-- ==========================================
-- This migration fixes the syntax error in the pickup reward function

-- Drop and recreate the function to fix any syntax issues
DROP FUNCTION IF EXISTS award_pickup_reward(TEXT, TEXT, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS get_item_rarity(TEXT);
DROP FUNCTION IF EXISTS calculate_pickup_reward_by_rarity(TEXT);

-- Function to determine item rarity
CREATE OR REPLACE FUNCTION get_item_rarity(p_item_id TEXT)
RETURNS TEXT AS $$
BEGIN
  -- Define rarity based on item ID
  CASE p_item_id
    -- Common items (75-100 $Green)
    WHEN 'wood', 'stone', 'branches', 'branches11', 'grass', 'dirt' THEN
      RETURN 'Common';
    
    -- Uncommon items (125-200 $Green)  
    WHEN 'wheat', 'corn', 'carrot', 'potato', 'coal', 'iron_ore', 'blueberry', 'strawberry' THEN
      RETURN 'Uncommon';
    
    -- Rare items (250-400 $Green)
    WHEN 'gold_ore', 'silver_ore', 'diamond_ore', 'ruby', 'emerald', 'magic_seed', 'ancient_wood' THEN
      RETURN 'Rare';
    
    -- Epic items (500-800 $Green)
    WHEN 'dragon_scale', 'phoenix_feather', 'unicorn_horn', 'mithril_ore', 'starfruit', 'golden_apple' THEN
      RETURN 'Epic';
    
    -- Legendary items (1000-1500 $Green)
    WHEN 'legendary_crystal', 'divine_essence', 'time_shard', 'reality_gem', 'cosmic_dust' THEN
      RETURN 'Legendary';
    
    ELSE
      RETURN 'Common';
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
      random_bonus := (RANDOM() * 25.0000);
    WHEN 'Uncommon' THEN
      base_reward := 125.0000;
      random_bonus := (RANDOM() * 75.0000);
    WHEN 'Rare' THEN
      base_reward := 250.0000;
      random_bonus := (RANDOM() * 150.0000);
    WHEN 'Epic' THEN
      base_reward := 500.0000;
      random_bonus := (RANDOM() * 300.0000);
    WHEN 'Legendary' THEN
      base_reward := 1000.0000;
      random_bonus := (RANDOM() * 500.0000);
    ELSE
      base_reward := 50.0000;
      random_bonus := (RANDOM() * 25.0000);
  END CASE;
  
  RETURN ROUND(base_reward + random_bonus, 2);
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
  -- Validate inputs
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;
  
  IF p_item_id IS NULL OR p_item_id = '' THEN
    RAISE EXCEPTION 'Item ID cannot be empty';
  END IF;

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

-- Grant permissions for the functions
GRANT EXECUTE ON FUNCTION get_item_rarity(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION get_item_rarity(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION calculate_pickup_reward_by_rarity(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION calculate_pickup_reward_by_rarity(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION award_pickup_reward(TEXT, TEXT, INTEGER, INTEGER) TO anon;
GRANT EXECUTE ON FUNCTION award_pickup_reward(TEXT, TEXT, INTEGER, INTEGER) TO authenticated;