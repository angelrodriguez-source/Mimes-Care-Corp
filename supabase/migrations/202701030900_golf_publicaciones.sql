-- ============================================================
-- v27 de MimesGolf: publicaciones en el muro de la peña y «me gusta»
--
-- Solo añade. Una publicacion es un momento sin partida: una foto con su
-- texto que se cuelga cuando sea, no solo jugando. El muro las junta con
-- las fotos de las partidas, y a todas se les puede dar «me gusta».
--
-- `golf_momentos()` se queda como estaba (solo fotos de partidas): la usan
-- las versiones de la app que aun no saben de publicaciones.
-- ============================================================

ALTER TABLE public.golf_momentos ALTER COLUMN partida_id DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'golf_momentos_forma') THEN
    -- Una publicacion admite mas texto que el pie de una foto de partida, y no es de ningun hoyo
    ALTER TABLE public.golf_momentos DROP CONSTRAINT IF EXISTS golf_momentos_texto_check;
    ALTER TABLE public.golf_momentos ADD CONSTRAINT golf_momentos_forma CHECK (
      char_length(texto) <= CASE WHEN partida_id IS NULL THEN 500 ELSE 140 END
      AND (partida_id IS NOT NULL OR hoyo IS NULL));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS golf_momentos_autor ON public.golf_momentos (autor, creado_en);

CREATE TABLE IF NOT EXISTS public.golf_momentos_gustan (
  momento UUID NOT NULL REFERENCES public.golf_momentos(id) ON DELETE CASCADE,
  jugador UUID NOT NULL REFERENCES public.golf_jugadores(id) ON DELETE CASCADE,
  en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (momento, jugador)
);
ALTER TABLE public.golf_momentos_gustan ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.golf_momentos_gustan FROM PUBLIC, anon, authenticated;

-- {id, partida?, hoyo?, texto?, imagen, mini}. Sin partida es una publicacion del muro.
-- Repetir la subida no duplica. GF009 = no caben mas fotos (en la partida, hoy, o en total)
CREATE OR REPLACE FUNCTION public.golf_subir_momento(p JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
  v_partida public.golf_partidas;
  v_hoyo INTEGER := (p ->> 'hoyo')::int;
  -- Sin huecos de varias lineas en blanco: una publicacion no ocupa pantallas enteras con nada
  v_texto TEXT := regexp_replace(btrim(COALESCE(p ->> 'texto', ''), E' \t\r\n'), '(\s*\n){3,}', E'\n\n', 'g');
BEGIN
  IF EXISTS (SELECT 1 FROM public.golf_momentos WHERE id = (p ->> 'id')::uuid) THEN RETURN; END IF;

  IF p ->> 'partida' IS NOT NULL THEN
    v_partida := public.golf_abrir_partida((p ->> 'partida')::uuid, v_yo);
    IF v_hoyo IS NOT NULL AND NOT v_partida.hoyos @> jsonb_build_array(jsonb_build_object('n', v_hoyo)) THEN
      RAISE EXCEPTION 'Ese hoyo no se juega' USING ERRCODE = 'GF006';
    END IF;
  ELSIF v_hoyo IS NOT NULL THEN
    RAISE EXCEPTION 'Una publicacion no es de ningun hoyo' USING ERRCODE = '22023';
  ELSE
    -- De una en una por jugador: dos subidas a la vez no se saltan el tope del dia
    PERFORM pg_advisory_xact_lock(hashtextextended('golf_publicar:' || v_yo::text, 0));
  END IF;
  -- Las fotos de una partida borrada hace mas de un mes ya no las ve nadie: dejan su sitio
  DELETE FROM public.golf_momentos mo USING public.golf_partidas pa
  WHERE pa.id = mo.partida_id AND pa.estado = 'borrada' AND pa.actualizada_en < NOW() - INTERVAL '30 days';

  IF (v_partida.id IS NOT NULL AND (SELECT count(*) FROM public.golf_momentos WHERE partida_id = v_partida.id) >= 60)
     OR (v_partida.id IS NULL AND (SELECT count(*) FROM public.golf_momentos
                                   WHERE autor = v_yo AND partida_id IS NULL AND creado_en > NOW() - INTERVAL '1 day') >= 20)
     OR (SELECT COALESCE(sum(octet_length(imagen) + octet_length(mini)), 0) FROM public.golf_momentos) > 300 * 1024 * 1024 THEN
    RAISE EXCEPTION 'No caben mas fotos' USING ERRCODE = 'GF009';
  END IF;

  INSERT INTO public.golf_momentos (id, partida_id, hoyo, autor, texto, imagen, mini)
  VALUES ((p ->> 'id')::uuid, v_partida.id, v_hoyo, v_yo, left(v_texto, CASE WHEN v_partida.id IS NULL THEN 500 ELSE 140 END),
          public.golf_imagen(p ->> 'imagen', 600000), public.golf_imagen(p ->> 'mini', 40000))
  -- La misma foto llegando dos veces a la vez (dos pestañas con la misma cola): vale la primera
  ON CONFLICT (id) DO NOTHING;
  -- Para que los demas moviles se enteren en su siguiente descarga
  UPDATE public.golf_partidas SET actualizada_en = NOW() WHERE id = v_partida.id;
END;
$$;

-- El muro: lo ultimo de la peña, publicaciones y fotos de partidas, con sus «me gusta».
-- `p_sin` = los que el movil ya tiene: vuelven sin miniatura, para no bajarla otra vez
CREATE OR REPLACE FUNCTION public.golf_muro(p_antes TIMESTAMPTZ DEFAULT NULL, p_sin UUID[] DEFAULT '{}')
RETURNS JSON
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
BEGIN
  RETURN (SELECT COALESCE(json_agg(json_build_object(
      'id', m.id, 'partida', m.partida_id, 'campo', m.campo, 'fecha', m.fecha, 'hoyo', m.hoyo, 'autor', m.autor,
      'texto', m.texto, 'en', m.creado_en,
      'gustan', (SELECT count(*) FROM public.golf_momentos_gustan g WHERE g.momento = m.id),
      'meGusta', EXISTS (SELECT 1 FROM public.golf_momentos_gustan g WHERE g.momento = m.id AND g.jugador = v_yo),
      'mini', CASE WHEN m.id = ANY (COALESCE(p_sin, '{}')) THEN NULL ELSE public.golf_en_base64(m.mini) END)
      ORDER BY m.creado_en DESC), '[]')
    FROM (
      SELECT mo.id, mo.partida_id, mo.hoyo, mo.autor, mo.texto, mo.creado_en, mo.mini, pa.campo, pa.fecha
      FROM public.golf_momentos mo LEFT JOIN public.golf_partidas pa ON pa.id = mo.partida_id
      WHERE (mo.partida_id IS NULL OR pa.estado <> 'borrada')
        AND (p_antes IS NULL OR mo.creado_en < p_antes)
      ORDER BY mo.creado_en DESC
      LIMIT 24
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
    FROM public.golf_momentos m LEFT JOIN public.golf_partidas pa ON pa.id = m.partida_id
    WHERE m.id = p_id AND (m.partida_id IS NULL OR pa.estado <> 'borrada'));
END;
$$;

-- Lo quita quien lo subio, quien creo la partida (si es de una) o el admin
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
  FROM public.golf_momentos m LEFT JOIN public.golf_partidas pa ON pa.id = m.partida_id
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

-- Dar o quitar el «me gusta» a algo del muro. Devuelve como queda: {gustan, meGusta}
-- GF002 = eso ya no esta
CREATE OR REPLACE FUNCTION public.golf_gustar(p_id UUID, p_si BOOLEAN)
RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo UUID := public.golf_exigir_jugador();
BEGIN
  IF p_si IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.golf_momentos m LEFT JOIN public.golf_partidas pa ON pa.id = m.partida_id
    WHERE m.id = p_id AND (m.partida_id IS NULL OR pa.estado <> 'borrada')) THEN
    RAISE EXCEPTION 'Esa foto ya no esta' USING ERRCODE = 'GF002';
  END IF;
  IF p_si THEN
    BEGIN
      INSERT INTO public.golf_momentos_gustan (momento, jugador) VALUES (p_id, v_yo) ON CONFLICT DO NOTHING;
    EXCEPTION WHEN foreign_key_violation THEN
      -- La han quitado justo ahora
      RAISE EXCEPTION 'Esa foto ya no esta' USING ERRCODE = 'GF002';
    END;
  ELSE
    DELETE FROM public.golf_momentos_gustan WHERE momento = p_id AND jugador = v_yo;
  END IF;
  RETURN json_build_object('gustan', (SELECT count(*) FROM public.golf_momentos_gustan WHERE momento = p_id), 'meGusta', p_si);
END;
$$;

REVOKE EXECUTE ON FUNCTION
  public.golf_subir_momento(JSONB), public.golf_muro(TIMESTAMPTZ, UUID[]), public.golf_momento(UUID),
  public.golf_borrar_momento(UUID), public.golf_gustar(UUID, BOOLEAN)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.golf_subir_momento(JSONB), public.golf_muro(TIMESTAMPTZ, UUID[]), public.golf_momento(UUID),
  public.golf_borrar_momento(UUID), public.golf_gustar(UUID, BOOLEAN)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
