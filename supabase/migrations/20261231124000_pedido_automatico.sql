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
