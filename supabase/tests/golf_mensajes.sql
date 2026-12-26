-- v24 de MimesGolf: el chat de la peña y los mensajes para uno, privados o a la vista de todos.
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
-- Los textos que ve quien ha entrado, en orden, separados por |
CREATE FUNCTION pg_temp.veo(desde TIMESTAMPTZ DEFAULT NULL) RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(m ->> 'texto', '|'), '') FROM json_array_elements(public.golf_mensajes(desde) -> 'mensajes') m $$;
CREATE FUNCTION pg_temp.msj(id TEXT, texto TEXT, para TEXT DEFAULT NULL, privado BOOLEAN DEFAULT NULL) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_strip_nulls(jsonb_build_object('id', '00000000-0000-0000-0000-0000000000' || id, 'texto', texto, 'para', para, 'privado', privado)) $$;

INSERT INTO auth.users (email, email_confirmed_at)
  SELECT e || '@prueba.test', now() FROM unnest(ARRAY['ana','luis','eva','baja','ajeno']) e;
INSERT INTO auth.identities SELECT id, 'google', json_build_object('email', email, 'email_verified', true)::jsonb FROM auth.users;
INSERT INTO public.golf_jugadores (id, apodo, email, rol, activo) VALUES
  ('00000000-0000-0000-0000-0000000000aa', 'Ana', 'ana@prueba.test', 'admin', TRUE),
  ('00000000-0000-0000-0000-00000000000a', 'Luis', 'luis@prueba.test', 'jugador', TRUE),
  ('00000000-0000-0000-0000-00000000000b', 'Eva', 'eva@prueba.test', 'jugador', TRUE),
  ('00000000-0000-0000-0000-00000000000d', 'Baja', 'baja@prueba.test', 'jugador', FALSE),
  ('00000000-0000-0000-0000-00000000000e', 'Invitado', NULL, 'jugador', TRUE);

-- --- Nadie de fuera ---
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
SELECT pg_temp.falla($$SELECT public.golf_mensajes()$$, '42501', 'anon no lee mensajes');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.msj('01', 'hola'))$$, '42501', 'ni escribe');
SELECT pg_temp.falla($$SELECT public.golf_mensajes_antes('pena', now())$$, '42501', 'ni pide los anteriores');
SELECT pg_temp.falla($$SELECT public.golf_leer_mensajes('pena', now())$$, '42501', 'ni marca leidos');
SELECT pg_temp.falla($$SELECT public.golf_borrar_mensaje(gen_random_uuid())$$, '42501', 'ni borra');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_mensajes$$, '42501', 'ni lee la tabla');
RESET ROLE;
SELECT pg_temp.entrar('ajeno@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_mensajes()$$, '42501', 'quien no es jugador no lee mensajes');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.msj('01', 'hola'))$$, '42501', 'ni escribe');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_mensajes$$, '42501', 'ni lee la tabla');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_mensajes_leidos$$, '42501', 'ni la de leidos');
SELECT pg_temp.falla($$INSERT INTO public.golf_mensajes (id, de, texto) VALUES (gen_random_uuid(), '00000000-0000-0000-0000-0000000000aa', 'colado')$$, '42501', 'ni escribe en la tabla a mano');
RESET ROLE;
SELECT pg_temp.entrar('baja@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_mensajes()$$, '42501', 'un jugador dado de baja tampoco lee');
RESET ROLE;

-- --- Escribir: a la peña, a uno a la vista de todos y a uno en privado ---
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(pg_temp.veo() = '' AND (public.golf_mensajes() ->> 'leidos') = '{}', 'al principio no hay nada');
SELECT public.golf_enviar_mensaje(pg_temp.msj('01', '  El sábado a las 9  '));
SELECT public.golf_enviar_mensaje(pg_temp.msj('02', 'Luis, te toca traer bolas', '00000000-0000-0000-0000-00000000000a'));
SELECT public.golf_enviar_mensaje(pg_temp.msj('03', 'Esto solo para ti', '00000000-0000-0000-0000-00000000000a', TRUE));
SELECT public.golf_enviar_mensaje(pg_temp.msj('01', 'otra cosa con el mismo id'));
SELECT pg_temp.comprobar(pg_temp.veo() = 'El sábado a las 9|Luis, te toca traer bolas|Esto solo para ti', 'quien escribe ve los tres, sin espacios de sobra, y repetir el id no duplica ni cambia');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.msj('04', '   '))$$, '22023', 'no se manda un mensaje vacio');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.msj('04', repeat('a', 501)))$$, '22023', 'ni de mas de 500 letras');
SELECT public.golf_enviar_mensaje(pg_temp.msj('04', repeat('ñ', 500)));
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.msj('05', 'hola', NULL, TRUE))$$, '22023', 'un privado tiene que ser para alguien');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.msj('05', 'hola', '00000000-0000-0000-0000-0000000000aa'))$$, '22023', 'no se escribe a uno mismo');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.msj('05', 'hola', '00000000-0000-0000-0000-00000000000e', TRUE))$$, 'GF002', 'ni a un invitado, que no puede entrar a leerlo');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.msj('05', 'hola', '00000000-0000-0000-0000-00000000000d'))$$, 'GF002', 'ni a quien esta de baja');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.msj('05', 'hola', '00000000-0000-0000-0000-0000000000ff'))$$, 'GF002', 'ni a quien no existe');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.msj('05', E'\u00A0\u200B \uFEFF'))$$, '22023', 'ni uno de blancos que no se ven');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje('{"id":"00000000-0000-0000-0000-000000000005","texto":12345}')$$, '22023', 'el texto ha de ser texto');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje('{"id":"00000000-0000-0000-0000-000000000005","texto":"x","para":"00000000-0000-0000-0000-00000000000a","privado":"yes"}')$$, '22023', 'y lo de privado, un si o un no');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje('{"texto":"sin id"}')$$, '22023', 'sin id no se guarda');
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje('{"id":"no-es-un-uuid","texto":"x"}')$$, '22P02', 'ni con un id que no lo es');
SELECT pg_temp.comprobar((SELECT de = '00000000-0000-0000-0000-0000000000aa' FROM json_to_record(public.golf_mensajes() -> 'mensajes' -> 0) AS x(de UUID)),
  'el autor lo pone el servidor');
RESET ROLE;

-- --- Quien ve que ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(pg_temp.veo() = 'El sábado a las 9|Luis, te toca traer bolas|Esto solo para ti|' || repeat('ñ', 500), 'el destinatario ve lo de la peña y su privado');
-- Firmar por otro no cuela: el autor es quien ha entrado
SELECT public.golf_enviar_mensaje(pg_temp.msj('06', 'Vale, las llevo') || '{"de":"00000000-0000-0000-0000-00000000000b","en":"2000-01-01T00:00:00Z","borrado":true}');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT de = '00000000-0000-0000-0000-00000000000a' AND creado_en > now() - interval '1 minute' AND borrado_en IS NULL
  FROM public.golf_mensajes WHERE id = '00000000-0000-0000-0000-000000000006'), 'el autor y la fecha los pone el servidor, diga lo que diga el movil');
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('07', 'Respuesta en privado', '00000000-0000-0000-0000-0000000000aa', TRUE));
RESET ROLE;

SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(pg_temp.veo() = 'El sábado a las 9|Luis, te toca traer bolas|' || repeat('ñ', 500) || '|Vale, las llevo',
  'una tercera ve lo de la peña y lo que va para otro a la vista de todos, pero ningun privado ajeno');
SELECT pg_temp.comprobar((SELECT bool_and(NOT (m ->> 'privado')::boolean) FROM json_array_elements(public.golf_mensajes() -> 'mensajes') m), 'ni uno');
SELECT pg_temp.comprobar((SELECT count(*) FROM json_array_elements(public.golf_mensajes('2000-01-01') -> 'mensajes') m WHERE (m ->> 'privado')::boolean) = 0, 'tampoco pidiendo desde una fecha');
SELECT pg_temp.comprobar(public.golf_mensajes_antes('00000000-0000-0000-0000-0000000000aa', now() + interval '1 hour')::text = '[]', 'ni pidiendo los anteriores de su conversacion con otro: solo salen los suyos');
SELECT pg_temp.comprobar(json_array_length(public.golf_mensajes_antes('pena', now() + interval '1 hour')) = 4, 'los anteriores de la peña son los que ve todo el grupo');
-- Borrar: el privado ajeno ni existe; el de otro no se toca
SELECT pg_temp.falla($$SELECT public.golf_borrar_mensaje('00000000-0000-0000-0000-000000000003')$$, 'GF002', 'un privado ajeno se contesta como si no existiera');
SELECT pg_temp.falla($$SELECT public.golf_borrar_mensaje('00000000-0000-0000-0000-0000000000ff')$$, 'GF002', 'igual que uno que no existe');
SELECT pg_temp.falla($$SELECT public.golf_borrar_mensaje('00000000-0000-0000-0000-000000000001')$$, 'GF003', 'el mensaje de otro no se borra');
-- Reenviar con el id de un mensaje ajeno no lo pisa
SELECT public.golf_enviar_mensaje(pg_temp.msj('03', 'pisado'));
SELECT public.golf_enviar_mensaje(pg_temp.msj('01', 'pisado'));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT string_agg(texto, '|' ORDER BY id) FROM public.golf_mensajes WHERE id IN ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003'))
  = 'El sábado a las 9|Esto solo para ti', 'mandar un mensaje con el id de otro no lo cambia');

-- El administrador no ve los privados de los demas
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('08', 'Entre Eva y Luis', '00000000-0000-0000-0000-00000000000a', TRUE));
RESET ROLE;
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(pg_temp.veo() NOT LIKE '%Entre Eva y Luis%' AND pg_temp.veo() LIKE '%Respuesta en privado%', 'el administrador ve sus privados, no los de los demas');
SELECT pg_temp.falla($$SELECT public.golf_borrar_mensaje('00000000-0000-0000-0000-000000000008')$$, 'GF002', 'ni puede borrarlos: para el no existen');
SELECT pg_temp.falla($$SELECT public.golf_borrar_mensaje('00000000-0000-0000-0000-000000000007')$$, 'GF003', 'un privado que recibe tampoco lo borra: es de quien lo escribio');
SELECT pg_temp.comprobar(json_array_length(public.golf_mensajes_antes('00000000-0000-0000-0000-00000000000a', now() + interval '1 hour')) = 2, 'su conversacion con Luis son los dos privados entre ellos');

-- --- Leidos: de cada uno, por conversacion, y nunca hacia atras ---
SELECT public.golf_leer_mensajes('pena', now() - interval '1 hour');
SELECT public.golf_leer_mensajes('pena', now() - interval '2 hours');
SELECT public.golf_leer_mensajes('00000000-0000-0000-0000-00000000000a', now() + interval '1 day');
SELECT pg_temp.comprobar((public.golf_mensajes() -> 'leidos' ->> 'pena')::timestamptz = now() - interval '1 hour', 'lo leido no vuelve atras');
SELECT pg_temp.comprobar((public.golf_mensajes() -> 'leidos' ->> '00000000-0000-0000-0000-00000000000a')::timestamptz = now(), 'ni se marca leido lo que aun no ha pasado');
SELECT pg_temp.falla($$SELECT public.golf_leer_mensajes('todos', now())$$, '22023', 'una conversacion que no existe no se marca');
SELECT pg_temp.falla($$SELECT public.golf_leer_mensajes('00000000-0000-0000-0000-0000000000aa', now())$$, '22023', 'ni una con uno mismo');
SELECT pg_temp.falla($$SELECT public.golf_leer_mensajes('00000000-0000-0000-0000-0000000000ff', now())$$, '22023', 'ni con quien no es jugador');
SELECT pg_temp.falla($$SELECT public.golf_leer_mensajes('pena', NULL)$$, '22023', 'ni sin fecha');
SELECT pg_temp.falla($$SELECT public.golf_mensajes_antes('pena''; DROP TABLE golf_mensajes; --', now())$$, '22023', 'ni cuela otra cosa como conversacion');
SELECT pg_temp.falla($$SELECT public.golf_mensajes_antes(NULL, now())$$, '22023', 'ni una conversacion vacia');
RESET ROLE;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar((public.golf_mensajes() ->> 'leidos') = '{}', 'lo que ha leido uno no cambia lo de otro');
RESET ROLE;

-- --- Borrar: quien lo escribio; el administrador, solo lo que ve toda la peña ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_borrar_mensaje('00000000-0000-0000-0000-000000000007');
SELECT public.golf_borrar_mensaje('00000000-0000-0000-0000-000000000007');
SELECT pg_temp.comprobar(pg_temp.veo() NOT LIKE '%Respuesta en privado%', 'el mensaje borrado ya no baja en una descarga nueva');
SELECT pg_temp.comprobar((SELECT (m ->> 'borrado')::boolean AND m ->> 'texto' = '' FROM json_array_elements(public.golf_mensajes(now() - interval '1 hour') -> 'mensajes') m
  WHERE m ->> 'id' = '00000000-0000-0000-0000-000000000007'), 'y a quien ya lo tenia le llega como borrado y sin texto');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT texto = '' AND borrado_en IS NOT NULL FROM public.golf_mensajes WHERE id = '00000000-0000-0000-0000-000000000007'), 'en la tabla tampoco queda el texto');
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_borrar_mensaje('00000000-0000-0000-0000-000000000006');
SELECT pg_temp.comprobar(pg_temp.veo() NOT LIKE '%Vale, las llevo%', 'el administrador borra un mensaje de la peña que no es suyo');
RESET ROLE;

-- --- Descarga por fechas y tope diario ---
UPDATE public.golf_mensajes SET creado_en = creado_en - interval '3 days', cambiado_en = cambiado_en - interval '3 days' WHERE id = '00000000-0000-0000-0000-000000000001';
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(pg_temp.veo(now() - interval '1 day') NOT LIKE '%El sábado a las 9%' AND pg_temp.veo(now() - interval '1 day') LIKE '%Luis, te toca traer bolas%', 'desde una fecha baja solo lo cambiado despues');
SELECT pg_temp.comprobar(pg_temp.veo() LIKE 'El sábado a las 9|%', 'y la primera vez, todo, de lo mas viejo a lo mas nuevo');
SELECT pg_temp.comprobar(public.golf_mensajes_antes('pena', now() - interval '1 day') -> 0 ->> 'texto' = 'El sábado a las 9'
  AND json_array_length(public.golf_mensajes_antes('pena', now() - interval '1 day')) = 1, 'los anteriores a un momento son los de antes');
RESET ROLE;
INSERT INTO public.golf_mensajes (id, de, texto) SELECT gen_random_uuid(), '00000000-0000-0000-0000-00000000000b', 'relleno ' || n FROM generate_series(1, 298) n;
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('20', 'el que hace 300'));
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.msj('21', 'uno mas'))$$, 'GF009', 'hay un tope de mensajes por jugador y dia');
SELECT public.golf_enviar_mensaje(pg_temp.msj('20', 'reenviado'));
SELECT pg_temp.comprobar(TRUE, 'pero reenviar uno que ya subio no choca con el tope');
RESET ROLE;
-- Su conversacion privada con Luis queda muy atras
UPDATE public.golf_mensajes SET creado_en = creado_en - interval '2 days', cambiado_en = cambiado_en - interval '2 days' WHERE id = '00000000-0000-0000-0000-000000000008';
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar((SELECT count(*) = 301 AND count(*) FILTER (WHERE m ->> 'texto' = 'Entre Eva y Luis') = 1 AND count(*) FILTER (WHERE m ->> 'texto' = 'El sábado a las 9') = 0
  FROM json_array_elements(public.golf_mensajes() -> 'mensajes') m),
  'la primera descarga trae los 300 ultimos y, ademas, lo ultimo de cada conversacion privada suya');
SELECT pg_temp.comprobar((public.golf_mensajes() ->> 'mas')::boolean IS FALSE AND (public.golf_mensajes() ->> 'hasta')::timestamptz = now(), 'y dice desde cuando pedir la proxima vez');
SELECT pg_temp.comprobar(json_array_length(public.golf_mensajes_antes('pena', now() + interval '1 hour')) = 50, 'y los anteriores van de 50 en 50');
RESET ROLE;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('22', 'el tope de una no frena a otro'));
RESET ROLE;

-- --- Tras una ausencia larga: lo cambiado baja por tandas, sin dejarse nada ---
-- Cada relleno, cambiado en un segundo distinto; y el mas viejo de todos se borra ahora
UPDATE public.golf_mensajes m SET cambiado_en = now() - interval '2 hours' + x.n * interval '1 second'
  FROM (SELECT id, row_number() OVER (ORDER BY id) AS n FROM public.golf_mensajes WHERE texto LIKE 'relleno %') x WHERE x.id = m.id;
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_borrar_mensaje('00000000-0000-0000-0000-000000000001');
CREATE TEMP TABLE tandas AS SELECT 1 AS n, public.golf_mensajes(now() - interval '1 day') AS t;
INSERT INTO tandas SELECT 2, public.golf_mensajes((t ->> 'hasta')::timestamptz) FROM tandas WHERE n = 1;
SELECT pg_temp.comprobar((SELECT (t ->> 'mas')::boolean AND json_array_length(t -> 'mensajes') = 300 AND (t ->> 'hasta')::timestamptz <= now() + interval '1 minute' FROM tandas WHERE n = 1),
  'con mas de 300 cambios, la tanda viene llena y avisa de que hay mas');
SELECT pg_temp.comprobar((SELECT (t ->> 'mas')::boolean IS FALSE AND (t ->> 'hasta')::timestamptz = now() FROM tandas WHERE n = 2), 'la siguiente acaba');
SELECT pg_temp.comprobar((SELECT count(DISTINCT m ->> 'id') FILTER (WHERE m ->> 'texto' LIKE 'relleno %') = 298
    AND bool_or(m ->> 'id' = '00000000-0000-0000-0000-000000000001' AND (m ->> 'borrado')::boolean)
    AND bool_or(m ->> 'texto' = 'el que hace 300')
  FROM tandas, json_array_elements(t -> 'mensajes') m),
  'entre las dos llega todo: ni un mensaje de menos, y el aviso del borrado');
DROP TABLE tandas;
-- Con el id de un mensaje ajeno contesta igual que con uno libre, y no lo toca
SELECT pg_temp.falla($$SELECT public.golf_enviar_mensaje(pg_temp.msj('08', 'x', '00000000-0000-0000-0000-0000000000ff'))$$, 'GF002', 'el id de un privado ajeno no se delata: mismo fallo que con un id libre');
SELECT public.golf_enviar_mensaje(pg_temp.msj('08', 'pisado'));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT texto = 'Entre Eva y Luis' AND privado AND de = '00000000-0000-0000-0000-00000000000b' FROM public.golf_mensajes WHERE id = '00000000-0000-0000-0000-000000000008'),
  'ni se pisa reenviando su id');
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_leer_mensajes('pena', '-infinity')$$, '22023', 'la marca de leido es un momento de verdad');
RESET ROLE;

-- --- Todo cerrado por defecto ---
SELECT pg_temp.comprobar(NOT EXISTS (
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname IN ('golf_mensaje_json', 'golf_hilo_ok')
    AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))),
  'las funciones internas no las ejecuta nadie de fuera');
SELECT pg_temp.comprobar(NOT EXISTS (
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname LIKE 'golf\_%mensaje%' AND has_function_privilege('anon', p.oid, 'EXECUTE')), 'y las de mensajes, nadie sin sesion');
SELECT pg_temp.comprobar((SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN ('public.golf_mensajes'::regclass, 'public.golf_mensajes_leidos'::regclass)), 'las dos tablas tienen RLS');
ROLLBACK;
