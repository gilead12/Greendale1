-- ==========================================
-- DAILY LOGIN REWARDS MIGRATION
-- ==========================================
-- This migration creates the daily login reward system

-- Create daily_login_rewards table to track daily logins
CREATE TABLE IF NOT EXISTS daily_login_rewards (
  id SERIAL PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  login_date DATE NOT NULL,
  reward_amount DECIMAL(10,4) DEFAULT 100.0000,
  claimed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure one reward per day per wallet
  UNIQUE(wallet_address, login_date)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_daily_login_wallet ON daily_login_rewards (wallet_address);
CREATE INDEX IF NOT EXISTS idx_daily_login_date ON daily_login_rewards (login_date);
CREATE INDEX IF NOT EXISTS idx_daily_login_wallet_date ON daily_login_rewards (wallet_address, login_date);

-- Add constraints
ALTER TABLE daily_login_rewards 
  ADD CONSTRAINT valid_daily_login_wallet_address CHECK (wallet_address != '' AND length(wallet_address) > 10),
  ADD CONSTRAINT valid_daily_login_reward_amount CHECK (reward_amount > 0);

-- Enable Row Level Security
ALTER TABLE daily_login_rewards ENABLE ROW LEVEL SECURITY;

-- Create RLS policy for daily login rewards
CREATE POLICY "Players can view their own daily login rewards" ON daily_login_rewards
  FOR ALL 
  USING (true)  -- Allow access for now, can be tightened later
  WITH CHECK (true);

-- Grant appropriate permissions
GRANT SELECT, INSERT, UPDATE ON daily_login_rewards TO anon;
GRANT SELECT, INSERT, UPDATE ON daily_login_rewards TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE daily_login_rewards_id_seq TO anon;
GRANT USAGE, SELECT ON SEQUENCE daily_login_rewards_id_seq TO authenticated;

-- Function to check if user can claim daily reward
CREATE OR REPLACE FUNCTION can_claim_daily_reward(p_wallet_address TEXT)
RETURNS BOOLEAN AS $$
DECLARE
  today_claim RECORD;
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RETURN FALSE;
  END IF;

  -- Check if user already claimed today's reward
  SELECT * INTO today_claim 
  FROM daily_login_rewards 
  WHERE wallet_address = p_wallet_address 
    AND login_date = CURRENT_DATE;
  
  -- Return true if no claim found for today
  RETURN today_claim IS NULL;
END;
$$ LANGUAGE plpgsql;

-- Function to claim daily login reward
CREATE OR REPLACE FUNCTION claim_daily_login_reward(
  p_wallet_address TEXT,
  p_reward_amount DECIMAL(10,4) DEFAULT 100.0000
) RETURNS BOOLEAN AS $$
DECLARE
  today_claim RECORD;
  award_success BOOLEAN;
BEGIN
  -- Validate inputs
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;
  
  IF p_reward_amount <= 0 THEN
    RAISE EXCEPTION 'Reward amount must be positive';
  END IF;

  -- Check if user already claimed today's reward
  SELECT * INTO today_claim 
  FROM daily_login_rewards 
  WHERE wallet_address = p_wallet_address 
    AND login_date = CURRENT_DATE;
  
  IF today_claim IS NOT NULL THEN
    RAISE EXCEPTION 'Daily reward already claimed for today';
  END IF;

  -- Insert daily login reward record
  INSERT INTO daily_login_rewards (
    wallet_address,
    login_date,
    reward_amount,
    claimed_at
  ) VALUES (
    p_wallet_address,
    CURRENT_DATE,
    p_reward_amount,
    NOW()
  );

  -- Award green tokens using existing function
  SELECT award_green_tokens(
    p_wallet_address,
    'daily_bonus',
    p_reward_amount,
    'daily_login',
    jsonb_build_object(
      'login_date', CURRENT_DATE,
      'reward_type', 'daily_login_bonus'
    )
  ) INTO award_success;

  IF NOT award_success THEN
    RAISE EXCEPTION 'Failed to award green tokens for daily login';
  END IF;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to get daily login streak for a wallet
CREATE OR REPLACE FUNCTION get_daily_login_streak(p_wallet_address TEXT)
RETURNS TABLE (
  current_streak INTEGER,
  total_logins INTEGER,
  last_login_date DATE,
  can_claim_today BOOLEAN
) AS $$
DECLARE
  streak_count INTEGER := 0;
  check_date DATE := CURRENT_DATE;
  total_count INTEGER := 0;
  last_date DATE;
  can_claim BOOLEAN;
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;

  -- Get total login count
  SELECT COUNT(*) INTO total_count
  FROM daily_login_rewards
  WHERE wallet_address = p_wallet_address;

  -- Get last login date
  SELECT MAX(login_date) INTO last_date
  FROM daily_login_rewards
  WHERE wallet_address = p_wallet_address;

  -- Check if can claim today
  SELECT can_claim_daily_reward(p_wallet_address) INTO can_claim;

  -- Calculate current streak
  WHILE EXISTS (
    SELECT 1 FROM daily_login_rewards 
    WHERE wallet_address = p_wallet_address 
      AND login_date = check_date
  ) LOOP
    streak_count := streak_count + 1;
    check_date := check_date - INTERVAL '1 day';
  END LOOP;

  RETURN QUERY
  SELECT 
    streak_count as current_streak,
    total_count as total_logins,
    last_date as last_login_date,
    can_claim as can_claim_today;
END;
$$ LANGUAGE plpgsql;

-- Function to get daily login history for a wallet
CREATE OR REPLACE FUNCTION get_daily_login_history(
  p_wallet_address TEXT, 
  p_limit INTEGER DEFAULT 30
) RETURNS TABLE (
  login_date DATE,
  reward_amount DECIMAL(10,4),
  claimed_at TIMESTAMP WITH TIME ZONE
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
    dlr.login_date,
    dlr.reward_amount,
    dlr.claimed_at
  FROM daily_login_rewards dlr
  WHERE dlr.wallet_address = p_wallet_address
  ORDER BY dlr.login_date DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Grant permissions for the new functions
GRANT EXECUTE ON FUNCTION can_claim_daily_reward(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION can_claim_daily_reward(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION claim_daily_login_reward(TEXT, DECIMAL) TO anon;
GRANT EXECUTE ON FUNCTION claim_daily_login_reward(TEXT, DECIMAL) TO authenticated;
GRANT EXECUTE ON FUNCTION get_daily_login_streak(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION get_daily_login_streak(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION get_daily_login_history(TEXT, INTEGER) TO anon;
GRANT EXECUTE ON FUNCTION get_daily_login_history(TEXT, INTEGER) TO authenticated;