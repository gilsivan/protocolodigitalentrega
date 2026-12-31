-- Correcao: numero_pedido em producao e bigint (migrations dizem TEXT).
-- Casts ::text na funcao do pedido automatico e na prova. Idempotente.

-- Número do pedido automático por loja.
-- numero_pedido é TEXT NOT NULL nas migrations (sem unique), mas em
-- produção a coluna está como bigint: todo uso aqui passa por ::text
-- para a função valer nos dois tipos. O trigger BEFORE INSERT
-- preenche quando vem nulo/vazio/'0', então a constraint continua valendo
-- e entregas existentes não são tocadas.
-- Concorrência: advisory lock transacional por loja em TODOS os inserts
-- (manual também), serializando a criação por loja — o max()+1 do
-- automático nunca colide com um manual simultâneo nem com outro automático.
-- Sem unique index: duplicados manuais históricos continuam permitidos.
CREATE OR REPLACE FUNCTION public.atribuir_numero_pedido()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('pde_pedido_' || NEW.loja_id::text));
  IF NEW.numero_pedido IS NULL OR btrim(NEW.numero_pedido::text) IN ('', '0') THEN
    SELECT (COALESCE(MAX(
             CASE WHEN numero_pedido::text ~ '^[0-9]{1,18}$'
                  THEN numero_pedido::text::bigint END
           ), 0) + 1)::text
      INTO NEW.numero_pedido
      FROM public.entregas
     WHERE loja_id = NEW.loja_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS t_entregas_numero_pedido ON public.entregas;
CREATE TRIGGER t_entregas_numero_pedido
  BEFORE INSERT ON public.entregas
  FOR EACH ROW EXECUTE FUNCTION public.atribuir_numero_pedido();

CREATE OR REPLACE FUNCTION public.verificar_prova(_protocolo text, _codigo text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  e public.entregas%ROWTYPE;
  canonico text;
  calculado text;
  informado text;
  evidencias_txt text;
BEGIN
  SELECT * INTO e FROM public.entregas WHERE protocolo = btrim(_protocolo);
  IF NOT FOUND OR e.entregue_at IS NULL THEN
    RETURN jsonb_build_object('valido', false);
  END IF;

  SELECT COALESCE(string_agg(
           replace(replace(btrim(tipo), '|', '/'), E'\n', ' ') || ':' ||
           replace(replace(btrim(url), '|', '/'), E'\n', ' '),
           ';' ORDER BY tipo || ':' || url
         ), '')
    INTO evidencias_txt
    FROM public.evidencias
   WHERE entrega_id = e.id;

  canonico := array_to_string(ARRAY[
    'PDE-PROVA-V1',
    replace(replace(btrim(e.protocolo), '|', '/'), E'\n', ' '),
    replace(replace(btrim(e.numero_pedido::text), '|', '/'), E'\n', ' '),
    e.loja_id::text,
    COALESCE(e.motorista_id::text, ''),
    replace(replace(btrim(e.cliente_nome), '|', '/'), E'\n', ' '),
    replace(replace(btrim(e.endereco), '|', '/'), E'\n', ' '),
    replace(replace(btrim(COALESCE(e.cidade, '')), '|', '/'), E'\n', ' '),
    replace(replace(btrim(COALESCE(e.estado, '')), '|', '/'), E'\n', ' '),
    replace(replace(btrim(COALESCE(e.cep, '')), '|', '/'), E'\n', ' '),
    replace(replace(btrim(COALESCE(e.produtos, '')), '|', '/'), E'\n', ' '),
    COALESCE(e.quantidade::text, ''),
    replace(replace(btrim(COALESCE(e.chave_nfe, '')), '|', '/'), E'\n', ' '),
    to_char(e.entregue_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    replace(replace(btrim(COALESCE(e.recebedor_nome, '')), '|', '/'), E'\n', ' '),
    replace(replace(btrim(COALESCE(e.recebedor_documento, '')), '|', '/'), E'\n', ' '),
    CASE WHEN e.lat_entrega IS NULL THEN '' ELSE to_char(e.lat_entrega, 'FM999999990.000000') END,
    CASE WHEN e.lng_entrega IS NULL THEN '' ELSE to_char(e.lng_entrega, 'FM999999990.000000') END,
    replace(replace(btrim(COALESCE(e.assinatura_url, '')), '|', '/'), E'\n', ' '),
    replace(replace(btrim(COALESCE(e.foto_recebedor_url, '')), '|', '/'), E'\n', ' '),
    replace(replace(btrim(COALESCE(e.foto_fachada_url, '')), '|', '/'), E'\n', ' '),
    evidencias_txt
  ], '|');

  calculado := substr(encode(digest(canonico, 'sha256'), 'hex'), 1, 20);
  informado := lower(regexp_replace(COALESCE(_codigo, ''), '[^0-9a-fA-F]', '', 'g'));

  IF informado <> calculado THEN
    RETURN jsonb_build_object('valido', false);
  END IF;

  RETURN jsonb_build_object(
    'valido', true,
    'protocolo', e.protocolo,
    'numero_pedido', e.numero_pedido,
    'loja_nome', (SELECT nome_fantasia FROM public.lojas WHERE id = e.loja_id),
    'motorista_nome', (SELECT nome FROM public.motoristas WHERE id = e.motorista_id),
    'cliente_nome', e.cliente_nome,
    'cidade', e.cidade,
    'estado', e.estado,
    'entregue_at', e.entregue_at,
    'recebedor_nome', e.recebedor_nome,
    'status', e.status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verificar_prova(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verificar_prova(text, text) TO anon, authenticated;
