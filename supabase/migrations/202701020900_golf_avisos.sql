-- ============================================================
-- MimesGolf v26: avisos (notificaciones push) de mensajes nuevos
--
-- Como funciona, sin servidor propio:
--   1. El movil se suscribe en su navegador y deja aqui la direccion a la
--      que hay que llamar para despertarlo (`golf_avisos_suscripciones`).
--   2. Al guardarse un mensaje, un disparador llama a esa direccion con
--      pg_net. La llamada va vacia: no lleva ni quien escribe ni que dice.
--   3. El movil despierta y pregunta que tiene sin leer (`golf_aviso_ver`),
--      con un secreto que solo conocen el y esta base de datos.
--
-- Las llamadas se firman (VAPID). La base de datos no sabe firmar, asi que
-- un trabajo programado (scripts/avisos-firmar.mjs) deja firmas ya hechas,
-- validas unas horas, en `golf_avisos_firmas`.
--
-- Solo anade. Sin pg_net (pruebas en local) todo funciona menos el envio.
-- ============================================================

-- pg_net viene con Supabase; donde no este, los avisos no salen y nada mas
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_net;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Sin pg_net: los avisos no se envian (%)', SQLERRM;
END $$;

-- El par de claves con el que se firman las llamadas. Lo crea el trabajo programado
CREATE TABLE IF NOT EXISTS public.golf_avisos_claves (
  uno       BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (uno),
  publica   TEXT NOT NULL,
  privada   TEXT NOT NULL,
  creada_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Una firma por servicio de avisos (el de Google, el de Apple...)
CREATE TABLE IF NOT EXISTS public.golf_avisos_firmas (
  origen TEXT PRIMARY KEY,
  token  TEXT NOT NULL,
  caduca TIMESTAMPTZ NOT NULL
);

-- Un navegador que quiere avisos
CREATE TABLE IF NOT EXISTS public.golf_avisos_suscripciones (
  endpoint  TEXT PRIMARY KEY CHECK (char_length(endpoint) <= 1000),
  jugador   UUID NOT NULL REFERENCES public.golf_jugadores(id) ON DELETE CASCADE,
  -- Huella del secreto con el que ese navegador pregunta que tiene sin leer
  secreto   TEXT NOT NULL UNIQUE,
  -- Para cifrar el aviso el dia que lleve contenido; hoy va vacio
  p256dh    TEXT,
  auth      TEXT,
  -- Solo lo que va para el: privados, piques y «Para ti»
  solo_mios BOOLEAN NOT NULL DEFAULT FALSE,
  creada_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Hasta cuando el siguiente «que tengo» contesta que es una prueba
  prueba_hasta TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS golf_avisos_suscripciones_jugador ON public.golf_avisos_suscripciones (jugador);

-- Cada llamada hecha, para saber luego si la direccion sigue viva
CREATE TABLE IF NOT EXISTS public.golf_avisos_envios (
  peticion BIGINT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  en       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS golf_avisos_envios_en ON public.golf_avisos_envios (en);

-- Los avisos de prueba pedidos: se cuentan por jugador, para que nadie ponga a la
-- base a llamar sin freno (dar de baja el navegador y volver a apuntarlo no lo salta)
CREATE TABLE IF NOT EXISTS public.golf_avisos_pruebas (
  jugador UUID NOT NULL REFERENCES public.golf_jugadores(id) ON DELETE CASCADE,
  en      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS golf_avisos_pruebas_jugador ON public.golf_avisos_pruebas (jugador, en);

ALTER TABLE public.golf_avisos_claves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.golf_avisos_firmas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.golf_avisos_suscripciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.golf_avisos_envios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.golf_avisos_pruebas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.golf_avisos_claves, public.golf_avisos_firmas, public.golf_avisos_suscripciones, public.golf_avisos_envios,
  public.golf_avisos_pruebas FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------
-- Internas
-- ------------------------------------------------------------

-- El servicio de avisos de una direccion ('https://fcm.googleapis.com'), o NULL si no
-- es de los conocidos: la base de datos no llama a cualquier sitio que le den
CREATE OR REPLACE FUNCTION public.golf_aviso_origen(p_endpoint TEXT)
RETURNS TEXT
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT 'https://' || h[1]
  FROM regexp_match(p_endpoint, '^https://([a-z0-9][a-z0-9.-]*[a-z0-9])/[^[:space:][:cntrl:]]+$') h
  WHERE char_length(p_endpoint) <= 1000
    AND (h[1] IN ('fcm.googleapis.com', 'updates.push.services.mozilla.com')
         OR h[1] ~ '^[a-z0-9-]+\.push\.apple\.com$'
         OR h[1] ~ '^[a-z0-9-]+\.notify\.windows\.com$');
$$;

-- La huella de un secreto: lo que se guarda, para no guardar el secreto
CREATE OR REPLACE FUNCTION public.golf_aviso_huella(p_secreto TEXT)
RETURNS TEXT
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT encode(sha256(convert_to(p_secreto, 'UTF8')), 'hex');
$$;

-- Lo que un jugador tiene sin leer y merece aviso: lo que ve, no es suyo y es reciente
CREATE OR REPLACE FUNCTION public.golf_aviso_sin_leer(p_jugador UUID, p_solo_mios BOOLEAN)
RETURNS SETOF public.golf_mensajes
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT m.*
  FROM public.golf_mensajes m
  LEFT JOIN public.golf_mensajes_leidos l
    ON l.jugador = p_jugador AND l.hilo = CASE WHEN m.privado THEN m.de::text ELSE 'pena' END
  WHERE m.borrado_en IS NULL AND m.de <> p_jugador
    AND (m.para = p_jugador OR (NOT m.privado AND NOT p_solo_mios))
    AND m.creado_en > COALESCE(l.hasta, '-infinity')
    -- Lo de hace dias ya no es un aviso
    AND m.creado_en > NOW() - INTERVAL '3 days';
$$;

-- Llama a una direccion para despertar a su navegador. Devuelve si ha salido la llamada
CREATE OR REPLACE FUNCTION public.golf_aviso_llamar(p_endpoint TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_cabeceras JSONB;
  v_peticion  BIGINT;
BEGIN
  IF to_regclass('net.http_request_queue') IS NULL AND to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NULL THEN
    RETURN FALSE;
  END IF;
  -- «Topic» hace que, con el movil apagado, espere un aviso y no veinte
  SELECT jsonb_build_object('TTL', '86400', 'Urgency', 'high', 'Topic', 'mensajes',
                            'Authorization', 'vapid t=' || f.token || ', k=' || c.publica)
  INTO v_cabeceras
  FROM public.golf_avisos_firmas f, public.golf_avisos_claves c
  WHERE f.origen = public.golf_aviso_origen(p_endpoint) AND f.caduca > NOW() + INTERVAL '2 minutes';
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  BEGIN
    -- Directo a la cola de pg_net: asi la llamada sale sin cuerpo y sin tipo de contenido
    -- (vacio lo quita), que es como la espera un servicio de avisos
    EXECUTE $q$INSERT INTO net.http_request_queue (method, url, headers, body, timeout_milliseconds)
               VALUES ('POST', $1, $2, NULL, 8000) RETURNING id$q$
      INTO v_peticion USING p_endpoint, v_cabeceras || '{"Content-Type": ""}';
    IF to_regprocedure('net.wake()') IS NOT NULL THEN
      EXECUTE 'SELECT net.wake()';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- Un pg_net con otra cola: por su funcion de siempre, que tambien admite ir sin cuerpo
    EXECUTE 'SELECT net.http_post(url := $1, body := NULL, headers := $2, timeout_milliseconds := 8000)'
      INTO v_peticion USING p_endpoint, v_cabeceras;
  END;
  IF v_peticion IS NULL THEN
    RETURN FALSE;
  END IF;
  -- pg_net vuelve a numerar desde 1 tras una caida del servidor: el numero es de la llamada de ahora
  INSERT INTO public.golf_avisos_envios (peticion, endpoint) VALUES (v_peticion, p_endpoint)
  ON CONFLICT (peticion) DO UPDATE SET endpoint = EXCLUDED.endpoint, en = NOW();
  RETURN TRUE;
END;
$$;

-- Al guardarse un mensaje: avisa a quien le toca. Nunca impide que el mensaje se guarde
CREATE OR REPLACE FUNCTION public.golf_avisar_mensaje()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s RECORD;
BEGIN
  BEGIN
    FOR s IN
      SELECT su.endpoint
      FROM public.golf_avisos_suscripciones su
      JOIN public.golf_jugadores j ON j.id = su.jugador AND j.activo AND j.email IS NOT NULL
      WHERE su.jugador <> NEW.de
        AND (NEW.para = su.jugador OR (NOT NEW.privado AND NOT su.solo_mios))
    LOOP
      -- Cada uno por su lado: que falle una direccion no deja sin aviso a los demas
      BEGIN
        PERFORM public.golf_aviso_llamar(s.endpoint);
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'No se ha podido avisar a un navegador: %', SQLERRM;
      END;
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se ha podido avisar del mensaje: %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS golf_mensajes_avisar ON public.golf_mensajes;
CREATE TRIGGER golf_mensajes_avisar AFTER INSERT ON public.golf_mensajes
  FOR EACH ROW EXECUTE FUNCTION public.golf_avisar_mensaje();

-- La suscripcion es de quien entra con el correo de esa ficha. Si el administrador le
-- cambia el correo o le da de baja, sus navegadores dejan de recibir (y su secreto de
-- abrir nada): quien vuelva a entrar se apunta de nuevo
CREATE OR REPLACE FUNCTION public.golf_avisos_soltar()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT NEW.activo OR NEW.email IS DISTINCT FROM OLD.email THEN
    DELETE FROM public.golf_avisos_suscripciones WHERE jugador = NEW.id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS golf_jugadores_soltar_avisos ON public.golf_jugadores;
CREATE TRIGGER golf_jugadores_soltar_avisos AFTER UPDATE OF email, activo ON public.golf_jugadores
  FOR EACH ROW EXECUTE FUNCTION public.golf_avisos_soltar();

-- Para el trabajo programado: los servicios para los que hay que dejar firma
CREATE OR REPLACE FUNCTION public.golf_avisos_origenes()
RETURNS SETOF TEXT
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT unnest(ARRAY['https://fcm.googleapis.com', 'https://web.push.apple.com', 'https://updates.push.services.mozilla.com'])
  UNION
  SELECT public.golf_aviso_origen(endpoint) FROM public.golf_avisos_suscripciones WHERE public.golf_aviso_origen(endpoint) IS NOT NULL;
$$;

-- Para el trabajo programado: quita las direcciones que el servicio da por muertas
-- (404 y 410) y lo viejo. Devuelve un resumen sin datos de nadie, para el registro
CREATE OR REPLACE FUNCTION public.golf_avisos_limpiar()
RETURNS JSON
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_muertas INTEGER := 0;
  v_codigos JSON := '{}';
BEGIN
  IF to_regclass('net._http_response') IS NOT NULL THEN
    EXECUTE $q$
      WITH muertas AS (
        DELETE FROM public.golf_avisos_suscripciones s
        USING public.golf_avisos_envios e, net._http_response r
        WHERE e.endpoint = s.endpoint AND r.id = e.peticion AND r.status_code IN (404, 410)
          -- La respuesta es de esa llamada, no de otra con el mismo numero de antes de una caida
          AND r.created >= e.en - INTERVAL '1 minute'
        RETURNING s.endpoint)
      SELECT count(DISTINCT endpoint) FROM muertas $q$ INTO v_muertas;
    EXECUTE $q$
      SELECT COALESCE(json_object_agg(codigo, n), '{}') FROM (
        SELECT COALESCE(r.status_code::text, CASE WHEN r.timed_out THEN 'tiempo' WHEN r.id IS NULL THEN 'sin respuesta' ELSE 'fallo' END) AS codigo, count(*) AS n
        FROM public.golf_avisos_envios e LEFT JOIN net._http_response r ON r.id = e.peticion
        WHERE e.en > NOW() - INTERVAL '6 hours' GROUP BY 1) t $q$ INTO v_codigos;
  END IF;
  DELETE FROM public.golf_avisos_envios WHERE en < NOW() - INTERVAL '2 days';
  DELETE FROM public.golf_avisos_pruebas WHERE en < NOW() - INTERVAL '2 days';
  DELETE FROM public.golf_avisos_firmas WHERE caduca < NOW();
  RETURN json_build_object(
    'pg_net', (SELECT extversion FROM pg_extension WHERE extname = 'pg_net'),
    'suscripciones', (SELECT count(*) FROM public.golf_avisos_suscripciones),
    'jugadores', (SELECT count(DISTINCT jugador) FROM public.golf_avisos_suscripciones),
    'firmas', (SELECT COALESCE(json_object_agg(origen, to_char(caduca AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"')), '{}') FROM public.golf_avisos_firmas),
    'quitadas', v_muertas,
    'respuestas_6h', v_codigos);
END;
$$;

-- ------------------------------------------------------------
-- Lo que usa la app
-- ------------------------------------------------------------

-- La clave publica con la que suscribirse (NULL si aun no hay) y como esta este navegador
CREATE OR REPLACE FUNCTION public.golf_avisos(p_endpoint TEXT DEFAULT NULL)
RETURNS JSON
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
  s    public.golf_avisos_suscripciones;
BEGIN
  SELECT * INTO s FROM public.golf_avisos_suscripciones WHERE endpoint = p_endpoint AND jugador = v_yo;
  RETURN json_build_object(
    'clave', (SELECT publica FROM public.golf_avisos_claves),
    'activo', s.endpoint IS NOT NULL,
    'soloMios', COALESCE(s.solo_mios, FALSE));
END;
$$;

-- {endpoint, secreto, p256dh?, auth?, soloMios?}. Deja este navegador apuntado a quien llama
CREATE OR REPLACE FUNCTION public.golf_avisos_suscribir(p JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo       UUID := public.golf_exigir_jugador();
  v_endpoint TEXT;
  v_secreto  TEXT;
BEGIN
  IF jsonb_typeof(p -> 'endpoint') IS DISTINCT FROM 'string' OR jsonb_typeof(p -> 'secreto') IS DISTINCT FROM 'string'
     OR COALESCE(jsonb_typeof(p -> 'p256dh'), 'null') NOT IN ('string', 'null')
     OR COALESCE(jsonb_typeof(p -> 'auth'), 'null') NOT IN ('string', 'null')
     OR COALESCE(jsonb_typeof(p -> 'soloMios'), 'null') NOT IN ('boolean', 'null') THEN
    RAISE EXCEPTION 'Suscripcion no valida' USING ERRCODE = '22023';
  END IF;
  v_endpoint := p ->> 'endpoint';
  v_secreto := p ->> 'secreto';
  IF public.golf_aviso_origen(v_endpoint) IS NULL OR v_secreto !~ '^[A-Za-z0-9_-]{32,128}$'
     OR char_length(COALESCE(p ->> 'p256dh', '')) > 200 OR char_length(COALESCE(p ->> 'auth', '')) > 100 THEN
    RAISE EXCEPTION 'Suscripcion no valida' USING ERRCODE = '22023';
  END IF;

  -- De uno en uno por jugador: dos altas a la vez no se saltan el tope ni chocan por el secreto
  PERFORM pg_advisory_xact_lock(hashtextextended('golf_avisos:' || v_yo::text, 0));
  -- El navegador ha cambiado de direccion y conserva su secreto: la anterior ya no vale
  DELETE FROM public.golf_avisos_suscripciones WHERE secreto = public.golf_aviso_huella(v_secreto) AND endpoint <> v_endpoint;
  INSERT INTO public.golf_avisos_suscripciones (endpoint, jugador, secreto, p256dh, auth, solo_mios)
  VALUES (v_endpoint, v_yo, public.golf_aviso_huella(v_secreto), p ->> 'p256dh', p ->> 'auth', COALESCE((p ->> 'soloMios')::boolean, FALSE))
  ON CONFLICT (endpoint) DO UPDATE
    -- El mismo navegador, quiza con otra cuenta: pasa a ser de quien llama
    SET jugador = EXCLUDED.jugador, secreto = EXCLUDED.secreto, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
        solo_mios = EXCLUDED.solo_mios,
        creada_en = CASE WHEN public.golf_avisos_suscripciones.jugador = EXCLUDED.jugador THEN public.golf_avisos_suscripciones.creada_en ELSE NOW() END;

  -- Como mucho diez navegadores por jugador: sobran los mas antiguos
  DELETE FROM public.golf_avisos_suscripciones
  WHERE jugador = v_yo AND endpoint NOT IN (
    SELECT endpoint FROM public.golf_avisos_suscripciones WHERE jugador = v_yo ORDER BY creada_en DESC, endpoint LIMIT 10);
END;
$$;

-- Este navegador ya no quiere avisos
CREATE OR REPLACE FUNCTION public.golf_avisos_quitar(p_endpoint TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
BEGIN
  DELETE FROM public.golf_avisos_suscripciones WHERE endpoint = p_endpoint AND jugador = v_yo;
END;
$$;

-- Manda un aviso de prueba a este navegador. Devuelve si ha salido la llamada.
-- Por jugador: una cada diez segundos y veinte al dia, como mucho
CREATE OR REPLACE FUNCTION public.golf_avisos_probar(p_endpoint TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('golf_avisos:' || v_yo::text, 0));
  IF NOT EXISTS (SELECT 1 FROM public.golf_avisos_suscripciones WHERE endpoint = p_endpoint AND jugador = v_yo)
     OR EXISTS (SELECT 1 FROM public.golf_avisos_pruebas WHERE jugador = v_yo AND en > NOW() - INTERVAL '10 seconds')
     OR (SELECT count(*) FROM public.golf_avisos_pruebas WHERE jugador = v_yo AND en > NOW() - INTERVAL '1 day') >= 20 THEN
    RETURN FALSE;
  END IF;
  -- Sin firma para ese servicio (o sin pg_net) no sale: no se apunta nada, ni se da por prueba el siguiente aviso
  IF NOT public.golf_aviso_llamar(p_endpoint) THEN
    RETURN FALSE;
  END IF;
  INSERT INTO public.golf_avisos_pruebas (jugador) VALUES (v_yo);
  UPDATE public.golf_avisos_suscripciones SET prueba_hasta = NOW() + INTERVAL '2 minutes' WHERE endpoint = p_endpoint;
  RETURN TRUE;
END;
$$;

-- Lo que pregunta el navegador al despertar, sin sesion: lo que su jugador tiene sin
-- leer. Lo abre el secreto que dejo al suscribirse, y nada mas
CREATE OR REPLACE FUNCTION public.golf_aviso_ver(p_secreto TEXT)
RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s        public.golf_avisos_suscripciones;
  v_n      INTEGER;
  v_ultimo public.golf_mensajes;
BEGIN
  IF p_secreto IS NULL OR p_secreto !~ '^[A-Za-z0-9_-]{32,128}$' THEN
    RETURN NULL;
  END IF;
  SELECT su.* INTO s
  FROM public.golf_avisos_suscripciones su
  JOIN public.golf_jugadores j ON j.id = su.jugador AND j.activo AND j.email IS NOT NULL
  WHERE su.secreto = public.golf_aviso_huella(p_secreto);
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF s.prueba_hasta > NOW() THEN
    UPDATE public.golf_avisos_suscripciones SET prueba_hasta = NULL WHERE endpoint = s.endpoint;
    RETURN json_build_object('prueba', TRUE);
  END IF;

  SELECT count(*) INTO v_n FROM public.golf_aviso_sin_leer(s.jugador, s.solo_mios);
  IF v_n = 0 THEN
    RETURN json_build_object('n', 0);
  END IF;
  SELECT * INTO v_ultimo FROM public.golf_aviso_sin_leer(s.jugador, s.solo_mios) ORDER BY creado_en DESC, id DESC LIMIT 1;
  RETURN json_build_object(
    'n', v_n,
    'de', (SELECT apodo FROM public.golf_jugadores WHERE id = v_ultimo.de),
    'texto', left(v_ultimo.texto, 160),
    'privado', v_ultimo.privado,
    'paraMi', v_ultimo.para IS NOT DISTINCT FROM s.jugador,
    'clase', v_ultimo.clase,
    'emoji', v_ultimo.emoji,
    'hilo', CASE WHEN v_ultimo.privado THEN v_ultimo.de::text ELSE 'pena' END);
END;
$$;

-- ------------------------------------------------------------
-- Permisos: todo cerrado, y abierto solo lo que usa la app
-- ------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION
  public.golf_aviso_origen(TEXT), public.golf_aviso_huella(TEXT), public.golf_aviso_sin_leer(UUID, BOOLEAN),
  public.golf_aviso_llamar(TEXT), public.golf_avisar_mensaje(), public.golf_avisos_soltar(),
  public.golf_avisos_origenes(), public.golf_avisos_limpiar(),
  public.golf_avisos(TEXT), public.golf_avisos_suscribir(JSONB), public.golf_avisos_quitar(TEXT), public.golf_avisos_probar(TEXT),
  public.golf_aviso_ver(TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.golf_avisos(TEXT), public.golf_avisos_suscribir(JSONB), public.golf_avisos_quitar(TEXT), public.golf_avisos_probar(TEXT)
TO authenticated;
-- El navegador despierta sin sesion: entra con su secreto
GRANT EXECUTE ON FUNCTION public.golf_aviso_ver(TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
