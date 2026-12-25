-- ============================================================
-- v18 — MimesGolf: campos, partidas, golpes y ligas
--
-- Las tablas no se tocan desde fuera: sin GRANT y con RLS sin policies.
-- Todo pasa por funciones que comprueban que quien llama es jugador.
--
-- El movil guarda primero en local y sube despues, asi que:
--   - los ids los pone el movil, y repetir una subida no duplica nada
--   - cada hoyo lleva version: si otro movil lo cambio antes, no se pisa,
--     se devuelve como conflicto y decide una persona
--   - cada edicion lleva una marca creciente: una subida que llega tarde no
--     deshace una correccion posterior del mismo movil
--   - la partida guarda COPIA del campo y del handicap de cada jugador;
--     corregir un campo despues no cambia resultados antiguos
-- ============================================================

ALTER TABLE public.golf_jugadores
  ADD COLUMN IF NOT EXISTS indice NUMERIC(3,1) CHECK (indice BETWEEN -10 AND 54);
GRANT SELECT (indice), INSERT (indice), UPDATE (indice) ON public.golf_jugadores TO authenticated;

-- 9 o 18 hoyos, par 3-6, y handicaps de hoyo entre 1 y 18 sin repetir
CREATE OR REPLACE FUNCTION public.golf_hoyos_ok(h JSONB)
RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE WHEN jsonb_typeof(h) = 'array' THEN COALESCE((
    SELECT count(*) IN (9, 18)
       AND count(DISTINCT (e ->> 'hcp')::int) = count(*)
       AND count(DISTINCT (e ->> 'n')::int) = count(*)
       AND bool_and((e ->> 'par')::int BETWEEN 3 AND 6)
       AND bool_and((e ->> 'hcp')::int BETWEEN 1 AND 18)
       AND bool_and((e ->> 'n')::int BETWEEN 1 AND 18)
    FROM jsonb_array_elements(h) e
  ), FALSE) ELSE FALSE END;
$$;

CREATE TABLE IF NOT EXISTS public.golf_campos (
  id             UUID PRIMARY KEY,
  nombre         TEXT NOT NULL CHECK (char_length(btrim(nombre)) BETWEEN 1 AND 60),
  hoyos          JSONB NOT NULL CHECK (public.golf_hoyos_ok(hoyos)),
  -- [{nombre, slope, valor}]. slope y valor pueden faltar
  barras         JSONB NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(barras) = 'array' AND octet_length(barras::text) < 4000),
  creado_por     UUID NOT NULL REFERENCES public.golf_jugadores(id),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.golf_ligas (
  id             UUID PRIMARY KEY,
  nombre         TEXT NOT NULL CHECK (char_length(btrim(nombre)) BETWEEN 1 AND 60),
  mejores        INTEGER CHECK (mejores BETWEEN 1 AND 50), -- null = cuentan todas
  activa         BOOLEAN NOT NULL DEFAULT TRUE,
  creada_por     UUID NOT NULL REFERENCES public.golf_jugadores(id),
  creada_en      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.golf_partidas (
  id             UUID PRIMARY KEY,
  campo_id       UUID REFERENCES public.golf_campos(id),
  campo          TEXT NOT NULL CHECK (char_length(btrim(campo)) BETWEEN 1 AND 60),
  fecha          DATE NOT NULL,
  hoyos          JSONB NOT NULL CHECK (public.golf_hoyos_ok(hoyos)),
  modalidad      TEXT NOT NULL CHECK (modalidad IN ('stableford', 'medal')),
  porcentaje     INTEGER NOT NULL CHECK (porcentaje BETWEEN 0 AND 100),
  estado         TEXT NOT NULL DEFAULT 'en_juego' CHECK (estado IN ('en_juego', 'cerrada', 'borrada')),
  liga_id        UUID REFERENCES public.golf_ligas(id),
  creada_por     UUID NOT NULL REFERENCES public.golf_jugadores(id),
  creada_en      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizada_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS golf_partidas_actualizada ON public.golf_partidas (actualizada_en);

CREATE TABLE IF NOT EXISTS public.golf_partida_jugadores (
  partida_id UUID NOT NULL REFERENCES public.golf_partidas(id) ON DELETE CASCADE,
  jugador_id UUID NOT NULL REFERENCES public.golf_jugadores(id),
  orden      INTEGER NOT NULL,
  indice     NUMERIC(3,1) CHECK (indice BETWEEN -10 AND 54),
  barra      TEXT CHECK (char_length(barra) <= 40),
  hcp        INTEGER NOT NULL CHECK (hcp BETWEEN -20 AND 72), -- golpes que recibe
  PRIMARY KEY (partida_id, jugador_id)
);

CREATE TABLE IF NOT EXISTS public.golf_golpes (
  partida_id   UUID NOT NULL,
  jugador_id   UUID NOT NULL,
  hoyo         INTEGER NOT NULL CHECK (hoyo BETWEEN 1 AND 18),
  golpes       INTEGER CHECK (golpes BETWEEN 1 AND 30), -- null sin raya = sin apuntar
  raya         BOOLEAN NOT NULL DEFAULT FALSE,          -- levanto la bola
  putts        INTEGER CHECK (putts BETWEEN 0 AND 15),
  salida       TEXT CHECK (salida IN ('recta', 'izquierda', 'derecha')),
  penalidad    INTEGER CHECK (penalidad BETWEEN 0 AND 10),
  bunker       BOOLEAN NOT NULL DEFAULT FALSE,
  version      INTEGER NOT NULL DEFAULT 1,
  por          UUID NOT NULL REFERENCES public.golf_jugadores(id),
  dispositivo  TEXT NOT NULL CHECK (char_length(dispositivo) <= 60),
  marca        BIGINT NOT NULL DEFAULT 0, -- orden de las ediciones de ese movil
  cambiado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (partida_id, jugador_id, hoyo),
  FOREIGN KEY (partida_id, jugador_id)
    REFERENCES public.golf_partida_jugadores (partida_id, jugador_id) ON DELETE CASCADE,
  CHECK (NOT (raya AND golpes IS NOT NULL)),
  CHECK (putts <= golpes)
);

-- Rastro de correcciones: que habia antes, quien lo cambio y cuando
CREATE TABLE IF NOT EXISTS public.golf_historial (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  partida_id UUID NOT NULL REFERENCES public.golf_partidas(id) ON DELETE CASCADE,
  por        UUID NOT NULL REFERENCES public.golf_jugadores(id),
  antes      JSONB NOT NULL,
  despues    JSONB NOT NULL,
  cuando     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Codigo de un solo uso para el primer admin. El repo es publico: aqui
-- solo esta el hash de un codigo aleatorio de 128 bits.
CREATE TABLE IF NOT EXISTS public.golf_estreno (hash TEXT PRIMARY KEY);
INSERT INTO public.golf_estreno VALUES ('fb360ab421c6d003a3ef3405e303b505942b42455c37316de1a5c13ea704cea2') ON CONFLICT DO NOTHING;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['golf_campos','golf_ligas','golf_partidas','golf_partida_jugadores',
                           'golf_golpes','golf_historial','golf_estreno'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
END $$;

-- ------------------------------------------------------------
-- Internas
-- ------------------------------------------------------------

-- id del jugador que llama; si no lo es, corta con "permission denied"
CREATE OR REPLACE FUNCTION public.golf_exigir_jugador()
RETURNS UUID
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_yo UUID := public.golf_mi_id();
BEGIN
  IF v_yo IS NULL THEN
    RAISE EXCEPTION 'No eres jugador de MimesGolf' USING ERRCODE = '42501';
  END IF;
  RETURN v_yo;
END;
$$;

-- Bloquea la partida y comprueba que quien llama juega en ella, la creo o
-- es admin
CREATE OR REPLACE FUNCTION public.golf_abrir_partida(p_id UUID, p_yo UUID)
RETURNS public.golf_partidas
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_partida public.golf_partidas;
BEGIN
  SELECT * INTO v_partida FROM public.golf_partidas WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR v_partida.estado = 'borrada' THEN
    RAISE EXCEPTION 'Esta partida ya no existe' USING ERRCODE = 'GF002';
  END IF;
  IF v_partida.creada_por <> p_yo AND NOT public.golf_es_admin() AND NOT EXISTS (
    SELECT 1 FROM public.golf_partida_jugadores WHERE partida_id = p_id AND jugador_id = p_yo
  ) THEN
    RAISE EXCEPTION 'Solo puede cambiarla quien juega en ella' USING ERRCODE = 'GF003';
  END IF;
  RETURN v_partida;
END;
$$;

-- ------------------------------------------------------------
-- Lo que llama la app
-- ------------------------------------------------------------

-- Primer admin: con el codigo y solo mientras no haya ninguno
CREATE OR REPLACE FUNCTION public.golf_estrenar(p_codigo TEXT, p_apodo TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_email TEXT;
BEGIN
  -- Dos llamadas a la vez no pueden crear dos admins
  LOCK TABLE public.golf_estreno IN ACCESS EXCLUSIVE MODE;

  IF EXISTS (SELECT 1 FROM public.golf_jugadores WHERE rol = 'admin')
     OR NOT EXISTS (
       SELECT 1 FROM public.golf_estreno
       WHERE hash = encode(sha256(convert_to(COALESCE(p_codigo, ''), 'UTF8')), 'hex')
     ) THEN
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
  DELETE FROM public.golf_estreno;
END;
$$;

-- Todo lo que ha cambiado desde p_desde (null = todo), en una llamada
CREATE OR REPLACE FUNCTION public.golf_sincronizar(p_desde TIMESTAMPTZ DEFAULT NULL)
RETURNS JSON
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.golf_exigir_jugador();

  RETURN json_build_object(
    'ahora', NOW(),
    'jugadores', (SELECT COALESCE(json_agg(json_build_object(
        'id', id, 'apodo', apodo, 'activo', activo, 'indice', indice) ORDER BY lower(apodo)), '[]')
      FROM public.golf_jugadores),
    'campos', (SELECT COALESCE(json_agg(json_build_object(
        'id', id, 'nombre', nombre, 'hoyos', hoyos, 'barras', barras) ORDER BY lower(nombre)), '[]')
      FROM public.golf_campos),
    'ligas', (SELECT COALESCE(json_agg(json_build_object(
        'id', id, 'nombre', nombre, 'mejores', mejores, 'activa', activa) ORDER BY creada_en DESC), '[]')
      FROM public.golf_ligas),
    'partidas', (SELECT COALESCE(json_agg(json_build_object(
        'id', p.id, 'campoId', p.campo_id, 'campo', p.campo, 'fecha', p.fecha, 'hoyos', p.hoyos,
        'modalidad', p.modalidad, 'porcentaje', p.porcentaje, 'estado', p.estado,
        'ligaId', p.liga_id, 'creadaPor', p.creada_por, 'creadaEn', p.creada_en,
        'jugadores', (SELECT COALESCE(json_agg(json_build_object(
            'id', j.jugador_id, 'indice', j.indice, 'barra', j.barra, 'hcp', j.hcp) ORDER BY j.orden), '[]')
          FROM public.golf_partida_jugadores j WHERE j.partida_id = p.id),
        'golpes', (SELECT COALESCE(json_agg(json_build_object(
            'jugador', g.jugador_id, 'hoyo', g.hoyo, 'golpes', g.golpes, 'raya', g.raya, 'putts', g.putts,
            'salida', g.salida, 'penalidad', g.penalidad, 'bunker', g.bunker, 'version', g.version,
            'marca', g.marca, 'por', g.por)), '[]')
          FROM public.golf_golpes g WHERE g.partida_id = p.id)
      )), '[]')
      FROM public.golf_partidas p
      WHERE CASE WHEN p_desde IS NULL THEN p.estado <> 'borrada' ELSE p.actualizada_en >= p_desde END)
  );
END;
$$;

-- Un jugador cualquiera puede apuntar a un invitado. Sin correo no hay
-- acceso: a quien entra lo sigue decidiendo solo el admin
CREATE OR REPLACE FUNCTION public.golf_crear_invitado(p_id UUID, p_apodo TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.golf_exigir_jugador();
  INSERT INTO public.golf_jugadores (id, apodo) VALUES (p_id, btrim(p_apodo)) ON CONFLICT (id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.golf_guardar_campo(p JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_yo UUID := public.golf_exigir_jugador();
BEGIN
  INSERT INTO public.golf_campos (id, nombre, hoyos, barras, creado_por)
  VALUES ((p ->> 'id')::uuid, btrim(p ->> 'nombre'), p -> 'hoyos', COALESCE(p -> 'barras', '[]'), v_yo)
  ON CONFLICT (id) DO UPDATE
    SET nombre = EXCLUDED.nombre, hoyos = EXCLUDED.hoyos, barras = EXCLUDED.barras, actualizado_en = NOW();
END;
$$;

CREATE OR REPLACE FUNCTION public.golf_guardar_liga(p JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_yo UUID := public.golf_exigir_jugador();
BEGIN
  INSERT INTO public.golf_ligas (id, nombre, mejores, activa, creada_por)
  VALUES ((p ->> 'id')::uuid, btrim(p ->> 'nombre'), (p ->> 'mejores')::int,
          COALESCE((p ->> 'activa')::boolean, TRUE), v_yo)
  ON CONFLICT (id) DO UPDATE
    SET nombre = EXCLUDED.nombre, mejores = EXCLUDED.mejores, activa = EXCLUDED.activa;
END;
$$;

CREATE OR REPLACE FUNCTION public.golf_crear_partida(p JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
  v_id UUID := (p ->> 'id')::uuid;
  v_n INTEGER;
BEGIN
  INSERT INTO public.golf_partidas (id, campo_id, campo, fecha, hoyos, modalidad, porcentaje, liga_id, creada_por)
  VALUES (
    v_id,
    -- Si el campo o la liga no llegaron a subir, la partida entra igual
    (SELECT id FROM public.golf_campos WHERE id = (p ->> 'campoId')::uuid),
    btrim(p ->> 'campo'), (p ->> 'fecha')::date, p -> 'hoyos', p ->> 'modalidad', (p ->> 'porcentaje')::int,
    (SELECT id FROM public.golf_ligas WHERE id = (p ->> 'ligaId')::uuid),
    v_yo
  )
  ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN RETURN; END IF; -- subida repetida: ya estaba

  INSERT INTO public.golf_partida_jugadores (partida_id, jugador_id, orden, indice, barra, hcp)
  SELECT v_id, (j ->> 'id')::uuid, n, (j ->> 'indice')::numeric, j ->> 'barra', (j ->> 'hcp')::int
  FROM jsonb_array_elements(p -> 'jugadores') WITH ORDINALITY AS t(j, n);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n NOT BETWEEN 1 AND 12 THEN
    RAISE EXCEPTION 'Una partida lleva entre 1 y 12 jugadores' USING ERRCODE = 'GF005';
  END IF;

  -- El indice usado hoy se propone en la siguiente partida
  UPDATE public.golf_jugadores g SET indice = j.indice
  FROM public.golf_partida_jugadores j
  WHERE j.partida_id = v_id AND j.jugador_id = g.id AND j.indice IS NOT NULL;
END;
$$;

-- Cambios de cabecera: {estado?, ligaId?, hcp?: {jugador: golpes}}
CREATE OR REPLACE FUNCTION public.golf_editar_partida(p_id UUID, p_cambios JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
  v_partida public.golf_partidas := public.golf_abrir_partida(p_id, v_yo);
  v_antes JSONB;
BEGIN
  IF p_cambios ->> 'estado' = 'borrada' AND v_partida.creada_por <> v_yo AND NOT public.golf_es_admin() THEN
    RAISE EXCEPTION 'Solo puede borrarla quien la creo' USING ERRCODE = 'GF003';
  END IF;

  SELECT jsonb_build_object('estado', v_partida.estado, 'ligaId', v_partida.liga_id,
           'hcp', jsonb_object_agg(jugador_id, hcp))
  INTO v_antes FROM public.golf_partida_jugadores WHERE partida_id = p_id;

  UPDATE public.golf_partidas SET
    estado = COALESCE(p_cambios ->> 'estado', estado),
    liga_id = CASE WHEN p_cambios ? 'ligaId'
      THEN (SELECT id FROM public.golf_ligas WHERE id = (p_cambios ->> 'ligaId')::uuid) ELSE liga_id END,
    actualizada_en = NOW()
  WHERE id = p_id;

  UPDATE public.golf_partida_jugadores j SET hcp = h.value::int
  FROM jsonb_each_text(COALESCE(p_cambios -> 'hcp', '{}')) h
  WHERE j.partida_id = p_id AND j.jugador_id = h.key::uuid;

  INSERT INTO public.golf_historial (partida_id, por, antes, despues) VALUES (p_id, v_yo, v_antes, p_cambios);
END;
$$;

-- Sube un lote de hoyos. Devuelve por cada uno su version nueva o, si otro
-- movil lo cambio antes, lo que hay guardado y quien lo puso.
CREATE OR REPLACE FUNCTION public.golf_apuntar(p_partida UUID, p_dispositivo TEXT, p_golpes JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
  v_partida public.golf_partidas := public.golf_abrir_partida(p_partida, v_yo);
  v_res JSONB := '[]';
  v_item RECORD;
  v_hay public.golf_golpes;
  v_existe BOOLEAN;
  v_version INTEGER;
BEGIN
  IF v_partida.estado <> 'en_juego' THEN
    RAISE EXCEPTION 'La partida esta cerrada' USING ERRCODE = 'GF001';
  END IF;

  FOR v_item IN
    SELECT * FROM jsonb_to_recordset(p_golpes) AS x(
      jugador UUID, hoyo INTEGER, golpes INTEGER, raya BOOLEAN, putts INTEGER,
      salida TEXT, penalidad INTEGER, bunker BOOLEAN, version INTEGER, marca BIGINT)
  LOOP
    IF NOT v_partida.hoyos @> jsonb_build_array(jsonb_build_object('n', v_item.hoyo)) THEN
      RAISE EXCEPTION 'Ese hoyo no se juega' USING ERRCODE = 'GF006';
    END IF;

    SELECT * INTO v_hay FROM public.golf_golpes
    WHERE partida_id = p_partida AND jugador_id = v_item.jugador AND hoyo = v_item.hoyo;
    v_existe := FOUND;

    IF v_existe AND v_hay.dispositivo = p_dispositivo AND COALESCE(v_item.marca, 0) < v_hay.marca THEN
      v_version := v_hay.version; -- llega tarde: ese movil ya ha subido algo posterior

    ELSIF v_existe AND (v_hay.golpes, v_hay.raya, v_hay.putts, v_hay.salida, v_hay.penalidad, v_hay.bunker)
        IS NOT DISTINCT FROM (v_item.golpes, COALESCE(v_item.raya, FALSE), v_item.putts, v_item.salida,
                              v_item.penalidad, COALESCE(v_item.bunker, FALSE)) THEN
      v_version := v_hay.version; -- ya esta igual: solo se anota la edicion mas reciente
      UPDATE public.golf_golpes SET dispositivo = p_dispositivo, marca = COALESCE(v_item.marca, 0)
      WHERE partida_id = p_partida AND jugador_id = v_item.jugador AND hoyo = v_item.hoyo;

    ELSIF v_existe AND v_hay.version <> COALESCE(v_item.version, 0) AND v_hay.dispositivo <> p_dispositivo THEN
      v_res := v_res || jsonb_build_object(
        'jugador', v_item.jugador, 'hoyo', v_item.hoyo, 'version', v_hay.version,
        'conflicto', jsonb_build_object(
          'golpes', v_hay.golpes, 'raya', v_hay.raya, 'putts', v_hay.putts, 'salida', v_hay.salida,
          'penalidad', v_hay.penalidad, 'bunker', v_hay.bunker,
          'por', (SELECT apodo FROM public.golf_jugadores WHERE id = v_hay.por)));
      CONTINUE;

    ELSE
      v_version := CASE WHEN v_existe THEN v_hay.version + 1 ELSE 1 END;
      INSERT INTO public.golf_golpes (partida_id, jugador_id, hoyo, golpes, raya, putts, salida, penalidad,
                                      bunker, version, por, dispositivo, marca)
      VALUES (p_partida, v_item.jugador, v_item.hoyo, v_item.golpes, COALESCE(v_item.raya, FALSE), v_item.putts,
              v_item.salida, v_item.penalidad, COALESCE(v_item.bunker, FALSE), v_version, v_yo, p_dispositivo,
              COALESCE(v_item.marca, 0))
      ON CONFLICT (partida_id, jugador_id, hoyo) DO UPDATE SET
        golpes = EXCLUDED.golpes, raya = EXCLUDED.raya, putts = EXCLUDED.putts, salida = EXCLUDED.salida,
        penalidad = EXCLUDED.penalidad, bunker = EXCLUDED.bunker, version = EXCLUDED.version,
        por = EXCLUDED.por, dispositivo = EXCLUDED.dispositivo, marca = EXCLUDED.marca, cambiado_en = NOW();
      IF v_existe THEN
        INSERT INTO public.golf_historial (partida_id, por, antes, despues)
        VALUES (p_partida, v_yo, to_jsonb(v_hay), to_jsonb(v_item));
      END IF;
    END IF;

    v_res := v_res || jsonb_build_object('jugador', v_item.jugador, 'hoyo', v_item.hoyo, 'version', v_version);
  END LOOP;

  UPDATE public.golf_partidas SET actualizada_en = NOW() WHERE id = p_partida;
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION
  public.golf_hoyos_ok(JSONB), public.golf_exigir_jugador(), public.golf_abrir_partida(UUID, UUID),
  public.golf_estrenar(TEXT, TEXT), public.golf_sincronizar(TIMESTAMPTZ), public.golf_crear_invitado(UUID, TEXT),
  public.golf_guardar_campo(JSONB),
  public.golf_guardar_liga(JSONB), public.golf_crear_partida(JSONB), public.golf_editar_partida(UUID, JSONB),
  public.golf_apuntar(UUID, TEXT, JSONB)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.golf_estrenar(TEXT, TEXT), public.golf_sincronizar(TIMESTAMPTZ), public.golf_crear_invitado(UUID, TEXT),
  public.golf_guardar_campo(JSONB),
  public.golf_guardar_liga(JSONB), public.golf_crear_partida(JSONB), public.golf_editar_partida(UUID, JSONB),
  public.golf_apuntar(UUID, TEXT, JSONB)
TO authenticated;
