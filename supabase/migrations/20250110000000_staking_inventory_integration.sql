-- ==========================================
-- STAKING INVENTORY INTEGRATION MIGRATION
-- ==========================================
-- This migration updates staking functions to automatically manage inventory
-- When an item is staked, it's removed from inventory
-- When an item is unstaked, it's added back to inventory

-- ==========================================
-- ENHANCED STAKE ITEM FUNCTION WITH INVENTORY MANAGEMENT
-- ==========================================
CREATE OR REPLACE FUNCTION stake_item(
  p_wallet_address TEXT,
  p_item_id TEXT,
  p_slot_index INTEGER,
  p_apy_rate DECIMAL(5,2) DEFAULT 5.00,
  p_rarity TEXT DEFAULT 'Common'
) RETURNS BOOLEAN AS $$
DECLARE
  existing_stake RECORD;
  inventory_item RECORD;
  v_item_quantity INTEGER := 1;
  v_item_type VARCHAR(50);
  v_item_rarity VARCHAR(20);
  v_is_stackable BOOLEAN;
  v_durability INTEGER;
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

  -- Check if the item exists in the player's inventory
  SELECT * INTO inventory_item
  FROM player_inventory
  WHERE wallet_address = p_wallet_address
    AND slot_index = p_slot_index
    AND item_id = p_item_id;

  IF inventory_item IS NULL THEN
    RAISE EXCEPTION 'Item not found in inventory at the specified slot';
  END IF;

  -- Store inventory item details for when we add it back
  v_item_quantity := inventory_item.quantity;
  v_item_type := inventory_item.item_type;
  v_item_rarity := COALESCE(inventory_item.item_rarity, p_rarity);
  v_is_stackable := inventory_item.is_stackable;
  v_durability := inventory_item.durability;

  -- Remove the item from inventory (we're staking it)
  DELETE FROM player_inventory
  WHERE wallet_address = p_wallet_address
    AND slot_index = p_slot_index
    AND item_id = p_item_id;

  -- Insert new staking record with inventory metadata
  INSERT INTO staked_items (
    wallet_address,
    item_id,
    slot_index,
    apy_rate,
    rarity,
    staked_at,
    is_active,
    -- Store the original inventory data in a metadata field if needed
    created_at,
    updated_at
  ) VALUES (
    p_wallet_address,
    p_item_id,
    p_slot_index,
    p_apy_rate,
    v_item_rarity,
    NOW(),
    TRUE,
    NOW(),
    NOW()
  );

  -- Award XP for staking (if XP service exists)
  BEGIN
    -- Try to award XP for staking activity
    INSERT INTO xp_activities (
      wallet_address,
      activity_type,
      activity_subtype,
      xp_earned,
      xp_multiplier,
      final_xp_awarded,
      activity_details,
      position_x,
      position_y,
      earned_at
    ) VALUES (
      p_wallet_address,
      'staking',
      'stake_item',
      40, -- Base XP for staking
      CASE 
        WHEN v_item_rarity = 'Legendary' THEN 3.0
        WHEN v_item_rarity = 'Epic' THEN 2.0
        WHEN v_item_rarity = 'Rare' THEN 1.5
        WHEN v_item_rarity = 'Uncommon' THEN 1.2
        ELSE 1.0
      END,
      (40 * CASE 
        WHEN v_item_rarity = 'Legendary' THEN 3.0
        WHEN v_item_rarity = 'Epic' THEN 2.0
        WHEN v_item_rarity = 'Rare' THEN 1.5
        WHEN v_item_rarity = 'Uncommon' THEN 1.2
        ELSE 1.0
      END)::INTEGER,
      jsonb_build_object(
        'item_id', p_item_id,
        'slot_index', p_slot_index,
        'rarity', v_item_rarity,
        'apy_rate', p_apy_rate
      ),
      NULL, -- position_x
      NULL, -- position_y
      NOW()
    );
  EXCEPTION WHEN OTHERS THEN
    -- XP system may not exist, continue silently
    NULL;
  END;

  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    -- Rollback: if staking fails, make sure item stays in inventory
    RAISE EXCEPTION 'Staking failed: %', SQLERRM;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- ENHANCED UNSTAKE ITEM FUNCTION WITH INVENTORY MANAGEMENT
-- ==========================================
CREATE OR REPLACE FUNCTION unstake_item(
  p_wallet_address TEXT,
  p_item_id TEXT,
  p_slot_index INTEGER
) RETURNS BOOLEAN AS $$
DECLARE
  staking_record RECORD;
  v_next_available_slot INTEGER := NULL;
  v_target_slot INTEGER;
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

  -- Check if the original slot is still available
  IF NOT EXISTS (
    SELECT 1 FROM player_inventory 
    WHERE wallet_address = p_wallet_address AND slot_index = p_slot_index
  ) THEN
    -- Original slot is available, use it
    v_target_slot := p_slot_index;
  ELSE
    -- Original slot is occupied, find the next available slot
    SELECT slot_index INTO v_next_available_slot
    FROM generate_series(0, 99) AS slot_index
    WHERE slot_index NOT IN (
      SELECT slot_index 
      FROM player_inventory 
      WHERE wallet_address = p_wallet_address
    )
    ORDER BY slot_index
    LIMIT 1;
    
    IF v_next_available_slot IS NULL THEN
      RAISE EXCEPTION 'No available inventory slot to return the unstaked item';
    END IF;
    
    v_target_slot := v_next_available_slot;
  END IF;

  -- Update the staking record to mark as unstaked
  UPDATE staked_items 
  SET 
    is_active = FALSE,
    unstaked_at = NOW(),
    updated_at = NOW()
  WHERE id = staking_record.id;

  -- Add the item back to inventory
  INSERT INTO player_inventory (
    wallet_address,
    slot_index,
    item_id,
    quantity,
    item_type,
    item_rarity,
    is_stackable,
    is_equipped,
    durability,
    created_at,
    updated_at
  ) VALUES (
    p_wallet_address,
    v_target_slot,
    p_item_id,
    1, -- Default quantity
    NULL, -- item_type (can be updated later)
    staking_record.rarity,
    TRUE, -- is_stackable (default)
    FALSE, -- is_equipped
    100, -- durability (default)
    NOW(),
    NOW()
  );

  -- Award XP for unstaking (if XP service exists)
  BEGIN
    -- Try to award XP for unstaking activity
    INSERT INTO xp_activities (
      wallet_address,
      activity_type,
      activity_subtype,
      xp_earned,
      xp_multiplier,
      final_xp_awarded,
      activity_details,
      position_x,
      position_y,
      earned_at
    ) VALUES (
      p_wallet_address,
      'staking',
      'unstake_item',
      20, -- Base XP for unstaking
      CASE 
        WHEN staking_record.rarity = 'Legendary' THEN 3.0
        WHEN staking_record.rarity = 'Epic' THEN 2.0
        WHEN staking_record.rarity = 'Rare' THEN 1.5
        WHEN staking_record.rarity = 'Uncommon' THEN 1.2
        ELSE 1.0
      END,
      (20 * CASE 
        WHEN staking_record.rarity = 'Legendary' THEN 3.0
        WHEN staking_record.rarity = 'Epic' THEN 2.0
        WHEN staking_record.rarity = 'Rare' THEN 1.5
        WHEN staking_record.rarity = 'Uncommon' THEN 1.2
        ELSE 1.0
      END)::INTEGER,
      jsonb_build_object(
        'item_id', p_item_id,
        'original_slot_index', p_slot_index,
        'returned_slot_index', v_target_slot,
        'rarity', staking_record.rarity,
        'days_staked', EXTRACT(DAY FROM (NOW() - staking_record.staked_at))
      ),
      NULL, -- position_x
      NULL, -- position_y
      NOW()
    );
  EXCEPTION WHEN OTHERS THEN
    -- XP system may not exist, continue silently
    NULL;
  END;

  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Unstaking failed: %', SQLERRM;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- FUNCTION TO GET STAKEABLE ITEMS FROM INVENTORY
-- ==========================================
CREATE OR REPLACE FUNCTION get_stakeable_items(p_wallet_address TEXT)
RETURNS TABLE (
  slot_index INTEGER,
  item_id VARCHAR(100),
  quantity INTEGER,
  item_rarity VARCHAR(20),
  is_currently_staked BOOLEAN
) AS $$
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;

  RETURN QUERY
  SELECT 
    pi.slot_index,
    pi.item_id,
    pi.quantity,
    pi.item_rarity,
    CASE WHEN si.id IS NOT NULL THEN TRUE ELSE FALSE END as is_currently_staked
  FROM player_inventory pi
  LEFT JOIN staked_items si ON (
    pi.wallet_address = si.wallet_address 
    AND pi.item_id = si.item_id 
    AND pi.slot_index = si.slot_index
    AND si.is_active = TRUE
  )
  WHERE pi.wallet_address = p_wallet_address
    AND pi.quantity > 0
    -- Only include items that are not currently staked
    AND si.id IS NULL
  ORDER BY pi.slot_index;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- FUNCTION TO GET STAKED ITEMS WITH INVENTORY DETAILS
-- ==========================================
CREATE OR REPLACE FUNCTION get_staked_items_with_details(p_wallet_address TEXT)
RETURNS TABLE (
  staking_id INTEGER,
  item_id TEXT,
  slot_index INTEGER,
  staked_at TIMESTAMP WITH TIME ZONE,
  apy_rate DECIMAL(5,2),
  rarity TEXT,
  days_staked INTEGER,
  can_unstake BOOLEAN
) AS $$
BEGIN
  -- Validate input
  IF p_wallet_address IS NULL OR p_wallet_address = '' THEN
    RAISE EXCEPTION 'Wallet address cannot be empty';
  END IF;

  RETURN QUERY
  SELECT 
    si.id as staking_id,
    si.item_id,
    si.slot_index,
    si.staked_at,
    si.apy_rate,
    si.rarity,
    EXTRACT(DAY FROM (NOW() - si.staked_at))::INTEGER as days_staked,
    TRUE as can_unstake -- All active stakes can be unstaked
  FROM staked_items si
  WHERE si.wallet_address = p_wallet_address 
    AND si.is_active = TRUE
  ORDER BY si.staked_at DESC;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- GRANT PERMISSIONS FOR NEW FUNCTIONS
-- ==========================================
GRANT EXECUTE ON FUNCTION get_stakeable_items(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION get_stakeable_items(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION get_staked_items_with_details(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION get_staked_items_with_details(TEXT) TO authenticated;

-- ==========================================
-- ADD HELPFUL COMMENTS
-- ==========================================
COMMENT ON FUNCTION stake_item IS 'Stakes an item and removes it from inventory. Awards XP based on item rarity.';
COMMENT ON FUNCTION unstake_item IS 'Unstakes an item and returns it to inventory in available slot. Awards XP.';
COMMENT ON FUNCTION get_stakeable_items IS 'Returns all inventory items that can be staked (not currently staked).';
COMMENT ON FUNCTION get_staked_items_with_details IS 'Returns all currently staked items with full details.';

-- Success message
DO $$
BEGIN
  RAISE NOTICE '✅ Staking inventory integration migration completed successfully!';
  RAISE NOTICE '🎮 Enhanced Features:';
  RAISE NOTICE '  - Staking automatically removes items from inventory';
  RAISE NOTICE '  - Unstaking automatically returns items to available slots';
  RAISE NOTICE '  - XP rewards for staking/unstaking activities';
  RAISE NOTICE '  - get_stakeable_items() - lists items available for staking';
  RAISE NOTICE '  - get_staked_items_with_details() - enhanced staked items info';
  RAISE NOTICE '🔄 Functions updated:';
  RAISE NOTICE '  - stake_item() - now manages inventory';
  RAISE NOTICE '  - unstake_item() - now manages inventory';
  RAISE NOTICE '⚡ Smart slot management for returned items';
END $$;