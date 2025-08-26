-- Fix for inventory deletion issue
-- The save_game_state function was deleting inventory data even when no new data was provided
-- This migration updates it to only delete when we have new data to insert

-- Drop the existing function first to avoid parameter conflicts
DROP FUNCTION IF EXISTS save_game_state(TEXT, JSONB);

CREATE OR REPLACE FUNCTION save_game_state(
  p_wallet_address TEXT,
  p_save_data JSONB
) RETURNS BOOLEAN AS $$
DECLARE
  inventory_item RECORD;
  farming_item RECORD;
  map_item RECORD;
  v_inventory_data JSONB;
  v_farming_data JSONB;
  v_map_changes JSONB;
  v_player_data JSONB;
BEGIN
  -- Extract data sections
  v_inventory_data := p_save_data->'inventory';
  v_farming_data := p_save_data->'farming';
  v_map_changes := p_save_data->'mapChanges';
  v_player_data := p_save_data->'player';
  
  -- Update or insert player data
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
    COALESCE((v_player_data->'position'->>'x')::INTEGER, 12),
    COALESCE((v_player_data->'position'->>'y')::INTEGER, 12),
    COALESCE((v_player_data->>'health')::INTEGER, 100),
    COALESCE((v_player_data->>'selectedHotbarSlot')::INTEGER, 0),
    NOW(),
    NOW()
  )
  ON CONFLICT (wallet_address) 
  DO UPDATE SET
    position_x = COALESCE((v_player_data->'position'->>'x')::INTEGER, players.position_x),
    position_y = COALESCE((v_player_data->'position'->>'y')::INTEGER, players.position_y),
    health = COALESCE((v_player_data->>'health')::INTEGER, players.health),
    selected_hotbar_slot = COALESCE((v_player_data->>'selectedHotbarSlot')::INTEGER, players.selected_hotbar_slot),
    last_save = NOW(),
    updated_at = NOW();
  
  -- Only process inventory data if it exists and has items - DON'T DELETE if no data provided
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
  
  -- Only process farming data if it exists and has items - DON'T DELETE if no data provided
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
  
  -- Only process map changes if they exist and have items - DON'T DELETE if no data provided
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

-- Success message
DO $$
BEGIN
  RAISE NOTICE '🛠️ Fixed inventory deletion issue!';
  RAISE NOTICE '✅ save_game_state function updated to preserve inventory when no data provided';
  RAISE NOTICE '🎮 Inventory data will no longer disappear randomly';
END $$; 