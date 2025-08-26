-- ==========================================
-- STAKING SYSTEM MIGRATION
-- ==========================================
-- This migration creates the staking system for player profile staking

-- Create the staked_items table to store player staking data
CREATE TABLE IF NOT EXISTS staked_items (
  id SERIAL PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  item_id TEXT NOT NULL,
  slot_index INTEGER NOT NULL,
  staked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  unstaked_at TIMESTAMP WITH TIME ZONE NULL,
  is_active BOOLEAN DEFAULT TRUE,
  apy_rate DECIMAL(5,2) DEFAULT 5.00,
  rarity TEXT DEFAULT 'Common',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure unique active staking per item slot per wallet
  UNIQUE(wallet_address, slot_index, item_id, is_active)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_staked_items_wallet ON staked_items (wallet_address);
CREATE INDEX IF NOT EXISTS idx_staked_items_active ON staked_items (wallet_address, is_active);
CREATE INDEX IF NOT EXISTS idx_staked_items_staked_at ON staked_items (staked_at);
CREATE INDEX IF NOT EXISTS idx_staked_items_item ON staked_items (item_id);

-- Add constraints
ALTER TABLE staked_items 
  ADD CONSTRAINT valid_staking_wallet_address CHECK (wallet_address != '' AND length(wallet_address) > 10),
  ADD CONSTRAINT valid_staking_slot_index CHECK (slot_index >= 0 AND slot_index < 100),
  ADD CONSTRAINT valid_staking_apy CHECK (apy_rate >= 0 AND apy_rate <= 100),
  ADD CONSTRAINT valid_staking_rarity CHECK (rarity IN ('Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'));

-- Enable Row Level Security
ALTER TABLE staked_items ENABLE ROW LEVEL SECURITY;

-- Create RLS policy for staking operations
CREATE POLICY "Players can manage their own staked items" ON staked_items
  FOR ALL 
  USING (true)  -- Allow access for now, can be tightened later
  WITH CHECK (true);

-- Function to automatically update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_staked_items_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically update the updated_at column
CREATE TRIGGER update_staked_items_updated_at
  BEFORE UPDATE ON staked_items
  FOR EACH ROW
  EXECUTE FUNCTION update_staked_items_updated_at();

-- Grant appropriate permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON staked_items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON staked_items TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE staked_items_id_seq TO anon;
GRANT USAGE, SELECT ON SEQUENCE staked_items_id_seq TO authenticated;

-- Function to stake an item
CREATE OR REPLACE FUNCTION stake_item(
  p_wallet_address TEXT,
  p_item_id TEXT,
  p_slot_index INTEGER,
  p_apy_rate DECIMAL(5,2) DEFAULT 5.00,
  p_rarity TEXT DEFAULT 'Common'
) RETURNS BOOLEAN AS $$
DECLARE
  existing_stake RECORD;
BEGIN
  -- Validate inputs
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;
  
  IF p_item_id IS NULL OR p_item_id = '' THEN
    RAISE EXCEPTION 'Item ID cannot be empty';
  END IF;
  
  IF p_slot_index < 0 OR p_slot_index >= 100 THEN
    RAISE EXCEPTION 'Slot index must be between 0 and 99';
  END IF;

  -- Check if item is already staked in this slot
  SELECT * INTO existing_stake 
  FROM staked_items 
  WHERE wallet_address = p_wallet_address 
    AND slot_index = p_slot_index 
    AND item_id = p_item_id 
    AND is_active = TRUE;
  
  IF existing_stake IS NOT NULL THEN
    RAISE EXCEPTION 'Item is already staked in this slot';
  END IF;

  -- Insert new staking record
  INSERT INTO staked_items (
    wallet_address,
    item_id,
    slot_index,
    apy_rate,
    rarity,
    staked_at,
    is_active
  ) VALUES (
    p_wallet_address,
    p_item_id,
    p_slot_index,
    p_apy_rate,
    p_rarity,
    NOW(),
    TRUE
  );

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to unstake an item
CREATE OR REPLACE FUNCTION unstake_item(
  p_wallet_address TEXT,
  p_item_id TEXT,
  p_slot_index INTEGER
) RETURNS BOOLEAN AS $$
DECLARE
  staking_record RECORD;
BEGIN
  -- Validate inputs
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;
  
  IF p_item_id IS NULL OR p_item_id = '' THEN
    RAISE EXCEPTION 'Item ID cannot be empty';
  END IF;
  
  IF p_slot_index < 0 OR p_slot_index >= 100 THEN
    RAISE EXCEPTION 'Slot index must be between 0 and 99';
  END IF;

  -- Find the active staking record
  SELECT * INTO staking_record 
  FROM staked_items 
  WHERE wallet_address = p_wallet_address 
    AND item_id = p_item_id 
    AND slot_index = p_slot_index 
    AND is_active = TRUE;
  
  IF staking_record IS NULL THEN
    RAISE EXCEPTION 'No active staking found for this item';
  END IF;

  -- Update the staking record to mark as unstaked
  UPDATE staked_items 
  SET 
    is_active = FALSE,
    unstaked_at = NOW(),
    updated_at = NOW()
  WHERE id = staking_record.id;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to get all active staked items for a wallet
CREATE OR REPLACE FUNCTION get_active_staked_items(p_wallet_address TEXT)
RETURNS TABLE (
  id INTEGER,
  item_id TEXT,
  slot_index INTEGER,
  staked_at TIMESTAMP WITH TIME ZONE,
  apy_rate DECIMAL(5,2),
  rarity TEXT,
  days_staked INTEGER
) AS $$
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;

  RETURN QUERY
  SELECT 
    si.id,
    si.item_id,
    si.slot_index,
    si.staked_at,
    si.apy_rate,
    si.rarity,
    EXTRACT(DAY FROM (NOW() - si.staked_at))::INTEGER as days_staked
  FROM staked_items si
  WHERE si.wallet_address = p_wallet_address 
    AND si.is_active = TRUE
  ORDER BY si.staked_at DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to get staking statistics for a wallet
CREATE OR REPLACE FUNCTION get_staking_stats(p_wallet_address TEXT)
RETURNS TABLE (
  total_staked_items INTEGER,
  total_apy DECIMAL(10,2),
  average_apy DECIMAL(5,2),
  total_days_staked INTEGER,
  total_rewards_earned DECIMAL(10,2)
) AS $$
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;

  RETURN QUERY
  SELECT 
    COUNT(*)::INTEGER as total_staked_items,
    SUM(si.apy_rate) as total_apy,
    AVG(si.apy_rate) as average_apy,
    SUM(EXTRACT(DAY FROM (NOW() - si.staked_at)))::INTEGER as total_days_staked,
    SUM(si.apy_rate * EXTRACT(DAY FROM (NOW() - si.staked_at)) / 365.0) as total_rewards_earned
  FROM staked_items si
  WHERE si.wallet_address = p_wallet_address 
    AND si.is_active = TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to get staking history for a wallet
CREATE OR REPLACE FUNCTION get_staking_history(p_wallet_address TEXT, p_limit INTEGER DEFAULT 50)
RETURNS TABLE (
  id INTEGER,
  item_id TEXT,
  slot_index INTEGER,
  staked_at TIMESTAMP WITH TIME ZONE,
  unstaked_at TIMESTAMP WITH TIME ZONE,
  apy_rate DECIMAL(5,2),
  rarity TEXT,
  is_active BOOLEAN,
  days_staked INTEGER
) AS $$
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;
  
  IF p_limit < 1 OR p_limit > 1000 THEN
    RAISE EXCEPTION 'Limit must be between 1 and 1000';
  END IF;

  RETURN QUERY
  SELECT 
    si.id,
    si.item_id,
    si.slot_index,
    si.staked_at,
    si.unstaked_at,
    si.apy_rate,
    si.rarity,
    si.is_active,
    CASE 
      WHEN si.is_active THEN EXTRACT(DAY FROM (NOW() - si.staked_at))::INTEGER
      ELSE EXTRACT(DAY FROM (si.unstaked_at - si.staked_at))::INTEGER
    END as days_staked
  FROM staked_items si
  WHERE si.wallet_address = p_wallet_address
  ORDER BY si.staked_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate rewards for a staked item
CREATE OR REPLACE FUNCTION calculate_staking_rewards(
  p_wallet_address TEXT,
  p_item_id TEXT,
  p_slot_index INTEGER
) RETURNS TABLE (
  item_id TEXT,
  apy_rate DECIMAL(5,2),
  days_staked INTEGER,
  rewards_earned DECIMAL(10,4)
) AS $$
DECLARE
  staking_record RECORD;
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;

  -- Find the active staking record
  SELECT * INTO staking_record 
  FROM staked_items 
  WHERE wallet_address = p_wallet_address 
    AND item_id = p_item_id 
    AND slot_index = p_slot_index 
    AND is_active = TRUE;
  
  IF staking_record IS NULL THEN
    RAISE EXCEPTION 'No active staking found for this item';
  END IF;

  RETURN QUERY
  SELECT 
    staking_record.item_id,
    staking_record.apy_rate,
    EXTRACT(DAY FROM (NOW() - staking_record.staked_at))::INTEGER as days_staked,
    (staking_record.apy_rate * EXTRACT(DAY FROM (NOW() - staking_record.staked_at)) / 365.0) as rewards_earned;
END;
$$ LANGUAGE plpgsql;

-- Grant permissions for the new functions
GRANT EXECUTE ON FUNCTION stake_item(TEXT, TEXT, INTEGER, DECIMAL, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION stake_item(TEXT, TEXT, INTEGER, DECIMAL, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION unstake_item(TEXT, TEXT, INTEGER) TO anon;
GRANT EXECUTE ON FUNCTION unstake_item(TEXT, TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION get_active_staked_items(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION get_active_staked_items(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION get_staking_stats(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION get_staking_stats(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION get_staking_history(TEXT, INTEGER) TO anon;
GRANT EXECUTE ON FUNCTION get_staking_history(TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION calculate_staking_rewards(TEXT, TEXT, INTEGER) TO anon;
GRANT EXECUTE ON FUNCTION calculate_staking_rewards(TEXT, TEXT, INTEGER) TO authenticated; 