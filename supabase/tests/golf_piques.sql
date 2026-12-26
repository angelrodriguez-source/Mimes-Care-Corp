-- v25 de MimesGolf: piques (insultos y halagos) y la lista de frases de la peña.
\set ON_ERROR_STOP 1
BEGIN;
CREATE FUNCTION pg_temp.comprobar(ok BOOLEAN, que TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION 'FALLA: %', que; END IF; RAISE NOTICE 'ok  %', que; END $$;
CREATE FUNCTION pg_temp.falla(q TEXT, codigo TEXT, que TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE q;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE <> codigo THEN RAISE EXCEPTION 'FALLA: % (dio % %)', que, SQLSTATE, SQLERRM; END IF;
    RAISE NOTICE 'ok  %', que; RETURN;
  END;
  RAISE EXCEPTION 'FALLA (se permitio): %', que;
END $$;
CREATE FUNCTION pg_temp.entrar(correo TEXT) RETURNS VOID LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT id FROM auth.users WHERE email = correo),
    'amr', json_build_array(json_build_object('method', 'oauth')))::text, true) $$;
CREATE FUNCTION pg_temp.salir() RETURNS VOID LANGUAGE sql AS $$ SELECT set_config('request.jwt.claims', '', true) $$;
CREATE FUNCTION pg_temp.pique(id TEXT, clase TEXT, emoji TEXT, texto TEXT, para TEXT, privado BOOLEAN DEFAULT NULL) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_strip_nulls(jsonb_build_object('id', '00000000-0000-0000-0000-0000000000' || id, 'texto', texto, 'para', para, 'privado', privado, 'clase', clase, 'emoji', emoji)) $$;
CREATE FUNCTION pg_temp.frase(clase TEXT, emoji TEXT, texto TEXT) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object('clase', clase, 'emoji', emoji, 'texto', texto) $$;
-- El mensaje con ese id tal como lo ve quien ha entrado
CREATE FUNCTION pg_temp.veo(id TEXT) RETURNS JSON LANGUAGE sql AS $$
  SELECT m FROM json_array_elements(public.golf_mensajes() -> 'mensajes') m WHERE m ->> 'id' = '00000000-0000-0000-0000-0000000000' || id $$;

INSERT INTO auth.users (email, email_confirmed_at)
  SELECT e || '@prueba.test', now() FROM unnest(ARRAY['ana','luis','eva','baja','ajeno']) e;
INSERT INTO auth.identities SELECT id, 'google', json_build_object('email', email, 'email_verified', true)::jsonb FROM auth.users;
INSERT INTO public.golf_jugadores (id, apodo, email, rol, activo) VALUES
  ('00000000-0000-0000-0000-0000000000aa', 'Ana', 'ana@prueba.test', 'admin', TRUE),
  ('00000000-0000-0000-0000-00000000000a', 'Luis', 'luis@prueba.test', 'jugador', TRUE),
  ('00000000-0000-0000-0000-00000000000b', 'Eva', 'eva@prueba.test', 'jugador', TRUE),
  ('00000000-0000-0000-0000-00000000000d', 'Baja', 'baja@prueba.test', 'jugador', FALSE),
  ('00000000-0000-0000-0000-00000000000e', 'Invitado', NULL, 'jugador', TRUE);

-- --- Cerrado a quien no es de la peña ---
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
SELECT pg_temp.falla($$SELECT public.golf_frases()$$, '42501', 'anon no lee las frases');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('insulto', '🤡', 'Colada desde fuera'))$$, '42501', 'ni añade');
SELECT pg_temp.falla($$SELECT public.golf_retirar_frase(gen_random_uuid())$$, '42501', 'ni quita');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_frases$$, '42501', 'ni lee la tabla');
RESET ROLE;
SELECT pg_temp.entrar('ajeno@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_frases()$$, '42501', 'quien no es jugador no lee las frases');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('insulto', '🤡', 'Colada desde fuera'))$$, '42501', 'ni añade');
SELECT pg_temp.falla($$INSERT INTO public.golf_frases (clase, emoji, texto) VALUES ('insulto', '🤡', 'A mano')$$, '42501', 'ni escribe en la tabla a mano');
SELECT pg_temp.falla($$SELECT public.golf_emoji_ok('🤡')$$, '42501', 'ni usa la comprobacion interna');
SELECT pg_temp.falla($$SELECT public.golf_frase_limpia('hola')$$, '42501', 'ni la limpieza');
RESET ROLE;
SELECT pg_temp.entrar('baja@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_frases()$$, '42501', 'un jugador dado de baja no lee las frases');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('insulto', '🤡', 'Desde la baja'))$$, '42501', 'ni añade');
SELECT pg_temp.falla($$SELECT public.golf_retirar_frase('00000000-0000-4000-a000-000000000001')$$, '42501', 'ni quita');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.pique('30', 'insulto', '🌲', 'Desde la baja', '00000000-0000-0000-0000-00000000000a'))$$, '42501', 'ni manda piques');
RESET ROLE;

-- --- Que es un emoticono ---
SELECT pg_temp.comprobar((SELECT bool_and(public.golf_emoji_ok(e)) FROM unnest(ARRAY['🤡', '🏖️', '⛳', '👨‍👩‍👧‍👦', '🇪🇸', '👍🏽', '❤️', '☠️', '🤦‍♂️', '🔥🔥', '©', '‼️',
  E'\U0001F3F4\U000E0067\U000E0062\U000E0065\U000E006E\U000E0067\U000E007F']) e), 'valen los emoticonos: sencillos, con variante, familias, banderas y tonos de piel');
SELECT pg_temp.comprobar((SELECT bool_and(public.golf_emoji_ok(emoji)) FROM public.golf_frases), 'y todos los de serie');
SELECT pg_temp.comprobar((SELECT bool_or(public.golf_emoji_ok(e)) IS FALSE FROM unnest(ARRAY['', ' ', 'a', 'ñ', '7', 'Привет', '你好', '١٢٣', ':-)', '!!!', '<b>', '&', '"', '''', 'javascript:', '🤡 🤡', 'x🤡',
  E'\u200B', E'\u00A0', E'\u202E', E'\uFEFF', E'\u00AD', E'\uFE0F', E'\u200D', E'\u200D\uFE0F', E'\U0001F3FD', E'\U000E0067', E'\u0301\u0301', E'🤡\u202E', E'\u200B🤡', E'🤡\n',
  repeat('🤡', 17)]) e), 'no valen letras de ningun alfabeto, cifras, signos, espacios, ni nada que no se vea o de la vuelta al texto');
SELECT pg_temp.comprobar(NOT public.golf_emoji_ok(NULL), 'ni la nada');

-- --- La lista: las de serie, añadir y quitar ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar((SELECT count(*) FILTER (WHERE f ->> 'clase' = 'insulto') = 10 AND count(*) FILTER (WHERE f ->> 'clase' = 'halago') = 10 AND bool_and(f ->> 'de' IS NULL)
  FROM json_array_elements(public.golf_frases()) f), 'la lista empieza con diez insultos y diez halagos de serie');
CREATE TEMP TABLE mias AS SELECT public.golf_guardar_frase(pg_temp.frase('insulto', '🦆', E'  Juegas   como un\npato mareado  ')) AS id;
SELECT pg_temp.comprobar((SELECT f ->> 'texto' = 'Juegas como un pato mareado' AND f ->> 'emoji' = '🦆' AND f ->> 'de' = '00000000-0000-0000-0000-00000000000a'
  FROM json_array_elements(public.golf_frases()) f, mias WHERE f ->> 'id' = mias.id::text), 'cualquiera añade una frase, limpia de espacios, y queda a su nombre');
SELECT pg_temp.comprobar(public.golf_guardar_frase(pg_temp.frase('insulto', '🤡', 'JUEGAS COMO UN PATO MAREADO')) = (SELECT id FROM mias)
  AND json_array_length(public.golf_frases()) = 21, 'la misma frase no entra dos veces: devuelve la que habia');
SELECT pg_temp.comprobar(public.golf_guardar_frase(pg_temp.frase('halago', '🦆', 'Juegas como un pato mareado')) <> (SELECT id FROM mias), 'pero si como halago');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('broma', '🤡', 'De otra clase'))$$, '22023', 'solo hay insultos y halagos');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('insulto', 'abc', 'Con letras por emoticono'))$$, '22023', 'el emoticono no son letras');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('insulto', '<b>', 'Con marcas por emoticono'))$$, '22023', 'ni marcas');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('insulto', '', 'Sin emoticono'))$$, '22023', 'ni va vacio');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('insulto', '🤡', ' x '))$$, '22023', 'la frase tiene que decir algo');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('insulto', '🤡', repeat('a', 141)))$$, '22023', 'y no pasarse de larga');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase('{"clase":"insulto","emoji":"🤡","texto":12345}')$$, '22023', 'ni ser otra cosa que texto');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase('[]')$$, '22023', 'ni llegar con otra forma');
SELECT pg_temp.falla($$SELECT public.golf_retirar_frase('00000000-0000-4000-a000-000000000001')$$, 'GF003', 'una de serie no la quita cualquiera');
RESET ROLE;
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_retirar_frase((SELECT id FROM mias))$$, 'GF003', 'ni la que puso otro');
SELECT public.golf_retirar_frase(gen_random_uuid());
SELECT pg_temp.comprobar(TRUE, 'quitar una que no existe no es un fallo');
RESET ROLE;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_retirar_frase((SELECT id FROM mias));
SELECT public.golf_retirar_frase((SELECT id FROM mias));
SELECT pg_temp.comprobar(NOT EXISTS (SELECT 1 FROM json_array_elements(public.golf_frases()) f, mias WHERE f ->> 'id' = mias.id::text), 'quien la puso la quita, y deja de salir');
SELECT pg_temp.comprobar(public.golf_guardar_frase(pg_temp.frase('insulto', '🦆', 'Juegas como un pato mareado')) <> (SELECT id FROM mias), 'una frase quitada se puede volver a poner');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT retirada_en IS NOT NULL FROM public.golf_frases, mias WHERE golf_frases.id = mias.id), 'quitar no borra: queda marcada');
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_retirar_frase('00000000-0000-4000-a000-000000000001');
SELECT pg_temp.comprobar((SELECT count(*) FILTER (WHERE f ->> 'clase' = 'insulto' AND f ->> 'de' IS NULL) = 9 FROM json_array_elements(public.golf_frases()) f), 'el administrador quita cualquiera, tambien las de serie');
RESET ROLE;
-- Tope de frases por jugador y dia
INSERT INTO public.golf_frases (clase, emoji, texto, creada_por) SELECT 'halago', '👍', 'relleno ' || n, '00000000-0000-0000-0000-00000000000b' FROM generate_series(1, 40) n;
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('halago', '👍', 'Una mas'))$$, 'GF009', 'hay un tope de frases nuevas por jugador y dia');
SELECT pg_temp.comprobar(public.golf_guardar_frase(pg_temp.frase('halago', '👍', 'relleno 7')) IS NOT NULL, 'pero pedir una que ya esta no choca con el');
RESET ROLE;

-- --- Frases que no se ven ---
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('insulto', '🤡', E'\u00A0\u00A0\u00A0'))$$, '22023', 'una frase de espacios duros no entra');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('insulto', '🤡', E'\u200B\u200B\u200B\u200B'))$$, '22023', 'ni una de caracteres de ancho cero');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('insulto', '🤡', E'a\u200D\u200D\u200D\uFEFF'))$$, '22023', 'ni una que solo parece larga');
SELECT pg_temp.falla($$SELECT public.golf_guardar_frase(pg_temp.frase('insulto', E'\u200B', 'Con emoticono invisible'))$$, '22023', 'ni con un emoticono que no se ve');
CREATE TEMP TABLE rara AS SELECT public.golf_guardar_frase(pg_temp.frase('insulto', '🙃', E'\u202EAl\u00A0revés \u200Bno vale 👨‍👩‍👧 ni\u2003así\u200B')) AS id;
SELECT pg_temp.comprobar((SELECT f ->> 'texto' = 'Al revés no vale 👨‍👩‍👧 ni así' FROM json_array_elements(public.golf_frases()) f, rara WHERE f ->> 'id' = rara.id::text),
  'se guarda sin lo que no se ve ni lo que da la vuelta al texto, y sin romper los emoticonos compuestos');
RESET ROLE;

-- --- Mandar un pique ---
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.pique('31', 'insulto', '🌲', 'Conoces mejor el bosque que la calle', '00000000-0000-0000-0000-00000000000a'));
SELECT public.golf_enviar_mensaje(pg_temp.pique('32', 'halago', ' 🔥 ', 'Hoy estás que te sales', '00000000-0000-0000-0000-00000000000a', TRUE));
SELECT public.golf_enviar_mensaje(jsonb_build_object('id', '00000000-0000-0000-0000-000000000033', 'texto', 'Uno corriente'));
SELECT pg_temp.comprobar(pg_temp.veo('31') ->> 'clase' = 'insulto' AND pg_temp.veo('31') ->> 'emoji' = '🌲' AND pg_temp.veo('31') ->> 'para' = '00000000-0000-0000-0000-00000000000a'
  AND (pg_temp.veo('31') ->> 'privado')::boolean IS FALSE, 'un insulto baja con su clase, su emoticono y para quien es');
SELECT pg_temp.comprobar(pg_temp.veo('32') ->> 'emoji' = '🔥' AND (pg_temp.veo('32') ->> 'privado')::boolean, 'un halago puede ir en privado; el emoticono, sin espacios');
SELECT pg_temp.comprobar(pg_temp.veo('33') ->> 'clase' IS NULL AND pg_temp.veo('33') ->> 'emoji' IS NULL, 'un mensaje corriente no lleva ni una cosa ni otra');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.pique('34', 'insulto', '🌲', 'Para nadie', NULL))$$, '22023', 'un pique va para alguien');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.pique('34', 'insulto', NULL, 'Sin emoticono', '00000000-0000-0000-0000-00000000000a'))$$, '22023', 'y lleva su emoticono');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.pique('34', NULL, '🌲', 'Emoticono sin clase', '00000000-0000-0000-0000-00000000000a'))$$, '22023', 'el emoticono solo va con un pique');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.pique('34', 'amenaza', '🌲', 'De otra clase', '00000000-0000-0000-0000-00000000000a'))$$, '22023', 'no hay mas clases que esas dos');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.pique('34', 'insulto', 'javascript:', 'Con algo raro por emoticono', '00000000-0000-0000-0000-00000000000a'))$$, '22023', 'ni cuela otra cosa por emoticono');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje('{"id":"00000000-0000-0000-0000-000000000034","texto":"x","para":"00000000-0000-0000-0000-00000000000a","clase":7,"emoji":"🌲"}')$$, '22023', 'ni una clase que no es texto');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.pique('34', 'insulto', E'\u202E', 'Con el texto del reves', '00000000-0000-0000-0000-00000000000a'))$$, '22023', 'ni un emoticono que da la vuelta al texto');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.pique('34', 'insulto', '🌲', repeat('x', 141), '00000000-0000-0000-0000-00000000000a'))$$, '22023', 'ni un mensaje largo disfrazado de pique');
SELECT public.golf_enviar_mensaje(pg_temp.pique('35', 'insulto', '🌲', repeat('x', 140), '00000000-0000-0000-0000-00000000000a'));
SELECT public.golf_borrar_mensaje('00000000-0000-0000-0000-000000000035');
SELECT pg_temp.comprobar((SELECT (m ->> 'borrado')::boolean AND m ->> 'texto' = '' AND m ->> 'clase' IS NULL AND m ->> 'emoji' IS NULL
  FROM json_array_elements(public.golf_mensajes(NOW() - INTERVAL '1 hour') -> 'mensajes') m WHERE m ->> 'id' LIKE '%0035'), 'un pique borrado no deja rastro: ni texto, ni clase, ni emoticono');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.pique('34', 'insulto', '🌲', 'A un invitado', '00000000-0000-0000-0000-00000000000e'))$$, 'GF002', 'a un invitado tampoco se le manda un pique');
SELECT public.golf_enviar_mensaje(pg_temp.pique('31', 'halago', '👑', 'Cambiado', '00000000-0000-0000-0000-00000000000a'));
SELECT pg_temp.comprobar(pg_temp.veo('31') ->> 'clase' = 'insulto' AND pg_temp.veo('31') ->> 'texto' LIKE 'Conoces%', 'reenviar el mismo id no lo cambia');
RESET ROLE;
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(pg_temp.veo('31') ->> 'emoji' = '🌲' AND pg_temp.veo('32') IS NULL, 'los demas ven el pique a la vista, no el privado');
RESET ROLE;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(pg_temp.veo('32') ->> 'clase' = 'halago', 'el destinatario si');
SELECT pg_temp.comprobar((SELECT m ->> 'clase' = 'halago' FROM json_array_elements(public.golf_mensajes_antes('00000000-0000-0000-0000-0000000000aa', now() + interval '1 hour')) m), 'tambien al pedir los anteriores');
RESET ROLE;
SELECT pg_temp.falla($$INSERT INTO public.golf_mensajes (id, de, texto, clase) VALUES (gen_random_uuid(), '00000000-0000-0000-0000-0000000000aa', 'cojo', 'insulto')$$, '23514', 'la tabla no admite un pique a medias');

-- --- Todo cerrado por defecto ---
SELECT pg_temp.comprobar(NOT EXISTS (
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname IN ('golf_emoji_ok', 'golf_frase_limpia', 'golf_mensaje_json')
    AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))),
  'las funciones internas no las ejecuta nadie de fuera');
SELECT pg_temp.comprobar(NOT EXISTS (
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND (p.proname LIKE 'golf\_%frase%' OR p.proname = 'golf_enviar_mensaje') AND has_function_privilege('anon', p.oid, 'EXECUTE')), 'y las de frases, nadie sin sesion');
SELECT pg_temp.comprobar((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.golf_frases'::regclass), 'la tabla de frases tiene RLS');
ROLLBACK;
