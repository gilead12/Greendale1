-- Temporarily disable distance validation in validate_collection function
-- Keep rate limiting but remove the distance check that's blocking legitimate collections

CREATE OR REPLACE FUNCTION validate_collection(
  p_wallet_address TEXT,
  p_position_x INTEGER,
  p_position_y INTEGER,
  p_item_id TEXT,
  p_quantity INTEGER DEFAULT 1
) RETURNS JSONB AS $$
DECLARE
  v_recent_collections INTEGER;
  v_max_collections_per_minute INTEGER := 60;
  v_validation_result JSONB;
BEGIN
  v_validation_result := jsonb_build_object(
    'valid', true,
    'reason', '',
    'violation_logged', false
  );

  -- 🔧 DISTANCE VALIDATION TEMPORARILY DISABLED
  -- The distance check was blocking legitimate collections
  -- TODO: Re-enable after fixing player position tracking
  
  -- Check collection rate limiting (this is still important)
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
