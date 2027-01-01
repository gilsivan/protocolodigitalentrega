-- Controle e fechamento de KM por motorista.
-- Idempotente. valor_por_km fica fora do SELECT comum: loja lê
-- motoristas para atribuir entregas e motorista lê o próprio cadastro,
-- então o valor só sai por RPC de administrador.

ALTER TABLE public.motoristas
  ADD COLUMN IF NOT EXISTS valor_por_km NUMERIC(12,4);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'motoristas_valor_por_km_nao_negativo'
      AND conrelid = 'public.motoristas'::regclass
  ) THEN
    ALTER TABLE public.motoristas
      ADD CONSTRAINT motoristas_valor_por_km_nao_negativo
      CHECK (valor_por_km IS NULL OR valor_por_km >= 0);
  END IF;
END $$;

REVOKE SELECT ON public.motoristas FROM authenticated;
GRANT SELECT (
  id, nome, cpf, rg, telefone, email, data_nascimento,
  cnh, cnh_categoria, cnh_validade, veiculo, placa, tipo_veiculo,
  capacidade_carga, status, user_id, created_at, updated_at
) ON public.motoristas TO authenticated;

CREATE OR REPLACE FUNCTION public.proteger_valor_por_km()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NOT public.has_role(auth.uid(), 'admin')
     AND NEW.valor_por_km IS DISTINCT FROM OLD.valor_por_km THEN
    RAISE EXCEPTION 'Somente o administrador pode alterar o valor por km.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS t_motoristas_valor_por_km ON public.motoristas;
CREATE TRIGGER t_motoristas_valor_por_km
BEFORE UPDATE OF valor_por_km ON public.motoristas
FOR EACH ROW EXECUTE FUNCTION public.proteger_valor_por_km();

CREATE OR REPLACE FUNCTION public.get_valores_km_motoristas()
RETURNS TABLE (motorista_id UUID, valor_por_km NUMERIC)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Somente o administrador pode ver o valor por km.';
  END IF;
  RETURN QUERY SELECT m.id, m.valor_por_km FROM public.motoristas m;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_valor_km_motorista(
  _motorista_id UUID,
  _valor_por_km NUMERIC
)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Somente o administrador pode alterar o valor por km.';
  END IF;
  IF _valor_por_km IS NOT NULL AND _valor_por_km < 0 THEN
    RAISE EXCEPTION 'O valor por km não pode ser negativo.';
  END IF;
  UPDATE public.motoristas
  SET valor_por_km = _valor_por_km
  WHERE id = _motorista_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Motorista não encontrado.';
  END IF;
  RETURN _valor_por_km;
END;
$$;

REVOKE ALL ON FUNCTION public.get_valores_km_motoristas() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_valor_km_motorista(UUID, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_valores_km_motoristas() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_valor_km_motorista(UUID, NUMERIC) TO authenticated;

CREATE TABLE IF NOT EXISTS public.km_jornadas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  motorista_id UUID NOT NULL REFERENCES public.motoristas(id) ON DELETE RESTRICT,
  data DATE NOT NULL DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date,
  km_inicial NUMERIC(12,1) NOT NULL CHECK (km_inicial >= 0),
  km_final NUMERIC(12,1) CHECK (km_final IS NULL OR km_final >= km_inicial),
  foto_inicial_url TEXT,
  foto_final_url TEXT,
  km_declarado NUMERIC(12,1) GENERATED ALWAYS AS (
    CASE WHEN km_final IS NULL THEN NULL ELSE km_final - km_inicial END
  ) STORED,
  km_gps_estimado NUMERIC(12,3) CHECK (km_gps_estimado IS NULL OR km_gps_estimado > 0),
  divergencia_km NUMERIC(12,3),
  divergencia_pct NUMERIC(10,2) CHECK (divergencia_pct IS NULL OR divergencia_pct >= 0),
  valor_por_km_aplicado NUMERIC(12,4)
    CHECK (valor_por_km_aplicado IS NULL OR valor_por_km_aplicado >= 0),
  valor_total NUMERIC(12,2) CHECK (valor_total IS NULL OR valor_total >= 0),
  status TEXT NOT NULL DEFAULT 'aberto'
    CHECK (status IN ('aberto', 'pendente', 'aprovado', 'pago')),
  observacao TEXT,
  abertura_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  fechamento_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (motorista_id, data)
);

CREATE INDEX IF NOT EXISTS km_jornadas_data_idx
  ON public.km_jornadas (data DESC, status);
CREATE INDEX IF NOT EXISTS km_jornadas_motorista_idx
  ON public.km_jornadas (motorista_id, data DESC);

GRANT SELECT, INSERT, UPDATE ON public.km_jornadas TO authenticated;
GRANT ALL ON public.km_jornadas TO service_role;
ALTER TABLE public.km_jornadas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "km jornadas admin all" ON public.km_jornadas;
CREATE POLICY "km jornadas admin all" ON public.km_jornadas
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "km jornadas motorista read" ON public.km_jornadas;
CREATE POLICY "km jornadas motorista read" ON public.km_jornadas
FOR SELECT TO authenticated
USING (motorista_id = public.current_motorista_id());

DROP POLICY IF EXISTS "km jornadas motorista insert" ON public.km_jornadas;
CREATE POLICY "km jornadas motorista insert" ON public.km_jornadas
FOR INSERT TO authenticated
WITH CHECK (
  motorista_id = public.current_motorista_id()
  AND status = 'aberto'
);

DROP POLICY IF EXISTS "km jornadas motorista update" ON public.km_jornadas;
CREATE POLICY "km jornadas motorista update" ON public.km_jornadas
FOR UPDATE TO authenticated
USING (
  motorista_id = public.current_motorista_id()
  AND status = 'aberto'
)
WITH CHECK (
  motorista_id = public.current_motorista_id()
  AND status IN ('aberto', 'pendente')
);

CREATE OR REPLACE FUNCTION public.proteger_km_jornada()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin BOOLEAN := auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin')
    OR current_setting('pde.km_gps_calc', true) = '1';
  v_valor NUMERIC;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT v_admin THEN
      NEW.km_gps_estimado := NULL;
      NEW.divergencia_km := NULL;
      NEW.divergencia_pct := NULL;
      NEW.valor_por_km_aplicado := NULL;
      NEW.valor_total := NULL;
      NEW.fechamento_at := NULL;
      IF NEW.status <> 'aberto' OR NEW.km_final IS NOT NULL THEN
        RAISE EXCEPTION 'A jornada começa aberta, só com o KM inicial.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF NOT v_admin THEN
    IF OLD.status <> 'aberto' THEN
      RAISE EXCEPTION 'Jornada já fechada não pode ser alterada pelo motorista.';
    END IF;
    IF NEW.motorista_id IS DISTINCT FROM OLD.motorista_id
       OR NEW.data IS DISTINCT FROM OLD.data
       OR NEW.abertura_at IS DISTINCT FROM OLD.abertura_at THEN
      RAISE EXCEPTION 'Motorista, data e abertura da jornada não podem ser alterados.';
    END IF;
    -- Campos calculados/auditoria nunca vêm do cliente do motorista.
    NEW.km_gps_estimado := OLD.km_gps_estimado;
    NEW.divergencia_km := OLD.divergencia_km;
    NEW.divergencia_pct := OLD.divergencia_pct;
    NEW.valor_por_km_aplicado := OLD.valor_por_km_aplicado;
    NEW.valor_total := OLD.valor_total;
    IF NEW.status NOT IN ('aberto', 'pendente') THEN
      RAISE EXCEPTION 'O motorista não pode aprovar ou marcar a jornada como paga.';
    END IF;
  END IF;

  IF NEW.status = 'pendente' AND OLD.status = 'aberto' THEN
    IF NEW.km_final IS NULL THEN
      RAISE EXCEPTION 'Informe o KM final para fechar a jornada.';
    END IF;
    NEW.fechamento_at := COALESCE(NEW.fechamento_at, now());
    -- Snapshot: reajuste futuro não altera fechamento já feito.
    IF NEW.valor_por_km_aplicado IS NULL THEN
      SELECT valor_por_km INTO v_valor
      FROM public.motoristas WHERE id = NEW.motorista_id;
      NEW.valor_por_km_aplicado := v_valor;
    END IF;
    NEW.valor_total := CASE
      WHEN NEW.valor_por_km_aplicado IS NULL THEN NULL
      ELSE round((NEW.km_final - NEW.km_inicial) * NEW.valor_por_km_aplicado, 2)
    END;
  END IF;

  IF v_admin AND NEW.status = 'aprovado' AND OLD.status <> 'aprovado' THEN
    IF OLD.status <> 'pendente' THEN
      RAISE EXCEPTION 'Só jornada pendente pode ser aprovada.';
    END IF;
    IF NEW.valor_por_km_aplicado IS NULL THEN
      SELECT valor_por_km INTO v_valor
      FROM public.motoristas WHERE id = NEW.motorista_id;
      NEW.valor_por_km_aplicado := v_valor;
    END IF;
    NEW.valor_total := CASE
      WHEN NEW.valor_por_km_aplicado IS NULL OR NEW.km_final IS NULL THEN NULL
      ELSE round((NEW.km_final - NEW.km_inicial) * NEW.valor_por_km_aplicado, 2)
    END;
  END IF;

  IF v_admin AND NEW.status = 'pago' AND OLD.status <> 'pago' AND OLD.status <> 'aprovado' THEN
    RAISE EXCEPTION 'Só jornada aprovada pode ser marcada como paga.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS t_km_jornadas_proteger ON public.km_jornadas;
CREATE TRIGGER t_km_jornadas_proteger
BEFORE INSERT OR UPDATE ON public.km_jornadas
FOR EACH ROW EXECUTE FUNCTION public.proteger_km_jornada();

DROP TRIGGER IF EXISTS t_km_jornadas_upd ON public.km_jornadas;
CREATE TRIGGER t_km_jornadas_upd
BEFORE UPDATE ON public.km_jornadas
FOR EACH ROW EXECUTE FUNCTION public.tg_updated_at();

CREATE OR REPLACE FUNCTION public.calcular_km_gps_jornada(_jornada_id UUID)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jornada public.km_jornadas%ROWTYPE;
  v_total NUMERIC;
  v_segmentos INTEGER;
BEGIN
  SELECT * INTO v_jornada FROM public.km_jornadas WHERE id = _jornada_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Jornada não encontrada.';
  END IF;
  IF auth.uid() IS NOT NULL
     AND NOT public.has_role(auth.uid(), 'admin')
     AND v_jornada.motorista_id IS DISTINCT FROM public.current_motorista_id() THEN
    RAISE EXCEPTION 'Sem acesso a esta jornada.';
  END IF;

  WITH pontos AS (
    SELECT
      l.lat::double precision AS lat,
      l.lng::double precision AS lng,
      l.registrado_at,
      lag(l.lat::double precision) OVER (ORDER BY l.registrado_at) AS lat_ant,
      lag(l.lng::double precision) OVER (ORDER BY l.registrado_at) AS lng_ant,
      lag(l.registrado_at) OVER (ORDER BY l.registrado_at) AS registrado_ant
    FROM public.localizacoes l
    JOIN public.entregas e ON e.id = l.entrega_id
    WHERE e.motorista_id = v_jornada.motorista_id
      AND l.registrado_at >= v_jornada.abertura_at - interval '5 minutes'
      AND l.registrado_at <= COALESCE(v_jornada.fechamento_at, now()) + interval '5 minutes'
      AND abs(l.lat) <= 90 AND abs(l.lng) <= 180
  ), segmentos AS (
    SELECT
      6371 * 2 * asin(least(1, sqrt(
        sin(radians(lat - lat_ant) / 2) ^ 2
        + cos(radians(lat_ant)) * cos(radians(lat))
          * sin(radians(lng - lng_ant) / 2) ^ 2
      ))) AS distancia_km,
      extract(epoch FROM (registrado_at - registrado_ant)) AS segundos
    FROM pontos
    WHERE lat_ant IS NOT NULL
  ), validos AS (
    SELECT distancia_km
    FROM segmentos
    WHERE distancia_km >= 0.01
      AND segundos >= 0
      AND (segundos = 0 OR distancia_km / (segundos / 3600.0) <= 160)
      AND NOT (distancia_km > 5 AND segundos < 300)
  )
  SELECT sum(distancia_km), count(*) INTO v_total, v_segmentos FROM validos;

  PERFORM set_config('pde.km_gps_calc', '1', true);
  IF v_segmentos = 0 OR v_total IS NULL OR v_total <= 0 THEN
    UPDATE public.km_jornadas
    SET km_gps_estimado = NULL,
        divergencia_km = NULL,
        divergencia_pct = NULL
    WHERE id = _jornada_id;
    RETURN NULL;
  END IF;

  UPDATE public.km_jornadas
  SET km_gps_estimado = round(v_total, 3),
      divergencia_km = CASE
        WHEN km_declarado IS NULL THEN NULL
        ELSE round(km_declarado - v_total, 3)
      END,
      divergencia_pct = CASE
        WHEN km_declarado IS NULL THEN NULL
        ELSE round(abs(km_declarado - v_total) / v_total * 100, 2)
      END
  WHERE id = _jornada_id;

  RETURN round(v_total, 3);
END;
$$;

REVOKE ALL ON FUNCTION public.calcular_km_gps_jornada(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.calcular_km_gps_jornada(UUID) TO authenticated;
