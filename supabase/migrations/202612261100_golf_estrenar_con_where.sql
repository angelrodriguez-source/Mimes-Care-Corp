-- ============================================================
-- v19 — Arreglo de golf_estrenar
--
-- La API de Supabase carga la extension safeupdate, que rechaza todo DELETE
-- o UPDATE sin WHERE, tambien dentro de una funcion. El alta del primer
-- administrador borraba el codigo sin WHERE y fallaba siempre.
-- ============================================================

CREATE OR REPLACE FUNCTION public.golf_estrenar(p_codigo TEXT, p_apodo TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hash TEXT := encode(sha256(convert_to(COALESCE(p_codigo, ''), 'UTF8')), 'hex');
  v_email TEXT;
BEGIN
  -- Dos llamadas a la vez no pueden crear dos admins
  LOCK TABLE public.golf_estreno IN ACCESS EXCLUSIVE MODE;

  IF EXISTS (SELECT 1 FROM public.golf_jugadores WHERE rol = 'admin')
     OR NOT EXISTS (SELECT 1 FROM public.golf_estreno WHERE hash = v_hash) THEN
    RAISE EXCEPTION 'Este enlace ya no vale' USING ERRCODE = 'GF004';
  END IF;

  SELECT lower(i.identity_data ->> 'email') INTO v_email
  FROM auth.identities i
  WHERE i.user_id = auth.uid() AND i.provider = 'google'
    AND (i.identity_data ->> 'email_verified') IS DISTINCT FROM 'false'
    AND public.golf_sesion_google()
  LIMIT 1;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Entra con Google' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.golf_jugadores (apodo, email, rol) VALUES (btrim(p_apodo), v_email, 'admin')
  ON CONFLICT (email) DO UPDATE SET rol = 'admin', activo = TRUE;
  DELETE FROM public.golf_estreno WHERE hash = v_hash;
END;
$$;

REVOKE ALL ON FUNCTION public.golf_estrenar(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.golf_estrenar(TEXT, TEXT) TO authenticated;
