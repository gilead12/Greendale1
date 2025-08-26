-- ==========================================
-- STAKING APY EARNINGS MIGRATION
-- ==========================================
-- This migration enhances the staking system with APY earnings

-- Create staking_earnings table to track staking rewards
CREATE TABLE IF NOT EXISTS staking_earnings (
  id SERIAL PRIMARY KEY,
  staked_item_id INTEGER NOT NULL REFERENCES staked_items(id) ON DELETE CASCADE,
  wallet_address TEXT NOT NULL,
  item_id TEXT NOT NULL,
  slot_index INTEGER NOT NULL,
  earnings_date DATE NOT NULL DEFAULT CURRENT_DATE,
  apy_rate DECIMAL(5,2) NOT NULL,
  daily_earnings DECIMAL(10,4) NOT NULL,
  total_earned DECIMAL(10,4) NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure one earning record per item per day
  UNIQUE(staked_item_id, earnings_date)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_staking_earnings_wallet ON staking_earnings (wallet_address);
CREATE INDEX IF NOT EXISTS idx_staking_earnings_item ON staking_earnings (staked_item_id);
CREATE INDEX IF NOT EXISTS idx_staking_earnings_date ON staking_earnings (earnings_date);

-- Add constraints
ALTER TABLE staking_earnings 
  ADD CONSTRAINT valid_staking_earnings_wallet_address CHECK (wallet_address != '' AND length(wallet_address) > 10),
  ADD CONSTRAINT valid_staking_earnings_slot_index CHECK (slot_index >= 0 AND slot_index < 100),
  ADD CONSTRAINT valid_staking_earnings_apy CHECK (apy_rate >= 0 AND apy_rate <= 100),
  ADD CONSTRAINT valid_staking_earnings_amount CHECK (daily_earnings >= 0 AND total_earned >= 0);

-- Enable Row Level Security
ALTER TABLE staking_earnings ENABLE ROW LEVEL SECURITY;

-- Create RLS policy for staking earnings
CREATE POLICY "Players can view their own staking earnings" ON staking_earnings
  FOR ALL 
  USING (true)  -- Allow access for now, can be tightened later
  WITH CHECK (true);

-- Grant appropriate permissions
GRANT SELECT, INSERT, UPDATE ON staking_earnings TO anon;
GRANT SELECT, INSERT, UPDATE ON staking_earnings TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE staking_earnings_id_seq TO anon;
GRANT USAGE, SELECT ON SEQUENCE staking_earnings_id_seq TO authenticated;

-- Function to calculate daily staking rewards
CREATE OR REPLACE FUNCTION calculate_daily_staking_reward(
  p_apy_rate DECIMAL(5,2),
  p_base_amount DECIMAL(10,4) DEFAULT 100.0000
) RETURNS DECIMAL(10,4) AS $$
BEGIN
  -- Calculate daily reward: (APY / 365) * base_amount
  -- Base amount can be adjusted based on item rarity/value
  RETURN (p_apy_rate / 365.0) * p_base_amount;
END;
$$ LANGUAGE plpgsql;

-- Function to process daily staking rewards for all active stakes
CREATE OR REPLACE FUNCTION process_daily_staking_rewards()
RETURNS INTEGER AS $$
DECLARE
  stake_record RECORD;
  daily_reward DECIMAL(10,4);
  processed_count INTEGER := 0;
  award_success BOOLEAN;
BEGIN
  -- Process all active staked items
  FOR stake_record IN 
    SELECT 
      si.id,
      si.wallet_address,
      si.item_id,
      si.slot_index,
      si.apy_rate,
      si.rarity,
      si.staked_at
    FROM staked_items si
    WHERE si.is_active = TRUE
      AND si.staked_at < CURRENT_DATE -- Only process items staked before today
  LOOP
    -- Check if already processed today
    IF NOT EXISTS (
      SELECT 1 FROM staking_earnings 
      WHERE staked_item_id = stake_record.id 
        AND earnings_date = CURRENT_DATE
    ) THEN
      -- Calculate daily reward based on APY and item rarity
      daily_reward := calculate_daily_staking_reward(
        stake_record.apy_rate,
        CASE stake_record.rarity
          WHEN 'Common' THEN 100.0000
          WHEN 'Uncommon' THEN 150.0000
          WHEN 'Rare' THEN 200.0000
          WHEN 'Epic' THEN 300.0000
          WHEN 'Legendary' THEN 500.0000
          ELSE 100.0000
        END
      );

      -- Insert staking earnings record
      INSERT INTO staking_earnings (
        staked_item_id,
        wallet_address,
        item_id,
        slot_index,
        earnings_date,
        apy_rate,
        daily_earnings,
        total_earned
      ) VALUES (
        stake_record.id,
        stake_record.wallet_address,
        stake_record.item_id,
        stake_record.slot_index,
        CURRENT_DATE,
        stake_record.apy_rate,
        daily_reward,
        daily_reward
      );

      -- Award green tokens for staking reward
      SELECT award_green_tokens(
        stake_record.wallet_address,
        'staking_reward',
        daily_reward,
        stake_record.item_id,
        jsonb_build_object(
          'staked_item_id', stake_record.id,
          'item_id', stake_record.item_id,
          'slot_index', stake_record.slot_index,
          'apy_rate', stake_record.apy_rate,
          'rarity', stake_record.rarity,
          'reward_type', 'daily_staking_apy',
          'earnings_date', CURRENT_DATE
        )
      ) INTO award_success;

      IF award_success THEN
        processed_count := processed_count + 1;
      END IF;
    END IF;
  END LOOP;

  RETURN processed_count;
END;
$$ LANGUAGE plpgsql;

-- Function to get staking earnings for a wallet
CREATE OR REPLACE FUNCTION get_staking_earnings(
  p_wallet_address TEXT,
  p_limit INTEGER DEFAULT 30
) RETURNS TABLE (
  item_id TEXT,
  slot_index INTEGER,
  earnings_date DATE,
  apy_rate DECIMAL(5,2),
  daily_earnings DECIMAL(10,4),
  total_earned DECIMAL(10,4)
) AS $$
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;
  
  IF p_limit < 1 OR p_limit > 365 THEN
    RAISE EXCEPTION 'Limit must be between 1 and 365';
  END IF;

  RETURN QUERY
  SELECT 
    se.item_id,
    se.slot_index,
    se.earnings_date,
    se.apy_rate,
    se.daily_earnings,
    se.total_earned
  FROM staking_earnings se
  WHERE se.wallet_address = p_wallet_address
  ORDER BY se.earnings_date DESC, se.created_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to get total staking earnings summary
CREATE OR REPLACE FUNCTION get_staking_earnings_summary(p_wallet_address TEXT)
RETURNS TABLE (
  total_daily_earnings DECIMAL(10,4),
  total_lifetime_earnings DECIMAL(10,4),
  active_stakes_count INTEGER,
  average_apy DECIMAL(5,2),
  highest_earning_item TEXT
) AS $$
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;

  RETURN QUERY
  SELECT 
    COALESCE(SUM(se.daily_earnings), 0) as total_daily_earnings,
    COALESCE(SUM(se.total_earned), 0) as total_lifetime_earnings,
    COUNT(DISTINCT si.id)::INTEGER as active_stakes_count,
    COALESCE(AVG(si.apy_rate), 0) as average_apy,
    (
      SELECT se2.item_id 
      FROM staking_earnings se2 
      WHERE se2.wallet_address = p_wallet_address 
      GROUP BY se2.item_id 
      ORDER BY SUM(se2.total_earned) DESC 
      LIMIT 1
    ) as highest_earning_item
  FROM staked_items si
  LEFT JOIN staking_earnings se ON si.id = se.staked_item_id 
    AND se.earnings_date = CURRENT_DATE
  WHERE si.wallet_address = p_wallet_address 
    AND si.is_active = TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to manually trigger staking rewards (for testing)
CREATE OR REPLACE FUNCTION claim_staking_rewards(p_wallet_address TEXT)
RETURNS INTEGER AS $$
DECLARE
  processed_count INTEGER;
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;

  -- Process staking rewards for this wallet
  SELECT COUNT(*) INTO processed_count
  FROM staked_items si
  WHERE si.wallet_address = p_wallet_address 
    AND si.is_active = TRUE
    AND si.staked_at < CURRENT_DATE
    AND NOT EXISTS (
      SELECT 1 FROM staking_earnings se
      WHERE se.staked_item_id = si.id 
        AND se.earnings_date = CURRENT_DATE
    );

  -- Process the rewards
  PERFORM process_daily_staking_rewards();

  RETURN processed_count;
END;
$$ LANGUAGE plpgsql;

-- Grant permissions for the new functions
GRANT EXECUTE ON FUNCTION calculate_daily_staking_reward(DECIMAL, DECIMAL) TO anon;
GRANT EXECUTE ON FUNCTION calculate_daily_staking_reward(DECIMAL, DECIMAL) TO authenticated;
GRANT EXECUTE ON FUNCTION process_daily_staking_rewards() TO anon;
GRANT EXECUTE ON FUNCTION process_daily_staking_rewards() TO authenticated;
GRANT EXECUTE ON FUNCTION get_staking_earnings(TEXT, INTEGER) TO anon;
GRANT EXECUTE ON FUNCTION get_staking_earnings(TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION get_staking_earnings_summary(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION get_staking_earnings_summary(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION claim_staking_rewards(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION claim_staking_rewards(TEXT) TO authenticated;