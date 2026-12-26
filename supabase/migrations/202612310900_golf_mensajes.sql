-- ============================================================
-- MimesGolf v24: mensajes de la peña
--
-- Un chat del grupo y mensajes para un jugador concreto. Quien escribe a uno
-- decide si lo ve solo esa persona (privado) o lo ve toda la peña aunque vaya
-- para ella.
--
-- Solo anade. Las tablas van cerradas: todo pasa por funciones, que son las
-- que deciden quien lee que. Un mensaje privado solo lo entregan a quien lo
-- escribe y a quien lo recibe: tampoco al administrador. (No va cifrado: quien
-- tiene acceso a la base de datos lo puede leer.)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.golf_mensajes (
  -- Lo pone el movil: reenviar el mismo mensaje tras un corte no lo duplica
  id          UUID PRIMARY KEY,
  de          UUID NOT NULL REFERENCES public.golf_jugadores(id),
  -- Sin destinatario es para toda la peña
  para        UUID REFERENCES public.golf_jugadores(id),
  privado     BOOLEAN NOT NULL DEFAULT FALSE,
  texto       TEXT NOT NULL CHECK (char_length(texto) <= 500),
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Cambia al borrarlo: asi los demas moviles se enteran en la siguiente descarga
  cambiado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  borrado_en  TIMESTAMPTZ,
  CONSTRAINT golf_mensajes_no_a_si_mismo CHECK (para IS DISTINCT FROM de),
  CONSTRAINT golf_mensajes_privado_para_alguien CHECK (NOT privado OR para IS NOT NULL),
  -- Borrado se queda sin texto; vivo, tiene algo escrito
  CONSTRAINT golf_mensajes_con_texto CHECK (CASE WHEN borrado_en IS NULL THEN char_length(btrim(texto)) >= 1 ELSE texto = '' END)
);
CREATE INDEX IF NOT EXISTS golf_mensajes_cambiado ON public.golf_mensajes (cambiado_en);
CREATE INDEX IF NOT EXISTS golf_mensajes_creado ON public.golf_mensajes (creado_en DESC);
CREATE INDEX IF NOT EXISTS golf_mensajes_de ON public.golf_mensajes (de, creado_en DESC);

-- Hasta donde ha leido cada uno en cada conversacion: 'pena' o el id del otro jugador
CREATE TABLE IF NOT EXISTS public.golf_mensajes_leidos (
  jugador UUID NOT NULL REFERENCES public.golf_jugadores(id) ON DELETE CASCADE,
  hilo    TEXT NOT NULL CHECK (hilo = 'pena' OR hilo ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  hasta   TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (jugador, hilo)
);

ALTER TABLE public.golf_mensajes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.golf_mensajes_leidos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.golf_mensajes, public.golf_mensajes_leidos FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------
-- Internas
-- ------------------------------------------------------------

-- El mensaje tal como baja al movil
CREATE OR REPLACE FUNCTION public.golf_mensaje_json(m public.golf_mensajes)
RETURNS JSON
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT json_build_object('id', m.id, 'de', m.de, 'para', m.para, 'privado', m.privado,
                           'texto', m.texto, 'en', m.creado_en, 'borrado', m.borrado_en IS NOT NULL);
$$;

-- La conversacion pedida, bien escrita: 'pena' o el id de otro jugador
CREATE OR REPLACE FUNCTION public.golf_hilo_ok(p_hilo TEXT, p_yo UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_hilo IS NOT NULL AND (p_hilo = 'pena' OR (
    p_hilo ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND p_hilo <> p_yo::text
    AND EXISTS (SELECT 1 FROM public.golf_jugadores j WHERE j.id = p_hilo::uuid)));
$$;

-- ------------------------------------------------------------
-- Escribir y borrar
-- ------------------------------------------------------------

-- {id, texto, para?, privado?}. Repetir el mismo id no cambia nada.
CREATE OR REPLACE FUNCTION public.golf_enviar_mensaje(p JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo      UUID := public.golf_exigir_jugador();
  v_id      UUID := (p ->> 'id')::uuid;
  v_para    UUID := (p ->> 'para')::uuid;
  v_privado BOOLEAN;
  v_texto   TEXT;
BEGIN
  IF jsonb_typeof(p -> 'texto') IS DISTINCT FROM 'string'
     OR COALESCE(jsonb_typeof(p -> 'privado'), 'null') NOT IN ('boolean', 'null') THEN
    RAISE EXCEPTION 'Mensaje no valido' USING ERRCODE = '22023';
  END IF;
  v_privado := COALESCE((p ->> 'privado')::boolean, FALSE);
  -- Sin blancos alrededor, tampoco los que no se ven (espacio duro, de ancho cero...)
  v_texto := regexp_replace(p ->> 'texto',
    '^[\s\u00A0\u1680\u2000-\u200D\u2028\u2029\u202F\u205F\u2060\u3000\uFEFF]+|[\s\u00A0\u1680\u2000-\u200D\u2028\u2029\u202F\u205F\u2060\u3000\uFEFF]+$', '', 'g');
  IF v_id IS NULL OR char_length(v_texto) NOT BETWEEN 1 AND 500
     OR (v_privado AND v_para IS NULL) OR v_para = v_yo THEN
    RAISE EXCEPTION 'Mensaje no valido' USING ERRCODE = '22023';
  END IF;
  -- Ya subio en un intento anterior: nada que hacer (ni se mira el tope). Solo si es
  -- suyo: con el id de un mensaje ajeno contesta como con uno libre, sin confirmar que existe
  IF EXISTS (SELECT 1 FROM public.golf_mensajes WHERE id = v_id AND de = v_yo) THEN
    RETURN;
  END IF;
  -- Solo se escribe a quien puede entrar a leerlo: un jugador de alta y con cuenta
  IF v_para IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.golf_jugadores j WHERE j.id = v_para AND j.activo AND j.email IS NOT NULL) THEN
    RAISE EXCEPTION 'Ese jugador no puede recibir mensajes' USING ERRCODE = 'GF002';
  END IF;
  -- De uno en uno por jugador: varios envios a la vez no se saltan el tope
  PERFORM pg_advisory_xact_lock(hashtextextended('golf_mensajes:' || v_yo::text, 0));
  IF (SELECT count(*) FROM public.golf_mensajes WHERE de = v_yo AND creado_en > NOW() - INTERVAL '1 day') >= 300 THEN
    RAISE EXCEPTION 'Demasiados mensajes en un dia' USING ERRCODE = 'GF009';
  END IF;

  INSERT INTO public.golf_mensajes (id, de, para, privado, texto)
  VALUES (v_id, v_yo, v_para, v_privado, v_texto)
  ON CONFLICT (id) DO NOTHING;
END;
$$;

-- Lo borra quien lo escribio. El administrador, solo los que ve toda la peña.
-- Se queda la fila, sin texto, para que los demas moviles lo quiten.
CREATE OR REPLACE FUNCTION public.golf_borrar_mensaje(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
  v_m  public.golf_mensajes;
BEGIN
  SELECT * INTO v_m FROM public.golf_mensajes WHERE id = p_id FOR UPDATE;
  -- Un privado ajeno se contesta igual que uno que no existe: ni se confirma que lo hay
  IF NOT FOUND OR (v_m.privado AND v_yo NOT IN (v_m.de, v_m.para)) THEN
    RAISE EXCEPTION 'Ese mensaje no existe' USING ERRCODE = 'GF002';
  END IF;
  IF v_m.de <> v_yo AND (v_m.privado OR NOT public.golf_es_admin()) THEN
    RAISE EXCEPTION 'Ese mensaje solo lo borra quien lo escribio' USING ERRCODE = 'GF003';
  END IF;
  IF v_m.borrado_en IS NOT NULL THEN
    RETURN;
  END IF;
  UPDATE public.golf_mensajes SET borrado_en = NOW(), cambiado_en = NOW(), texto = '' WHERE id = p_id;
END;
$$;

-- ------------------------------------------------------------
-- Leer
-- ------------------------------------------------------------

-- Lo que quien llama puede ver, y hasta donde ha leido cada conversacion.
--   * La primera vez (sin p_desde): los 300 ultimos y, ademas, el ultimo de cada
--     conversacion privada suya, para que ninguna se quede sin salir en su buzon.
--   * Despues: lo cambiado desde p_desde (tambien lo borrado, para quitarlo), de lo
--     mas viejo a lo mas nuevo y de 300 en 300. Si la tanda viene llena, 'mas' lo
--     dice y 'hasta' es desde donde pedir la siguiente; si no, 'hasta' es ahora.
-- Se mira un minuto antes de p_desde: lo que se estaba guardando mientras se
-- descargaba la vez anterior no se pierde.
CREATE OR REPLACE FUNCTION public.golf_mensajes(p_desde TIMESTAMPTZ DEFAULT NULL)
RETURNS JSON
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo     UUID := public.golf_exigir_jugador();
  v_leidos JSON := (SELECT COALESCE(json_object_agg(l.hilo, l.hasta), '{}')
                    FROM public.golf_mensajes_leidos l WHERE l.jugador = v_yo);
BEGIN
  IF p_desde IS NULL OR NOT isfinite(p_desde) THEN
    RETURN json_build_object('hasta', NOW(), 'mas', FALSE, 'leidos', v_leidos,
      'mensajes', (SELECT COALESCE(json_agg(public.golf_mensaje_json(x) ORDER BY x.creado_en, x.id), '[]') FROM (
        (SELECT m.* FROM public.golf_mensajes m
         WHERE m.borrado_en IS NULL AND (NOT m.privado OR v_yo IN (m.de, m.para))
         ORDER BY m.creado_en DESC, m.id DESC LIMIT 300)
        UNION
        (SELECT DISTINCT ON (CASE WHEN m.de = v_yo THEN m.para ELSE m.de END) m.*
         FROM public.golf_mensajes m
         WHERE m.borrado_en IS NULL AND m.privado AND v_yo IN (m.de, m.para)
         ORDER BY CASE WHEN m.de = v_yo THEN m.para ELSE m.de END, m.creado_en DESC, m.id DESC)) x));
  END IF;

  RETURN (
    WITH tanda AS (
      SELECT m.* FROM public.golf_mensajes m
      WHERE (NOT m.privado OR v_yo IN (m.de, m.para)) AND m.cambiado_en >= p_desde - INTERVAL '1 minute'
      ORDER BY m.cambiado_en, m.id LIMIT 300)
    SELECT json_build_object(
      'mas', count(*) = 300,
      -- Llena: la siguiente empieza en el ultimo cambio de esta (el minuto que se le suma es el que se resta al pedir)
      'hasta', CASE WHEN count(*) = 300 THEN max(t.cambiado_en) + INTERVAL '1 minute' ELSE NOW() END,
      'leidos', v_leidos,
      'mensajes', COALESCE(json_agg(public.golf_mensaje_json(t) ORDER BY t.creado_en, t.id), '[]'))
    FROM tanda t);
END;
$$;

-- Los 50 anteriores a un momento dentro de una conversacion: 'pena' (lo que ve
-- todo el grupo) o el id del otro (los privados entre los dos)
CREATE OR REPLACE FUNCTION public.golf_mensajes_antes(p_hilo TEXT, p_antes TIMESTAMPTZ)
RETURNS JSON
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_yo UUID := public.golf_exigir_jugador();
BEGIN
  IF p_antes IS NULL OR p_antes = '-infinity' OR NOT public.golf_hilo_ok(p_hilo, v_yo) THEN
    RAISE EXCEPTION 'Conversacion no valida' USING ERRCODE = '22023';
  END IF;
  RETURN (SELECT COALESCE(json_agg(public.golf_mensaje_json(x) ORDER BY x.creado_en, x.id), '[]') FROM (
    SELECT m.* FROM public.golf_mensajes m
    WHERE m.borrado_en IS NULL AND m.creado_en < p_antes
      AND CASE WHEN p_hilo = 'pena' THEN NOT m.privado
               ELSE m.privado AND ((m.de = v_yo AND m.para = p_hilo::uuid) OR (m.de = p_hilo::uuid AND m.para = v_yo)) END
    ORDER BY m.creado_en DESC, m.id DESC LIMIT 50) x);
END;
$$;

-- Apunta hasta donde se ha leido una conversacion. Nunca hacia atras ni mas alla de ahora
CREATE OR REPLACE FUNCTION public.golf_leer_mensajes(p_hilo TEXT, p_hasta TIMESTAMPTZ)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_yo UUID := public.golf_exigir_jugador();
BEGIN
  IF p_hasta IS NULL OR NOT isfinite(p_hasta) OR NOT public.golf_hilo_ok(p_hilo, v_yo) THEN
    RAISE EXCEPTION 'Conversacion no valida' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.golf_mensajes_leidos (jugador, hilo, hasta)
  VALUES (v_yo, p_hilo, LEAST(p_hasta, NOW()))
  ON CONFLICT (jugador, hilo) DO UPDATE SET hasta = GREATEST(public.golf_mensajes_leidos.hasta, EXCLUDED.hasta);
END;
$$;

-- ------------------------------------------------------------
-- Permisos: todo cerrado, y abierto solo lo que usa la app
-- ------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION
  public.golf_mensaje_json(public.golf_mensajes), public.golf_hilo_ok(TEXT, UUID),
  public.golf_enviar_mensaje(JSONB), public.golf_borrar_mensaje(UUID), public.golf_mensajes(TIMESTAMPTZ),
  public.golf_mensajes_antes(TEXT, TIMESTAMPTZ), public.golf_leer_mensajes(TEXT, TIMESTAMPTZ)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.golf_enviar_mensaje(JSONB), public.golf_borrar_mensaje(UUID), public.golf_mensajes(TIMESTAMPTZ),
  public.golf_mensajes_antes(TEXT, TIMESTAMPTZ), public.golf_leer_mensajes(TEXT, TIMESTAMPTZ)
TO authenticated;

NOTIFY pgrst, 'reload schema';
