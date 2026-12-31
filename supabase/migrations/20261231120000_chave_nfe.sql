-- Chave de acesso da NF-e na entrega (44 dígitos, só dígitos).
-- A nota não é importada: a loja informa a chave e o botão "Abrir NF"
-- leva à consulta oficial do Portal Nacional da NF-e.
-- Idempotente: pode rodar de novo sem erro.

ALTER TABLE public.entregas
  ADD COLUMN IF NOT EXISTS chave_nfe text;

COMMENT ON COLUMN public.entregas.chave_nfe IS 'Chave de acesso da NF-e (44 dígitos), informada pela loja; consulta no Portal Nacional da NF-e';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'entregas_chave_nfe_formato' AND conrelid = 'public.entregas'::regclass
  ) THEN
    ALTER TABLE public.entregas
      ADD CONSTRAINT entregas_chave_nfe_formato
      CHECK (chave_nfe IS NULL OR chave_nfe ~ '^[0-9]{44}$');
  END IF;
END $$;

-- Quem informa/corrige a chave é a loja (admin também pode). A policy
-- "entregas motorista update" é ampla (motorista atualiza a própria
-- entrega para rota/GPS/conclusão), então a proteção da coluna é por
-- trigger: motorista não altera chave_nfe. auth.uid() nulo = backend/
-- service role e RPCs internas, que não mexem na chave.
CREATE OR REPLACE FUNCTION public.tg_proteger_chave_nfe()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.chave_nfe IS DISTINCT FROM OLD.chave_nfe
     AND auth.uid() IS NOT NULL
     AND NOT public.has_role(auth.uid(), 'admin')
     AND public.current_loja_id() IS DISTINCT FROM NEW.loja_id THEN
    RAISE EXCEPTION 'Apenas a loja ou o administrador podem informar a chave da NF-e.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS t_entregas_chave_nfe ON public.entregas;
CREATE TRIGGER t_entregas_chave_nfe
  BEFORE UPDATE OF chave_nfe ON public.entregas
  FOR EACH ROW EXECUTE FUNCTION public.tg_proteger_chave_nfe();

-- Link público do cliente passa a mostrar a chave da própria nota.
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
    'chave_nfe', e.chave_nfe,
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
