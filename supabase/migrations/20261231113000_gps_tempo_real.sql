-- GPS em tempo real: posição atual do motorista durante a rota.
-- A tela do motorista (watchPosition) grava a última posição em entregas;
-- Operação/Mapa recebem via Realtime (entregas já está na publication) e o
-- cliente acompanha pelo link público via RPC validada por token.
-- Histórico de pontos continua em public.localizacoes.

ALTER TABLE public.entregas
  ADD COLUMN IF NOT EXISTS gps_lat_atual numeric,
  ADD COLUMN IF NOT EXISTS gps_lng_atual numeric,
  ADD COLUMN IF NOT EXISTS gps_atualizado_em timestamptz;

COMMENT ON COLUMN public.entregas.gps_lat_atual IS 'Última latitude do motorista em rota (tempo real)';
COMMENT ON COLUMN public.entregas.gps_lng_atual IS 'Última longitude do motorista em rota (tempo real)';
COMMENT ON COLUMN public.entregas.gps_atualizado_em IS 'Quando a posição atual foi gravada pela última vez';

-- RLS existente já cobre a escrita: "entregas motorista update" permite ao
-- motorista atualizar apenas a própria entrega (inclui as colunas gps_*),
-- e "loc motorista manage" cobre o insert do histórico em localizacoes.

-- Leitura pública do protocolo: só pelo token da própria entrega.
-- A posição ao vivo só é exposta enquanto status = 'em_rota'; depois de
-- entregue o link volta a ser documento de confirmação, sem posição.
CREATE OR REPLACE FUNCTION public.get_protocolo_publico(_token text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', e.id,
    'protocolo', e.protocolo,
    'numero_pedido', e.numero_pedido,
    'cliente_nome', e.cliente_nome,
    'endereco', e.endereco,
    'cidade', e.cidade,
    'estado', e.estado,
    'produtos', e.produtos,
    'quantidade', e.quantidade,
    'status', e.status,
    'entregue_at', e.entregue_at,
    'recebedor_nome', e.recebedor_nome,
    'contestado_at', e.contestado_at,
    'contestacao_motivo', e.contestacao_motivo,
    'data_prevista', e.data_prevista,
    'data_inicio_rota', e.data_inicio_rota,
    'loja_nome', l.nome_fantasia,
    'motorista_nome', m.nome,
    'gps_lat_atual', CASE WHEN e.status = 'em_rota' THEN e.gps_lat_atual END,
    'gps_lng_atual', CASE WHEN e.status = 'em_rota' THEN e.gps_lng_atual END,
    'gps_atualizado_em', CASE WHEN e.status = 'em_rota' THEN e.gps_atualizado_em END
  )
  FROM public.entregas e
  LEFT JOIN public.lojas l ON l.id = e.loja_id
  LEFT JOIN public.motoristas m ON m.id = e.motorista_id
  WHERE e.token_publico = _token;
$$;

REVOKE ALL ON FUNCTION public.get_protocolo_publico(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_protocolo_publico(text) TO anon, authenticated;

-- Confirmação/contestação públicas também só pelo token, com guarda de status.
CREATE OR REPLACE FUNCTION public.confirmar_protocolo_publico(_token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _n integer;
BEGIN
  UPDATE public.entregas
     SET status = 'confirmada', confirmado_at = now()
   WHERE token_publico = _token AND status = 'entregue';
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.confirmar_protocolo_publico(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirmar_protocolo_publico(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.contestar_protocolo_publico(_token text, _motivo text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _n integer;
BEGIN
  IF _motivo IS NULL OR btrim(_motivo) = '' THEN
    RETURN false;
  END IF;
  UPDATE public.entregas
     SET status = 'contestada', contestado_at = now(), contestacao_motivo = btrim(_motivo)
   WHERE token_publico = _token AND status = 'entregue';
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.contestar_protocolo_publico(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.contestar_protocolo_publico(text, text) TO anon, authenticated;

-- Realtime em entregas (idempotente; já habilitado em migration anterior).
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
