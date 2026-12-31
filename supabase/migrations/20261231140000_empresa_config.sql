-- Configuracoes da empresa responsavel pela operacao (singleton).
-- Leitura publica somente pela RPC get_empresa_publica, com os campos
-- que aparecem nas paginas legais e no comprovante. Escrita: admin.
-- Idempotente.

CREATE TABLE IF NOT EXISTS public.empresa_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  razao_social text,
  nome_fantasia text,
  cnpj text CHECK (cnpj IS NULL OR cnpj ~ '^[0-9]{14}$'),
  endereco text,
  email_contato text,
  telefone text,
  encarregado_nome text,
  encarregado_email text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.empresa_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "empresa_config admin" ON public.empresa_config;
CREATE POLICY "empresa_config admin" ON public.empresa_config
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.empresa_config FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.empresa_config TO authenticated;

CREATE OR REPLACE FUNCTION public.get_empresa_publica()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT jsonb_build_object(
      'razao_social', razao_social,
      'nome_fantasia', nome_fantasia,
      'cnpj', cnpj,
      'endereco', endereco,
      'email_contato', email_contato,
      'telefone', telefone,
      'encarregado_nome', encarregado_nome,
      'encarregado_email', encarregado_email
    ) FROM public.empresa_config WHERE id),
    '{}'::jsonb
  );
$$;

REVOKE ALL ON FUNCTION public.get_empresa_publica() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_empresa_publica() TO anon, authenticated;
