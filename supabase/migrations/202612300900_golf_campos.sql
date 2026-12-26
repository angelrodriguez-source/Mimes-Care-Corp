-- ============================================================
-- MimesGolf v23 — Los campos, cosa de todos
--
--   - cada campo dice quien lo creo y quien lo toco por ultima vez, y guarda
--     un historial corto de cambios (con la tarjeta anterior, por si hay que
--     deshacer un error)
--   - un campo repetido se retira: deja de ofrecerse, pero no se borra y las
--     partidas jugadas en el siguen igual. Se puede recuperar
--   - los greens se pueden poner de golpe (varios hoyos en una llamada)
--
-- Solo anade: ninguna tabla ni dato anterior cambia.
-- ============================================================

ALTER TABLE public.golf_campos
  -- Sin fecha en los campos anteriores a esta version: no se sabe
  ADD COLUMN IF NOT EXISTS creado_en       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS actualizado_por UUID REFERENCES public.golf_jugadores(id),
  ADD COLUMN IF NOT EXISTS retirado_en     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS retirado_por    UUID REFERENCES public.golf_jugadores(id);

CREATE TABLE IF NOT EXISTS public.golf_campos_historial (
  id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campo_id UUID NOT NULL REFERENCES public.golf_campos(id) ON DELETE CASCADE,
  por      UUID NOT NULL REFERENCES public.golf_jugadores(id),
  que      TEXT NOT NULL CHECK (que IN ('creado', 'tarjeta', 'greens', 'retirado', 'recuperado')),
  -- 'tarjeta': lo que habia antes. 'greens': los hoyos tocados
  detalle  JSONB CHECK (detalle IS NULL OR octet_length(detalle::text) < 8000),
  cuando   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS golf_campos_historial_campo ON public.golf_campos_historial (campo_id, id DESC);

ALTER TABLE public.golf_campos_historial ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.golf_campos_historial FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.golf_campos_historial_id_seq FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------
-- Internas
-- ------------------------------------------------------------

-- {"7": [lat, lon]}: hoyos del 1 al 18 con su punto
CREATE OR REPLACE FUNCTION public.golf_greens_ok(g JSONB)
RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE WHEN jsonb_typeof(g) = 'object' THEN COALESCE((
    SELECT bool_and(
      e.key ~ '^([1-9]|1[0-8])$'
      AND jsonb_typeof(e.value) = 'array' AND jsonb_array_length(e.value) = 2
      AND jsonb_typeof(e.value -> 0) = 'number' AND jsonb_typeof(e.value -> 1) = 'number'
      AND (e.value ->> 0)::numeric BETWEEN -90 AND 90 AND (e.value ->> 1)::numeric BETWEEN -180 AND 180)
    FROM jsonb_each(g) e
  ), TRUE) ELSE FALSE END;
$$;

-- Apunta un cambio en el historial del campo y deja solo los ultimos. Los
-- greens se cuentan aparte (20) de lo demas (40): marcar los de una vuelta no
-- echa del historial la tarjeta anterior. El alta no se borra nunca.
CREATE OR REPLACE FUNCTION public.golf_campo_apuntar(p_campo UUID, p_por UUID, p_que TEXT, p_detalle JSONB DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.golf_campos_historial (campo_id, por, que, detalle) VALUES (p_campo, p_por, p_que, p_detalle);
  IF p_que = 'greens' THEN
    DELETE FROM public.golf_campos_historial h
    WHERE h.campo_id = p_campo AND h.que = 'greens'
      AND h.id NOT IN (SELECT id FROM public.golf_campos_historial
                       WHERE campo_id = p_campo AND que = 'greens' ORDER BY id DESC LIMIT 20);
  ELSE
    DELETE FROM public.golf_campos_historial h
    WHERE h.campo_id = p_campo AND h.que NOT IN ('greens', 'creado')
      AND h.id NOT IN (SELECT id FROM public.golf_campos_historial
                       WHERE campo_id = p_campo AND que NOT IN ('greens', 'creado') ORDER BY id DESC LIMIT 40);
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- Guardar un campo: ahora deja dicho quien y que habia antes
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.golf_guardar_campo(p JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo    UUID := public.golf_exigir_jugador();
  v_id    UUID := (p ->> 'id')::uuid;
  v_antes public.golf_campos%ROWTYPE;
BEGIN
  IF ((p ->> 'lat') IS NULL) <> ((p ->> 'lon') IS NULL) THEN
    RAISE EXCEPTION 'La ubicacion lleva latitud y longitud' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_antes FROM public.golf_campos WHERE id = v_id FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.golf_campos (id, nombre, hoyos, barras, creado_por, creado_en, actualizado_por, lat, lon)
    VALUES (v_id, btrim(p ->> 'nombre'), p -> 'hoyos', COALESCE(p -> 'barras', '[]'), v_yo, NOW(), v_yo,
            (p ->> 'lat')::numeric, (p ->> 'lon')::numeric)
    ON CONFLICT (id) DO NOTHING;
    IF FOUND THEN
      PERFORM public.golf_campo_apuntar(v_id, v_yo, 'creado');
      RETURN;
    END IF;
    -- Dos envios del mismo campo a la vez: el otro lo acaba de crear, y este lo corrige
    SELECT * INTO v_antes FROM public.golf_campos WHERE id = v_id FOR UPDATE;
  END IF;

  UPDATE public.golf_campos SET
    nombre = btrim(p ->> 'nombre'), hoyos = p -> 'hoyos', barras = COALESCE(p -> 'barras', '[]'),
    -- Un movil con una version anterior no manda la ubicacion: no se pierde
    lat = COALESCE((p ->> 'lat')::numeric, lat), lon = COALESCE((p ->> 'lon')::numeric, lon)
  WHERE id = v_id;

  -- Solo queda rastro (y cambia quien lo toco) si de verdad cambio algo
  IF EXISTS (SELECT 1 FROM public.golf_campos c WHERE c.id = v_id
             AND (c.nombre, c.hoyos, c.barras, c.lat, c.lon) IS DISTINCT FROM
                 (v_antes.nombre, v_antes.hoyos, v_antes.barras, v_antes.lat, v_antes.lon)) THEN
    UPDATE public.golf_campos SET actualizado_en = NOW(), actualizado_por = v_yo WHERE id = v_id;
    PERFORM public.golf_campo_apuntar(v_id, v_yo, 'tarjeta', jsonb_build_object(
      'nombre', v_antes.nombre, 'hoyos', v_antes.hoyos, 'barras', v_antes.barras, 'lat', v_antes.lat, 'lon', v_antes.lon));
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- Greens
-- ------------------------------------------------------------

-- Pone (o borra, con null) el centro de varios greens de una vez. Lo que no se nombra, se queda
CREATE OR REPLACE FUNCTION public.golf_poner_greens(p_campo UUID, p_greens JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo     UUID := public.golf_exigir_jugador();
  -- Sin los que van a null: esos son los que se borran
  v_puntos JSONB := jsonb_strip_nulls(p_greens);
  v_poner  JSONB;
  v_quitar TEXT[];
  v_antes  JSONB;
  v_hoyos  JSONB;
  v_ultimo public.golf_campos_historial;
BEGIN
  IF jsonb_typeof(p_greens) IS DISTINCT FROM 'object' OR p_greens = '{}'
     OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_greens) k WHERE k !~ '^([1-9]|1[0-8])$')
     OR NOT public.golf_greens_ok(v_puntos) THEN
    RAISE EXCEPTION 'Greens no validos' USING ERRCODE = '22023';
  END IF;
  v_quitar := ARRAY(SELECT k FROM jsonb_object_keys(p_greens) k WHERE NOT v_puntos ? k);
  SELECT COALESCE(jsonb_object_agg(e.key, jsonb_build_array(round((e.value ->> 0)::numeric, 5), round((e.value ->> 1)::numeric, 5))), '{}')
    INTO v_poner FROM jsonb_each(v_puntos) e;

  SELECT greens INTO v_antes FROM public.golf_campos WHERE id = p_campo FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese campo ya no existe' USING ERRCODE = 'GF002';
  END IF;
  -- Reenviar lo mismo (o borrar lo que no estaba) no deja rastro ni cambia quien lo toco
  IF (v_antes - v_quitar) || v_poner = v_antes THEN
    RETURN;
  END IF;
  UPDATE public.golf_campos SET greens = (greens - v_quitar) || v_poner, actualizado_en = NOW(), actualizado_por = v_yo
  WHERE id = p_campo;

  v_hoyos := (SELECT COALESCE(jsonb_agg(k::int ORDER BY k::int), '[]') FROM jsonb_object_keys(p_greens) k);
  -- Quien va marcando greens durante una vuelta deja un solo apunte, no uno por hoyo
  SELECT * INTO v_ultimo FROM public.golf_campos_historial WHERE campo_id = p_campo ORDER BY id DESC LIMIT 1;
  IF v_ultimo.que = 'greens' AND v_ultimo.por = v_yo AND v_ultimo.cuando > NOW() - INTERVAL '6 hours' THEN
    UPDATE public.golf_campos_historial SET cuando = NOW(), detalle = jsonb_build_object('hoyos', (
      SELECT jsonb_agg(DISTINCT h ORDER BY h) FROM (
        SELECT jsonb_array_elements_text(v_ultimo.detalle -> 'hoyos')::int AS h
        UNION SELECT jsonb_array_elements_text(v_hoyos)::int) t))
    WHERE id = v_ultimo.id;
  ELSE
    PERFORM public.golf_campo_apuntar(p_campo, v_yo, 'greens', jsonb_build_object('hoyos', v_hoyos));
  END IF;
END;
$$;

-- El de un solo green, el que se marca en el campo: igual que antes, y ahora deja rastro
CREATE OR REPLACE FUNCTION public.golf_marcar_green(p_campo UUID, p_hoyo INTEGER, p_lat NUMERIC, p_lon NUMERIC)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_hoyo NOT BETWEEN 1 AND 18 OR (p_lat IS NULL) <> (p_lon IS NULL) THEN
    PERFORM public.golf_exigir_jugador();
    RAISE EXCEPTION 'Posicion no valida' USING ERRCODE = '22023';
  END IF;
  PERFORM public.golf_poner_greens(p_campo, jsonb_build_object(p_hoyo::text,
    CASE WHEN p_lat IS NULL THEN 'null'::jsonb ELSE jsonb_build_array(p_lat, p_lon) END));
END;
$$;

-- ------------------------------------------------------------
-- Retirar un campo repetido (o recuperarlo). Quien lo creo o un administrador
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.golf_retirar_campo(p_campo UUID, p_retirar BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo    UUID := public.golf_exigir_jugador();
  v_campo public.golf_campos%ROWTYPE;
BEGIN
  SELECT * INTO v_campo FROM public.golf_campos WHERE id = p_campo FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese campo ya no existe' USING ERRCODE = 'GF002';
  END IF;
  IF v_campo.creado_por <> v_yo AND NOT public.golf_es_admin() THEN
    RAISE EXCEPTION 'Solo lo retira quien lo creo o un administrador' USING ERRCODE = 'GF003';
  END IF;
  IF p_retirar IS NULL OR (v_campo.retirado_en IS NOT NULL) = p_retirar THEN
    RETURN; -- ya estaba asi
  END IF;

  UPDATE public.golf_campos SET
    retirado_en = CASE WHEN p_retirar THEN NOW() END, retirado_por = CASE WHEN p_retirar THEN v_yo END
  WHERE id = p_campo;
  PERFORM public.golf_campo_apuntar(p_campo, v_yo, CASE WHEN p_retirar THEN 'retirado' ELSE 'recuperado' END);
END;
$$;

-- ------------------------------------------------------------
-- El historial de un campo, de lo ultimo a lo primero
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.golf_historial_campo(p_campo UUID)
RETURNS JSON
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.golf_exigir_jugador();
  RETURN (SELECT COALESCE(json_agg(json_build_object(
      'id', h.id, 'por', h.por, 'que', h.que, 'cuando', h.cuando, 'detalle', h.detalle) ORDER BY h.id DESC), '[]')
    FROM public.golf_campos_historial h WHERE h.campo_id = p_campo);
END;
$$;

-- ------------------------------------------------------------
-- Sincronizar: los campos llevan quien y cuando, y si estan retirados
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
        'lat', lat, 'lon', lon, 'greens', greens,
        'creadoPor', creado_por, 'creadoEn', creado_en,
        -- Antes de esta version no se apuntaba quien: vale quien lo creo
        'editadoPor', COALESCE(actualizado_por, creado_por), 'editadoEn', actualizado_en,
        'retirado', retirado_en IS NOT NULL) ORDER BY lower(nombre)), '[]')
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

-- Toda funcion, nueva o recreada, se cierra y se abre solo a quien toca
REVOKE ALL ON FUNCTION
  public.golf_greens_ok(JSONB), public.golf_campo_apuntar(UUID, UUID, TEXT, JSONB),
  public.golf_guardar_campo(JSONB), public.golf_poner_greens(UUID, JSONB),
  public.golf_marcar_green(UUID, INTEGER, NUMERIC, NUMERIC), public.golf_retirar_campo(UUID, BOOLEAN),
  public.golf_historial_campo(UUID), public.golf_sincronizar(TIMESTAMPTZ)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.golf_guardar_campo(JSONB), public.golf_poner_greens(UUID, JSONB),
  public.golf_marcar_green(UUID, INTEGER, NUMERIC, NUMERIC), public.golf_retirar_campo(UUID, BOOLEAN),
  public.golf_historial_campo(UUID), public.golf_sincronizar(TIMESTAMPTZ)
TO authenticated;

NOTIFY pgrst, 'reload schema';
