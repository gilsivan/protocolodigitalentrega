
CREATE TYPE public.app_role AS ENUM ('admin', 'loja', 'motorista');
CREATE TYPE public.loja_status AS ENUM ('ativa', 'inativa');
CREATE TYPE public.motorista_status AS ENUM ('ativo', 'inativo', 'ferias', 'afastado');
CREATE TYPE public.entrega_status AS ENUM (
  'pendente','motorista_atribuido','em_preparacao','em_rota',
  'entregue','confirmada','contestada','cancelada'
);
CREATE TYPE public.ocorrencia_status AS ENUM ('aberta','em_analise','resolvida','encerrada');

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL DEFAULT '',
  email TEXT,
  telefone TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  loja_id UUID,
  motorista_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.current_loja_id()
RETURNS UUID LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT loja_id FROM public.user_roles WHERE user_id = auth.uid() AND role = 'loja' LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_motorista_id()
RETURNS UUID LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT motorista_id FROM public.user_roles WHERE user_id = auth.uid() AND role = 'motorista' LIMIT 1;
$$;

CREATE TABLE public.lojas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  razao_social TEXT NOT NULL,
  nome_fantasia TEXT NOT NULL,
  cnpj TEXT,
  telefone TEXT,
  email TEXT,
  endereco TEXT,
  cidade TEXT,
  estado TEXT,
  responsavel TEXT,
  status public.loja_status NOT NULL DEFAULT 'ativa',
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lojas TO authenticated;
GRANT ALL ON public.lojas TO service_role;
ALTER TABLE public.lojas ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.motoristas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  cpf TEXT, rg TEXT, telefone TEXT, email TEXT,
  data_nascimento DATE,
  cnh TEXT, cnh_categoria TEXT, cnh_validade DATE,
  veiculo TEXT, placa TEXT, tipo_veiculo TEXT, capacidade_carga TEXT,
  status public.motorista_status NOT NULL DEFAULT 'ativo',
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.motoristas TO authenticated;
GRANT ALL ON public.motoristas TO service_role;
ALTER TABLE public.motoristas ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.clientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loja_id UUID REFERENCES public.lojas(id) ON DELETE SET NULL,
  nome TEXT NOT NULL,
  documento TEXT, telefone TEXT, email TEXT,
  endereco TEXT, cidade TEXT, estado TEXT, cep TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clientes TO authenticated;
GRANT ALL ON public.clientes TO service_role;
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;

CREATE SEQUENCE public.protocolo_seq START 100000;

CREATE OR REPLACE FUNCTION public.gen_protocolo()
RETURNS TEXT LANGUAGE SQL VOLATILE AS $$
  SELECT 'PROT-' || to_char(now(),'YYYYMMDD') || '-' || nextval('public.protocolo_seq')::text;
$$;

CREATE TABLE public.entregas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  protocolo TEXT NOT NULL UNIQUE DEFAULT public.gen_protocolo(),
  token_publico TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24),'hex'),
  numero_pedido TEXT NOT NULL,
  loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE RESTRICT,
  motorista_id UUID REFERENCES public.motoristas(id) ON DELETE SET NULL,
  cliente_nome TEXT NOT NULL,
  cliente_documento TEXT, cliente_telefone TEXT, cliente_email TEXT,
  endereco TEXT NOT NULL, cidade TEXT, estado TEXT, cep TEXT,
  produtos TEXT, quantidade INTEGER, observacoes TEXT,
  data_prevista DATE,
  status public.entrega_status NOT NULL DEFAULT 'pendente',
  rota_inicio_at TIMESTAMPTZ, rota_fim_at TIMESTAMPTZ,
  lat_inicial NUMERIC, lng_inicial NUMERIC,
  lat_final NUMERIC, lng_final NUMERIC, km_total NUMERIC,
  entregue_at TIMESTAMPTZ,
  recebedor_nome TEXT, recebedor_documento TEXT, entrega_observacoes TEXT,
  assinatura_url TEXT, foto_recebedor_url TEXT, foto_fachada_url TEXT,
  lat_entrega NUMERIC, lng_entrega NUMERIC,
  confirmado_at TIMESTAMPTZ, contestado_at TIMESTAMPTZ, contestacao_motivo TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.entregas (loja_id);
CREATE INDEX ON public.entregas (motorista_id);
CREATE INDEX ON public.entregas (status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.entregas TO authenticated;
GRANT ALL ON public.entregas TO service_role;
ALTER TABLE public.entregas ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.evidencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entrega_id UUID NOT NULL REFERENCES public.entregas(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.evidencias TO authenticated;
GRANT ALL ON public.evidencias TO service_role;
ALTER TABLE public.evidencias ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.localizacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entrega_id UUID NOT NULL REFERENCES public.entregas(id) ON DELETE CASCADE,
  lat NUMERIC NOT NULL, lng NUMERIC NOT NULL,
  registrado_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.localizacoes (entrega_id, registrado_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.localizacoes TO authenticated;
GRANT ALL ON public.localizacoes TO service_role;
ALTER TABLE public.localizacoes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ocorrencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero TEXT NOT NULL UNIQUE DEFAULT ('OC-' || to_char(now(),'YYYYMMDD') || '-' || substr(encode(gen_random_bytes(3),'hex'),1,6)),
  entrega_id UUID NOT NULL REFERENCES public.entregas(id) ON DELETE CASCADE,
  motivo TEXT NOT NULL, observacoes TEXT,
  status public.ocorrencia_status NOT NULL DEFAULT 'aberta',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ocorrencias TO authenticated;
GRANT ALL ON public.ocorrencias TO service_role;
ALTER TABLE public.ocorrencias ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.auditoria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  perfil TEXT, acao TEXT NOT NULL,
  entidade TEXT, entidade_id UUID,
  detalhes JSONB, ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.auditoria TO authenticated;
GRANT ALL ON public.auditoria TO service_role;
ALTER TABLE public.auditoria ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "profiles self read" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "profiles self update" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "profiles insert" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "profiles admin delete" ON public.profiles FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(),'admin'));

CREATE POLICY "roles self read" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "roles admin manage" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE POLICY "lojas admin all" ON public.lojas FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "lojas own read" ON public.lojas FOR SELECT TO authenticated
  USING (id = public.current_loja_id());
CREATE POLICY "lojas motorista read" ON public.lojas FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'motorista'));

CREATE POLICY "motoristas admin all" ON public.motoristas FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "motoristas loja read" ON public.motoristas FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'loja'));
CREATE POLICY "motoristas own read" ON public.motoristas FOR SELECT TO authenticated
  USING (id = public.current_motorista_id());

CREATE POLICY "clientes admin all" ON public.clientes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "clientes loja all" ON public.clientes FOR ALL TO authenticated
  USING (loja_id = public.current_loja_id()) WITH CHECK (loja_id = public.current_loja_id());

CREATE POLICY "entregas admin all" ON public.entregas FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "entregas loja all" ON public.entregas FOR ALL TO authenticated
  USING (loja_id = public.current_loja_id()) WITH CHECK (loja_id = public.current_loja_id());
CREATE POLICY "entregas motorista read" ON public.entregas FOR SELECT TO authenticated
  USING (motorista_id = public.current_motorista_id());
CREATE POLICY "entregas motorista update" ON public.entregas FOR UPDATE TO authenticated
  USING (motorista_id = public.current_motorista_id())
  WITH CHECK (motorista_id = public.current_motorista_id());

CREATE POLICY "evidencias admin all" ON public.evidencias FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "evidencias loja read" ON public.evidencias FOR SELECT TO authenticated
  USING (EXISTS(SELECT 1 FROM public.entregas e WHERE e.id=entrega_id AND e.loja_id=public.current_loja_id()));
CREATE POLICY "evidencias motorista manage" ON public.evidencias FOR ALL TO authenticated
  USING (EXISTS(SELECT 1 FROM public.entregas e WHERE e.id=entrega_id AND e.motorista_id=public.current_motorista_id()))
  WITH CHECK (EXISTS(SELECT 1 FROM public.entregas e WHERE e.id=entrega_id AND e.motorista_id=public.current_motorista_id()));

CREATE POLICY "loc admin all" ON public.localizacoes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "loc loja read" ON public.localizacoes FOR SELECT TO authenticated
  USING (EXISTS(SELECT 1 FROM public.entregas e WHERE e.id=entrega_id AND e.loja_id=public.current_loja_id()));
CREATE POLICY "loc motorista manage" ON public.localizacoes FOR ALL TO authenticated
  USING (EXISTS(SELECT 1 FROM public.entregas e WHERE e.id=entrega_id AND e.motorista_id=public.current_motorista_id()))
  WITH CHECK (EXISTS(SELECT 1 FROM public.entregas e WHERE e.id=entrega_id AND e.motorista_id=public.current_motorista_id()));

CREATE POLICY "oc admin all" ON public.ocorrencias FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "oc loja read" ON public.ocorrencias FOR SELECT TO authenticated
  USING (EXISTS(SELECT 1 FROM public.entregas e WHERE e.id=entrega_id AND e.loja_id=public.current_loja_id()));
CREATE POLICY "oc loja create" ON public.ocorrencias FOR INSERT TO authenticated
  WITH CHECK (EXISTS(SELECT 1 FROM public.entregas e WHERE e.id=entrega_id AND e.loja_id=public.current_loja_id()));

CREATE POLICY "audit admin read" ON public.auditoria FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "audit self insert" ON public.auditoria FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Triggers
CREATE OR REPLACE FUNCTION public.tg_updated_at() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER t_profiles_upd BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.tg_updated_at();
CREATE TRIGGER t_lojas_upd BEFORE UPDATE ON public.lojas FOR EACH ROW EXECUTE FUNCTION public.tg_updated_at();
CREATE TRIGGER t_motoristas_upd BEFORE UPDATE ON public.motoristas FOR EACH ROW EXECUTE FUNCTION public.tg_updated_at();
CREATE TRIGGER t_clientes_upd BEFORE UPDATE ON public.clientes FOR EACH ROW EXECUTE FUNCTION public.tg_updated_at();
CREATE TRIGGER t_entregas_upd BEFORE UPDATE ON public.entregas FOR EACH ROW EXECUTE FUNCTION public.tg_updated_at();
CREATE TRIGGER t_oc_upd BEFORE UPDATE ON public.ocorrencias FOR EACH ROW EXECUTE FUNCTION public.tg_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  INSERT INTO public.profiles (id, nome, email) VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'nome', split_part(NEW.email,'@',1)),
    NEW.email
  ) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Storage policies (bucket already created)
CREATE POLICY "evidencias upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'evidencias');
CREATE POLICY "evidencias read auth" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'evidencias');
CREATE POLICY "evidencias read anon" ON storage.objects FOR SELECT TO anon
  USING (bucket_id = 'evidencias');
