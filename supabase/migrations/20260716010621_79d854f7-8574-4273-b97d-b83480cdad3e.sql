
-- Hide token_publico from motoristas by exposing it only via a secure function
CREATE OR REPLACE FUNCTION public.get_entrega_link(_entrega_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _token text;
  _loja uuid;
BEGIN
  SELECT token_publico, loja_id INTO _token, _loja
  FROM public.entregas WHERE id = _entrega_id;
  IF _token IS NULL THEN RETURN NULL; END IF;
  IF public.has_role(auth.uid(), 'admin') THEN
    RETURN _token;
  END IF;
  IF public.has_role(auth.uid(), 'loja') AND _loja = public.current_loja_id() THEN
    RETURN _token;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.get_entrega_link(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_entrega_link(uuid) TO authenticated;

-- Column-level protection: remove token_publico visibility from authenticated users
-- Motoristas (and lojas/admins) cannot read this column via the Data API anymore.
-- Admins & Lojas access it via public.get_entrega_link() RPC.
-- Anon still needs it for the public confirmation page (/protocolo/:token).
REVOKE SELECT (token_publico) ON public.entregas FROM authenticated;
GRANT SELECT (token_publico) ON public.entregas TO anon;
GRANT SELECT (token_publico) ON public.entregas TO service_role;
