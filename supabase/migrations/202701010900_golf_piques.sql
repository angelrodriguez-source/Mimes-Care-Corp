-- ============================================================
-- MimesGolf v25: piques (insultos y halagos entre compañeros)
--
-- Un pique es un mensaje para alguien con una frase y su emoticono: un
-- insulto de los de reirse o un halago. Las frases salen de una lista que
-- es de toda la peña: cualquiera añade, y quita quien la puso o un
-- administrador.
--
-- Solo anade: dos columnas a los mensajes y la tabla de frases, cerrada.
-- ============================================================

ALTER TABLE public.golf_mensajes
  ADD COLUMN IF NOT EXISTS clase TEXT,
  ADD COLUMN IF NOT EXISTS emoji TEXT;

-- Un emoticono (o dos): corto y hecho solo de simbolos y emoticonos, con sus piezas de union
-- (variante, tono de piel, banderas). Por lista de lo que vale y no de lo que no: asi no cuela
-- nada invisible ni que de la vuelta al texto, y no depende del idioma de la base de datos.
CREATE OR REPLACE FUNCTION public.golf_emoji_ok(e TEXT)
RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT e IS NOT NULL AND char_length(e) BETWEEN 1 AND 16
     AND e ~ '^[\u00A9\u00AE\u200D\u203C\u2049\u2122\u2139\u2190-\u21FF\u2300-\u23FF\u24C2\u25A0-\u27BF\u2900-\u297F\u2B00-\u2BFF\u3030\u303D\u3297\u3299\uFE0F\U0001F000-\U0001FAFF\U000E0020-\U000E007F]+$'
     -- y alguno que se vea: las piezas de union solas no son un emoticono
     AND e ~ '[\u00A9\u00AE\u203C\u2049\u2122\u2139\u2190-\u21FF\u2300-\u23FF\u24C2\u25A0-\u27BF\u2900-\u297F\u2B00-\u2BFF\u3030\u303D\u3297\u3299\U0001F000-\U0001F3FA\U0001F400-\U0001FAFF]';
$$;

-- Una frase lista para guardar: en una linea, sin caracteres que no se ven ni que
-- dan la vuelta al texto, y sin espacios de sobra
CREATE OR REPLACE FUNCTION public.golf_frase_limpia(t TEXT)
RETURNS TEXT
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT regexp_replace(regexp_replace(regexp_replace(t,
    '[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0\uFFF9-\uFFFB]', '', 'g'),
    '[[:space:][:cntrl:]\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]+', ' ', 'g'),
    '^[ \u200D\uFE0E\uFE0F]+|[ \u200D]+$', '', 'g');
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'golf_mensajes_pique') THEN
    ALTER TABLE public.golf_mensajes ADD CONSTRAINT golf_mensajes_pique CHECK (
      (clase IS NULL AND emoji IS NULL)
      OR (clase IN ('insulto', 'halago') AND para IS NOT NULL AND char_length(emoji) BETWEEN 1 AND 16));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.golf_frases (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clase       TEXT NOT NULL CHECK (clase IN ('insulto', 'halago')),
  emoji       TEXT NOT NULL CHECK (char_length(emoji) BETWEEN 1 AND 16),
  texto       TEXT NOT NULL CHECK (char_length(texto) BETWEEN 3 AND 140),
  -- Sin autor: de las que vienen de serie
  creada_por  UUID REFERENCES public.golf_jugadores(id),
  creada_en   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  retirada_en TIMESTAMPTZ
);
-- La misma frase no esta dos veces en la lista
CREATE UNIQUE INDEX IF NOT EXISTS golf_frases_unica ON public.golf_frases (clase, lower(texto)) WHERE retirada_en IS NULL;

ALTER TABLE public.golf_frases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.golf_frases FROM PUBLIC, anon, authenticated;

-- Las de serie, para que la lista no empiece vacia
INSERT INTO public.golf_frases (id, clase, emoji, texto) VALUES
  ('00000000-0000-4000-a000-000000000001', 'insulto', '🤡', 'Le pegas a la bola como si te debiera dinero'),
  ('00000000-0000-4000-a000-000000000002', 'insulto', '🌲', 'Conoces mejor el bosque que la calle'),
  ('00000000-0000-4000-a000-000000000003', 'insulto', '🏖️', 'Pasas más tiempo en el búnker que en tu casa'),
  ('00000000-0000-4000-a000-000000000004', 'insulto', '🐢', 'Juegas tan lento que nos caduca el green fee'),
  ('00000000-0000-4000-a000-000000000005', 'insulto', '🧮', 'Cuentas los golpes como Hacienda: siempre a tu favor'),
  ('00000000-0000-4000-a000-000000000006', 'insulto', '💦', 'Tus bolas nadan mejor que tú'),
  ('00000000-0000-4000-a000-000000000007', 'insulto', '🪓', 'Eso no es un swing, es talar un árbol'),
  ('00000000-0000-4000-a000-000000000008', 'insulto', '🙈', 'Tu swing lo ha visto un fisio y se ha echado a llorar'),
  ('00000000-0000-4000-a000-000000000009', 'insulto', '🧲', 'Tienes un imán para el fuera de límites'),
  ('00000000-0000-4000-a000-000000000010', 'insulto', '🎣', 'Con ese putt no metes ni una moneda en una fuente'),
  ('00000000-0000-4000-a000-000000000011', 'halago', '🔥', 'Hoy estás que te sales'),
  ('00000000-0000-4000-a000-000000000012', 'halago', '🎯', 'Ese approach era de póster'),
  ('00000000-0000-4000-a000-000000000013', 'halago', '👑', 'El rey del green'),
  ('00000000-0000-4000-a000-000000000014', 'halago', '🚀', 'Vaya drive: todavía no ha aterrizado'),
  ('00000000-0000-4000-a000-000000000015', 'halago', '🧊', 'Sangre fría con el putter'),
  ('00000000-0000-4000-a000-000000000016', 'halago', '🏆', 'Contigo de pareja se gana seguro'),
  ('00000000-0000-4000-a000-000000000017', 'halago', '👏', 'Qué golpazo: eso no se enseña'),
  ('00000000-0000-4000-a000-000000000018', 'halago', '🦅', 'Hueles a birdie desde el tee'),
  ('00000000-0000-4000-a000-000000000019', 'halago', '💪', 'Menuda remontada te has marcado'),
  ('00000000-0000-4000-a000-000000000020', 'halago', '🍻', 'Jugando así, la primera ronda la pago yo')
ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------
-- La lista de frases
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.golf_frases()
RETURNS JSON
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.golf_exigir_jugador();
  RETURN (SELECT COALESCE(json_agg(json_build_object(
      'id', f.id, 'clase', f.clase, 'emoji', f.emoji, 'texto', f.texto, 'de', f.creada_por) ORDER BY f.creada_en, f.id), '[]')
    FROM public.golf_frases f WHERE f.retirada_en IS NULL);
END;
$$;

-- {clase, emoji, texto}. Devuelve su id; si ya estaba en la lista, el de la que habia.
CREATE OR REPLACE FUNCTION public.golf_guardar_frase(p JSONB)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo    UUID := public.golf_exigir_jugador();
  v_clase TEXT;
  v_emoji TEXT;
  v_texto TEXT;
  v_id    UUID;
BEGIN
  IF jsonb_typeof(p -> 'clase') IS DISTINCT FROM 'string' OR jsonb_typeof(p -> 'emoji') IS DISTINCT FROM 'string'
     OR jsonb_typeof(p -> 'texto') IS DISTINCT FROM 'string' THEN
    RAISE EXCEPTION 'Frase no valida' USING ERRCODE = '22023';
  END IF;
  v_clase := p ->> 'clase';
  v_emoji := btrim(p ->> 'emoji');
  v_texto := public.golf_frase_limpia(p ->> 'texto');
  IF v_clase NOT IN ('insulto', 'halago') OR NOT public.golf_emoji_ok(v_emoji) OR char_length(v_texto) NOT BETWEEN 3 AND 140 THEN
    RAISE EXCEPTION 'Frase no valida' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('golf_frases', 0));
  SELECT id INTO v_id FROM public.golf_frases WHERE clase = v_clase AND lower(texto) = lower(v_texto) AND retirada_en IS NULL;
  IF FOUND THEN
    RETURN v_id;
  END IF;
  IF (SELECT count(*) FROM public.golf_frases WHERE retirada_en IS NULL) >= 400
     OR (SELECT count(*) FROM public.golf_frases WHERE creada_por = v_yo AND creada_en > NOW() - INTERVAL '1 day') >= 40 THEN
    RAISE EXCEPTION 'Demasiadas frases' USING ERRCODE = 'GF009';
  END IF;
  INSERT INTO public.golf_frases (clase, emoji, texto, creada_por) VALUES (v_clase, v_emoji, v_texto, v_yo) RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- La quita de la lista quien la puso o un administrador (las de serie, solo el administrador).
-- Los piques ya mandados con ella se quedan como estan.
CREATE OR REPLACE FUNCTION public.golf_retirar_frase(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_yo  UUID := public.golf_exigir_jugador();
  v_de  UUID;
BEGIN
  SELECT creada_por INTO v_de FROM public.golf_frases WHERE id = p_id AND retirada_en IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RETURN; -- ya no estaba
  END IF;
  IF v_de IS DISTINCT FROM v_yo AND NOT public.golf_es_admin() THEN
    RAISE EXCEPTION 'Solo la quita quien la puso o un administrador' USING ERRCODE = 'GF003';
  END IF;
  UPDATE public.golf_frases SET retirada_en = NOW() WHERE id = p_id;
END;
$$;

-- ------------------------------------------------------------
-- Los mensajes llevan la clase y el emoticono del pique
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.golf_mensaje_json(m public.golf_mensajes)
RETURNS JSON
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT json_build_object('id', m.id, 'de', m.de, 'para', m.para, 'privado', m.privado,
                           'texto', m.texto, 'en', m.creado_en, 'borrado', m.borrado_en IS NOT NULL,
                           -- borrado, no deja rastro de lo que era
                           'clase', CASE WHEN m.borrado_en IS NULL THEN m.clase END,
                           'emoji', CASE WHEN m.borrado_en IS NULL THEN m.emoji END);
$$;

-- {id, texto, para?, privado?, clase?, emoji?}. Repetir el mismo id no cambia nada.
-- Con clase ('insulto' o 'halago') es un pique: va para alguien y lleva su emoticono.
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
  v_clase   TEXT;
  v_emoji   TEXT;
BEGIN
  IF jsonb_typeof(p -> 'texto') IS DISTINCT FROM 'string'
     OR COALESCE(jsonb_typeof(p -> 'privado'), 'null') NOT IN ('boolean', 'null')
     OR COALESCE(jsonb_typeof(p -> 'clase'), 'null') NOT IN ('string', 'null')
     OR COALESCE(jsonb_typeof(p -> 'emoji'), 'null') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION 'Mensaje no valido' USING ERRCODE = '22023';
  END IF;
  v_clase := p ->> 'clase';
  v_emoji := btrim(p ->> 'emoji');
  -- Un pique lleva las dos cosas y va para alguien; un mensaje corriente, ninguna
  IF (v_clase IS NULL) <> (v_emoji IS NULL)
     OR (v_clase IS NOT NULL AND (v_clase NOT IN ('insulto', 'halago') OR v_para IS NULL OR NOT public.golf_emoji_ok(v_emoji)
                                  -- no es un mensaje largo disfrazado: cabe en lo que mide una frase
                                  OR char_length(p ->> 'texto') > 140)) THEN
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

  INSERT INTO public.golf_mensajes (id, de, para, privado, texto, clase, emoji)
  VALUES (v_id, v_yo, v_para, v_privado, v_texto, v_clase, v_emoji)
  ON CONFLICT (id) DO NOTHING;
END;
$$;

-- ------------------------------------------------------------
-- Permisos
-- ------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION
  public.golf_emoji_ok(TEXT), public.golf_frase_limpia(TEXT), public.golf_mensaje_json(public.golf_mensajes), public.golf_enviar_mensaje(JSONB),
  public.golf_frases(), public.golf_guardar_frase(JSONB), public.golf_retirar_frase(UUID)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.golf_enviar_mensaje(JSONB), public.golf_frases(), public.golf_guardar_frase(JSONB), public.golf_retirar_frase(UUID)
TO authenticated;

NOTIFY pgrst, 'reload schema';
