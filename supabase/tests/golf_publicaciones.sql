-- v27 de MimesGolf: publicaciones en el muro de la peña y «me gusta».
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
CREATE FUNCTION pg_temp.entrar(correo TEXT, metodo TEXT DEFAULT 'oauth') RETURNS VOID LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT id FROM auth.users WHERE email = correo),
    'amr', json_build_array(json_build_object('method', metodo)))::text, true) $$;
CREATE FUNCTION pg_temp.salir() RETURNS VOID LANGUAGE sql AS $$ SELECT set_config('request.jwt.claims', '', true) $$;


INSERT INTO auth.users (email, email_confirmed_at)
  SELECT e || '@prueba.test', now() FROM unnest(ARRAY['ana','luis','eva','baja','ajeno']) e;
INSERT INTO auth.identities SELECT id, 'google', json_build_object('email', email, 'email_verified', true)::jsonb FROM auth.users;
INSERT INTO public.golf_jugadores (id, apodo, email, rol, activo) VALUES
  ('00000000-0000-0000-0000-0000000000aa', 'Ana', 'ana@prueba.test', 'admin', TRUE),
  ('00000000-0000-0000-0000-00000000000a', 'Luis', 'luis@prueba.test', 'jugador', TRUE),
  ('00000000-0000-0000-0000-00000000000b', 'Eva', 'eva@prueba.test', 'jugador', TRUE),
  ('00000000-0000-0000-0000-00000000000d', 'Baja', 'baja@prueba.test', 'jugador', FALSE),
  ('00000000-0000-0000-0000-00000000000c', 'Invitado', NULL, 'jugador', TRUE);

-- Luis y un invitado, cuatro hoyos, los dos ultimos a ciegas. Otra partida, de Eva, sin compartir.
CREATE FUNCTION pg_temp.partida(id TEXT, jugador TEXT) RETURNS JSONB LANGUAGE sql AS $$ SELECT jsonb_build_object(
  'id', id, 'campo', 'Prueba', 'campoId', NULL, 'fecha', '2026-12-28', 'modalidad', 'stableford', 'porcentaje', 95, 'ligaId', NULL,
  'hoyos', (SELECT jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'hcp', n) ORDER BY n) FROM generate_series(1, 4) n),
  'juegos', '[{"id":"a","formato":"stableford","valor":2}]'::jsonb, 'ajustes', '{"ciegos":2,"unidad":"cervezas","nota":"solo para el grupo"}'::jsonb,
  'jugadores', jsonb_build_array(jsonb_build_object('id', jugador, 'indice', 18.4, 'barra', 'Amarillas', 'hcp', 18, 'hcpCampo', 19.14),
    '{"id":"00000000-0000-0000-0000-00000000000c","indice":null,"barra":null,"hcp":5,"hcpCampo":null}'::jsonb)) $$;


-- Una imagen de mentira: basta con que empiece como un JPEG
CREATE FUNCTION pg_temp.jpeg(bytes INTEGER, relleno TEXT DEFAULT '00') RETURNS TEXT LANGUAGE sql AS $$
  SELECT encode('\xffd8ff'::bytea || decode(repeat(relleno, bytes - 3), 'hex'), 'base64') $$;
-- Sin partida es una publicacion
CREATE FUNCTION pg_temp.momento(id TEXT, texto TEXT DEFAULT 'Hola', partida TEXT DEFAULT NULL, hoyo INTEGER DEFAULT NULL) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object('id', '00000000-0000-0000-0000-0000000000' || id, 'partida', partida, 'hoyo', hoyo, 'texto', texto,
    'imagen', pg_temp.jpeg(5000, 'ab'), 'mini', pg_temp.jpeg(500, 'cd')) $$;
-- Lo que ve en el muro quien ha entrado: los textos, de lo mas nuevo a lo mas viejo
CREATE FUNCTION pg_temp.muro() RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(left(m ->> 'texto', 12), '|'), '') FROM json_array_elements(public.golf_muro()) m $$;
CREATE FUNCTION pg_temp.del_muro(id TEXT) RETURNS JSON LANGUAGE sql AS $$
  SELECT m FROM json_array_elements(public.golf_muro()) m WHERE m ->> 'id' = '00000000-0000-0000-0000-0000000000' || id $$;

SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_crear_partida(pg_temp.partida('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000a'));
RESET ROLE;

-- --- Cerrado a quien no es de la peña ---
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
SELECT pg_temp.falla($$SELECT public.golf_muro()$$, '42501', 'anon no ve el muro');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('f0'))$$, '42501', 'ni publica');
SELECT pg_temp.falla($$SELECT public.golf_gustar('00000000-0000-0000-0000-0000000000f0', TRUE)$$, '42501', 'ni da «me gusta»');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_momentos_gustan$$, '42501', 'ni lee la tabla');
RESET ROLE;
SELECT pg_temp.entrar('ajeno@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_muro()$$, '42501', 'quien no es jugador no ve el muro');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('f0'))$$, '42501', 'ni publica');
SELECT pg_temp.falla($$SELECT public.golf_gustar('00000000-0000-0000-0000-0000000000f0', TRUE)$$, '42501', 'ni da «me gusta»');
SELECT pg_temp.falla($$INSERT INTO public.golf_momentos_gustan (momento, jugador) VALUES (gen_random_uuid(), gen_random_uuid())$$, '42501', 'ni escribe en la tabla a mano');
RESET ROLE;
SELECT pg_temp.entrar('baja@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_muro()$$, '42501', 'un jugador dado de baja no ve el muro');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('f0'))$$, '42501', 'ni publica');
RESET ROLE;

-- --- Publicar ---
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(pg_temp.muro() = '', 'el muro empieza vacio');
SELECT public.golf_subir_momento(pg_temp.momento('f1', '  Palos nuevos  '));
SELECT public.golf_subir_momento(pg_temp.momento('f1', 'Otra cosa'));
SELECT pg_temp.comprobar(pg_temp.muro() = 'Palos nuevos', 'Eva publica sin partida; repetir la subida no duplica ni cambia');
SELECT pg_temp.comprobar(pg_temp.del_muro('f1') ->> 'partida' IS NULL AND pg_temp.del_muro('f1') ->> 'campo' IS NULL AND pg_temp.del_muro('f1') ->> 'fecha' IS NULL
  AND pg_temp.del_muro('f1') ->> 'hoyo' IS NULL AND pg_temp.del_muro('f1') ->> 'autor' = '00000000-0000-0000-0000-00000000000b' AND pg_temp.del_muro('f1') ->> 'mini' IS NOT NULL
  AND (pg_temp.del_muro('f1') ->> 'gustan')::int = 0 AND NOT (pg_temp.del_muro('f1') ->> 'meGusta')::boolean,
  'baja con su autora y su miniatura, sin partida, campo ni hoyo, y sin «me gusta» aun');
SELECT pg_temp.comprobar(public.golf_momento('00000000-0000-0000-0000-0000000000f1') IS NOT NULL, 'y la imagen entera se puede abrir');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('f2', 'De un hoyo', NULL, 3))$$, '22023', 'una publicacion no es de ningun hoyo');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('f2') || jsonb_build_object('imagen', encode('no es una foto', 'base64')))$$, 'GF008', 'ni vale cualquier cosa por foto');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('f2') - 'imagen')$$, 'GF008', 'ni va sin foto');
SELECT public.golf_subir_momento(pg_temp.momento('f2', repeat('x', 600)));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT char_length(texto) = 500 FROM public.golf_momentos WHERE id = '00000000-0000-0000-0000-0000000000f2'), 'el texto de una publicacion llega a 500');
SELECT pg_temp.falla($$UPDATE public.golf_momentos SET hoyo = 3 WHERE id = '00000000-0000-0000-0000-0000000000f2'$$, '23514', 'la tabla no admite una publicacion con hoyo');
SELECT pg_temp.falla($$UPDATE public.golf_momentos SET texto = repeat('x', 501) WHERE id = '00000000-0000-0000-0000-0000000000f2'$$, '23514', 'ni con mas texto');
-- Sin huecos de lineas en blanco, y repetir la subida (la misma foto dos veces) no falla ni duplica
SET LOCAL ROLE authenticated;
SELECT public.golf_subir_momento(pg_temp.momento('e1', E'  \n Uno\n\n\n \n\n\nDos\nTres \n\n'));
SELECT public.golf_subir_momento(pg_temp.momento('e1', 'Otra vez'));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT texto = E'Uno\n\nDos\nTres' FROM public.golf_momentos WHERE id = '00000000-0000-0000-0000-0000000000e1'), 'una publicacion no guarda huecos de varias lineas en blanco, y repetirla no la cambia');
DELETE FROM public.golf_momentos WHERE id = '00000000-0000-0000-0000-0000000000e1';

-- Las fotos de partida siguen como estaban, y salen tambien en el muro
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_subir_momento(pg_temp.momento('f3', repeat('y', 300), '00000000-0000-0000-0000-0000000000d1', 2));
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('f4', 'Hoyo que no hay', '00000000-0000-0000-0000-0000000000d1', 9))$$, 'GF006', 'una foto de partida sigue pidiendo un hoyo que se juegue');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT char_length(texto) = 140 AND hoyo = 2 FROM public.golf_momentos WHERE id = '00000000-0000-0000-0000-0000000000f3'), 'y su pie sigue en 140');
UPDATE public.golf_momentos SET creado_en = NOW() - INTERVAL '2 hours' WHERE id = '00000000-0000-0000-0000-0000000000f1';
UPDATE public.golf_momentos SET creado_en = NOW() - INTERVAL '1 hour' WHERE id = '00000000-0000-0000-0000-0000000000f2';
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('f4', 'En partida ajena', '00000000-0000-0000-0000-0000000000d1', 1))$$, 'GF003', 'en la partida de otros no se cuelga nada');
SELECT pg_temp.comprobar(pg_temp.muro() = 'yyyyyyyyyyyy|xxxxxxxxxxxx|Palos nuevos', 'el muro junta publicaciones y fotos de partidas, lo mas nuevo primero');
SELECT pg_temp.comprobar(pg_temp.del_muro('f3') ->> 'campo' = 'Prueba' AND pg_temp.del_muro('f3') ->> 'partida' = '00000000-0000-0000-0000-0000000000d1' AND pg_temp.del_muro('f3') ->> 'fecha' = '2026-12-28'
  AND (pg_temp.del_muro('f3') ->> 'hoyo')::int = 2, 'la de partida dice de que campo, dia y hoyo es (aunque Eva no jugara)');
SELECT pg_temp.comprobar((SELECT count(*) = 1 AND bool_and(m ->> 'id' = '00000000-0000-0000-0000-0000000000f3') FROM json_array_elements(public.golf_momentos()) m),
  'la lista de antes sigue dando solo fotos de partidas: una app sin actualizar no se encuentra nada raro');
SELECT pg_temp.comprobar((SELECT string_agg(left(m ->> 'texto', 5), '|') = 'xxxxx|Palos' FROM json_array_elements(public.golf_muro(NOW() - INTERVAL '30 minutes')) m), 'se puede pedir lo anterior a un momento');
SELECT pg_temp.comprobar((SELECT bool_and((m ->> 'mini' IS NULL) = (m ->> 'id' LIKE '%f1')) FROM json_array_elements(public.golf_muro(NULL, ARRAY['00000000-0000-0000-0000-0000000000f1']::uuid[])) m),
  'y no bajar otra vez las miniaturas que el movil ya tiene');

-- --- Me gusta ---
SELECT pg_temp.comprobar(public.golf_gustar('00000000-0000-0000-0000-0000000000f1', TRUE)::jsonb = '{"gustan":1,"meGusta":true}', 'a Eva le gusta lo suyo');
SELECT pg_temp.comprobar(public.golf_gustar('00000000-0000-0000-0000-0000000000f1', TRUE)::jsonb = '{"gustan":1,"meGusta":true}', 'dos veces no cuenta dos');
SELECT pg_temp.comprobar(public.golf_gustar('00000000-0000-0000-0000-0000000000f3', TRUE)::jsonb = '{"gustan":1,"meGusta":true}', 'tambien una foto de partida');
SELECT pg_temp.falla($$SELECT public.golf_gustar(gen_random_uuid(), TRUE)$$, 'GF002', 'a lo que no existe no se le da');
SELECT pg_temp.falla($$SELECT public.golf_gustar('00000000-0000-0000-0000-0000000000f1', NULL)$$, 'GF002', 'ni a medias');
RESET ROLE;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar((pg_temp.del_muro('f1') ->> 'gustan')::int = 1 AND NOT (pg_temp.del_muro('f1') ->> 'meGusta')::boolean, 'Luis ve que gusta a uno, y que no es el');
SELECT pg_temp.comprobar(public.golf_gustar('00000000-0000-0000-0000-0000000000f1', TRUE)::jsonb = '{"gustan":2,"meGusta":true}', 'y se suma');
SELECT pg_temp.comprobar(public.golf_gustar('00000000-0000-0000-0000-0000000000f1', FALSE)::jsonb = '{"gustan":1,"meGusta":false}', 'quitar el suyo no quita el de Eva');
SELECT pg_temp.comprobar(public.golf_gustar('00000000-0000-0000-0000-0000000000f1', FALSE)::jsonb = '{"gustan":1,"meGusta":false}', 'ni quitarlo dos veces');

-- --- Quitar ---
SELECT pg_temp.falla($$SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000f1')$$, 'GF003', 'la publicacion de Eva no la quita Luis');
RESET ROLE;
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000f1');
SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000f1');
SELECT pg_temp.comprobar(pg_temp.muro() = 'yyyyyyyyyyyy|xxxxxxxxxxxx' AND public.golf_momento('00000000-0000-0000-0000-0000000000f1') IS NULL, 'la quita ella (repetirlo no falla)');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 1 FROM public.golf_momentos_gustan), 'y con ella se van sus «me gusta»');
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000f2');
SELECT pg_temp.comprobar(pg_temp.muro() = 'yyyyyyyyyyyy', 'el administrador quita la de cualquiera');
RESET ROLE;

-- Borrada la partida, sus fotos dejan el muro; las publicaciones no dependen de ninguna
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_subir_momento(pg_temp.momento('f5', 'Sigue aqui'));
RESET ROLE;
UPDATE public.golf_partidas SET estado = 'borrada' WHERE id = '00000000-0000-0000-0000-0000000000d1';
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(pg_temp.muro() = 'Sigue aqui', 'las fotos de una partida borrada dejan el muro');
SELECT pg_temp.falla($$SELECT public.golf_gustar('00000000-0000-0000-0000-0000000000f3', FALSE)$$, 'GF002', 'y ya no admiten «me gusta»');
SELECT pg_temp.comprobar(public.golf_momento('00000000-0000-0000-0000-0000000000f3') IS NULL, 'ni se abren');
RESET ROLE;

-- --- Topes ---
INSERT INTO public.golf_momentos (id, partida_id, autor, texto, imagen, mini)
  SELECT gen_random_uuid(), NULL, '00000000-0000-0000-0000-00000000000b', 'relleno', '\xffd8ff', '\xffd8ff' FROM generate_series(1, 19);
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('f6', 'La veintiuna'))$$, 'GF009', 'veinte publicaciones por jugador y dia');
-- Reintentar una ya subida no choca con el tope
SELECT public.golf_subir_momento(pg_temp.momento('f5', 'Sigue aqui'));
RESET ROLE;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_subir_momento(pg_temp.momento('f7', 'La de Luis'));
SELECT pg_temp.comprobar((SELECT count(*) = 21 FROM json_array_elements(public.golf_muro())), 'el tope de uno no frena a los demas');
RESET ROLE;
INSERT INTO public.golf_momentos (id, partida_id, autor, texto, imagen, mini, creado_en)
  SELECT gen_random_uuid(), NULL, '00000000-0000-0000-0000-0000000000aa', 'vieja ' || n, '\xffd8ff', '\xffd8ff', NOW() - INTERVAL '3 days' - n * INTERVAL '1 minute' FROM generate_series(1, 10) n;
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar((SELECT count(*) = 24 FROM json_array_elements(public.golf_muro())), 'el muro baja de 24 en 24');
RESET ROLE;

-- --- Todo cerrado por defecto ---
SELECT pg_temp.comprobar((SELECT bool_and(NOT has_function_privilege('anon', p.oid, 'EXECUTE') AND NOT has_function_privilege('public', p.oid, 'EXECUTE')
    AND has_function_privilege('authenticated', p.oid, 'EXECUTE')) AND count(*) = 5
  FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('golf_subir_momento', 'golf_muro', 'golf_momento', 'golf_borrar_momento', 'golf_gustar')),
  'las cinco funciones son solo para quien ha entrado');
SELECT pg_temp.comprobar((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.golf_momentos_gustan'::regclass)
  AND NOT has_table_privilege('authenticated', 'public.golf_momentos_gustan', 'SELECT') AND NOT has_table_privilege('anon', 'public.golf_momentos_gustan', 'SELECT'),
  'la tabla de «me gusta» esta cerrada');
ROLLBACK;
