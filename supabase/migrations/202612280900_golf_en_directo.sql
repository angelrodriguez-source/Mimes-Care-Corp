-- ============================================================
-- v21 · MimesGolf: seguir una partida en directo sin cuenta
--
-- Quien juega una partida puede pedir un enlace para que la siga alguien de
-- fuera (la familia, el que hoy no ha venido). El enlace es un secreto al
-- azar: quien lo tiene ve esa partida, en solo lectura, y nada mas.
--
--   - `golf_partidas.enlace`: null mientras nadie lo pida; anularlo lo borra
--     y el enlace viejo deja de valer para siempre. Borrar la partida
--     tambien lo borra.
--   - `golf_compartir_partida`: solo quien juega en ella, quien la creo o el
--     admin. Queda en el historial quien la abrio o la cerro al publico.
--   - `golf_sincronizar` dice ademas si cada partida esta compartida, para
--     que todo el grupo lo vea y cualquiera de la partida pueda anularlo.
--   - `golf_ver_partida`: la unica funcion de golf abierta a `anon`. Devuelve
--     lo justo para pintar el marcador de ESA partida: apodos, juegos, golpes
--     y los golpes de ventaja de cada uno en ella. Ni correos, ni indices, ni
--     el resto del grupo, ni cuanto vale el punto. Con final a ciegas, los
--     hoyos tapados no salen del servidor hasta que la partida se cierra.
--
-- Solo anade: no cambia nada de lo que ya hay.
-- ============================================================

ALTER TABLE public.golf_partidas ADD COLUMN IF NOT EXISTS enlace UUID UNIQUE;

-- Da el enlace de la partida (creandolo si no lo tenia) o lo anula
CREATE OR REPLACE FUNCTION public.golf_compartir_partida(p_id UUID, p_si BOOLEAN DEFAULT TRUE)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
  v_partida public.golf_partidas := public.golf_abrir_partida(p_id, v_yo);
  v_enlace UUID;
BEGIN
  -- Sin decir que se quiere no se toca nada: un descuido no debe anular el enlace de todos
  IF p_si IS NULL THEN
    RAISE EXCEPTION 'Falta decir si se comparte o se anula' USING ERRCODE = '22004';
  END IF;
  v_enlace := CASE WHEN p_si THEN COALESCE(v_partida.enlace, gen_random_uuid()) END;
  IF v_enlace IS DISTINCT FROM v_partida.enlace THEN
    UPDATE public.golf_partidas SET enlace = v_enlace, actualizada_en = NOW() WHERE id = p_id;
    -- Quien y cuando; el enlace no se guarda en ningun otro sitio
    INSERT INTO public.golf_historial (partida_id, por, antes, despues)
    VALUES (p_id, v_yo, jsonb_build_object('compartida', v_partida.enlace IS NOT NULL), jsonb_build_object('compartida', p_si));
  END IF;
  RETURN v_enlace;
END;
$$;

-- Una partida borrada se queda sin enlace: si alguna vez se recuperase, no vuelve a estar a la vista
CREATE OR REPLACE FUNCTION public.golf_partida_sin_enlace()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.enlace := NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS golf_partidas_sin_enlace ON public.golf_partidas;
CREATE TRIGGER golf_partidas_sin_enlace
  BEFORE UPDATE OF estado ON public.golf_partidas
  FOR EACH ROW WHEN (NEW.estado = 'borrada')
  EXECUTE FUNCTION public.golf_partida_sin_enlace();

-- Lo que ve quien tiene el enlace. Sin enlace valido no devuelve nada (null),
-- igual que si la partida no existiera. Cada dato se elige uno a uno: lo que
-- se anada manana a `juegos` o `ajustes` no sale por aqui sin decidirlo.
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
        'putts', x.putts, 'extra', NULLIF(x.extra, '{}'))), '[]')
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

-- La descarga de siempre, con un dato mas por partida: `compartida`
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
        -- Si hay un enlace vivo para seguirla desde fuera. El enlace en si no viaja
        'compartida', p.enlace IS NOT NULL,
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

-- Toda funcion nueva se cierra y se abre solo a quien toca
REVOKE ALL ON FUNCTION
  public.golf_compartir_partida(UUID, BOOLEAN), public.golf_ver_partida(UUID),
  public.golf_partida_sin_enlace(), public.golf_sincronizar(TIMESTAMPTZ)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.golf_compartir_partida(UUID, BOOLEAN), public.golf_sincronizar(TIMESTAMPTZ) TO authenticated;
-- La unica puerta de golf sin sesion: hace falta el enlace, que no se puede adivinar
GRANT EXECUTE ON FUNCTION public.golf_ver_partida(UUID) TO anon, authenticated;

-- El contador del historial solo lo mueven las funciones de golf
REVOKE ALL ON SEQUENCE public.golf_historial_id_seq FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
