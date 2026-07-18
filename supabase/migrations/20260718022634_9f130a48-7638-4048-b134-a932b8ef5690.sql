
ALTER TABLE public.entregas
  ADD COLUMN IF NOT EXISTS data_inicio_rota timestamptz,
  ADD COLUMN IF NOT EXISTS data_fim_rota timestamptz,
  ADD COLUMN IF NOT EXISTS tempo_conclusao_segundos integer;

-- Enable realtime for entregas
ALTER TABLE public.entregas REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'entregas'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.entregas';
  END IF;
END $$;
