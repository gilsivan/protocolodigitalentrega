-- Android Capacitor: tokens push, auditoria de notificações e
-- idempotência da fila offline (client_id gerado no aparelho).
ALTER TABLE public.evidencias ADD COLUMN IF NOT EXISTS client_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS evidencias_client_id_uidx ON public.evidencias(client_id) WHERE client_id IS NOT NULL;
ALTER TABLE public.ocorrencias ADD COLUMN IF NOT EXISTS client_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS ocorrencias_client_id_uidx ON public.ocorrencias(client_id) WHERE client_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.device_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  motorista_id UUID REFERENCES public.motoristas(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  plataforma TEXT NOT NULL DEFAULT 'android' CHECK (plataforma IN ('android','ios','web')),
  ativo BOOLEAN NOT NULL DEFAULT true,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS device_tokens_motorista_idx ON public.device_tokens(motorista_id) WHERE ativo;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_tokens TO authenticated;
GRANT ALL ON public.device_tokens TO service_role;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "device tokens dono" ON public.device_tokens;
CREATE POLICY "device tokens dono" ON public.device_tokens FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND (motorista_id IS NULL OR motorista_id = public.current_motorista_id()));
DROP POLICY IF EXISTS "device tokens admin leitura" ON public.device_tokens;
CREATE POLICY "device tokens admin leitura" ON public.device_tokens FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.notificacoes_enviadas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enviado_por UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  publico TEXT NOT NULL CHECK (publico IN ('todos_motoristas','motorista')),
  motorista_id UUID REFERENCES public.motoristas(id) ON DELETE SET NULL,
  titulo TEXT NOT NULL CHECK (char_length(titulo) BETWEEN 1 AND 120),
  mensagem TEXT NOT NULL CHECK (char_length(mensagem) BETWEEN 1 AND 500),
  tokens_alvo INTEGER NOT NULL DEFAULT 0,
  enviados INTEGER NOT NULL DEFAULT 0,
  falhas INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','enviado','parcial','erro','sem_tokens','sem_configuracao')),
  erro TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notificacoes_enviadas_criado_idx ON public.notificacoes_enviadas(criado_em DESC);
GRANT SELECT ON public.notificacoes_enviadas TO authenticated;
GRANT ALL ON public.notificacoes_enviadas TO service_role;
ALTER TABLE public.notificacoes_enviadas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "notificacoes admin leitura" ON public.notificacoes_enviadas;
CREATE POLICY "notificacoes admin leitura" ON public.notificacoes_enviadas FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
