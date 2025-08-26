-- ==========================================
-- ANTI-CHEAT SYSTEM TABLES AND FUNCTIONS
-- ==========================================
-- These tables are required for the collection validation system

-- Create collected_items table
CREATE TABLE IF NOT EXISTS collected_items (
    id BIGSERIAL PRIMARY KEY,
    wallet_address TEXT NOT NULL,
    layer_name TEXT NOT NULL,
    position_x INTEGER NOT NULL,
    position_y INTEGER NOT NULL,
    tile_id INTEGER NOT NULL,
    item_id TEXT NOT NULL,
    quantity_collected INTEGER NOT NULL DEFAULT 1,
    collected_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Foreign key to players table
    CONSTRAINT fk_collected_items_wallet FOREIGN KEY (wallet_address) REFERENCES players(wallet_address) ON DELETE CASCADE
);

-- Create indexes for collected_items
CREATE INDEX IF NOT EXISTS idx_collected_items_wallet ON collected_items(wallet_address);
CREATE INDEX IF NOT EXISTS idx_collected_items_time ON collected_items(collected_at DESC);
CREATE INDEX IF NOT EXISTS idx_collected_items_position ON collected_items(position_x, position_y);

-- Create anti_cheat_violations table
CREATE TABLE IF NOT EXISTS anti_cheat_violations (
    id BIGSERIAL PRIMARY KEY,
    wallet_address TEXT NOT NULL,
    violation_type VARCHAR(50) NOT NULL,
    details JSONB NOT NULL,
    detected_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    severity VARCHAR(10) DEFAULT 'LOW' CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH')),
    reviewed BOOLEAN DEFAULT FALSE,
    reviewed_by TEXT,
    reviewed_at TIMESTAMP WITH TIME ZONE,
    
    -- Foreign key to players table
    CONSTRAINT fk_anti_cheat_violations_wallet FOREIGN KEY (wallet_address) REFERENCES players(wallet_address) ON DELETE CASCADE
);

-- Create indexes for anti_cheat_violations
CREATE INDEX IF NOT EXISTS idx_violations_wallet ON anti_cheat_violations(wallet_address);
CREATE INDEX IF NOT EXISTS idx_violations_type ON anti_cheat_violations(violation_type);
CREATE INDEX IF NOT EXISTS idx_violations_severity ON anti_cheat_violations(severity);
CREATE INDEX IF NOT EXISTS idx_violations_time ON anti_cheat_violations(detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_violations_unreviewed ON anti_cheat_violations(reviewed) WHERE reviewed = FALSE;

-- Create data_audit_log table (if not exists)
CREATE TABLE IF NOT EXISTS data_audit_log (
    id BIGSERIAL PRIMARY KEY,
    table_name TEXT NOT NULL,
    operation VARCHAR(10) NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
    wallet_address TEXT,
    old_data JSONB,
    new_data JSONB,
    change_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    function_name TEXT,
    session_info JSONB
);

-- Create indexes for data_audit_log
CREATE INDEX IF NOT EXISTS idx_audit_log_table ON data_audit_log(table_name);
CREATE INDEX IF NOT EXISTS idx_audit_log_operation ON data_audit_log(operation);
CREATE INDEX IF NOT EXISTS idx_audit_log_wallet ON data_audit_log(wallet_address);
CREATE INDEX IF NOT EXISTS idx_audit_log_time ON data_audit_log(change_timestamp DESC);

-- ==========================================
-- ANTI-CHEAT FUNCTIONS
-- ==========================================

-- Function to record item collection
CREATE OR REPLACE FUNCTION record_item_collection(
  p_wallet_address TEXT,
  p_layer_name TEXT,
  p_position_x INTEGER,
  p_position_y INTEGER,
  p_tile_id INTEGER,
  p_item_id TEXT,
  p_quantity INTEGER DEFAULT 1
) RETURNS BOOLEAN AS $$
BEGIN
  INSERT INTO collected_items (
    wallet_address,
    layer_name,
    position_x,
    position_y,
    tile_id,
    item_id,
    quantity_collected,
    collected_at
  ) VALUES (
    p_wallet_address,
    p_layer_name,
    p_position_x,
    p_position_y,
    p_tile_id,
    p_item_id,
    p_quantity,
    NOW()
  );
    
  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error in record_item_collection: %', SQLERRM;
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Function to validate item collection (anti-cheat)
CREATE OR REPLACE FUNCTION validate_collection(
  p_wallet_address TEXT,
  p_position_x INTEGER,
  p_position_y INTEGER,
  p_item_id TEXT,
  p_quantity INTEGER DEFAULT 1
) RETURNS JSONB AS $$
DECLARE
  v_recent_collections INTEGER;
  v_max_collections_per_minute INTEGER := 60; -- Max 60 items per minute
  v_validation_result JSONB;
  v_player_position_x INTEGER;
  v_player_position_y INTEGER;
  v_distance_threshold INTEGER := 3; -- Max 3 tiles away from player
BEGIN
  -- Initialize result
  v_validation_result := jsonb_build_object(
    'valid', true,
    'reason', '',
    'violation_logged', false
  );

  -- Get player's current position
  SELECT position_x, position_y INTO v_player_position_x, v_player_position_y
  FROM players 
  WHERE wallet_address = p_wallet_address;

  -- Check if player position is too far from collection point
  IF v_player_position_x IS NOT NULL AND v_player_position_y IS NOT NULL THEN
    IF (ABS(v_player_position_x - p_position_x) > v_distance_threshold OR 
        ABS(v_player_position_y - p_position_y) > v_distance_threshold) THEN
      
      v_validation_result := jsonb_build_object(
        'valid', false,
        'reason', 'Collection point too far from player position',
        'violation_logged', true
      );
      
      -- Log the violation
      PERFORM log_anti_cheat_violation(
        p_wallet_address,
        'TELEPORT_COLLECTION',
        jsonb_build_object(
          'player_position', jsonb_build_object('x', v_player_position_x, 'y', v_player_position_y),
          'collection_position', jsonb_build_object('x', p_position_x, 'y', p_position_y),
          'item_id', p_item_id,
          'quantity', p_quantity,
          'distance', GREATEST(ABS(v_player_position_x - p_position_x), ABS(v_player_position_y - p_position_y))
        )
      );
      
      RETURN v_validation_result;
    END IF;
  END IF;

  -- Check collection rate (anti-spam)
  SELECT COUNT(*) INTO v_recent_collections
  FROM collected_items
  WHERE wallet_address = p_wallet_address
    AND collected_at > NOW() - INTERVAL '1 minute';

  IF v_recent_collections >= v_max_collections_per_minute THEN
    v_validation_result := jsonb_build_object(
      'valid', false,
      'reason', 'Collection rate too high',
      'violation_logged', true
    );
    
    -- Log the violation
    PERFORM log_anti_cheat_violation(
      p_wallet_address,
      'COLLECTION_RATE_LIMIT',
      jsonb_build_object(
        'recent_collections', v_recent_collections,
        'attempted_quantity', p_quantity,
        'max_per_minute', v_max_collections_per_minute,
        'item_id', p_item_id,
        'position', jsonb_build_object('x', p_position_x, 'y', p_position_y)
      )
    );
  END IF;

  RETURN v_validation_result;
END;
$$ LANGUAGE plpgsql;

-- Function to log anti-cheat violations
CREATE OR REPLACE FUNCTION log_anti_cheat_violation(
  p_wallet_address TEXT,
  p_violation_type TEXT,
  p_details JSONB
) RETURNS BOOLEAN AS $$
BEGIN
  INSERT INTO anti_cheat_violations (
    wallet_address,
    violation_type,
    details,
    detected_at,
    severity
  ) VALUES (
    p_wallet_address,
    p_violation_type,
    p_details,
    NOW(),
    CASE 
      WHEN p_violation_type IN ('TELEPORT_COLLECTION', 'IMPOSSIBLE_SPEED') THEN 'HIGH'
      WHEN p_violation_type IN ('COLLECTION_RATE_LIMIT', 'DUPLICATE_ACTION') THEN 'MEDIUM'
      ELSE 'LOW'
    END
  );
    
  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error in log_anti_cheat_violation: %', SQLERRM;
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Function to get collection history
CREATE OR REPLACE FUNCTION get_collection_history(
  p_wallet_address TEXT,
  p_limit INTEGER DEFAULT 50
) RETURNS TABLE(
  id BIGINT,
  layer_name TEXT,
  position_x INTEGER,
  position_y INTEGER,
  tile_id INTEGER,
  item_id TEXT,
  quantity_collected INTEGER,
  collected_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ci.id,
    ci.layer_name,
    ci.position_x,
    ci.position_y,
    ci.tile_id,
    ci.item_id,
    ci.quantity_collected,
    ci.collected_at
  FROM collected_items ci
  WHERE ci.wallet_address = p_wallet_address
  ORDER BY ci.collected_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to get anti-cheat violations
CREATE OR REPLACE FUNCTION get_anti_cheat_violations(
  p_wallet_address TEXT DEFAULT NULL,
  p_severity TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 100
) RETURNS TABLE(
  id BIGINT,
  wallet_address TEXT,
  violation_type TEXT,
  details JSONB,
  detected_at TIMESTAMP WITH TIME ZONE,
  severity TEXT,
  reviewed BOOLEAN,
  reviewed_by TEXT,
  reviewed_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    acv.id,
    acv.wallet_address,
    acv.violation_type,
    acv.details,
    acv.detected_at,
    acv.severity,
    acv.reviewed,
    acv.reviewed_by,
    acv.reviewed_at
  FROM anti_cheat_violations acv
  WHERE (p_wallet_address IS NULL OR acv.wallet_address = p_wallet_address)
    AND (p_severity IS NULL OR acv.severity = p_severity)
  ORDER BY acv.detected_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to get audit logs
CREATE OR REPLACE FUNCTION get_audit_logs(
  p_wallet_address TEXT DEFAULT NULL,
  p_table_name TEXT DEFAULT NULL,
  p_operation TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 100
) RETURNS TABLE(
  id BIGINT,
  table_name TEXT,
  operation TEXT,
  wallet_address TEXT,
  old_data JSONB,
  new_data JSONB,
  change_timestamp TIMESTAMP WITH TIME ZONE,
  function_name TEXT,
  session_info JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    dal.id,
    dal.table_name,
    dal.operation,
    dal.wallet_address,
    dal.old_data,
    dal.new_data,
    dal.change_timestamp,
    dal.function_name,
    dal.session_info
  FROM data_audit_log dal
  WHERE (p_wallet_address IS NULL OR dal.wallet_address = p_wallet_address)
    AND (p_table_name IS NULL OR dal.table_name = p_table_name)
    AND (p_operation IS NULL OR dal.operation = p_operation)
  ORDER BY dal.change_timestamp DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to get collection analytics
CREATE OR REPLACE FUNCTION get_collection_analytics(
  p_wallet_address TEXT DEFAULT NULL,
  p_hours INTEGER DEFAULT 24
) RETURNS TABLE(
  item_id TEXT,
  total_collected INTEGER,
  unique_locations INTEGER,
  first_collection TIMESTAMP WITH TIME ZONE,
  last_collection TIMESTAMP WITH TIME ZONE,
  collections_per_hour NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ci.item_id,
    SUM(ci.quantity_collected)::INTEGER as total_collected,
    COUNT(DISTINCT (ci.position_x || ',' || ci.position_y))::INTEGER as unique_locations,
    MIN(ci.collected_at) as first_collection,
    MAX(ci.collected_at) as last_collection,
    ROUND(COUNT(*)::NUMERIC / GREATEST(p_hours, 1), 2) as collections_per_hour
  FROM collected_items ci
  WHERE (p_wallet_address IS NULL OR ci.wallet_address = p_wallet_address)
    AND ci.collected_at > NOW() - (p_hours || ' hours')::INTERVAL
  GROUP BY ci.item_id
  ORDER BY total_collected DESC;
END;
$$ LANGUAGE plpgsql;
