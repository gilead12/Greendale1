-- ==========================================
-- ANTI-CHEAT FUNCTIONS DEPLOYMENT
-- ==========================================

-- Function 1: record_item_collection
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

-- Function 2: get_collection_history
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

-- Function 3: log_anti_cheat_violation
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

-- Function 4: validate_collection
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
  v_player_position_x INTEGER;
  v_player_position_y INTEGER;
  v_distance_threshold INTEGER := 3;
BEGIN
  v_validation_result := jsonb_build_object(
    'valid', true,
    'reason', '',
    'violation_logged', false
  );

  SELECT position_x, position_y INTO v_player_position_x, v_player_position_y
  FROM players 
  WHERE wallet_address = p_wallet_address;

  IF v_player_position_x IS NOT NULL AND v_player_position_y IS NOT NULL THEN
    IF (ABS(v_player_position_x - p_position_x) > v_distance_threshold OR 
        ABS(v_player_position_y - p_position_y) > v_distance_threshold) THEN
      
      v_validation_result := jsonb_build_object(
        'valid', false,
        'reason', 'Collection point too far from player position',
        'violation_logged', true
      );
      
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

-- ==========================================
-- GAME STATE PERSISTENCE FUNCTIONS
-- ==========================================

-- Function 5: save_game_state
CREATE OR REPLACE FUNCTION save_game_state(
  p_wallet_address TEXT,
  p_inventory JSONB,
  p_position JSONB,
  p_stats JSONB DEFAULT NULL
) RETURNS BOOLEAN AS $$
BEGIN
  INSERT INTO game_states (
    wallet_address,
    inventory_data,
    position_data,
    stats_data,
    last_saved
  ) VALUES (
    p_wallet_address,
    p_inventory,
    p_position,
    p_stats,
    NOW()
  )
  ON CONFLICT (wallet_address)
  DO UPDATE SET
    inventory_data = EXCLUDED.inventory_data,
    position_data = EXCLUDED.position_data,
    stats_data = EXCLUDED.stats_data,
    last_saved = EXCLUDED.last_saved;
    
  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error in save_game_state: %', SQLERRM;
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Function 6: load_game_state (moved to separate migration due to return type conflict)
