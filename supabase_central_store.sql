-- GeoRadar Central Unified Cloud Store (Supabase)
-- Paste & Run this once in your Supabase Dashboard -> SQL Editor

CREATE TABLE IF NOT EXISTS public.georadar_central_state (
  id TEXT PRIMARY KEY,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS & allow service_role / authenticated API access
ALTER TABLE public.georadar_central_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "georadar_central_state_full_access" ON public.georadar_central_state;
CREATE POLICY "georadar_central_state_full_access"
  ON public.georadar_central_state
  FOR ALL
  USING (true)
  WITH CHECK (true);
