-- v22 de MimesGolf: foto de perfil, momentos y retos.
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
  SELECT e || '@prueba.test', now() FROM unnest(ARRAY['ana','luis','eva','ajeno']) e;
INSERT INTO auth.identities SELECT id, 'google', json_build_object('email', email, 'email_verified', true)::jsonb FROM auth.users;
INSERT INTO public.golf_jugadores (id, apodo, email, rol, indice, perfil) VALUES
  ('00000000-0000-0000-0000-0000000000aa', 'Ana', 'ana@prueba.test', 'admin', 12.3, '{}'),
  ('00000000-0000-0000-0000-00000000000a', 'Luis', 'luis@prueba.test', 'jugador', 18.4, '{"color":"#2c5f8a","lema":"A por todas"}'),
  ('00000000-0000-0000-0000-00000000000b', 'Eva', 'eva@prueba.test', 'jugador', 30.1, '{}'),
  ('00000000-0000-0000-0000-00000000000c', 'Invitado', NULL, 'jugador', NULL, '{"color":"red;background:url(//fuera.test/x)"}');

-- Luis y un invitado, cuatro hoyos, los dos ultimos a ciegas. Otra partida, de Eva, sin compartir.
CREATE FUNCTION pg_temp.partida(id TEXT, jugador TEXT) RETURNS JSONB LANGUAGE sql AS $$ SELECT jsonb_build_object(
  'id', id, 'campo', 'Prueba', 'campoId', NULL, 'fecha', '2026-12-28', 'modalidad', 'stableford', 'porcentaje', 95, 'ligaId', NULL,
  'hoyos', (SELECT jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'hcp', n) ORDER BY n) FROM generate_series(1, 4) n),
  'juegos', '[{"id":"a","formato":"stableford","valor":2}]'::jsonb, 'ajustes', '{"ciegos":2,"unidad":"cervezas","nota":"solo para el grupo"}'::jsonb,
  'jugadores', jsonb_build_array(jsonb_build_object('id', jugador, 'indice', 18.4, 'barra', 'Amarillas', 'hcp', 18, 'hcpCampo', 19.14),
    '{"id":"00000000-0000-0000-0000-00000000000c","indice":null,"barra":null,"hcp":5,"hcpCampo":null}'::jsonb)) $$;

SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_crear_partida(pg_temp.partida('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000a'));
SELECT public.golf_apuntar('00000000-0000-0000-0000-0000000000d1', 'movil-luis', (
  SELECT jsonb_agg(jsonb_build_object('jugador', '00000000-0000-0000-0000-00000000000a', 'hoyo', n, 'golpes', 3 + n, 'version', 0, 'marca', n))
  FROM generate_series(1, 4) n));
RESET ROLE;
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_crear_partida(pg_temp.partida('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-00000000000b'));
RESET ROLE;

-- Una imagen de mentira: basta con que empiece como un JPEG
CREATE FUNCTION pg_temp.jpeg(bytes INTEGER, relleno TEXT DEFAULT '00') RETURNS TEXT LANGUAGE sql AS $$
  SELECT encode('\xffd8ff'::bytea || decode(repeat(relleno, bytes - 3), 'hex'), 'base64') $$;
CREATE FUNCTION pg_temp.momento(id TEXT, partida TEXT, hoyo INTEGER, texto TEXT DEFAULT 'Birdie') RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object('id', id, 'partida', partida, 'hoyo', hoyo, 'texto', texto,
    'imagen', pg_temp.jpeg(5000, 'ab'), 'mini', pg_temp.jpeg(500, 'cd')) $$;
CREATE FUNCTION pg_temp.reto(id TEXT, nombre TEXT, personal BOOLEAN DEFAULT FALSE) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object('id', id, 'nombre', nombre, 'tipo', 'birdies', 'meta', 10, 'desde', '2026-01-01', 'hasta', NULL, 'personal', personal) $$;

-- --- Nadie de fuera ---
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
SELECT pg_temp.falla($$SELECT public.golf_poner_foto(pg_temp.jpeg(300))$$, '42501', 'anon no pone fotos');
SELECT pg_temp.falla($$SELECT public.golf_ver_fotos(ARRAY['00000000-0000-0000-0000-00000000000a']::uuid[])$$, '42501', 'ni las ve');
SELECT pg_temp.falla($$SELECT public.golf_momentos()$$, '42501', 'anon no ve momentos');
SELECT pg_temp.falla($$SELECT public.golf_momento(gen_random_uuid())$$, '42501', 'ni abre una foto');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento('{}')$$, '42501', 'ni sube');
SELECT pg_temp.falla($$SELECT public.golf_borrar_momento(gen_random_uuid())$$, '42501', 'ni borra');
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto('{}')$$, '42501', 'anon no crea retos');
SELECT pg_temp.falla($$SELECT public.golf_imagen('aaaa', 10)$$, '42501', 'ni usa las funciones internas de imagen');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_momentos$$, '42501', 'anon no lee la tabla de momentos');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_fotos_perfil$$, '42501', 'ni la de fotos de perfil');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_retos$$, '42501', 'ni la de retos');
RESET ROLE;
SELECT pg_temp.entrar('ajeno@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_poner_foto(pg_temp.jpeg(300))$$, '42501', 'quien no esta en la lista no pone foto');
SELECT pg_temp.falla($$SELECT public.golf_ver_fotos(ARRAY['00000000-0000-0000-0000-00000000000a']::uuid[])$$, '42501', 'ni ve las de otros');
SELECT pg_temp.falla($$SELECT public.golf_momentos()$$, '42501', 'ni ve momentos');
SELECT pg_temp.falla($$SELECT public.golf_momento(gen_random_uuid())$$, '42501', 'ni abre una foto');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f0', '00000000-0000-0000-0000-0000000000d1', 1))$$, '42501', 'ni sube');
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e0', 'Colado'))$$, '42501', 'ni crea retos');
SELECT pg_temp.falla($$SELECT public.golf_borrar_momento(gen_random_uuid())$$, '42501', 'ni borra');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_momentos$$, '42501', 'ni lee la tabla de momentos');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_fotos_perfil$$, '42501', 'ni la de fotos de perfil');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_retos$$, '42501', 'ni la de retos');
SELECT pg_temp.falla($$SELECT public.golf_en_base64('\x00')$$, '42501', 'ni usa las funciones internas');
RESET ROLE;

-- --- Foto de perfil ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_poner_foto(pg_temp.jpeg(300));
SELECT pg_temp.comprobar((SELECT (j ->> 'foto') IS NOT NULL FROM json_array_elements(public.golf_sincronizar() -> 'jugadores') j
  WHERE j ->> 'apodo' = 'Luis'), 'la descarga dice que Luis tiene foto');
SELECT pg_temp.comprobar((SELECT (j ->> 'foto') IS NULL FROM json_array_elements(public.golf_sincronizar() -> 'jugadores') j
  WHERE j ->> 'apodo' = 'Eva'), 'y que Eva no');
SELECT pg_temp.comprobar((SELECT json_array_length(f) = 1 AND f -> 0 ->> 'imagen' = translate(pg_temp.jpeg(300), E'\n', '')
    AND f -> 0 ->> 'v' = (SELECT j ->> 'foto' FROM json_array_elements(public.golf_sincronizar() -> 'jugadores') j WHERE j ->> 'apodo' = 'Luis')
  FROM public.golf_ver_fotos(ARRAY['00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b']::uuid[]) f),
  'la foto vuelve tal cual, sin saltos de linea y con la misma version que la descarga');
SELECT pg_temp.falla($$SELECT public.golf_poner_foto(pg_temp.jpeg(300), '00000000-0000-0000-0000-00000000000b')$$, 'GF003', 'nadie cambia la foto de otro jugador');
SELECT pg_temp.falla($$SELECT public.golf_poner_foto(NULL, '00000000-0000-0000-0000-00000000000b')$$, 'GF003', 'ni se la quita');
SELECT public.golf_poner_foto(pg_temp.jpeg(300), '00000000-0000-0000-0000-00000000000c');
SELECT pg_temp.falla($$SELECT public.golf_poner_foto(encode(decode(repeat('89504e47', 100), 'hex'), 'base64'))$$, 'GF008', 'lo que no es un JPEG no entra');
SELECT pg_temp.falla($$SELECT public.golf_poner_foto(pg_temp.jpeg(60001))$$, 'GF008', 'ni una foto de perfil que pese de mas');
SELECT pg_temp.falla($$SELECT public.golf_poner_foto('esto no es base64 !!')$$, 'GF008', 'ni algo que no se puede leer');
SELECT pg_temp.falla($$SELECT public.golf_poner_foto(pg_temp.jpeg(60))$$, 'GF008', 'ni un trozo que no llega a ser una foto');
SELECT pg_temp.falla($$SELECT public.golf_poner_foto(repeat('A', 200000))$$, 'GF008', 'ni un texto enorme, que ni se decodifica');
SELECT pg_temp.falla($$SELECT public.golf_poner_foto(pg_temp.jpeg(300), gen_random_uuid())$$, 'GF003', 'ni una foto para alguien que no existe');
SELECT pg_temp.falla($$UPDATE public.golf_fotos_perfil SET imagen = '\x00' WHERE true$$, '42501', 'un jugador no toca la tabla de fotos');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 2 FROM public.golf_fotos_perfil), 'el invitado tiene la foto que le puso un jugador, y los intentos fallidos no dejan nada');
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_poner_foto(NULL, '00000000-0000-0000-0000-00000000000a');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 0 FROM public.golf_fotos_perfil WHERE jugador_id = '00000000-0000-0000-0000-00000000000a'),
  'el admin puede quitar la foto de quien sea');
-- Quien esta de baja sigue teniendo correo: no pasa a ser un invitado al que cualquiera le pone foto
UPDATE public.golf_jugadores SET activo = FALSE WHERE apodo = 'Eva';
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_poner_foto(pg_temp.jpeg(300), '00000000-0000-0000-0000-00000000000b')$$, 'GF003', 'la foto de un jugador de baja tampoco la cambia otro');
RESET ROLE;
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_poner_foto(pg_temp.jpeg(300))$$, '42501', 'y quien esta de baja no pone la suya');
SELECT pg_temp.falla($$SELECT public.golf_momentos()$$, '42501', 'ni ve los momentos');
SELECT pg_temp.falla($$SELECT public.golf_momento(gen_random_uuid())$$, '42501', 'ni abre una foto');
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e9', 'De baja'))$$, '42501', 'ni crea retos');
RESET ROLE;
UPDATE public.golf_jugadores SET activo = TRUE WHERE apodo = 'Eva';

-- --- Momentos ---
UPDATE public.golf_partidas SET actualizada_en = now() - interval '1 hour' WHERE true;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000d1', 2));
SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000d1', 3, 'Otra cosa'));
SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000d1', NULL, repeat('x', 300))
  || '{"autor":"00000000-0000-0000-0000-00000000000b","creado_en":"2001-01-01"}');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000d1', 9))$$,
  'GF006', 'una foto no se une a un hoyo que no se juega');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000d2', 1))$$,
  'GF003', 'ni a una partida en la que no se juega');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f3', gen_random_uuid()::text, 1))$$,
  'GF002', 'ni a una partida que no existe');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000d1', 1)
  || jsonb_build_object('imagen', pg_temp.jpeg(600001)))$$, 'GF008', 'una foto que pesa de mas no entra');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000d1', 1)
  || jsonb_build_object('mini', 'PGh0bWw+'))$$, 'GF008', 'ni una miniatura que no es una imagen');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 2 AND bool_and(autor = '00000000-0000-0000-0000-00000000000a') FROM public.golf_momentos),
  'repetir una subida no duplica y el autor lo pone el servidor, diga lo que diga quien la manda');
SELECT pg_temp.comprobar((SELECT bool_and(creado_en > now() - interval '1 minute') FROM public.golf_momentos), 'y la fecha tambien');
-- Dentro de una transaccion todas nacen en el mismo instante: se separan para poder ir hacia atras
UPDATE public.golf_momentos SET creado_en = now() - interval '1 hour' WHERE id = '00000000-0000-0000-0000-0000000000f1';
SELECT pg_temp.comprobar((SELECT hoyo = 2 AND texto = 'Birdie' FROM public.golf_momentos WHERE id = '00000000-0000-0000-0000-0000000000f1'),
  'la subida repetida no pisa la primera');
SELECT pg_temp.comprobar((SELECT char_length(texto) = 140 FROM public.golf_momentos WHERE id = '00000000-0000-0000-0000-0000000000f2'), 'el pie se recorta');

SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar((SELECT json_array_length(m) = 2 AND m -> 0 ->> 'campo' = 'Prueba' AND (m -> 0 ->> 'mini') IS NOT NULL AND (m -> 0 -> 'imagen') IS NULL
  FROM public.golf_momentos() m), 'el grupo ve los momentos con su miniatura, sin la imagen entera');
SELECT pg_temp.comprobar((SELECT json_array_length(public.golf_momentos('00000000-0000-0000-0000-0000000000d2')) = 0), 'los de una partida son solo los suyos');
SELECT pg_temp.comprobar(public.golf_momento('00000000-0000-0000-0000-0000000000f1') = translate(pg_temp.jpeg(5000, 'ab'), E'\n', ''), 'y abre la imagen entera');
SELECT pg_temp.comprobar((SELECT (p ->> 'fotos')::int = 2 FROM json_array_elements(public.golf_sincronizar() -> 'partidas') p
  WHERE p ->> 'id' = '00000000-0000-0000-0000-0000000000d1'), 'la descarga dice cuantas fotos tiene cada partida');
SELECT pg_temp.comprobar((SELECT count(*) = 1 AND bool_and(p ->> 'id' = '00000000-0000-0000-0000-0000000000d1')
  FROM json_array_elements(public.golf_sincronizar(now() - interval '1 minute') -> 'partidas') p),
  'subir una foto avisa a los demas moviles en su siguiente descarga');
SELECT pg_temp.comprobar((SELECT count(*) = 2 AND bool_and(((e ->> 'mini') IS NULL) = (e ->> 'id' = '00000000-0000-0000-0000-0000000000f2'))
  FROM json_array_elements(public.golf_momentos('00000000-0000-0000-0000-0000000000d1', NULL, ARRAY['00000000-0000-0000-0000-0000000000f2']::uuid[])) e),
  'la miniatura que el movil ya tiene no baja otra vez');
SELECT pg_temp.comprobar((SELECT json_array_length(public.golf_momentos(NULL, (m -> 0 ->> 'en')::timestamptz)) = 1
    AND json_array_length(public.golf_momentos(NULL, (m -> 1 ->> 'en')::timestamptz)) = 0 FROM public.golf_momentos() m),
  'el mural sigue hacia atras desde la fecha que se le da');
SELECT pg_temp.falla($$SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000f1')$$, 'GF003', 'quien no juega ni la subio no la quita');
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f5', '00000000-0000-0000-0000-0000000000d1', 1))$$,
  'GF003', 'ni sube a una partida en la que no juega');
SELECT pg_temp.falla($$DELETE FROM public.golf_momentos WHERE true$$, '42501', 'ni borrando en la tabla');
RESET ROLE;

-- Eva entra en la partida de Luis: puede subir, pero no quitar lo de otro
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000d1',
  '{"anadir":[{"id":"00000000-0000-0000-0000-00000000000b","indice":30.1,"barra":"Rojas","hcp":30,"hcpCampo":31.2}]}');
RESET ROLE;
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000f1')$$, 'GF003', 'jugar en la partida no da para quitar la foto de otro');
SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f5', '00000000-0000-0000-0000-0000000000d1', 1));
SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-0000000000d1', 1));
SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000fa');
SELECT pg_temp.comprobar(public.golf_momento('00000000-0000-0000-0000-0000000000fa') IS NULL, 'quien la subio la quita, aunque ni creara la partida ni sea admin');
SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000d2', 1));
RESET ROLE;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000f5');
SELECT pg_temp.comprobar(public.golf_momento('00000000-0000-0000-0000-0000000000f5') IS NULL, 'quien creo la partida quita la foto de otro');
SELECT pg_temp.falla($$SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000f4')$$, 'GF003', 'pero no la de una partida que no es suya');
SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000f1');
SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000f1');
SELECT pg_temp.comprobar(public.golf_momento('00000000-0000-0000-0000-0000000000f1') IS NULL, 'quien la subio la quita, y quitarla dos veces no falla');
RESET ROLE;

-- El tope por partida
INSERT INTO public.golf_momentos (id, partida_id, autor, imagen, mini)
  SELECT gen_random_uuid(), '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000a', '\xffd8ff00', '\xffd8ff00'
  FROM generate_series(1, 59);
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f6', '00000000-0000-0000-0000-0000000000d1', 1))$$,
  'GF009', 'en una partida no caben mas de 60 fotos');
SELECT pg_temp.comprobar((SELECT json_array_length(public.golf_momentos('00000000-0000-0000-0000-0000000000d1')) = 60), 'y se listan todas');
SELECT pg_temp.comprobar((SELECT json_array_length(public.golf_momentos()) = 24), 'el mural va de 24 en 24');
RESET ROLE;
DELETE FROM public.golf_momentos WHERE partida_id = '00000000-0000-0000-0000-0000000000d1' AND id <> '00000000-0000-0000-0000-0000000000f2';

-- El tope de todo el grupo (unos 300 MB): relleno en la otra partida
INSERT INTO public.golf_momentos (id, partida_id, autor, imagen, mini)
  SELECT gen_random_uuid(), '00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-00000000000b',
    decode(repeat('00', 600000), 'hex'), '\xffd8ff00'
  FROM generate_series(1, 525);
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f6', '00000000-0000-0000-0000-0000000000d1', 1))$$,
  'GF009', 'ni caben mas cuando el grupo entero ha llenado su sitio, aunque la partida tenga hueco');
RESET ROLE;
DELETE FROM public.golf_momentos WHERE octet_length(imagen) = 600000;

-- El admin, y lo que pasa al borrar la partida
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000f4');
SELECT pg_temp.comprobar(public.golf_momento('00000000-0000-0000-0000-0000000000f4') IS NULL, 'el admin quita una foto que no subio, de una partida que no creo');
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000d1', '{"estado":"borrada"}');
SELECT pg_temp.comprobar((SELECT json_array_length(public.golf_momentos()) = 0) AND public.golf_momento('00000000-0000-0000-0000-0000000000f2') IS NULL,
  'las fotos de una partida borrada dejan de verse');
RESET ROLE;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f7', '00000000-0000-0000-0000-0000000000d1', 1))$$,
  'GF002', 'a una partida borrada no se sube');
RESET ROLE;
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f8', '00000000-0000-0000-0000-0000000000d2', 1));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 1 FROM public.golf_momentos WHERE partida_id = '00000000-0000-0000-0000-0000000000d1'),
  'recien borrada la partida, sus fotos se guardan por si hay que recuperarla');
-- Quitar una foto de la partida borrada no vuelve a poner el mes a cero
INSERT INTO public.golf_momentos (id, partida_id, autor, imagen, mini)
  VALUES ('00000000-0000-0000-0000-0000000000fb', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000a', '\xffd8ff00', '\xffd8ff00');
UPDATE public.golf_partidas SET actualizada_en = now() - interval '31 days' WHERE true;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_borrar_momento('00000000-0000-0000-0000-0000000000fb');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT actualizada_en < now() - interval '30 days' FROM public.golf_partidas WHERE id = '00000000-0000-0000-0000-0000000000d1')
  AND NOT EXISTS (SELECT 1 FROM public.golf_momentos WHERE id = '00000000-0000-0000-0000-0000000000fb'),
  'quitar una foto de una partida borrada no alarga el mes de las demas');
-- La otra partida tambien lleva un mes sin tocarse, pero no esta borrada: sus fotos no se van
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_subir_momento(pg_temp.momento('00000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-0000000000d2', 2));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 0 FROM public.golf_momentos WHERE partida_id = '00000000-0000-0000-0000-0000000000d1')
  AND (SELECT count(*) = 2 FROM public.golf_momentos WHERE partida_id = '00000000-0000-0000-0000-0000000000d2'),
  'pasado un mes dejan su sitio, y solo ellas: las de una partida viva se quedan por vieja que sea');

-- --- Retos ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e1', '  Diez birdies  '));
SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e2', 'Lo mio', true)
  || '{"de":"00000000-0000-0000-0000-00000000000b","creado_por":"00000000-0000-0000-0000-00000000000b"}');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT de = '00000000-0000-0000-0000-00000000000a' AND creado_por = de FROM public.golf_retos WHERE id = '00000000-0000-0000-0000-0000000000e2'),
  'un reto personal es de quien lo crea: no se le planta a otro');
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar((SELECT count(*) = 2 AND bool_or((r ->> 'personal')::boolean) AND bool_or(r ->> 'nombre' = 'Diez birdies')
  FROM json_array_elements(public.golf_sincronizar() -> 'retos') r), 'quien los crea ve el reto de la pena y el suyo personal');
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e3', 'Raro') || '{"tipo":"DROP TABLE"}')$$, '23514', 'un tipo de reto raro no entra');
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e3', 'Raro') || '{"meta":0}')$$, '23514', 'ni una meta de cero');
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e3', 'Raro') || '{"hasta":"2025-01-01"}')$$, '23514', 'ni uno que acaba antes de empezar');
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e3', 'Raro') || '{"hasta":"infinity"}')$$, '23514', 'ni uno que no acaba nunca');
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e3', 'Raro') || '{"desde":"-infinity"}')$$, '23514', 'ni uno que empezo antes de los tiempos');
SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e1', 'Diez birdies', true));
SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e2', 'Lo mio', false));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT de IS NULL FROM public.golf_retos WHERE id = '00000000-0000-0000-0000-0000000000e1')
  AND (SELECT de = '00000000-0000-0000-0000-00000000000a' FROM public.golf_retos WHERE id = '00000000-0000-0000-0000-0000000000e2'),
  'ni su creador vuelve personal un reto de la pena, ni de la pena uno personal');
-- El tope va por jugador: quien llena el suyo no deja sin sitio a los demas
INSERT INTO public.golf_retos (id, nombre, tipo, meta, desde, de, creado_por)
  SELECT gen_random_uuid(), 'Relleno', 'birdies', 1, '2026-01-01', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a'
  FROM generate_series(1, 28);
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e3', 'Uno mas'))$$, 'GF009', 'un jugador no crea mas de 30 retos');
SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e1', 'Diez birdies'));
RESET ROLE;
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e4', 'El de Eva'));
SELECT public.golf_guardar_reto('{"id":"00000000-0000-0000-0000-0000000000e4","borrado":true}');
RESET ROLE;
DELETE FROM public.golf_retos WHERE nombre = 'Relleno';
-- Y el de todo el grupo
INSERT INTO public.golf_retos (id, nombre, tipo, meta, desde, de, creado_por)
  SELECT gen_random_uuid(), 'Relleno', 'birdies', 1, '2026-01-01', NULL, '00000000-0000-0000-0000-0000000000aa'
  FROM generate_series(1, 398);
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e4', 'No cabe'))$$, 'GF009', 'ni caben mas de 400 retos entre todos');
RESET ROLE;
DELETE FROM public.golf_retos WHERE nombre = 'Relleno';
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar((SELECT count(*) = 1 AND bool_and(NOT (r ->> 'personal')::boolean) FROM json_array_elements(public.golf_sincronizar() -> 'retos') r),
  'los demas ven el de la pena y no el personal de otro');
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e1', 'Mio ahora'))$$, 'GF003', 'un reto solo lo cambia quien lo creo');
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto('{"id":"00000000-0000-0000-0000-0000000000e1","borrado":true}')$$, 'GF003', 'ni lo borra otro');
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto('{"id":"00000000-0000-0000-0000-0000000000e2","borrado":true}')$$, 'GF003', 'ni el personal de otro, aunque sepa su id');
SELECT pg_temp.falla($$SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e2', 'Te lo cambio', true))$$, 'GF003', 'ni lo pisa');
RESET ROLE;
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_guardar_reto(pg_temp.reto('00000000-0000-0000-0000-0000000000e1', 'Quince birdies') || '{"meta":15,"personal":true}');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT nombre = 'Quince birdies' AND meta = 15 AND de IS NULL AND creado_por = '00000000-0000-0000-0000-00000000000a'
  FROM public.golf_retos WHERE id = '00000000-0000-0000-0000-0000000000e1'), 'el admin lo corrige sin quedarselo ni volverlo personal');
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_guardar_reto('{"id":"00000000-0000-0000-0000-0000000000e1","borrado":true}');
SELECT public.golf_guardar_reto('{"id":"00000000-0000-0000-0000-0000000000e1","borrado":true}');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 1 FROM public.golf_retos), 'quien lo creo lo borra, y borrarlo dos veces no falla');

-- --- Puertas ---
SELECT pg_temp.comprobar((SELECT bool_and(NOT has_function_privilege(r, f, 'EXECUTE'))
  FROM unnest(ARRAY['anon', 'public']) r, unnest(ARRAY['public.golf_poner_foto(text, uuid)', 'public.golf_ver_fotos(uuid[])',
    'public.golf_subir_momento(jsonb)', 'public.golf_momentos(uuid, timestamptz, uuid[])', 'public.golf_momento(uuid)',
    'public.golf_borrar_momento(uuid)', 'public.golf_guardar_reto(jsonb)', 'public.golf_imagen(text, integer)', 'public.golf_en_base64(bytea)']) f),
  'ninguna funcion nueva esta abierta a anon ni a PUBLIC');
SELECT pg_temp.comprobar((SELECT bool_and(NOT has_function_privilege('authenticated', f, 'EXECUTE'))
  FROM unnest(ARRAY['public.golf_imagen(text, integer)', 'public.golf_en_base64(bytea)']) f), 'y las internas, a nadie');
-- Las dos piden algo que solo tiene quien debe: el enlace de la partida, o el secreto de su navegador
SELECT pg_temp.comprobar((SELECT array_agg(p.oid::regprocedure::text ORDER BY 1) = ARRAY['golf_aviso_ver(text)', 'golf_ver_partida(uuid)']
  FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'golf%' AND has_function_privilege('anon', p.oid, 'EXECUTE')),
  'de todo golf, sin sesion solo se puede seguir una partida por su enlace y preguntar que hay que avisar');
SELECT pg_temp.comprobar((SELECT count(*) = 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname = 'golf_momentos'),
  'y de golf_momentos hay una sola version');
SELECT pg_temp.comprobar((SELECT bool_and(c.relrowsecurity) AND count(*) = 3 FROM pg_class c
  WHERE c.oid IN ('public.golf_momentos'::regclass, 'public.golf_fotos_perfil'::regclass, 'public.golf_retos'::regclass)),
  'las tres tablas nuevas tienen la RLS puesta');
SELECT pg_temp.comprobar((SELECT bool_and(NOT has_table_privilege(r, t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE'))
  FROM unnest(ARRAY['anon', 'authenticated', 'public']) r, unnest(ARRAY['public.golf_momentos', 'public.golf_fotos_perfil', 'public.golf_retos']) t),
  'y nadie de fuera tiene permiso alguno sobre ellas');
SELECT pg_temp.comprobar((SELECT count(*) = 0 FROM pg_policies WHERE tablename IN ('golf_momentos', 'golf_fotos_perfil', 'golf_retos')),
  'ni hay politicas que abran un hueco');

-- --- La puerta sin sesion no ensena nada de lo nuevo ---
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_apuntar('00000000-0000-0000-0000-0000000000d2', 'movil-eva',
  '[{"jugador":"00000000-0000-0000-0000-00000000000b","hoyo":1,"golpes":4,"putts":2,"version":0,"marca":1,"extra":{"tiros":"Dc.7g.P.Po","ganado":true}}]');
SELECT public.golf_poner_foto(pg_temp.jpeg(300));
SELECT public.golf_compartir_partida('00000000-0000-0000-0000-0000000000d2', TRUE) AS enlace \gset
SELECT pg_temp.comprobar(public.golf_sincronizar()::text ~ 'Dc\.7g\.P\.Po', 'el grupo recibe el golpe a golpe en su descarga');
RESET ROLE;
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar((SELECT json_array_length(v -> 'golpes') = 1 AND (v -> 'golpes' -> 0 ->> 'golpes')::int = 4
    AND v -> 'golpes' -> 0 -> 'extra' ->> 'ganado' = 'true' AND v::text !~* 'tiros|Dc\.7g|mini|foto|imagen'
    -- La forma exacta: un dato nuevo que se cuele con otro nombre tambien hace fallar esto
    AND (SELECT array_agg(k ORDER BY k COLLATE "C") FROM json_object_keys(v) k)
      = ARRAY['ahora', 'ajustes', 'campo', 'estado', 'fecha', 'golpes', 'hoyos', 'juegos', 'jugadores', 'modalidad', 'porcentaje']
    AND (SELECT array_agg(k ORDER BY k COLLATE "C") FROM (SELECT DISTINCT k FROM json_array_elements(v -> 'jugadores') j, json_object_keys(j) k) d)
      = ARRAY['apodo', 'color', 'hcp', 'hcpCampo', 'id']
    AND (SELECT array_agg(k ORDER BY k COLLATE "C") FROM json_object_keys(v -> 'golpes' -> 0) k)
      = ARRAY['extra', 'golpes', 'hoyo', 'jugador', 'putts', 'raya']
    AND (SELECT array_agg(k ORDER BY k) FROM json_object_keys(v -> 'golpes' -> 0 -> 'extra') k) = ARRAY['ganado']
  FROM public.golf_ver_partida(:'enlace') v),
  'quien sigue la partida con el enlace ve los golpes, pero ni el golpe a golpe ni las fotos');
RESET ROLE;
ROLLBACK;
