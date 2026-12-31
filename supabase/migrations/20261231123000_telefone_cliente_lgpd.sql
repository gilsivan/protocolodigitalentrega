-- LGPD: o motorista não vê o número do cliente.
-- O telefone sai das queries do front (select explícito sem a coluna) e
-- aqui a leitura direta da coluna é fechada no banco: loja/admin buscam
-- pela RPC get_entrega_telefone (SECURITY DEFINER, só loja dona/admin),
-- no mesmo padrão do token público (get_entrega_link).
-- Idempotente: pode rodar de novo sem erro.

CREATE OR REPLACE FUNCTION public.get_entrega_telefone(_entrega_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _telefone text;
  _loja uuid;
BEGIN
  SELECT cliente_telefone, loja_id INTO _telefone, _loja
  FROM public.entregas WHERE id = _entrega_id;
  IF public.has_role(auth.uid(), 'admin') THEN
    RETURN _telefone;
  END IF;
  IF public.has_role(auth.uid(), 'loja') AND _loja = public.current_loja_id() THEN
    RETURN _telefone;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.get_entrega_telefone(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_entrega_telefone(uuid) TO authenticated;

-- Proteção de coluna de verdade: revogar só a coluna não basta enquanto
-- existe GRANT SELECT na tabela inteira (o grant de tabela cobre todas as
-- colunas). Então: revoga o SELECT de tabela de authenticated e concede
-- coluna a coluna, EXCLUINDO cliente_telefone e token_publico.
-- INSERT/UPDATE/DELETE de tabela continuam (loja cadastra o telefone na
-- criação; motorista atualiza rota/GPS/conclusão). Colunas novas no
-- futuro precisam de GRANT SELECT explícito para authenticated.
REVOKE SELECT ON public.entregas FROM authenticated;
GRANT SELECT (
  id, protocolo, numero_pedido, cliente_nome, cliente_documento,
  cliente_email, endereco, cidade, estado, cep, produtos, quantidade,
  observacoes, status, loja_id, motorista_id, created_by, created_at,
  updated_at, data_prevista, data_inicio_rota, data_fim_rota,
  rota_inicio_at, rota_fim_at, entregue_at, confirmado_at, contestado_at,
  contestacao_motivo, recebedor_nome, recebedor_documento,
  entrega_observacoes, tempo_conclusao_segundos, km_total,
  lat_inicial, lng_inicial, lat_final, lng_final, lat_entrega, lng_entrega,
  gps_lat_atual, gps_lng_atual, gps_atualizado_em, assinatura_url,
  foto_recebedor_url, foto_fachada_url, chave_nfe
) ON public.entregas TO authenticated;

-- Motorista também não altera o telefone (policy de update dele é ampla,
-- para rota/GPS/conclusão): proteção por trigger, como a chave NF-e.
CREATE OR REPLACE FUNCTION public.tg_proteger_cliente_telefone()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.cliente_telefone IS DISTINCT FROM OLD.cliente_telefone
     AND auth.uid() IS NOT NULL
     AND NOT public.has_role(auth.uid(), 'admin')
     AND public.current_loja_id() IS DISTINCT FROM NEW.loja_id THEN
    RAISE EXCEPTION 'Apenas a loja ou o administrador podem alterar o telefone do cliente.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS t_entregas_cliente_telefone ON public.entregas;
CREATE TRIGGER t_entregas_cliente_telefone
  BEFORE UPDATE OF cliente_telefone ON public.entregas
  FOR EACH ROW EXECUTE FUNCTION public.tg_proteger_cliente_telefone();
