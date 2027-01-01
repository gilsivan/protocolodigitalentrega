-- Push automático de nova entrega (outbox transacional).
--
-- O trigger grava o evento na MESMA transação da criação/troca de
-- motorista. A Edge Function enviar-notificacao reivindica o evento
-- uma única vez (status pendente -> processando) e envia o FCM.
-- Quem dispara o processamento:
--   1. pg_net, se os secrets do Vault abaixo existirem (imediato,
--      mesmo se o navegador fechar);
--   2. o frontend da loja/admin logo após criar/atribuir e ao abrir
--      o portal (retry dos pendentes).
-- Sem Vault configurado nada quebra: o evento fica pendente até o
-- próximo disparo autorizado. Para ativar o pg_net, criar no Vault:
--   project_url            = https://<ref>.supabase.co
--   pde_push_internal_secret = mesmo valor do secret
--                              PDE_PUSH_INTERNAL_SECRET da Edge Function

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

ALTER TABLE public.notificacoes_enviadas
  ADD COLUMN IF NOT EXISTS entrega_id UUID REFERENCES public.entregas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS origem TEXT NOT NULL DEFAULT 'manual'
    CHECK (origem IN ('manual', 'automatica'));

CREATE TABLE IF NOT EXISTS public.notificacoes_entrega_eventos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entrega_id UUID NOT NULL REFERENCES public.entregas(id) ON DELETE CASCADE,
  motorista_id UUID NOT NULL REFERENCES public.motoristas(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('criada_atribuida', 'motorista_alterado')),
  status TEXT NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'processando', 'enviado', 'parcial', 'erro', 'sem_tokens', 'obsoleto')),
  tentativas INTEGER NOT NULL DEFAULT 0,
  erro TEXT,
  notificacao_id UUID REFERENCES public.notificacoes_enviadas(id) ON DELETE SET NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  processando_desde TIMESTAMPTZ,
  processado_em TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS notificacoes_eventos_pendentes_idx
  ON public.notificacoes_entrega_eventos (criado_em)
  WHERE status IN ('pendente', 'processando');
CREATE INDEX IF NOT EXISTS notificacoes_eventos_entrega_idx
  ON public.notificacoes_entrega_eventos (entrega_id, criado_em);

GRANT SELECT ON public.notificacoes_entrega_eventos TO authenticated;
GRANT ALL ON public.notificacoes_entrega_eventos TO service_role;
ALTER TABLE public.notificacoes_entrega_eventos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "eventos push admin leitura" ON public.notificacoes_entrega_eventos;
CREATE POLICY "eventos push admin leitura" ON public.notificacoes_entrega_eventos
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "eventos push loja leitura" ON public.notificacoes_entrega_eventos;
CREATE POLICY "eventos push loja leitura" ON public.notificacoes_entrega_eventos
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.entregas e
    WHERE e.id = entrega_id AND e.loja_id = public.current_loja_id()
  ));

CREATE OR REPLACE FUNCTION public.enfileirar_push_entrega()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, vault
AS $$
DECLARE
  v_tipo TEXT;
  v_evento_id UUID;
  v_project_url TEXT;
  v_secret TEXT;
BEGIN
  -- Só entrega aberta com motorista recebe push. Sem motorista,
  -- cancelada ou já encerrada: nenhum evento.
  IF NEW.motorista_id IS NULL
     OR NEW.status NOT IN ('pendente', 'motorista_atribuido', 'em_preparacao', 'em_rota') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_tipo := 'criada_atribuida';
  ELSIF OLD.motorista_id IS DISTINCT FROM NEW.motorista_id THEN
    v_tipo := 'motorista_alterado';
  ELSE
    -- Update sem troca de motorista (GPS, status, rota): sem push.
    RETURN NEW;
  END IF;

  INSERT INTO public.notificacoes_entrega_eventos (entrega_id, motorista_id, tipo)
  VALUES (NEW.id, NEW.motorista_id, v_tipo)
  RETURNING id INTO v_evento_id;

  -- Disparo imediato via pg_net quando o Vault estiver configurado.
  -- Falha aqui nunca pode derrubar a criação/atribuição da entrega:
  -- o evento já está gravado e o frontend processa os pendentes.
  BEGIN
    SELECT decrypted_secret INTO v_project_url
      FROM vault.decrypted_secrets WHERE name = 'project_url';
    SELECT decrypted_secret INTO v_secret
      FROM vault.decrypted_secrets WHERE name = 'pde_push_internal_secret';
    IF v_project_url IS NOT NULL AND v_secret IS NOT NULL THEN
      PERFORM net.http_post(
        url := rtrim(v_project_url, '/') || '/functions/v1/enviar-notificacao',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-pde-internal-secret', v_secret
        ),
        body := jsonb_build_object('acao', 'evento', 'eventoId', v_evento_id),
        timeout_milliseconds := 10000
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS entregas_push_automatico ON public.entregas;
CREATE TRIGGER entregas_push_automatico
  AFTER INSERT OR UPDATE OF motorista_id ON public.entregas
  FOR EACH ROW
  EXECUTE FUNCTION public.enfileirar_push_entrega();
