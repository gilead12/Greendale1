-- Drop the existing load_game_state function to avoid return type conflict
DROP FUNCTION IF EXISTS load_game_state(TEXT);

-- Recreate load_game_state function with correct return type
CREATE OR REPLACE FUNCTION load_game_state(
  p_wallet_address TEXT
) RETURNS TABLE(
  inventory_data JSONB,
  position_data JSONB,
  stats_data JSONB,
  last_saved TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    gs.inventory_data,
    gs.position_data,
    gs.stats_data,
    gs.last_saved
  FROM game_states gs
  WHERE gs.wallet_address = p_wallet_address;
END;
$$ LANGUAGE plpgsql;
