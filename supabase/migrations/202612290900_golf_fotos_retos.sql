-- ============================================================
-- v22 — MimesGolf: foto de perfil, momentos y retos
--
-- Todo es aditivo: los moviles con la version anterior siguen funcionando.
--
--   - cada jugador pone su foto (pequena, ya recortada por el movil)
--   - momentos: fotos unidas a una partida y, si se quiere, a un hoyo. Las
--     ve el grupo y nadie mas: el enlace para seguir una partida no las lleva
--   - retos: una meta para la pena o para uno mismo; el progreso lo calcula
--     cada movil con las partidas que ya tiene
--
-- Las imagenes van en la base de datos, como todo lo demas: las protege la
-- misma lista de jugadores y se prueban igual. Hay un tope global para no
-- llenar el plan gratuito.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.golf_fotos_perfil (
  jugador_id UUID PRIMARY KEY REFERENCES public.golf_jugadores(id) ON DELETE CASCADE,
  imagen BYTEA NOT NULL CHECK (octet_length(imagen) <= 60000),
  cambiada_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.golf_momentos (
  id UUID PRIMARY KEY,
  partida_id UUID NOT NULL REFERENCES public.golf_partidas(id) ON DELETE CASCADE,
  -- NULL = de la partida entera (el grupo en el tee del 1, la comida)
  hoyo INTEGER,
  autor UUID NOT NULL REFERENCES public.golf_jugadores(id),
  texto TEXT NOT NULL DEFAULT '' CHECK (char_length(texto) <= 140),
  imagen BYTEA NOT NULL CHECK (octet_length(imagen) <= 600000),
  -- Miniatura para las listas: la imagen entera solo se pide al abrirla
  mini BYTEA NOT NULL CHECK (octet_length(mini) <= 40000),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS golf_momentos_partida ON public.golf_momentos (partida_id, creado_en);
CREATE INDEX IF NOT EXISTS golf_momentos_recientes ON public.golf_momentos (creado_en DESC);

CREATE TABLE IF NOT EXISTS public.golf_retos (
  id UUID PRIMARY KEY,
  nombre TEXT NOT NULL CHECK (char_length(btrim(nombre)) BETWEEN 1 AND 40),
  -- Que se cuenta. La lista la lleva la app: asi un reto nuevo no pide migracion
  tipo TEXT NOT NULL CHECK (tipo ~ '^[a-z_]{2,20}$'),
  meta INTEGER NOT NULL CHECK (meta BETWEEN 1 AND 100000),
  -- Fechas de este mundo: `infinity` es una fecha valida para Postgres y no para la app
  desde DATE NOT NULL CHECK (desde BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'),
  hasta DATE CHECK (hasta IS NULL OR hasta BETWEEN desde AND DATE '2100-12-31'),
  -- NULL = de toda la pena; con jugador = personal, solo lo ve el
  de UUID REFERENCES public.golf_jugadores(id) ON DELETE CASCADE,
  creado_por UUID NOT NULL REFERENCES public.golf_jugadores(id),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['golf_fotos_perfil', 'golf_momentos', 'golf_retos'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
END $$;

-- ------------------------------------------------------------
-- Imagenes: llegan en base64 y solo se admite JPEG
-- ------------------------------------------------------------

-- GF008 = eso no es una foto que se pueda guardar
CREATE OR REPLACE FUNCTION public.golf_imagen(p_base64 TEXT, p_maximo INTEGER)
RETURNS BYTEA
LANGUAGE plpgsql IMMUTABLE
SET search_path = public
AS $$
DECLARE v BYTEA;
BEGIN
  -- Lo que no puede caber ni se decodifica (en base64 pesa un tercio mas)
  IF length(p_base64) > p_maximo * 1.4 + 16 THEN
    RAISE EXCEPTION 'La imagen pesa demasiado' USING ERRCODE = 'GF008';
  END IF;
  BEGIN
    v := decode(p_base64, 'base64');
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'La imagen no se puede leer' USING ERRCODE = 'GF008';
  END;
  IF v IS NULL OR octet_length(v) NOT BETWEEN 100 AND p_maximo OR substring(v FROM 1 FOR 3) <> '\xffd8ff'::bytea THEN
    RAISE EXCEPTION 'La imagen no vale o pesa demasiado' USING ERRCODE = 'GF008';
  END IF;
  RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.golf_en_base64(p BYTEA)
RETURNS TEXT
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$ SELECT translate(encode(p, 'base64'), E'\n', '') $$;

-- ------------------------------------------------------------
-- Foto de perfil
-- ------------------------------------------------------------

-- Cada uno pone la suya. La de un invitado (sin cuenta) la pone cualquiera
-- del grupo, y el admin puede corregir o quitar la de quien sea.
-- p_imagen NULL = quitarla.
CREATE OR REPLACE FUNCTION public.golf_poner_foto(p_imagen TEXT, p_jugador UUID DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
  v_de UUID := COALESCE(p_jugador, v_yo);
BEGIN
  IF v_de <> v_yo AND NOT public.golf_es_admin() AND NOT EXISTS (
    SELECT 1 FROM public.golf_jugadores WHERE id = v_de AND email IS NULL
  ) THEN
    RAISE EXCEPTION 'Esa foto solo la cambia su jugador' USING ERRCODE = 'GF003';
  END IF;

  IF p_imagen IS NULL THEN
    DELETE FROM public.golf_fotos_perfil WHERE jugador_id = v_de;
    RETURN;
  END IF;

  INSERT INTO public.golf_fotos_perfil (jugador_id, imagen)
  SELECT id, public.golf_imagen(p_imagen, 60000) FROM public.golf_jugadores WHERE id = v_de
  ON CONFLICT (jugador_id) DO UPDATE SET imagen = EXCLUDED.imagen, cambiada_en = NOW();
END;
$$;

-- Las fotos de los jugadores que el movil aun no tiene (o tiene viejas)
CREATE OR REPLACE FUNCTION public.golf_ver_fotos(p_ids UUID[])
RETURNS JSON
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.golf_exigir_jugador();
  RETURN (SELECT COALESCE(json_agg(json_build_object(
      'id', jugador_id, 'v', extract(epoch FROM cambiada_en)::bigint, 'imagen', public.golf_en_base64(imagen))), '[]')
    FROM (SELECT * FROM public.golf_fotos_perfil WHERE jugador_id = ANY (p_ids) LIMIT 40) f);
END;
$$;

-- ------------------------------------------------------------
-- Momentos
-- ------------------------------------------------------------

-- {id, partida, hoyo?, texto?, imagen, mini}. Repetir la subida no duplica.
-- GF009 = no caben mas fotos (en la partida o en total)
CREATE OR REPLACE FUNCTION public.golf_subir_momento(p JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
  v_partida public.golf_partidas := public.golf_abrir_partida((p ->> 'partida')::uuid, v_yo);
  v_hoyo INTEGER := (p ->> 'hoyo')::int;
BEGIN
  IF EXISTS (SELECT 1 FROM public.golf_momentos WHERE id = (p ->> 'id')::uuid) THEN RETURN; END IF;

  IF v_hoyo IS NOT NULL AND NOT v_partida.hoyos @> jsonb_build_array(jsonb_build_object('n', v_hoyo)) THEN
    RAISE EXCEPTION 'Ese hoyo no se juega' USING ERRCODE = 'GF006';
  END IF;
  -- Las fotos de una partida borrada hace mas de un mes ya no las ve nadie: dejan su sitio
  DELETE FROM public.golf_momentos mo USING public.golf_partidas pa
  WHERE pa.id = mo.partida_id AND pa.estado = 'borrada' AND pa.actualizada_en < NOW() - INTERVAL '30 days';

  IF (SELECT count(*) FROM public.golf_momentos WHERE partida_id = v_partida.id) >= 60
     OR (SELECT COALESCE(sum(octet_length(imagen) + octet_length(mini)), 0) FROM public.golf_momentos) > 300 * 1024 * 1024 THEN
    RAISE EXCEPTION 'No caben mas fotos' USING ERRCODE = 'GF009';
  END IF;

  INSERT INTO public.golf_momentos (id, partida_id, hoyo, autor, texto, imagen, mini)
  VALUES ((p ->> 'id')::uuid, v_partida.id, v_hoyo, v_yo, left(btrim(COALESCE(p ->> 'texto', '')), 140),
          public.golf_imagen(p ->> 'imagen', 600000), public.golf_imagen(p ->> 'mini', 40000));
  -- Para que los demas moviles se enteren en su siguiente descarga
  UPDATE public.golf_partidas SET actualizada_en = NOW() WHERE id = v_partida.id;
END;
$$;

-- Los ultimos momentos del grupo, o los de una partida, con su miniatura.
-- `p_sin` = los que el movil ya tiene: vuelven sin miniatura, para no bajarla otra vez
CREATE OR REPLACE FUNCTION public.golf_momentos(
  p_partida UUID DEFAULT NULL, p_antes TIMESTAMPTZ DEFAULT NULL, p_sin UUID[] DEFAULT '{}')
RETURNS JSON
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.golf_exigir_jugador();
  RETURN (SELECT COALESCE(json_agg(json_build_object(
      'id', m.id, 'partida', m.partida_id, 'campo', m.campo, 'fecha', m.fecha, 'hoyo', m.hoyo, 'autor', m.autor,
      'texto', m.texto, 'en', m.creado_en,
      'mini', CASE WHEN m.id = ANY (COALESCE(p_sin, '{}')) THEN NULL ELSE public.golf_en_base64(m.mini) END)
      ORDER BY m.creado_en DESC), '[]')
    FROM (
      SELECT mo.*, pa.campo, pa.fecha
      FROM public.golf_momentos mo JOIN public.golf_partidas pa ON pa.id = mo.partida_id
      WHERE pa.estado <> 'borrada'
        AND (p_partida IS NULL OR mo.partida_id = p_partida)
        AND (p_antes IS NULL OR mo.creado_en < p_antes)
      ORDER BY mo.creado_en DESC
      LIMIT CASE WHEN p_partida IS NULL THEN 24 ELSE 60 END
    ) m);
END;
$$;

-- La imagen entera de un momento. NULL = ya no esta
CREATE OR REPLACE FUNCTION public.golf_momento(p_id UUID)
RETURNS TEXT
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.golf_exigir_jugador();
  RETURN (SELECT public.golf_en_base64(m.imagen)
    FROM public.golf_momentos m JOIN public.golf_partidas pa ON pa.id = m.partida_id
    WHERE m.id = p_id AND pa.estado <> 'borrada');
END;
$$;

-- Lo quita quien lo subio, quien creo la partida o el admin
CREATE OR REPLACE FUNCTION public.golf_borrar_momento(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
  v_partida UUID;
BEGIN
  SELECT m.partida_id INTO v_partida
  FROM public.golf_momentos m JOIN public.golf_partidas pa ON pa.id = m.partida_id
  WHERE m.id = p_id AND (m.autor = v_yo OR pa.creada_por = v_yo OR public.golf_es_admin());
  IF NOT FOUND THEN
    IF EXISTS (SELECT 1 FROM public.golf_momentos WHERE id = p_id) THEN
      RAISE EXCEPTION 'Esa foto solo la quita quien la subio' USING ERRCODE = 'GF003';
    END IF;
    RETURN; -- ya no estaba
  END IF;
  DELETE FROM public.golf_momentos WHERE id = p_id;
  -- Una partida borrada no se toca: su fecha cuenta el mes que se guardan sus fotos
  UPDATE public.golf_partidas SET actualizada_en = NOW() WHERE id = v_partida AND estado <> 'borrada';
END;
$$;

-- ------------------------------------------------------------
-- Retos
-- ------------------------------------------------------------

-- {id, nombre, tipo, meta, desde, hasta?, personal?, borrado?}
-- Lo cambia o lo borra quien lo creo, o el admin.
CREATE OR REPLACE FUNCTION public.golf_guardar_reto(p JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
  v_id UUID := (p ->> 'id')::uuid;
  v_de UUID;
  v_hay public.golf_retos;
BEGIN
  SELECT * INTO v_hay FROM public.golf_retos WHERE id = v_id FOR UPDATE;
  IF FOUND AND v_hay.creado_por <> v_yo AND NOT public.golf_es_admin() THEN
    RAISE EXCEPTION 'Ese reto solo lo cambia quien lo creo' USING ERRCODE = 'GF003';
  END IF;

  IF COALESCE((p ->> 'borrado')::boolean, FALSE) THEN
    DELETE FROM public.golf_retos WHERE id = v_id;
    RETURN;
  END IF;

  -- Un reto personal es de quien lo crea y no cambia de manos
  v_de := CASE WHEN v_hay.id IS NOT NULL THEN v_hay.de
               WHEN COALESCE((p ->> 'personal')::boolean, FALSE) THEN v_yo END;
  -- Por jugador, para que uno solo no deje sin sitio a los demas (los personales no los ve nadie mas)
  IF v_hay.id IS NULL AND ((SELECT count(*) FROM public.golf_retos WHERE creado_por = v_yo) >= 30
                           OR (SELECT count(*) FROM public.golf_retos) >= 400) THEN
    RAISE EXCEPTION 'Hay demasiados retos: borra alguno' USING ERRCODE = 'GF009';
  END IF;

  INSERT INTO public.golf_retos (id, nombre, tipo, meta, desde, hasta, de, creado_por)
  VALUES (v_id, btrim(p ->> 'nombre'), p ->> 'tipo', (p ->> 'meta')::int, (p ->> 'desde')::date,
          (p ->> 'hasta')::date, v_de, v_yo)
  ON CONFLICT (id) DO UPDATE SET
    nombre = EXCLUDED.nombre, tipo = EXCLUDED.tipo, meta = EXCLUDED.meta,
    desde = EXCLUDED.desde, hasta = EXCLUDED.hasta;
END;
$$;

-- ------------------------------------------------------------
-- La descarga lleva ahora la version de cada foto de perfil, los retos y
-- cuantas fotos tiene cada partida. Lo demas no cambia.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.golf_sincronizar(p_desde TIMESTAMPTZ DEFAULT NULL)
RETURNS JSON
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_yo UUID := public.golf_exigir_jugador();
BEGIN
  RETURN json_build_object(
    'ahora', NOW(),
    'jugadores', (SELECT COALESCE(json_agg(json_build_object(
        'id', j.id, 'apodo', j.apodo, 'activo', j.activo, 'indice', j.indice, 'perfil', j.perfil,
        -- Con correo puede entrar; sin el es un invitado al que apuntan otros
        'invitado', j.email IS NULL,
        -- Cambia cuando cambia la foto: el movil pide solo las que no tiene
        'foto', (SELECT extract(epoch FROM f.cambiada_en)::bigint FROM public.golf_fotos_perfil f WHERE f.jugador_id = j.id)
      ) ORDER BY lower(j.apodo)), '[]')
      FROM public.golf_jugadores j),
    'campos', (SELECT COALESCE(json_agg(json_build_object(
        'id', id, 'nombre', nombre, 'hoyos', hoyos, 'barras', barras,
        'lat', lat, 'lon', lon, 'greens', greens) ORDER BY lower(nombre)), '[]')
      FROM public.golf_campos),
    'ligas', (SELECT COALESCE(json_agg(json_build_object(
        'id', id, 'nombre', nombre, 'mejores', mejores, 'activa', activa) ORDER BY creada_en DESC), '[]')
      FROM public.golf_ligas),
    'retos', (SELECT COALESCE(json_agg(json_build_object(
        'id', id, 'nombre', nombre, 'tipo', tipo, 'meta', meta, 'desde', desde, 'hasta', hasta,
        'personal', de IS NOT NULL, 'creadoPor', creado_por) ORDER BY creado_en DESC), '[]')
      FROM public.golf_retos WHERE de IS NULL OR de = v_yo),
    'partidas', (SELECT COALESCE(json_agg(json_build_object(
        'id', p.id, 'campoId', p.campo_id, 'campo', p.campo, 'fecha', p.fecha, 'hoyos', p.hoyos,
        'modalidad', p.modalidad, 'porcentaje', p.porcentaje, 'estado', p.estado,
        'ligaId', p.liga_id, 'creadaPor', p.creada_por, 'creadaEn', p.creada_en,
        'juegos', p.juegos, 'ajustes', p.ajustes,
        -- Si hay un enlace vivo para seguirla desde fuera. El enlace en si no viaja
        'compartida', p.enlace IS NOT NULL,
        'fotos', (SELECT count(*) FROM public.golf_momentos m WHERE m.partida_id = p.id),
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

-- ------------------------------------------------------------
-- Quien sigue una partida con el enlace ve lo mismo que antes: el golpe a
-- golpe, que ahora viaja en `extra`, no sale por la puerta sin sesion.
-- Es la funcion de la v21 con ese unico cambio.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.golf_ver_partida(p_enlace UUID)
RETURNS JSON
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT json_build_object(
    'ahora', NOW(),
    'campo', p.campo, 'fecha', p.fecha, 'hoyos', p.hoyos, 'modalidad', p.modalidad,
    'porcentaje', p.porcentaje, 'estado', p.estado,
    -- Los juegos, sin lo que vale el punto: las cuentas se quedan en el grupo
    'juegos', (SELECT jsonb_agg(j.juego - 'valor' ORDER BY j.puesto)
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.juegos) = 'array' THEN p.juegos END)
        WITH ORDINALITY AS j(juego, puesto)),
    'ajustes', jsonb_strip_nulls(jsonb_build_object(
      'tipo', p.ajustes -> 'tipo', 'ciegos', p.ajustes -> 'ciegos', 'concursos', p.ajustes -> 'concursos')),
    'jugadores', (SELECT COALESCE(json_agg(json_build_object(
        'id', j.jugador_id, 'apodo', g.apodo,
        'color', CASE WHEN g.perfil ->> 'color' ~ '^#[0-9a-fA-F]{6}$' THEN g.perfil ->> 'color' END,
        -- Sus golpes en esta partida: sin ellos no se puede calcular el marcador
        'hcp', j.hcp, 'hcpCampo', j.hcp_campo) ORDER BY j.orden), '[]')
      FROM public.golf_partida_jugadores j
      JOIN public.golf_jugadores g ON g.id = j.jugador_id
      WHERE j.partida_id = p.id),
    'golpes', (SELECT COALESCE(json_agg(json_build_object(
        'jugador', x.jugador_id, 'hoyo', x.hoyo, 'golpes', x.golpes, 'raya', x.raya,
        -- El golpe a golpe (palo y donde acaba cada golpe) se queda en el grupo
        'putts', x.putts, 'extra', NULLIF(x.extra - 'tiros', '{}'))), '[]')
      FROM public.golf_golpes x
      WHERE x.partida_id = p.id
        -- Final a ciegas: los ultimos hoyos del recorrido no se ensenan hasta cerrar.
        -- Si lo guardado no es un numero, se tapa todo antes que ensenar de mas
        AND (p.estado = 'cerrada' OR x.hoyo NOT IN (
          SELECT (h.hoyo ->> 'n')::int
          FROM jsonb_array_elements(p.hoyos) WITH ORDINALITY AS h(hoyo, puesto)
          WHERE h.puesto > jsonb_array_length(p.hoyos) - CASE COALESCE(jsonb_typeof(p.ajustes -> 'ciegos'), 'null')
            WHEN 'null' THEN 0
            WHEN 'number' THEN (p.ajustes ->> 'ciegos')::numeric
            ELSE jsonb_array_length(p.hoyos) END)))
  )
  FROM public.golf_partidas p
  WHERE p.enlace = p_enlace AND p.estado <> 'borrada'
$$;

-- Toda funcion nueva se cierra y se abre solo a quien toca
REVOKE ALL ON FUNCTION
  public.golf_imagen(TEXT, INTEGER), public.golf_en_base64(BYTEA),
  public.golf_poner_foto(TEXT, UUID), public.golf_ver_fotos(UUID[]),
  public.golf_subir_momento(JSONB), public.golf_momentos(UUID, TIMESTAMPTZ, UUID[]), public.golf_momento(UUID),
  public.golf_borrar_momento(UUID), public.golf_guardar_reto(JSONB), public.golf_sincronizar(TIMESTAMPTZ),
  public.golf_ver_partida(UUID)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.golf_poner_foto(TEXT, UUID), public.golf_ver_fotos(UUID[]),
  public.golf_subir_momento(JSONB), public.golf_momentos(UUID, TIMESTAMPTZ, UUID[]), public.golf_momento(UUID),
  public.golf_borrar_momento(UUID), public.golf_guardar_reto(JSONB), public.golf_sincronizar(TIMESTAMPTZ)
TO authenticated;

-- La unica puerta de golf sin sesion, igual que en la v21: hace falta el enlace
GRANT EXECUTE ON FUNCTION public.golf_ver_partida(UUID) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
