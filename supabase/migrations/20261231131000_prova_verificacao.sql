-- Prova fechada da entrega: codigo SHA-256 dos dados e evidencias.
-- A pagina publica /verificar recebe protocolo + codigo. Se qualquer
-- dado usado no calculo mudar no banco, o codigo deixa de conferir.
-- Nao e assinatura digital ICP-Brasil e nao promete validade juridica
-- sozinha: e uma conferencia de integridade do registro no PDE.
-- Idempotente.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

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
