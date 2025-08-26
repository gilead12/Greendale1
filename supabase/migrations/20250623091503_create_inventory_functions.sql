-- ==========================================
-- ESSENTIAL FUNCTIONS FOR INVENTORY SYNC
-- ==========================================
-- These functions are required for the inventory sync system to work

-- Function to save complete game state
CREATE OR REPLACE FUNCTION save_game_state(
  p_wallet_address TEXT,
  p_save_data JSONB
) RETURNS BOOLEAN AS $$
DECLARE
  v_inventory_data JSONB;
  v_farming_data JSONB;
  v_map_changes JSONB;
  v_player_data JSONB;
  inventory_item JSONB;
  farming_item JSONB;
  map_item JSONB;
BEGIN
  -- Extract data from save_data
  v_player_data := p_save_data->'player';
  v_inventory_data := p_save_data->'inventory';
  v_farming_data := p_save_data->'farming';
  v_map_changes := p_save_data->'mapChanges';
  
  -- Update/Insert player data
  INSERT INTO players (
    wallet_address, 
    position_x, 
    position_y, 
    health, 
    selected_hotbar_slot,
    last_save,
    updated_at
  ) VALUES (
    p_wallet_address,
    (v_player_data->'position'->>'x')::INTEGER,
    (v_player_data->'position'->>'y')::INTEGER,
    (v_player_data->>'health')::INTEGER,
    (v_player_data->>'selectedHotbarSlot')::INTEGER,
    NOW(),
    NOW()
  )
  ON CONFLICT (wallet_address) 
  DO UPDATE SET
    position_x = (v_player_data->'position'->>'x')::INTEGER,
    position_y = (v_player_data->'position'->>'y')::INTEGER,
    health = (v_player_data->>'health')::INTEGER,
    selected_hotbar_slot = (v_player_data->>'selectedHotbarSlot')::INTEGER,
    last_save = NOW(),
    updated_at = NOW();
  
  -- Only process inventory data if it exists - DON'T DELETE if no data provided
  IF v_inventory_data IS NOT NULL AND jsonb_array_length(v_inventory_data) > 0 THEN
    -- Clear and insert inventory data only when we have new data
    DELETE FROM player_inventory WHERE wallet_address = p_wallet_address;
    
    FOR inventory_item IN SELECT * FROM jsonb_array_elements(v_inventory_data)
    LOOP
      INSERT INTO player_inventory (
        wallet_address,
        slot_index,
        item_id,
        quantity
      ) VALUES (
        p_wallet_address,
        (inventory_item->>'slotIndex')::INTEGER,
        inventory_item->>'itemId',
        (inventory_item->>'quantity')::INTEGER
      );
    END LOOP;
  END IF;
  
  -- Only process farming data if it exists - DON'T DELETE if no data provided
  IF v_farming_data IS NOT NULL AND jsonb_array_length(v_farming_data) > 0 THEN
    -- Clear and insert farming data only when we have new data
    DELETE FROM player_farming WHERE wallet_address = p_wallet_address;
    FOR farming_item IN SELECT * FROM jsonb_array_elements(v_farming_data)
    LOOP
      INSERT INTO player_farming (
        wallet_address,
        position_x,
        position_y,
        crop_id,
        growth_stage,
        planted_time,
        last_watered_time
      ) VALUES (
        p_wallet_address,
        (farming_item->'position'->>'x')::INTEGER,
        (farming_item->'position'->>'y')::INTEGER,
        farming_item->>'cropId',
        (farming_item->>'growthStage')::INTEGER,
        TO_TIMESTAMP((farming_item->>'plantedTime')::BIGINT / 1000),
        TO_TIMESTAMP((farming_item->>'lastWateredTime')::BIGINT / 1000)
      );
    END LOOP;
  END IF;
  
  -- Only process map changes if they exist - DON'T DELETE if no data provided
  IF v_map_changes IS NOT NULL AND jsonb_array_length(v_map_changes) > 0 THEN
    -- Clear and insert map changes only when we have new data
    DELETE FROM player_map_changes WHERE wallet_address = p_wallet_address;
    FOR map_item IN SELECT * FROM jsonb_array_elements(v_map_changes)
    LOOP
      INSERT INTO player_map_changes (
        wallet_address,
        layer_name,
        position_x,
        position_y,
        tile_index
      ) VALUES (
        p_wallet_address,
        map_item->>'layer',
        (map_item->'position'->>'x')::INTEGER,
        (map_item->'position'->>'y')::INTEGER,
        (map_item->>'tileIndex')::INTEGER
      );
    END LOOP;
  END IF;
  
  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error in save_game_state: %', SQLERRM;
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Function to load complete game state
CREATE OR REPLACE FUNCTION load_game_state(
  p_wallet_address TEXT
) RETURNS JSONB AS $$
DECLARE
  v_player_data JSONB;
  v_inventory_data JSONB;
  v_farming_data JSONB;
  v_map_changes JSONB;
  v_result JSONB;
BEGIN
  -- Get player data
  SELECT jsonb_build_object(
    'position', jsonb_build_object('x', position_x, 'y', position_y),
    'health', health,
    'selectedHotbarSlot', selected_hotbar_slot
  ) INTO v_player_data
  FROM players 
  WHERE wallet_address = p_wallet_address;
  
  -- Get inventory data
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'slotIndex', slot_index,
      'itemId', item_id,
      'quantity', quantity
    )
  ), '[]'::jsonb) INTO v_inventory_data
  FROM player_inventory 
  WHERE wallet_address = p_wallet_address
  ORDER BY slot_index;
  
  -- Get farming data
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'position', jsonb_build_object('x', position_x, 'y', position_y),
      'cropId', crop_id,
      'growthStage', growth_stage,
      'plantedTime', EXTRACT(EPOCH FROM planted_time) * 1000,
      'lastWateredTime', EXTRACT(EPOCH FROM last_watered_time) * 1000
    )
  ), '[]'::jsonb) INTO v_farming_data
  FROM player_farming 
  WHERE wallet_address = p_wallet_address;
  
  -- Get map changes
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'layer', layer_name,
      'position', jsonb_build_object('x', position_x, 'y', position_y),
      'tileIndex', tile_index
    )
  ), '[]'::jsonb) INTO v_map_changes
  FROM player_map_changes 
  WHERE wallet_address = p_wallet_address;
  
  -- Build result
  v_result := jsonb_build_object(
    'version', 1,
    'timestamp', EXTRACT(EPOCH FROM NOW()) * 1000,
    'player', v_player_data,
    'inventory', v_inventory_data,
    'farming', v_farming_data,
    'mapChanges', v_map_changes
  );
  
  RETURN v_result;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error in load_game_state: %', SQLERRM;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Function to add single inventory item (for real-time sync)
CREATE OR REPLACE FUNCTION add_inventory_item(
  p_wallet_address TEXT,
  p_slot_index INTEGER,
  p_item_id VARCHAR(100),
  p_quantity INTEGER
) RETURNS BOOLEAN AS $$
BEGIN
  INSERT INTO player_inventory (
    wallet_address,
    slot_index,
    item_id,
    quantity,
    updated_at
  ) VALUES (
    p_wallet_address,
    p_slot_index,
    p_item_id,
    p_quantity,
    NOW()
  )
  ON CONFLICT (wallet_address, slot_index)
  DO UPDATE SET
    item_id = p_item_id,
    quantity = p_quantity,
    updated_at = NOW();
    
  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error in add_inventory_item: %', SQLERRM;
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Function to update inventory item quantity
CREATE OR REPLACE FUNCTION update_inventory_item(
  p_wallet_address TEXT,
  p_slot_index INTEGER,
  p_quantity INTEGER
) RETURNS BOOLEAN AS $$
BEGIN
  UPDATE player_inventory 
  SET 
    quantity = p_quantity,
    updated_at = NOW()
  WHERE 
    wallet_address = p_wallet_address 
    AND slot_index = p_slot_index;
    
  RETURN FOUND;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error in update_inventory_item: %', SQLERRM;
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Function to remove inventory item
CREATE OR REPLACE FUNCTION remove_inventory_item(
  p_wallet_address TEXT,
  p_slot_index INTEGER
) RETURNS BOOLEAN AS $$
BEGIN
  DELETE FROM player_inventory 
  WHERE 
    wallet_address = p_wallet_address 
    AND slot_index = p_slot_index;
    
  RETURN FOUND;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error in remove_inventory_item: %', SQLERRM;
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Function to get player inventory (drop first to avoid conflicts)
DROP FUNCTION IF EXISTS get_player_inventory(TEXT);
CREATE OR REPLACE FUNCTION get_player_inventory(
  p_wallet_address TEXT
) RETURNS TABLE(
  slot_index INTEGER,
  item_id VARCHAR(100),
  quantity INTEGER,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    pi.slot_index,
    pi.item_id,
    pi.quantity,
    pi.created_at,
    pi.updated_at
  FROM player_inventory pi
  WHERE pi.wallet_address = p_wallet_address
  ORDER BY pi.slot_index;
END;
$$ LANGUAGE plpgsql;

-- Function to initialize new player
CREATE OR REPLACE FUNCTION initialize_new_player(
  p_wallet_address TEXT
) RETURNS BOOLEAN AS $$
BEGIN
  -- Insert player with default values
  INSERT INTO players (
    wallet_address,
    position_x,
    position_y,
    health,
    selected_hotbar_slot,
    created_at,
    updated_at
  ) VALUES (
    p_wallet_address,
    12, -- Default starting position
    12,
    100, -- Full health
    0,   -- First hotbar slot
    NOW(),
    NOW()
  )
  ON CONFLICT (wallet_address) DO NOTHING;
  
  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error in initialize_new_player: %', SQLERRM;
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Success message
DO $$
BEGIN
  RAISE NOTICE '✅ Inventory sync functions deployed successfully!';
  RAISE NOTICE '🎮 Functions available:';
  RAISE NOTICE '  - save_game_state(wallet_address, save_data)';
  RAISE NOTICE '  - load_game_state(wallet_address)';
  RAISE NOTICE '  - add_inventory_item(wallet_address, slot_index, item_id, quantity)';
  RAISE NOTICE '  - update_inventory_item(wallet_address, slot_index, quantity)';
  RAISE NOTICE '  - remove_inventory_item(wallet_address, slot_index)';
  RAISE NOTICE '  - get_player_inventory(wallet_address)';
  RAISE NOTICE '  - initialize_new_player(wallet_address)';
END $$; 