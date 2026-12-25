-- ============================================================
-- v16 — MimesGolf: quien puede entrar
--
-- Una sola tabla de jugadores. Con correo = puede entrar en la app;
-- sin correo = invitado al que otro le apunta los golpes.
--
-- El repo es publico: aqui NO va ningun correo. El primer admin se crea
-- a mano en el SQL Editor (ver project-context/09-MIMESGOLF.md).
--
-- Para contar como miembro hacen falta las dos cosas:
--   1. la sesion se abrio con Google. Con contrasena no basta: alguien
--      podria registrarse con el correo de un amigo y esperar a que el
--      amigo pulse el enlace de confirmacion.
--   2. el correo que dio GOOGLE (auth.identities) esta en golf_jugadores
--      y activo. No vale auth.users.email: el usuario puede cambiarlo, y
--      caeria con el mismo truco del enlace.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.golf_jugadores (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  apodo      TEXT NOT NULL CHECK (char_length(btrim(apodo)) BETWEEN 1 AND 30),
  email      TEXT UNIQUE CHECK (email = lower(btrim(email)) AND email LIKE '%_@_%'),
  rol        TEXT NOT NULL DEFAULT 'jugador' CHECK (rol IN ('admin', 'jugador')),
  activo     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.golf_jugadores ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- Funciones de acceso
-- ------------------------------------------------------------

-- La sesion actual se abrio con OAuth (Google es el unico proveedor)
CREATE OR REPLACE FUNCTION public.golf_sesion_google()
RETURNS BOOLEAN
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT COALESCE(auth.jwt() -> 'amr', '[]'::jsonb) @> '[{"method": "oauth"}]'::jsonb;
$$;

-- id del jugador que corresponde a la sesion, o NULL si no tiene acceso
CREATE OR REPLACE FUNCTION public.golf_mi_id()
RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT j.id
  FROM auth.identities i
  JOIN public.golf_jugadores j ON j.email = lower(i.identity_data ->> 'email')
  WHERE i.user_id = auth.uid()
    AND i.provider = 'google'
    AND (i.identity_data ->> 'email_verified') IS DISTINCT FROM 'false'
    AND j.activo
    AND public.golf_sesion_google()
  ORDER BY j.created_at
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.golf_es_miembro()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$ SELECT public.golf_mi_id() IS NOT NULL; $$;

CREATE OR REPLACE FUNCTION public.golf_es_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.golf_jugadores
    WHERE id = public.golf_mi_id() AND rol = 'admin'
  );
$$;

-- Lo que la app pregunta al entrar. Distingue los motivos de rechazo
-- para poder decirle a cada uno que tiene que hacer.
CREATE OR REPLACE FUNCTION public.golf_yo()
RETURNS JSON
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jugador public.golf_jugadores;
BEGIN
  IF NOT public.golf_sesion_google() THEN
    RETURN json_build_object('estado', 'sin_google');
  END IF;

  SELECT * INTO v_jugador FROM public.golf_jugadores WHERE id = public.golf_mi_id();
  IF NOT FOUND THEN
    RETURN json_build_object('estado', 'no_invitado');
  END IF;

  RETURN json_build_object(
    'estado', 'miembro',
    'id', v_jugador.id,
    'apodo', v_jugador.apodo,
    'rol', v_jugador.rol
  );
END;
$$;

-- Lista completa con correos: solo para el admin
CREATE OR REPLACE FUNCTION public.golf_admin_jugadores()
RETURNS SETOF public.golf_jugadores
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.golf_jugadores
  WHERE public.golf_es_admin()
  ORDER BY activo DESC, lower(apodo);
$$;

-- En Supabase, revocar solo a PUBLIC no basta: anon y authenticated
-- reciben EXECUTE por privilegios por defecto.
REVOKE ALL ON FUNCTION
  public.golf_sesion_google(), public.golf_mi_id(), public.golf_es_miembro(),
  public.golf_es_admin(), public.golf_yo(), public.golf_admin_jugadores()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.golf_sesion_google(), public.golf_mi_id(), public.golf_es_miembro(),
  public.golf_es_admin(), public.golf_yo(), public.golf_admin_jugadores()
TO authenticated;

-- ------------------------------------------------------------
-- Permisos sobre la tabla
--   - los miembros ven apodos, nunca correos (permisos por columna)
--   - el admin anade, corrige y da de baja; nadie borra, para no romper
--     el historial de partidas
--   - el admin no puede tocar su propia fila ni nombrar otros admins
--     desde la app: asi no se queda fuera por error
-- ------------------------------------------------------------
REVOKE ALL ON public.golf_jugadores FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, apodo, rol, activo) ON public.golf_jugadores TO authenticated;
GRANT INSERT (apodo, email) ON public.golf_jugadores TO authenticated;
GRANT UPDATE (apodo, email, activo) ON public.golf_jugadores TO authenticated;

DROP POLICY IF EXISTS golf_jugadores_ver ON public.golf_jugadores;
CREATE POLICY golf_jugadores_ver ON public.golf_jugadores
  FOR SELECT TO authenticated USING (public.golf_es_miembro());

DROP POLICY IF EXISTS golf_jugadores_anadir ON public.golf_jugadores;
CREATE POLICY golf_jugadores_anadir ON public.golf_jugadores
  FOR INSERT TO authenticated WITH CHECK (public.golf_es_admin());

DROP POLICY IF EXISTS golf_jugadores_editar ON public.golf_jugadores;
CREATE POLICY golf_jugadores_editar ON public.golf_jugadores
  FOR UPDATE TO authenticated
  USING (public.golf_es_admin() AND id <> public.golf_mi_id())
  WITH CHECK (public.golf_es_admin() AND id <> public.golf_mi_id());
