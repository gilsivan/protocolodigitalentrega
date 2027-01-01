-- Push automático de entrega concluída para a loja dona.
--
-- Estende o outbox de 20270101170000: quando o motorista conclui
-- (status sai de aberto para 'entregue'/'confirmada'), o trigger
-- grava UM evento 'entrega_concluida' na mesma transação e a Edge
-- Function enviar-notificacao avisa os aparelhos dos usuários da
-- loja dona (e dos administradores). Índice único parcial garante
-- um único evento de conclusão por entrega: retry, update de GPS
-- ou entregue -> confirmada não duplicam. Cancelada nunca gera.
--
-- device_tokens passa a vincular também a loja (loja_id), além do
-- motorista: token de loja/admin no app Android ou no navegador
-- (plataforma 'web', FCM) entra na mesma tabela.

ALTER TABLE public.device_tokens
  ADD COLUMN IF NOT EXISTS loja_id UUID REFERENCES public.lojas(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS device_tokens_loja_idx
  ON public.device_tokens(loja_id) WHERE ativo;
CREATE INDEX IF NOT EXISTS device_tokens_user_idx
  ON public.device_tokens(user_id) WHERE ativo;

-- Dono só grava token para si e com o vínculo do próprio papel:
-- motorista com o seu motorista_id, loja com o seu loja_id,
-- admin sem vínculo (ambos nulos).
DROP POLICY IF EXISTS "device tokens dono" ON public.device_tokens;
CREATE POLICY "device tokens dono" ON public.device_tokens FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND (motorista_id IS NULL OR motorista_id = public.current_motorista_id())
    AND (loja_id IS NULL OR loja_id = public.current_loja_id())
  );

ALTER TABLE public.notificacoes_enviadas
  ADD COLUMN IF NOT EXISTS loja_id UUID REFERENCES public.lojas(id) ON DELETE SET NULL;
ALTER TABLE public.notificacoes_enviadas
  DROP CONSTRAINT IF EXISTS notificacoes_enviadas_publico_check;
ALTER TABLE public.notificacoes_enviadas
  ADD CONSTRAINT notificacoes_enviadas_publico_check
  CHECK (publico IN ('todos_motoristas', 'motorista', 'loja'));

ALTER TABLE public.notificacoes_entrega_eventos
  ALTER COLUMN motorista_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS loja_id UUID REFERENCES public.lojas(id) ON DELETE CASCADE;
ALTER TABLE public.notificacoes_entrega_eventos
  DROP CONSTRAINT IF EXISTS notificacoes_entrega_eventos_tipo_check;
ALTER TABLE public.notificacoes_entrega_eventos
  ADD CONSTRAINT notificacoes_entrega_eventos_tipo_check
  CHECK (tipo IN ('criada_atribuida', 'motorista_alterado', 'entrega_concluida'));

-- Uma conclusão por entrega. Evento 'obsoleto' (entrega reaberta
-- antes do envio) sai do índice para uma nova conclusão poder avisar.
CREATE UNIQUE INDEX IF NOT EXISTS notificacoes_eventos_conclusao_uidx
  ON public.notificacoes_entrega_eventos (entrega_id)
  WHERE tipo = 'entrega_concluida' AND status <> 'obsoleto';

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
  IF TG_OP = 'UPDATE'
     AND NEW.status IN ('entregue', 'confirmada')
     AND OLD.status IN ('pendente', 'motorista_atribuido', 'em_preparacao', 'em_rota') THEN
    -- Conclusão pelo motorista: avisa a loja dona uma única vez.
    v_tipo := 'entrega_concluida';
    INSERT INTO public.notificacoes_entrega_eventos (entrega_id, motorista_id, loja_id, tipo)
    VALUES (NEW.id, NEW.motorista_id, NEW.loja_id, v_tipo)
    ON CONFLICT (entrega_id) WHERE tipo = 'entrega_concluida' AND status <> 'obsoleto'
    DO NOTHING
    RETURNING id INTO v_evento_id;
    IF v_evento_id IS NULL THEN
      RETURN NEW;
    END IF;
  ELSE
    -- Nova entrega/troca de motorista: só entrega aberta com motorista.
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
    INSERT INTO public.notificacoes_entrega_eventos (entrega_id, motorista_id, loja_id, tipo)
    VALUES (NEW.id, NEW.motorista_id, NEW.loja_id, v_tipo)
    RETURNING id INTO v_evento_id;
  END IF;

  -- Disparo imediato via pg_net quando o Vault estiver configurado.
  -- Falha aqui nunca pode derrubar a criação/conclusão da entrega:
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
  AFTER INSERT OR UPDATE OF motorista_id, status ON public.entregas
  FOR EACH ROW
  EXECUTE FUNCTION public.enfileirar_push_entrega();
