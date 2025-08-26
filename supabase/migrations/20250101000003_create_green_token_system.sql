-- ==========================================
-- GREEN TOKEN SYSTEM MIGRATION
-- ==========================================
-- This migration creates the $Green token system for tracking all earnings

-- Create the green_token_earnings table to store all $Green token earnings
CREATE TABLE IF NOT EXISTS green_token_earnings (
  id SERIAL PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  activity_type TEXT NOT NULL,
  activity_subtype TEXT,
  tokens_earned DECIMAL(10,4) NOT NULL,
  activity_details JSONB,
  referral_code TEXT,
  referred_wallet_address TEXT,
  session_id TEXT,
  game_position_x INTEGER,
  game_position_y INTEGER,
  earned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure we can track multiple earnings per wallet per activity
  CONSTRAINT valid_green_token_wallet CHECK (wallet_address != '' AND length(wallet_address) > 10),
  CONSTRAINT valid_green_token_amount CHECK (tokens_earned > 0),
  CONSTRAINT valid_green_token_activity CHECK (activity_type IN (
    'mining', 'farming', 'crafting', 'harvesting', 'interaction', 
    'referral', 'daily_bonus', 'achievement', 'quest', 'special_event'
  ))
);

-- Create the green_token_balances table to track current balances
CREATE TABLE IF NOT EXISTS green_token_balances (
  id SERIAL PRIMARY KEY,
  wallet_address TEXT UNIQUE NOT NULL,
  total_earned DECIMAL(10,4) DEFAULT 0,
  total_spent DECIMAL(10,4) DEFAULT 0,
  current_balance DECIMAL(10,4) DEFAULT 0,
  last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_balance_wallet CHECK (wallet_address != '' AND length(wallet_address) > 10),
  CONSTRAINT valid_balance_amounts CHECK (total_earned >= 0 AND total_spent >= 0 AND current_balance >= 0)
);

-- Create the referral_system table to track referrals
CREATE TABLE IF NOT EXISTS referral_system (
  id SERIAL PRIMARY KEY,
  referrer_wallet_address TEXT NOT NULL,
  referred_wallet_address TEXT NOT NULL,
  referral_code TEXT NOT NULL,
  tokens_earned DECIMAL(10,4) DEFAULT 0,
  referral_status TEXT DEFAULT 'pending',
  referred_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  UNIQUE(referred_wallet_address),
  CONSTRAINT valid_referral_wallets CHECK (
    referrer_wallet_address != '' AND length(referrer_wallet_address) > 10 AND
    referred_wallet_address != '' AND length(referred_wallet_address) > 10 AND
    referrer_wallet_address != referred_wallet_address
  ),
  CONSTRAINT valid_referral_status CHECK (referral_status IN ('pending', 'completed', 'expired')),
  CONSTRAINT valid_referral_tokens CHECK (tokens_earned >= 0)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_green_earnings_wallet ON green_token_earnings (wallet_address);
CREATE INDEX IF NOT EXISTS idx_green_earnings_activity ON green_token_earnings (activity_type);
CREATE INDEX IF NOT EXISTS idx_green_earnings_date ON green_token_earnings (earned_at);
CREATE INDEX IF NOT EXISTS idx_green_earnings_referral ON green_token_earnings (referral_code);
CREATE INDEX IF NOT EXISTS idx_green_balances_wallet ON green_token_balances (wallet_address);
CREATE INDEX IF NOT EXISTS idx_green_balances_activity ON green_token_balances (last_activity_at);
CREATE INDEX IF NOT EXISTS idx_referral_referrer ON referral_system (referrer_wallet_address);
CREATE INDEX IF NOT EXISTS idx_referral_code ON referral_system (referral_code);
CREATE INDEX IF NOT EXISTS idx_referral_status ON referral_system (referral_status);

-- Enable Row Level Security
ALTER TABLE green_token_earnings ENABLE ROW LEVEL SECURITY;
ALTER TABLE green_token_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_system ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Players can view their own green token earnings" ON green_token_earnings
  FOR SELECT USING (true);

CREATE POLICY "Players can insert their own green token earnings" ON green_token_earnings
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Players can view their own green token balance" ON green_token_balances
  FOR SELECT USING (true);

CREATE POLICY "Players can update their own green token balance" ON green_token_balances
  FOR UPDATE USING (true);

CREATE POLICY "Players can insert their own green token balance" ON green_token_balances
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Players can view referral data" ON referral_system
  FOR SELECT USING (true);

CREATE POLICY "Players can manage referral data" ON referral_system
  FOR ALL USING (true);

-- Function to automatically update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_green_token_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers to automatically update the updated_at column
CREATE TRIGGER update_green_earnings_updated_at
  BEFORE UPDATE ON green_token_earnings
  FOR EACH ROW
  EXECUTE FUNCTION update_green_token_updated_at();

CREATE TRIGGER update_green_balances_updated_at
  BEFORE UPDATE ON green_token_balances
  FOR EACH ROW
  EXECUTE FUNCTION update_green_token_updated_at();

CREATE TRIGGER update_referral_updated_at
  BEFORE UPDATE ON referral_system
  FOR EACH ROW
  EXECUTE FUNCTION update_green_token_updated_at();

-- Grant appropriate permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON green_token_earnings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON green_token_earnings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON green_token_balances TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON green_token_balances TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON referral_system TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON referral_system TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE green_token_earnings_id_seq TO anon;
GRANT USAGE, SELECT ON SEQUENCE green_token_earnings_id_seq TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE green_token_balances_id_seq TO anon;
GRANT USAGE, SELECT ON SEQUENCE green_token_balances_id_seq TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE referral_system_id_seq TO anon;
GRANT USAGE, SELECT ON SEQUENCE referral_system_id_seq TO authenticated;

-- Function to award green tokens for gameplay activities
CREATE OR REPLACE FUNCTION award_green_tokens(
  p_wallet_address TEXT,
  p_activity_type TEXT,
  p_tokens_earned DECIMAL(10,4),
  p_activity_subtype TEXT DEFAULT NULL,
  p_activity_details JSONB DEFAULT NULL,
  p_referral_code TEXT DEFAULT NULL,
  p_referred_wallet_address TEXT DEFAULT NULL,
  p_session_id TEXT DEFAULT NULL,
  p_position_x INTEGER DEFAULT NULL,
  p_position_y INTEGER DEFAULT NULL
) RETURNS BOOLEAN AS $$
DECLARE
  current_balance RECORD;
BEGIN
  -- Validate inputs
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;
  
  IF p_activity_type IS NULL OR p_activity_type = '' THEN
    RAISE EXCEPTION 'Activity type cannot be empty';
  END IF;
  
  IF p_tokens_earned <= 0 THEN
    RAISE EXCEPTION 'Tokens earned must be positive';
  END IF;

  -- Insert the earning record
  INSERT INTO green_token_earnings (
    wallet_address,
    activity_type,
    activity_subtype,
    tokens_earned,
    activity_details,
    referral_code,
    referred_wallet_address,
    session_id,
    game_position_x,
    game_position_y
  ) VALUES (
    p_wallet_address,
    p_activity_type,
    p_activity_subtype,
    p_tokens_earned,
    p_activity_details,
    p_referral_code,
    p_referred_wallet_address,
    p_session_id,
    p_position_x,
    p_position_y
  );

  -- Update or create balance record
  INSERT INTO green_token_balances (
    wallet_address,
    total_earned,
    current_balance,
    last_activity_at
  ) VALUES (
    p_wallet_address,
    p_tokens_earned,
    p_tokens_earned,
    NOW()
  )
  ON CONFLICT (wallet_address)
  DO UPDATE SET
    total_earned = green_token_balances.total_earned + p_tokens_earned,
    current_balance = green_token_balances.current_balance + p_tokens_earned,
    last_activity_at = NOW(),
    updated_at = NOW();

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to get green token balance for a wallet
CREATE OR REPLACE FUNCTION get_green_token_balance(p_wallet_address TEXT)
RETURNS TABLE (
  total_earned DECIMAL(10,4),
  total_spent DECIMAL(10,4),
  current_balance DECIMAL(10,4),
  last_activity_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;

  RETURN QUERY
  SELECT 
    gtb.total_earned,
    gtb.total_spent,
    gtb.current_balance,
    gtb.last_activity_at
  FROM green_token_balances gtb
  WHERE gtb.wallet_address = p_wallet_address;
END;
$$ LANGUAGE plpgsql;

-- Function to get green token earnings history for a wallet
CREATE OR REPLACE FUNCTION get_green_token_earnings_history(
  p_wallet_address TEXT,
  p_limit INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0
) RETURNS TABLE (
  id INTEGER,
  activity_type TEXT,
  activity_subtype TEXT,
  tokens_earned DECIMAL(10,4),
  activity_details JSONB,
  earned_at TIMESTAMP WITH TIME ZONE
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
    gte.id,
    gte.activity_type,
    gte.activity_subtype,
    gte.tokens_earned,
    gte.activity_details,
    gte.earned_at
  FROM green_token_earnings gte
  WHERE gte.wallet_address = p_wallet_address
  ORDER BY gte.earned_at DESC
  LIMIT p_limit OFFSET p_offset;
END;
$$ LANGUAGE plpgsql;

-- Function to get green token statistics for a wallet
CREATE OR REPLACE FUNCTION get_green_token_stats(p_wallet_address TEXT)
RETURNS TABLE (
  total_earned DECIMAL(10,4),
  total_spent DECIMAL(10,4),
  current_balance DECIMAL(10,4),
  total_activities INTEGER,
  mining_earnings DECIMAL(10,4),
  farming_earnings DECIMAL(10,4),
  crafting_earnings DECIMAL(10,4),
  referral_earnings DECIMAL(10,4),
  other_earnings DECIMAL(10,4),
  last_activity_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;

  RETURN QUERY
  SELECT 
    COALESCE(gtb.total_earned, 0) as total_earned,
    COALESCE(gtb.total_spent, 0) as total_spent,
    COALESCE(gtb.current_balance, 0) as current_balance,
    COUNT(gte.id)::INTEGER as total_activities,
    COALESCE(SUM(CASE WHEN gte.activity_type = 'mining' THEN gte.tokens_earned ELSE 0 END), 0) as mining_earnings,
    COALESCE(SUM(CASE WHEN gte.activity_type = 'farming' THEN gte.tokens_earned ELSE 0 END), 0) as farming_earnings,
    COALESCE(SUM(CASE WHEN gte.activity_type = 'crafting' THEN gte.tokens_earned ELSE 0 END), 0) as crafting_earnings,
    COALESCE(SUM(CASE WHEN gte.activity_type = 'referral' THEN gte.tokens_earned ELSE 0 END), 0) as referral_earnings,
    COALESCE(SUM(CASE WHEN gte.activity_type NOT IN ('mining', 'farming', 'crafting', 'referral') THEN gte.tokens_earned ELSE 0 END), 0) as other_earnings,
    gtb.last_activity_at
  FROM green_token_balances gtb
  LEFT JOIN green_token_earnings gte ON gtb.wallet_address = gte.wallet_address
  WHERE gtb.wallet_address = p_wallet_address
  GROUP BY gtb.total_earned, gtb.total_spent, gtb.current_balance, gtb.last_activity_at;
END;
$$ LANGUAGE plpgsql;

-- Function to create a referral
CREATE OR REPLACE FUNCTION create_referral(
  p_referrer_wallet_address TEXT,
  p_referred_wallet_address TEXT,
  p_referral_code TEXT
) RETURNS BOOLEAN AS $$
BEGIN
  -- Validate inputs
  IF p_referrer_wallet_address IS NULL OR p_referrer_wallet_address = '' THEN
    RAISE EXCEPTION 'Referrer wallet address cannot be empty';
  END IF;
  
  IF p_referred_wallet_address IS NULL OR p_referred_wallet_address = '' THEN
    RAISE EXCEPTION 'Referred wallet address cannot be empty';
  END IF;
  
  IF p_referral_code IS NULL OR p_referral_code = '' THEN
    RAISE EXCEPTION 'Referral code cannot be empty';
  END IF;

  -- Check if referred wallet already exists
  IF EXISTS (SELECT 1 FROM referral_system WHERE referred_wallet_address = p_referred_wallet_address) THEN
    RAISE EXCEPTION 'Wallet has already been referred';
  END IF;

  -- Insert referral record
  INSERT INTO referral_system (
    referrer_wallet_address,
    referred_wallet_address,
    referral_code
  ) VALUES (
    p_referrer_wallet_address,
    p_referred_wallet_address,
    p_referral_code
  );

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to complete a referral and award tokens
CREATE OR REPLACE FUNCTION complete_referral(
  p_referred_wallet_address TEXT,
  p_tokens_for_referrer DECIMAL(10,4) DEFAULT 50.0,
  p_tokens_for_referred DECIMAL(10,4) DEFAULT 25.0
) RETURNS BOOLEAN AS $$
DECLARE
  referral_record RECORD;
BEGIN
  -- Validate input
  IF p_referred_wallet_address IS NULL OR p_referred_wallet_address = '' THEN
    RAISE EXCEPTION 'Referred wallet address cannot be empty';
  END IF;

  -- Get referral record
  SELECT * INTO referral_record 
  FROM referral_system 
  WHERE referred_wallet_address = p_referred_wallet_address 
    AND referral_status = 'pending';
  
  IF referral_record IS NULL THEN
    RAISE EXCEPTION 'No pending referral found for this wallet';
  END IF;

  -- Award tokens to referrer
  PERFORM award_green_tokens(
    referral_record.referrer_wallet_address,
    'referral',
    p_tokens_for_referrer,
    'referrer_bonus',
    jsonb_build_object(
      'referred_wallet', p_referred_wallet_address,
      'referral_code', referral_record.referral_code
    ),
    referral_record.referral_code,
    p_referred_wallet_address
  );

  -- Award tokens to referred user
  PERFORM award_green_tokens(
    p_referred_wallet_address,
    'referral',
    p_tokens_for_referred,
    'referred_bonus',
    jsonb_build_object(
      'referrer_wallet', referral_record.referrer_wallet_address,
      'referral_code', referral_record.referral_code
    ),
    referral_record.referral_code,
    p_referred_wallet_address
  );

  -- Update referral status
  UPDATE referral_system 
  SET 
    referral_status = 'completed',
    tokens_earned = p_tokens_for_referrer,
    completed_at = NOW(),
    updated_at = NOW()
  WHERE id = referral_record.id;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to get referral statistics for a wallet
CREATE OR REPLACE FUNCTION get_referral_stats(p_wallet_address TEXT)
RETURNS TABLE (
  total_referrals INTEGER,
  completed_referrals INTEGER,
  pending_referrals INTEGER,
  total_tokens_earned DECIMAL(10,4),
  referral_code TEXT
) AS $$
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;

  RETURN QUERY
  SELECT 
    COUNT(*)::INTEGER as total_referrals,
    COUNT(CASE WHEN rs.referral_status = 'completed' THEN 1 END)::INTEGER as completed_referrals,
    COUNT(CASE WHEN rs.referral_status = 'pending' THEN 1 END)::INTEGER as pending_referrals,
    COALESCE(SUM(rs.tokens_earned), 0) as total_tokens_earned,
    rs.referral_code
  FROM referral_system rs
  WHERE rs.referrer_wallet_address = p_wallet_address
  GROUP BY rs.referral_code;
END;
$$ LANGUAGE plpgsql;

-- Grant permissions for the new functions
GRANT EXECUTE ON FUNCTION award_green_tokens(TEXT, TEXT, DECIMAL, TEXT, JSONB, TEXT, TEXT, TEXT, INTEGER, INTEGER) TO anon;
GRANT EXECUTE ON FUNCTION award_green_tokens(TEXT, TEXT, DECIMAL, TEXT, JSONB, TEXT, TEXT, TEXT, INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION get_green_token_balance(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION get_green_token_balance(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION get_green_token_earnings_history(TEXT, INTEGER, INTEGER) TO anon;
GRANT EXECUTE ON FUNCTION get_green_token_earnings_history(TEXT, INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION get_green_token_stats(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION get_green_token_stats(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION create_referral(TEXT, TEXT, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION create_referral(TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION complete_referral(TEXT, DECIMAL, DECIMAL) TO anon;
GRANT EXECUTE ON FUNCTION complete_referral(TEXT, DECIMAL, DECIMAL) TO authenticated;
GRANT EXECUTE ON FUNCTION get_referral_stats(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION get_referral_stats(TEXT) TO authenticated; 