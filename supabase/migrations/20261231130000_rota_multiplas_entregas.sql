-- Rota com varias entregas: o motorista ordena as entregas atribuidas
-- a ele, de uma ou de varias lojas, e entrega na ordem que escolheu.
-- ordem_rota nula = ainda nao entrou numa ordem escolhida.
-- Idempotente.

ALTER TABLE public.entregas
  ADD COLUMN IF NOT EXISTS ordem_rota integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'entregas_ordem_rota_positiva'
      AND conrelid = 'public.entregas'::regclass
  ) THEN
    ALTER TABLE public.entregas
      ADD CONSTRAINT entregas_ordem_rota_positiva
      CHECK (ordem_rota IS NULL OR ordem_rota > 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS entregas_motorista_rota_idx
  ON public.entregas (motorista_id, status, ordem_rota);

-- A leitura direta e coluna a coluna desde a protecao LGPD do telefone.
GRANT SELECT (ordem_rota) ON public.entregas TO authenticated;

-- Link do cliente: posicao na rota sem expor dados das outras entregas.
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
    'ordem_rota', e.ordem_rota,
    'paradas_antes', CASE
      WHEN e.status = 'em_rota' AND e.motorista_id IS NOT NULL THEN (
        SELECT count(*)::integer
        FROM public.entregas outra
        WHERE outra.motorista_id = e.motorista_id
          AND outra.status = 'em_rota'
          AND outra.id <> e.id
          AND COALESCE(outra.ordem_rota, 2147483647) < COALESCE(e.ordem_rota, 2147483647)
      )
      ELSE 0
    END,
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
