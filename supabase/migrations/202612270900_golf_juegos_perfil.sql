-- ============================================================
-- v20 — MimesGolf: varios juegos por partida, perfil y ubicacion
--
-- Todo es aditivo: los moviles con la version anterior abierta siguen
-- funcionando. Lo que no mandan (juegos, extra...) se deja como estaba.
--
--   - una partida lleva varios juegos sobre la misma tarjeta (`juegos`) y
--     unos ajustes (final a ciegas, concursos, unidad del reparto)
--   - cada hoyo guarda lo que algun juego necesita ademas de los golpes
--     (`extra`: lobo, bingo-bango-bongo, borron, premios, salida elegida).
--     Va en la misma fila, asi que hereda versiones y conflictos
--   - una partida puede ser de 1 a 18 hoyos y empezar por cualquiera
--   - cada jugador ajusta su perfil; el admin sigue decidiendo quien entra
--   - los campos guardan donde estan y donde esta cada green
-- ============================================================

-- ------------------------------------------------------------
-- Jugadores: perfil propio y cuando entraron por ultima vez
-- ------------------------------------------------------------
ALTER TABLE public.golf_jugadores
  ADD COLUMN IF NOT EXISTS perfil JSONB NOT NULL DEFAULT '{}'
    CHECK (jsonb_typeof(perfil) = 'object' AND octet_length(perfil::text) < 6000),
  ADD COLUMN IF NOT EXISTS visto_en TIMESTAMPTZ,
  -- Cuando guardo su perfil por ultima vez; NULL = aun no lo ha revisado
  ADD COLUMN IF NOT EXISTS perfil_en TIMESTAMPTZ;

-- Al entrar. `nuevo` = aun no ha revisado su perfil: la app le lleva a el.
-- No depende de `visto_en`: esa marca la pone tambien un movil con la app
-- anterior, que no sabe nada del perfil
CREATE OR REPLACE FUNCTION public.golf_yo()
RETURNS JSON
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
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

  -- Como mucho una escritura por hora. Si no se puede escribir (transaccion
  -- de solo lectura), entrar sigue funcionando
  BEGIN
    UPDATE public.golf_jugadores SET visto_en = NOW()
    WHERE id = v_jugador.id AND (visto_en IS NULL OR visto_en < NOW() - INTERVAL '1 hour');
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN json_build_object(
    'estado', 'miembro',
    'id', v_jugador.id,
    'apodo', v_jugador.apodo,
    'rol', v_jugador.rol,
    'indice', v_jugador.indice,
    'perfil', v_jugador.perfil,
    'nuevo', v_jugador.perfil_en IS NULL
  );
END;
$$;

-- Cada uno cambia lo suyo: apodo, indice y perfil. Ni correo, ni rol, ni alta
CREATE OR REPLACE FUNCTION public.golf_guardar_perfil(p JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_yo UUID := public.golf_exigir_jugador();
BEGIN
  -- Dos jugadores con el mismo apodo no se distinguen en la tarjeta
  IF p ? 'apodo' AND EXISTS (
    SELECT 1 FROM public.golf_jugadores
    WHERE id <> v_yo AND activo AND lower(btrim(apodo)) = lower(btrim(p ->> 'apodo'))
  ) THEN
    RAISE EXCEPTION 'Ese apodo ya lo usa otro jugador' USING ERRCODE = 'GF007';
  END IF;

  UPDATE public.golf_jugadores SET
    apodo = CASE WHEN p ? 'apodo' THEN btrim(p ->> 'apodo') ELSE apodo END,
    indice = CASE WHEN p ? 'indice' THEN (p ->> 'indice')::numeric ELSE indice END,
    perfil = CASE WHEN p ? 'perfil' THEN COALESCE(NULLIF(p -> 'perfil', 'null'), '{}') ELSE perfil END,
    perfil_en = NOW()
  WHERE id = v_yo;
END;
$$;

-- Lista completa con correos y ultimo acceso: solo para el admin.
-- Se vuelve a crear para que devuelva las columnas nuevas
CREATE OR REPLACE FUNCTION public.golf_admin_jugadores()
RETURNS SETOF public.golf_jugadores
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.golf_jugadores
  WHERE public.golf_es_admin()
  ORDER BY activo DESC, lower(apodo);
$$;

-- ------------------------------------------------------------
-- Campos: donde estan y donde esta cada green
-- ------------------------------------------------------------
ALTER TABLE public.golf_campos
  ADD COLUMN IF NOT EXISTS lat NUMERIC(7,4) CHECK (lat BETWEEN -90 AND 90),
  ADD COLUMN IF NOT EXISTS lon NUMERIC(8,4) CHECK (lon BETWEEN -180 AND 180),
  -- {"7": [lat, lon]}: el centro del green, marcado por quien pasa por alli
  ADD COLUMN IF NOT EXISTS greens JSONB NOT NULL DEFAULT '{}'
    CHECK (jsonb_typeof(greens) = 'object' AND octet_length(greens::text) < 2000);

CREATE OR REPLACE FUNCTION public.golf_guardar_campo(p JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_yo UUID := public.golf_exigir_jugador();
BEGIN
  IF ((p ->> 'lat') IS NULL) <> ((p ->> 'lon') IS NULL) THEN
    RAISE EXCEPTION 'La ubicacion lleva latitud y longitud' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.golf_campos (id, nombre, hoyos, barras, creado_por, lat, lon)
  VALUES ((p ->> 'id')::uuid, btrim(p ->> 'nombre'), p -> 'hoyos', COALESCE(p -> 'barras', '[]'), v_yo,
          (p ->> 'lat')::numeric, (p ->> 'lon')::numeric)
  ON CONFLICT (id) DO UPDATE
    SET nombre = EXCLUDED.nombre, hoyos = EXCLUDED.hoyos, barras = EXCLUDED.barras, actualizado_en = NOW(),
        -- Un movil con la version anterior no manda la ubicacion: no se pierde
        lat = COALESCE(EXCLUDED.lat, public.golf_campos.lat),
        lon = COALESCE(EXCLUDED.lon, public.golf_campos.lon);
END;
$$;

-- Marca (o borra, sin coordenadas) el centro de un green
CREATE OR REPLACE FUNCTION public.golf_marcar_green(p_campo UUID, p_hoyo INTEGER, p_lat NUMERIC, p_lon NUMERIC)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.golf_exigir_jugador();
  IF p_hoyo NOT BETWEEN 1 AND 18
     OR (p_lat IS NULL) <> (p_lon IS NULL)
     OR p_lat NOT BETWEEN -90 AND 90 OR p_lon NOT BETWEEN -180 AND 180 THEN
    RAISE EXCEPTION 'Posicion no valida' USING ERRCODE = '22023';
  END IF;

  UPDATE public.golf_campos SET
    greens = CASE WHEN p_lat IS NULL THEN greens - p_hoyo::text
      ELSE jsonb_set(greens, ARRAY[p_hoyo::text], jsonb_build_array(round(p_lat, 5), round(p_lon, 5))) END,
    actualizado_en = NOW()
  WHERE id = p_campo;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese campo ya no existe' USING ERRCODE = 'GF002';
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- Partidas: juegos, ajustes y recorridos a medida
-- ------------------------------------------------------------

-- De 1 a 18 hoyos, en el orden en que se juegan. Los numeros y los
-- handicaps de hoyo siguen siendo los del campo: entre 1 y 18, sin repetir
CREATE OR REPLACE FUNCTION public.golf_hoyos_partida_ok(h JSONB)
RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  -- 18 hoyos ocupan unos 560 bytes: el tope impide guardar relleno.
  -- Los COALESCE cuentan: bool_and se salta los NULL de un dato que falta
  SELECT CASE WHEN jsonb_typeof(h) = 'array' AND octet_length(h::text) < 1500 THEN COALESCE((
    SELECT count(*) BETWEEN 1 AND 18
       AND bool_and(jsonb_typeof(e) = 'object' AND jsonb_typeof(e -> 'n') = 'number'
                    AND jsonb_typeof(e -> 'par') = 'number' AND jsonb_typeof(e -> 'hcp') = 'number')
       AND count(DISTINCT (e ->> 'hcp')::int) = count(*)
       AND count(DISTINCT (e ->> 'n')::int) = count(*)
       AND bool_and(COALESCE((e ->> 'par')::int BETWEEN 3 AND 6, FALSE))
       AND bool_and(COALESCE((e ->> 'hcp')::int BETWEEN 1 AND 18, FALSE))
       AND bool_and(COALESCE((e ->> 'n')::int BETWEEN 1 AND 18, FALSE))
    FROM jsonb_array_elements(h) e
  ), FALSE) ELSE FALSE END;
$$;

-- Entre 1 y 12 juegos, cada uno con su id y su formato. Las reglas de cada
-- formato las conoce la app; aqui se comprueba que el dato tiene la forma
-- que la app espera, para que un dato torcido no rompa el calculo de nadie
CREATE OR REPLACE FUNCTION public.golf_juegos_ok(j JSONB)
RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE WHEN jsonb_typeof(j) = 'array' AND octet_length(j::text) < 12000 THEN COALESCE((
    SELECT count(*) BETWEEN 1 AND 12
       AND count(DISTINCT e ->> 'id') = count(*)
       AND bool_and(jsonb_typeof(e) = 'object'
                    AND jsonb_typeof(e -> 'id') = 'string' AND jsonb_typeof(e -> 'formato') = 'string'
                    AND COALESCE(jsonb_typeof(e -> 'quien'), 'array') = 'array'
                    AND COALESCE(jsonb_typeof(e -> 'bandos'), 'array') = 'array'
                    AND COALESCE(jsonb_typeof(e -> 'hcp'), 'object') = 'object'
                    AND COALESCE(jsonb_typeof(e -> 'opciones'), 'object') = 'object'
                    AND COALESCE(jsonb_typeof(e -> 'pct'), 'number') = 'number'
                    AND COALESCE(jsonb_typeof(e -> 'valor'), 'number') = 'number')
       AND bool_and(COALESCE(char_length(e ->> 'id') BETWEEN 1 AND 40, FALSE))
       AND bool_and(COALESCE(char_length(e ->> 'formato') BETWEEN 1 AND 40, FALSE))
       -- Dentro de `quien` y de cada bando solo hay textos (ids de jugador).
       -- En modo estricto, para que el filtro no abra las listas por su cuenta;
       -- si la clave no esta, la ruta no da nada y la comprobacion pasa
       AND bool_and(NOT COALESCE(jsonb_path_exists(e, 'strict $.quien[*] ? (@.type() != "string")', '{}', TRUE), FALSE))
       AND bool_and(NOT COALESCE(jsonb_path_exists(e, 'strict $.bandos[*] ? (@.type() != "array")', '{}', TRUE), FALSE))
       AND bool_and(NOT COALESCE(jsonb_path_exists(e, 'strict $.bandos[*][*] ? (@.type() != "string")', '{}', TRUE), FALSE))
       AND bool_and(NOT COALESCE(jsonb_path_exists(e, 'strict $.hcp.* ? (@.type() != "number")', '{}', TRUE), FALSE))
    FROM jsonb_array_elements(j) e
  ), FALSE) ELSE FALSE END;
$$;

-- La tarjeta de un campo tampoco admite relleno
ALTER TABLE public.golf_campos DROP CONSTRAINT IF EXISTS golf_campos_hoyos_tam;
ALTER TABLE public.golf_campos ADD CONSTRAINT golf_campos_hoyos_tam CHECK (octet_length(hoyos::text) < 2000);

ALTER TABLE public.golf_partidas
  -- NULL = partida de antes de que hubiera juegos: vale `modalidad`
  ADD COLUMN IF NOT EXISTS juegos JSONB CHECK (juegos IS NULL OR public.golf_juegos_ok(juegos)),
  ADD COLUMN IF NOT EXISTS ajustes JSONB NOT NULL DEFAULT '{}'
    CHECK (jsonb_typeof(ajustes) = 'object' AND octet_length(ajustes::text) < 4000);

ALTER TABLE public.golf_partidas DROP CONSTRAINT IF EXISTS golf_partidas_hoyos_check;
ALTER TABLE public.golf_partidas DROP CONSTRAINT IF EXISTS golf_partidas_hoyos_ok;
ALTER TABLE public.golf_partidas ADD CONSTRAINT golf_partidas_hoyos_ok CHECK (public.golf_hoyos_partida_ok(hoyos));

-- Handicap de campo sin redondear: cada juego le aplica su porcentaje.
-- `hcp` sigue siendo los golpes del juego principal (ligas y numeros)
ALTER TABLE public.golf_partida_jugadores
  ADD COLUMN IF NOT EXISTS hcp_campo NUMERIC(5,2) CHECK (hcp_campo BETWEEN -20 AND 72);

ALTER TABLE public.golf_golpes
  ADD COLUMN IF NOT EXISTS extra JSONB NOT NULL DEFAULT '{}'
    CHECK (jsonb_typeof(extra) = 'object' AND octet_length(extra::text) < 600);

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
        'id', id, 'apodo', apodo, 'activo', activo, 'indice', indice, 'perfil', perfil,
        -- Con correo puede entrar; sin el es un invitado al que apuntan otros
        'invitado', email IS NULL) ORDER BY lower(apodo)), '[]')
      FROM public.golf_jugadores),
    'campos', (SELECT COALESCE(json_agg(json_build_object(
        'id', id, 'nombre', nombre, 'hoyos', hoyos, 'barras', barras,
        'lat', lat, 'lon', lon, 'greens', greens) ORDER BY lower(nombre)), '[]')
      FROM public.golf_campos),
    'ligas', (SELECT COALESCE(json_agg(json_build_object(
        'id', id, 'nombre', nombre, 'mejores', mejores, 'activa', activa) ORDER BY creada_en DESC), '[]')
      FROM public.golf_ligas),
    'partidas', (SELECT COALESCE(json_agg(json_build_object(
        'id', p.id, 'campoId', p.campo_id, 'campo', p.campo, 'fecha', p.fecha, 'hoyos', p.hoyos,
        'modalidad', p.modalidad, 'porcentaje', p.porcentaje, 'estado', p.estado,
        'ligaId', p.liga_id, 'creadaPor', p.creada_por, 'creadaEn', p.creada_en,
        'juegos', p.juegos, 'ajustes', p.ajustes,
        'jugadores', (SELECT COALESCE(json_agg(json_build_object(
            'id', j.jugador_id, 'indice', j.indice, 'barra', j.barra, 'hcp', j.hcp,
            'hcpCampo', j.hcp_campo) ORDER BY j.orden), '[]')
          FROM public.golf_partida_jugadores j WHERE j.partida_id = p.id),
        'golpes', (SELECT COALESCE(json_agg(json_build_object(
            'jugador', g.jugador_id, 'hoyo', g.hoyo, 'golpes', g.golpes, 'raya', g.raya, 'putts', g.putts,
            'salida', g.salida, 'penalidad', g.penalidad, 'bunker', g.bunker, 'version', g.version,
            'marca', g.marca, 'por', g.por, 'extra', NULLIF(g.extra, '{}'))), '[]')
          FROM public.golf_golpes g WHERE g.partida_id = p.id)
      )), '[]')
      FROM public.golf_partidas p
      WHERE CASE WHEN p_desde IS NULL THEN p.estado <> 'borrada' ELSE p.actualizada_en >= p_desde END)
  );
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
  INSERT INTO public.golf_partidas (id, campo_id, campo, fecha, hoyos, modalidad, porcentaje, liga_id, creada_por,
                                    juegos, ajustes)
  VALUES (
    v_id,
    -- Si el campo o la liga no llegaron a subir, la partida entra igual
    (SELECT id FROM public.golf_campos WHERE id = (p ->> 'campoId')::uuid),
    btrim(p ->> 'campo'), (p ->> 'fecha')::date, p -> 'hoyos', p ->> 'modalidad', (p ->> 'porcentaje')::int,
    (SELECT id FROM public.golf_ligas WHERE id = (p ->> 'ligaId')::uuid),
    v_yo,
    NULLIF(p -> 'juegos', 'null'), COALESCE(NULLIF(p -> 'ajustes', 'null'), '{}')
  )
  ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN RETURN; END IF; -- subida repetida: ya estaba

  INSERT INTO public.golf_partida_jugadores (partida_id, jugador_id, orden, indice, barra, hcp, hcp_campo)
  SELECT v_id, (j ->> 'id')::uuid, n, (j ->> 'indice')::numeric, j ->> 'barra', (j ->> 'hcp')::int,
         (j ->> 'hcpCampo')::numeric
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

-- Cambios de cabecera:
--   {estado?, ligaId?, juegos?, ajustes?, hcp?: {jugador: golpes},
--    hcpCampo?: {jugador: handicap}, anadir?: [jugador que llega tarde]}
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

  -- A una partida cerrada no se le suma gente: primero se reabre
  IF jsonb_array_length(COALESCE(NULLIF(p_cambios -> 'anadir', 'null'), '[]')) > 0 THEN
    IF COALESCE(p_cambios ->> 'estado', v_partida.estado) <> 'en_juego' THEN
      RAISE EXCEPTION 'La partida esta cerrada' USING ERRCODE = 'GF001';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_cambios -> 'anadir') j
      LEFT JOIN public.golf_jugadores g ON g.id = (j ->> 'id')::uuid
      WHERE g.id IS NULL OR NOT g.activo
    ) THEN
      RAISE EXCEPTION 'Ese jugador no esta en la lista' USING ERRCODE = 'GF002';
    END IF;
  END IF;

  SELECT jsonb_build_object('estado', v_partida.estado, 'ligaId', v_partida.liga_id,
           'hcp', jsonb_object_agg(jugador_id, hcp), 'hcpCampo', jsonb_object_agg(jugador_id, hcp_campo))
  INTO v_antes FROM public.golf_partida_jugadores WHERE partida_id = p_id;
  -- Lo que se va a pisar queda en el rastro
  IF p_cambios ? 'juegos' THEN v_antes := v_antes || jsonb_build_object('juegos', v_partida.juegos); END IF;
  IF p_cambios ? 'ajustes' THEN v_antes := v_antes || jsonb_build_object('ajustes', v_partida.ajustes); END IF;

  UPDATE public.golf_partidas SET
    estado = COALESCE(p_cambios ->> 'estado', estado),
    liga_id = CASE WHEN p_cambios ? 'ligaId'
      THEN (SELECT id FROM public.golf_ligas WHERE id = (p_cambios ->> 'ligaId')::uuid) ELSE liga_id END,
    juegos = CASE WHEN p_cambios ? 'juegos' THEN NULLIF(p_cambios -> 'juegos', 'null') ELSE juegos END,
    ajustes = CASE WHEN p_cambios ? 'ajustes'
      THEN COALESCE(NULLIF(p_cambios -> 'ajustes', 'null'), '{}') ELSE ajustes END,
    actualizada_en = NOW()
  WHERE id = p_id;

  -- Quien llega tarde entra detras de los que ya estan
  INSERT INTO public.golf_partida_jugadores (partida_id, jugador_id, orden, indice, barra, hcp, hcp_campo)
  SELECT p_id, (j ->> 'id')::uuid,
         (SELECT COALESCE(max(orden), 0) FROM public.golf_partida_jugadores WHERE partida_id = p_id) + n,
         (j ->> 'indice')::numeric, j ->> 'barra', (j ->> 'hcp')::int, (j ->> 'hcpCampo')::numeric
  FROM jsonb_array_elements(COALESCE(NULLIF(p_cambios -> 'anadir', 'null'), '[]')) WITH ORDINALITY AS t(j, n)
  ON CONFLICT (partida_id, jugador_id) DO NOTHING;
  IF (SELECT count(*) FROM public.golf_partida_jugadores WHERE partida_id = p_id) > 12 THEN
    RAISE EXCEPTION 'Una partida lleva entre 1 y 12 jugadores' USING ERRCODE = 'GF005';
  END IF;

  UPDATE public.golf_partida_jugadores j SET hcp = h.value::int
  FROM jsonb_each_text(COALESCE(p_cambios -> 'hcp', '{}')) h
  WHERE j.partida_id = p_id AND j.jugador_id = h.key::uuid;

  UPDATE public.golf_partida_jugadores j SET hcp_campo = h.value::numeric
  FROM jsonb_each_text(COALESCE(p_cambios -> 'hcpCampo', '{}')) h
  WHERE j.partida_id = p_id AND j.jugador_id = h.key::uuid;

  INSERT INTO public.golf_historial (partida_id, por, antes, despues) VALUES (p_id, v_yo, v_antes, p_cambios);
END;
$$;

-- Sube un lote de hoyos. Devuelve por cada uno su version nueva o, si otro
-- movil lo cambio antes, lo que hay guardado y quien lo puso.
-- `extra` sin mandar (movil con la version anterior) = se queda como estaba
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
  v_extra JSONB;
BEGIN
  IF v_partida.estado <> 'en_juego' THEN
    RAISE EXCEPTION 'La partida esta cerrada' USING ERRCODE = 'GF001';
  END IF;

  FOR v_item IN
    SELECT * FROM jsonb_to_recordset(p_golpes) AS x(
      jugador UUID, hoyo INTEGER, golpes INTEGER, raya BOOLEAN, putts INTEGER,
      salida TEXT, penalidad INTEGER, bunker BOOLEAN, version INTEGER, marca BIGINT, extra JSONB)
  LOOP
    IF NOT v_partida.hoyos @> jsonb_build_array(jsonb_build_object('n', v_item.hoyo)) THEN
      RAISE EXCEPTION 'Ese hoyo no se juega' USING ERRCODE = 'GF006';
    END IF;

    SELECT * INTO v_hay FROM public.golf_golpes
    WHERE partida_id = p_partida AND jugador_id = v_item.jugador AND hoyo = v_item.hoyo;
    v_existe := FOUND;
    v_extra := COALESCE(v_item.extra, CASE WHEN v_existe THEN v_hay.extra END, '{}');

    IF v_existe AND v_hay.dispositivo = p_dispositivo AND COALESCE(v_item.marca, 0) < v_hay.marca THEN
      v_version := v_hay.version; -- llega tarde: ese movil ya ha subido algo posterior

    ELSIF v_existe AND (v_hay.golpes, v_hay.raya, v_hay.putts, v_hay.salida, v_hay.penalidad, v_hay.bunker, v_hay.extra)
        IS NOT DISTINCT FROM (v_item.golpes, COALESCE(v_item.raya, FALSE), v_item.putts, v_item.salida,
                              v_item.penalidad, COALESCE(v_item.bunker, FALSE), v_extra) THEN
      v_version := v_hay.version; -- ya esta igual: solo se anota la edicion mas reciente
      UPDATE public.golf_golpes SET dispositivo = p_dispositivo, marca = COALESCE(v_item.marca, 0)
      WHERE partida_id = p_partida AND jugador_id = v_item.jugador AND hoyo = v_item.hoyo;

    ELSIF v_existe AND v_hay.version <> COALESCE(v_item.version, 0) AND v_hay.dispositivo <> p_dispositivo THEN
      v_res := v_res || jsonb_build_object(
        'jugador', v_item.jugador, 'hoyo', v_item.hoyo, 'version', v_hay.version,
        'conflicto', jsonb_build_object(
          'golpes', v_hay.golpes, 'raya', v_hay.raya, 'putts', v_hay.putts, 'salida', v_hay.salida,
          'penalidad', v_hay.penalidad, 'bunker', v_hay.bunker, 'extra', NULLIF(v_hay.extra, '{}'),
          'por', (SELECT apodo FROM public.golf_jugadores WHERE id = v_hay.por)));
      CONTINUE;

    ELSE
      v_version := CASE WHEN v_existe THEN v_hay.version + 1 ELSE 1 END;
      INSERT INTO public.golf_golpes (partida_id, jugador_id, hoyo, golpes, raya, putts, salida, penalidad,
                                      bunker, version, por, dispositivo, marca, extra)
      VALUES (p_partida, v_item.jugador, v_item.hoyo, v_item.golpes, COALESCE(v_item.raya, FALSE), v_item.putts,
              v_item.salida, v_item.penalidad, COALESCE(v_item.bunker, FALSE), v_version, v_yo, p_dispositivo,
              COALESCE(v_item.marca, 0), v_extra)
      ON CONFLICT (partida_id, jugador_id, hoyo) DO UPDATE SET
        golpes = EXCLUDED.golpes, raya = EXCLUDED.raya, putts = EXCLUDED.putts, salida = EXCLUDED.salida,
        penalidad = EXCLUDED.penalidad, bunker = EXCLUDED.bunker, version = EXCLUDED.version,
        por = EXCLUDED.por, dispositivo = EXCLUDED.dispositivo, marca = EXCLUDED.marca, extra = EXCLUDED.extra,
        cambiado_en = NOW();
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

-- Toda funcion, nueva o recreada, se cierra y se abre solo a quien toca
REVOKE ALL ON FUNCTION
  public.golf_yo(), public.golf_guardar_perfil(JSONB), public.golf_admin_jugadores(),
  public.golf_guardar_campo(JSONB), public.golf_marcar_green(UUID, INTEGER, NUMERIC, NUMERIC),
  public.golf_hoyos_partida_ok(JSONB), public.golf_juegos_ok(JSONB),
  public.golf_sincronizar(TIMESTAMPTZ), public.golf_crear_partida(JSONB),
  public.golf_editar_partida(UUID, JSONB), public.golf_apuntar(UUID, TEXT, JSONB)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.golf_yo(), public.golf_guardar_perfil(JSONB), public.golf_admin_jugadores(),
  public.golf_guardar_campo(JSONB), public.golf_marcar_green(UUID, INTEGER, NUMERIC, NUMERIC),
  public.golf_sincronizar(TIMESTAMPTZ), public.golf_crear_partida(JSONB),
  public.golf_editar_partida(UUID, JSONB), public.golf_apuntar(UUID, TEXT, JSONB)
TO authenticated;

-- Que la API vea ya las funciones cambiadas (golf_yo deja de ser de solo lectura)
NOTIFY pgrst, 'reload schema';
