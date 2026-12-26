-- v26 de MimesGolf: avisos (notificaciones push) de mensajes nuevos.
-- pg_net se sustituye por uno de mentira que apunta las llamadas en una tabla.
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
CREATE FUNCTION pg_temp.msj(id TEXT, texto TEXT, para TEXT DEFAULT NULL, privado BOOLEAN DEFAULT NULL, clase TEXT DEFAULT NULL, emoji TEXT DEFAULT NULL) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_strip_nulls(jsonb_build_object('id', '00000000-0000-0000-0000-0000000000' || id, 'texto', texto, 'para', para, 'privado', privado, 'clase', clase, 'emoji', emoji)) $$;
CREATE FUNCTION pg_temp.sus(endpoint TEXT, secreto TEXT, solo BOOLEAN DEFAULT NULL) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_strip_nulls(jsonb_build_object('endpoint', endpoint, 'secreto', secreto, 'p256dh', 'clave-de-cifrado', 'auth', 'otra', 'soloMios', solo)) $$;

DO $$ BEGIN
  IF to_regclass('net.http_request_queue') IS NOT NULL THEN RAISE EXCEPTION 'Esta prueba no se pasa con pg_net de verdad: llamaria a servicios reales'; END IF;
END $$;
CREATE SCHEMA net;
-- La cola de pg_net, y su funcion de siempre apuntando en otra tabla (por si la cola no esta)
CREATE TABLE net.http_request_queue (id BIGSERIAL PRIMARY KEY, method TEXT, url TEXT, headers JSONB, body BYTEA, timeout_milliseconds INTEGER);
CREATE TABLE net.por_funcion (id BIGSERIAL PRIMARY KEY, url TEXT, body JSONB, headers JSONB);
CREATE TABLE net._http_response (id BIGINT, status_code INTEGER, timed_out BOOLEAN, created TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE FUNCTION net.http_post(url TEXT, body JSONB DEFAULT '{}', params JSONB DEFAULT '{}', headers JSONB DEFAULT '{}', timeout_milliseconds INTEGER DEFAULT 5000)
RETURNS BIGINT LANGUAGE sql AS $$ INSERT INTO net.por_funcion (url, body, headers) VALUES (url, body, headers) RETURNING id + 1000 $$;
-- A quien se ha llamado desde la ultima vez que se miro, en orden
CREATE FUNCTION pg_temp.llamados() RETURNS TEXT LANGUAGE sql AS $$
  WITH fuera AS (DELETE FROM net.http_request_queue RETURNING regexp_replace(url, '^.*/', '') AS quien) SELECT COALESCE(string_agg(quien, ',' ORDER BY quien), '') FROM fuera $$;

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
SELECT pg_temp.falla($$SELECT public.golf_avisos()$$, '42501', 'anon no pregunta por los avisos');
SELECT pg_temp.falla($$SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/luis-1', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL'))$$, '42501', 'ni se suscribe');
SELECT pg_temp.falla($$SELECT public.golf_avisos_quitar('https://fcm.googleapis.com/fcm/send/luis-1')$$, '42501', 'ni da de baja');
SELECT pg_temp.falla($$SELECT public.golf_avisos_probar('https://fcm.googleapis.com/fcm/send/luis-1')$$, '42501', 'ni pide pruebas');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_avisos_suscripciones$$, '42501', 'ni lee las suscripciones');
SELECT pg_temp.falla($$SELECT privada FROM public.golf_avisos_claves$$, '42501', 'ni la clave privada');
SELECT pg_temp.falla($$SELECT token FROM public.golf_avisos_firmas$$, '42501', 'ni las firmas');
SELECT pg_temp.falla($$SELECT public.golf_aviso_llamar('https://fcm.googleapis.com/fcm/send/luis-1')$$, '42501', 'ni hace llamadas');
SELECT pg_temp.falla($$SELECT public.golf_avisos_limpiar()$$, '42501', 'ni limpia');
SELECT pg_temp.comprobar(public.golf_aviso_ver('xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx') IS NULL AND public.golf_aviso_ver('corto') IS NULL AND public.golf_aviso_ver(NULL) IS NULL, 'con un secreto que no existe no se ve nada, y no es un fallo');
RESET ROLE;
SELECT pg_temp.entrar('ajeno@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_avisos()$$, '42501', 'quien no es jugador tampoco pregunta');
SELECT pg_temp.falla($$SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/luis-1', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL'))$$, '42501', 'ni se suscribe');
SELECT pg_temp.falla($$SELECT privada FROM public.golf_avisos_claves$$, '42501', 'ni lee la clave privada');
RESET ROLE;
SELECT pg_temp.entrar('baja@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/luis-1', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL'))$$, '42501', 'ni un jugador dado de baja');
RESET ROLE;

-- --- Suscribirse ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_avisos() ->> 'clave' IS NULL AND (public.golf_avisos() ->> 'activo')::boolean IS FALSE, 'sin claves aun, la app sabe que los avisos no estan listos');
RESET ROLE;
INSERT INTO public.golf_avisos_claves (publica, privada) VALUES ('CLAVE-PUBLICA', 'secreta');
INSERT INTO public.golf_avisos_firmas (origen, token, caduca) VALUES
  ('https://fcm.googleapis.com', 'FIRMA-GOOGLE', NOW() + INTERVAL '10 hours'), ('https://web.push.apple.com', 'FIRMA-APPLE', NOW() + INTERVAL '10 hours');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_avisos() ->> 'clave' = 'CLAVE-PUBLICA', 'con claves, baja la publica (y solo la publica)');
SELECT pg_temp.falla($$SELECT public.golf_avisos_suscribir(pg_temp.sus('https://evil.example/fcm.googleapis.com/x', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL'))$$, '22023', 'la direccion ha de ser de un servicio de avisos conocido');
SELECT pg_temp.falla($$SELECT public.golf_avisos_suscribir(pg_temp.sus('http://fcm.googleapis.com/fcm/send/x', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL'))$$, '22023', 'y por https');
SELECT pg_temp.falla($$SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com@evil.example/x', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL'))$$, '22023', 'sin trucos en la direccion');
SELECT pg_temp.falla($$SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com.evil.example/x', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL'))$$, '22023', 'ni dominios que se le parecen');
SELECT pg_temp.falla($$SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com:8080/x', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL'))$$, '22023', 'ni otros puertos');
SELECT pg_temp.falla($$SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/luis-1', 'corto'))$$, '22023', 'el secreto ha de ser largo');
SELECT pg_temp.falla($$SELECT public.golf_avisos_suscribir('{"endpoint":7,"secreto":"x"}')$$, '22023', 'y los datos, texto');
SELECT pg_temp.falla($$SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/luis-1', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL') || '{"soloMios":"si"}')$$, '22023', 'y «solo lo mio», un si o un no');
SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/luis-1', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL'));
SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/luis-1', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL'));
SELECT pg_temp.comprobar((public.golf_avisos('https://fcm.googleapis.com/fcm/send/luis-1') ->> 'activo')::boolean AND NOT (public.golf_avisos('https://fcm.googleapis.com/fcm/send/luis-1') ->> 'soloMios')::boolean, 'Luis se suscribe (repetirlo no cambia nada)');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 1 AND bool_and(secreto <> 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL' AND length(secreto) = 64) FROM public.golf_avisos_suscripciones), 'del secreto se guarda la huella, no el secreto');
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(NOT (public.golf_avisos('https://fcm.googleapis.com/fcm/send/luis-1') ->> 'activo')::boolean, 'a Eva esa suscripcion no le sale como suya');
SELECT public.golf_avisos_quitar('https://fcm.googleapis.com/fcm/send/luis-1');
SELECT pg_temp.comprobar(NOT public.golf_avisos_probar('https://fcm.googleapis.com/fcm/send/luis-1'), 'ni puede pedir pruebas para ella');
SELECT public.golf_avisos_suscribir(pg_temp.sus('https://web.push.apple.com/eva-1', 'EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE'));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 2 FROM public.golf_avisos_suscripciones), 'ni quitarla');
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/ana-1', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'));

-- --- A quien se avisa ---
SELECT public.golf_enviar_mensaje(pg_temp.msj('01', 'Hola a todos'));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 2 AND bool_and(method = 'POST' AND body IS NULL) AND bool_and(headers ->> 'TTL' = '86400' AND headers ? 'Topic' AND headers ->> 'Content-Type' = '') FROM net.http_request_queue),
  'un mensaje a la peña avisa a los demas, con una llamada vacia: sin autor ni texto');
SELECT pg_temp.comprobar((SELECT headers ->> 'Authorization' = 'vapid t=FIRMA-GOOGLE, k=CLAVE-PUBLICA' FROM net.http_request_queue WHERE url = 'https://fcm.googleapis.com/fcm/send/luis-1')
  AND (SELECT headers ->> 'Authorization' = 'vapid t=FIRMA-APPLE, k=CLAVE-PUBLICA' FROM net.http_request_queue WHERE url = 'https://web.push.apple.com/eva-1'), 'cada llamada va firmada para su servicio');
SELECT pg_temp.comprobar((SELECT count(*) = 2 FROM public.golf_avisos_envios), 'y queda apuntada');
SELECT pg_temp.comprobar(pg_temp.llamados() = 'eva-1,luis-1', 'a quien escribe no se le avisa de lo suyo');
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('02', 'Solo para Eva', '00000000-0000-0000-0000-00000000000b', TRUE));
RESET ROLE;
SELECT pg_temp.comprobar(pg_temp.llamados() = 'eva-1', 'de un privado solo se avisa a quien lo recibe');
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('02', 'Solo para Eva', '00000000-0000-0000-0000-00000000000b', TRUE));
RESET ROLE;
SELECT pg_temp.comprobar(pg_temp.llamados() = '', 'reenviar el mismo mensaje no vuelve a avisar');
-- Solo lo que va para mi
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/luis-1', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL', TRUE));
RESET ROLE;
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('03', 'Otra para todos'));
RESET ROLE;
SELECT pg_temp.comprobar(pg_temp.llamados() = 'eva-1', 'con «solo lo mio», lo que es para toda la peña no avisa');
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('04', 'Luis, las bolas', '00000000-0000-0000-0000-00000000000a'));
SELECT public.golf_enviar_mensaje(pg_temp.msj('05', 'Conoces mejor el bosque que la calle', '00000000-0000-0000-0000-00000000000a', NULL, 'insulto', '🌲'));
RESET ROLE;
SELECT pg_temp.comprobar(pg_temp.llamados() = 'eva-1,eva-1,luis-1,luis-1', 'pero si lo que va «Para» el y los piques');
-- Sin firma no hay llamada, y el mensaje se guarda igual
UPDATE public.golf_avisos_firmas SET caduca = NOW() + INTERVAL '1 minute' WHERE origen LIKE '%apple%';
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('06', 'Con la firma de Apple caducada'));
RESET ROLE;
SELECT pg_temp.comprobar(pg_temp.llamados() = '' AND EXISTS (SELECT 1 FROM public.golf_mensajes WHERE texto LIKE 'Con la firma%'), 'con la firma a punto de caducar no se llama, y el mensaje se guarda igual');
UPDATE public.golf_avisos_firmas SET caduca = NOW() + INTERVAL '10 hours' WHERE TRUE;
-- Si falla la llamada a un navegador, los demas reciben la suya
ALTER TABLE net.http_request_queue ADD CONSTRAINT rota CHECK (url NOT LIKE '%eva-1');
CREATE OR REPLACE FUNCTION net.http_post(url TEXT, body JSONB DEFAULT '{}', params JSONB DEFAULT '{}', headers JSONB DEFAULT '{}', timeout_milliseconds INTEGER DEFAULT 5000)
RETURNS BIGINT LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'esa direccion no va'; END $$;
SET client_min_messages = error;
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('27', 'Luis, que una falla', '00000000-0000-0000-0000-00000000000a'));
SELECT public.golf_enviar_mensaje(pg_temp.msj('28', 'Y esta es para todos'));
RESET ROLE;
SET client_min_messages = notice;
SELECT pg_temp.comprobar(pg_temp.llamados() = 'luis-1' AND (SELECT count(*) = 2 FROM public.golf_mensajes WHERE texto IN ('Luis, que una falla', 'Y esta es para todos')),
  'si falla la llamada a un navegador, los demas reciben la suya y el mensaje se guarda');
DELETE FROM public.golf_mensajes WHERE texto IN ('Luis, que una falla', 'Y esta es para todos');
ALTER TABLE net.http_request_queue DROP CONSTRAINT rota;
CREATE OR REPLACE FUNCTION net.http_post(url TEXT, body JSONB DEFAULT '{}', params JSONB DEFAULT '{}', headers JSONB DEFAULT '{}', timeout_milliseconds INTEGER DEFAULT 5000)
RETURNS BIGINT LANGUAGE sql AS $$ INSERT INTO net.por_funcion (url, body, headers) VALUES (url, body, headers) RETURNING id + 1000 $$;
-- Con un pg_net de otra hechura (sin esa cola), sale por su funcion
ALTER TABLE net.http_request_queue RENAME TO cola_apartada;
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('07', 'Por la funcion'));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 1 AND bool_and(body IS NULL AND headers ->> 'Authorization' LIKE 'vapid t=FIRMA-APPLE%') FROM net.por_funcion), 'sin la cola de pg_net, la llamada sale por su funcion, tambien vacia');
-- Si pg_net falla del todo, el mensaje no se pierde
CREATE OR REPLACE FUNCTION net.http_post(url TEXT, body JSONB DEFAULT '{}', params JSONB DEFAULT '{}', headers JSONB DEFAULT '{}', timeout_milliseconds INTEGER DEFAULT 5000)
RETURNS BIGINT LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'la red se ha roto'; END $$;
SET client_min_messages = error;
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('17', 'Con la red rota'));
RESET ROLE;
SET client_min_messages = notice;
SELECT pg_temp.comprobar(EXISTS (SELECT 1 FROM public.golf_mensajes WHERE texto = 'Con la red rota'), 'si el envio del aviso falla, el mensaje se guarda igual');
ALTER TABLE net.cola_apartada RENAME TO http_request_queue;

-- --- Lo que ve el navegador al despertar ---
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar(public.golf_aviso_ver('EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE') ->> 'n' = '8' AND public.golf_aviso_ver('EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE') ->> 'de' = 'Ana' AND public.golf_aviso_ver('EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE') ->> 'texto' = 'Con la red rota'
  AND public.golf_aviso_ver('EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE') ->> 'hilo' = 'pena', 'con su secreto y sin sesion, el navegador de Eva ve cuantos tiene sin leer y el ultimo');
SELECT pg_temp.comprobar(public.golf_aviso_ver('LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL') ->> 'n' = '2' AND public.golf_aviso_ver('LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL') ->> 'clase' = 'insulto' AND public.golf_aviso_ver('LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL') ->> 'emoji' = '🌲'
  AND (public.golf_aviso_ver('LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL') ->> 'paraMi')::boolean, 'el de Luis, con «solo lo mio», solo cuenta lo que va para el; el pique baja con su emoticono');
SELECT pg_temp.comprobar(public.golf_aviso_ver('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA') ->> 'n' = '0', 'lo que uno mismo escribe no cuenta');
RESET ROLE;
-- Leido, deja de contar
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_leer_mensajes('pena', NOW());
RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar(public.golf_aviso_ver('EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE') ->> 'n' = '1' AND (public.golf_aviso_ver('EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE') ->> 'privado')::boolean AND public.golf_aviso_ver('EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE') ->> 'hilo' = '00000000-0000-0000-0000-0000000000aa'
  AND public.golf_aviso_ver('EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE') ->> 'texto' = 'Solo para Eva', 'leido el chat, a Eva le queda el privado, que apunta a su conversacion');
SELECT pg_temp.comprobar(NOT EXISTS (SELECT 1 FROM json_each_text(public.golf_aviso_ver('LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL')) WHERE value = 'Solo para Eva'), 'el privado de Eva no asoma por el secreto de otro');
RESET ROLE;
UPDATE public.golf_mensajes SET borrado_en = NOW(), texto = '' WHERE texto = 'Solo para Eva';
UPDATE public.golf_mensajes SET creado_en = NOW() - INTERVAL '4 days' WHERE texto = 'Luis, las bolas';
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar(public.golf_aviso_ver('EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE') ->> 'n' = '0', 'un mensaje borrado ya no se avisa');
SELECT pg_temp.comprobar(public.golf_aviso_ver('LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL') ->> 'n' = '1', 'ni uno de hace dias');
RESET ROLE;

-- --- La prueba ---
SELECT pg_temp.llamados();
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_avisos_probar('https://fcm.googleapis.com/fcm/send/luis-1'), 'Luis pide un aviso de prueba');
SELECT pg_temp.comprobar(NOT public.golf_avisos_probar('https://fcm.googleapis.com/fcm/send/luis-1'), 'pero no dos seguidos');
RESET ROLE;
SELECT pg_temp.comprobar(pg_temp.llamados() = 'luis-1', 'y sale una sola llamada, a su navegador');
-- Darse de baja y volver a apuntarse no salta el limite: va por jugador
SET LOCAL ROLE authenticated;
SELECT public.golf_avisos_quitar('https://fcm.googleapis.com/fcm/send/luis-1');
SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/luis-1', 'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL', TRUE));
SELECT pg_temp.comprobar(NOT public.golf_avisos_probar('https://fcm.googleapis.com/fcm/send/luis-1'), 'quitar el navegador y volver a apuntarlo no da otra prueba');
RESET ROLE;
UPDATE public.golf_avisos_pruebas SET en = NOW() - INTERVAL '1 minute' WHERE TRUE;
INSERT INTO public.golf_avisos_pruebas (jugador, en) SELECT '00000000-0000-0000-0000-00000000000a', NOW() - INTERVAL '1 hour' FROM generate_series(1, 19);
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(NOT public.golf_avisos_probar('https://fcm.googleapis.com/fcm/send/luis-1'), 'ni mas de veinte en un dia');
RESET ROLE;
DELETE FROM public.golf_avisos_pruebas WHERE en < NOW() - INTERVAL '30 minutes';
-- Sin firma para su servicio la prueba no sale, y no se queda esperando: el siguiente aviso de verdad no se toma por prueba
UPDATE public.golf_avisos_firmas SET caduca = NOW() WHERE origen LIKE '%googleapis%';
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(NOT public.golf_avisos_probar('https://fcm.googleapis.com/fcm/send/luis-1'), 'sin firma para ese servicio, la prueba dice que no ha salido');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT prueba_hasta IS NULL FROM public.golf_avisos_suscripciones WHERE endpoint = 'https://fcm.googleapis.com/fcm/send/luis-1') AND pg_temp.llamados() = '', 'y no deja nada a medias');
UPDATE public.golf_avisos_firmas SET caduca = NOW() + INTERVAL '10 hours' WHERE TRUE;
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_avisos_probar('https://fcm.googleapis.com/fcm/send/luis-1'), 'con firma de nuevo, sale');
RESET ROLE;
SELECT pg_temp.llamados();
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar((public.golf_aviso_ver('LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL') ->> 'prueba')::boolean, 'el navegador ve que es una prueba');
SELECT pg_temp.comprobar(public.golf_aviso_ver('LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL') ->> 'prueba' IS NULL, 'una sola vez');
RESET ROLE;

-- --- El mismo navegador, otra cuenta; y cambios de direccion ---
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/luis-1', 'NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN'));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT jugador = '00000000-0000-0000-0000-00000000000b' FROM public.golf_avisos_suscripciones WHERE endpoint = 'https://fcm.googleapis.com/fcm/send/luis-1'), 'si en ese navegador entra otra cuenta, la suscripcion pasa a ser suya');
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar(public.golf_aviso_ver('LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL') IS NULL, 'y el secreto del anterior deja de abrir nada');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/eva-nueva', 'EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE'));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 0 FROM public.golf_avisos_suscripciones WHERE endpoint = 'https://web.push.apple.com/eva-1'), 'si el navegador cambia de direccion, la anterior se quita');
-- Tope de navegadores por jugador
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/ana-' || n, rpad('ana' || n, 40, 'x'))) FROM generate_series(2, 13) n;
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 10 FROM public.golf_avisos_suscripciones WHERE jugador = '00000000-0000-0000-0000-0000000000aa'), 'como mucho diez navegadores por jugador');
SET LOCAL ROLE authenticated;
SELECT public.golf_avisos_quitar('https://fcm.googleapis.com/fcm/send/ana-13');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 9 FROM public.golf_avisos_suscripciones WHERE jugador = '00000000-0000-0000-0000-0000000000aa'), 'cada uno quita los suyos');

-- --- El trabajo programado ---
SELECT pg_temp.comprobar((SELECT array_agg(o ORDER BY o) = ARRAY['https://fcm.googleapis.com', 'https://updates.push.services.mozilla.com', 'https://web.push.apple.com'] FROM public.golf_avisos_origenes() o),
  'se firma para los servicios conocidos y para los que haya en uso');
SELECT pg_temp.llamados();
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('08', 'Eva, ¿sigues ahí?', '00000000-0000-0000-0000-00000000000b'));
RESET ROLE;
-- El servicio dice que la direccion nueva de Eva ya no existe
INSERT INTO net._http_response (id, status_code) SELECT peticion, 410 FROM public.golf_avisos_envios WHERE endpoint LIKE '%eva-nueva';
INSERT INTO net._http_response (id, status_code) SELECT peticion, 201 FROM public.golf_avisos_envios WHERE endpoint LIKE '%luis-1';
-- Y una respuesta vieja con el numero de una llamada de ahora (pg_net renumera tras una caida) no cuenta
INSERT INTO net._http_response (id, status_code, created) SELECT peticion, 410, NOW() - INTERVAL '1 hour' FROM public.golf_avisos_envios WHERE endpoint LIKE '%luis-1';
SELECT pg_temp.comprobar((public.golf_avisos_limpiar() ->> 'quitadas')::int = 1, 'la limpieza cuenta una direccion muerta');
SELECT pg_temp.comprobar(NOT EXISTS (SELECT 1 FROM public.golf_avisos_suscripciones WHERE endpoint LIKE '%eva-nueva')
  AND EXISTS (SELECT 1 FROM public.golf_avisos_suscripciones WHERE endpoint = 'https://fcm.googleapis.com/fcm/send/luis-1'), 'la limpieza quita la direccion que el servicio da por muerta, y solo esa');
SELECT pg_temp.comprobar(public.golf_avisos_limpiar()::text !~ 'googleapis.com/fcm|@|secret', 'y su resumen no lleva direcciones ni datos de nadie');
-- La ficha cambia de correo: quien entraba con el anterior deja de recibir, y su secreto de abrir
SELECT pg_temp.comprobar((SELECT count(*) = 1 FROM public.golf_avisos_suscripciones WHERE jugador = '00000000-0000-0000-0000-00000000000b'), 'Eva tiene un navegador apuntado');
UPDATE public.golf_jugadores SET apodo = 'Evita', email = email WHERE apodo = 'Eva';
SELECT pg_temp.comprobar((SELECT count(*) = 1 FROM public.golf_avisos_suscripciones WHERE jugador = '00000000-0000-0000-0000-00000000000b'), 'cambiarle el apodo no lo toca');
UPDATE public.golf_jugadores SET email = 'otra@prueba.test' WHERE apodo = 'Evita';
SELECT pg_temp.comprobar((SELECT count(*) = 0 FROM public.golf_avisos_suscripciones WHERE jugador = '00000000-0000-0000-0000-00000000000b'), 'si el administrador cambia el correo de la ficha, sus navegadores se sueltan');
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar(public.golf_aviso_ver('NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN') IS NULL, 'y el secreto de quien entraba antes ya no abre nada');
RESET ROLE;
UPDATE public.golf_jugadores SET apodo = 'Eva', email = 'eva@prueba.test' WHERE apodo = 'Evita';
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_avisos_suscribir(pg_temp.sus('https://fcm.googleapis.com/fcm/send/eva-otra', 'NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN'));
RESET ROLE;
SELECT pg_temp.entrar('ana@prueba.test');
-- Dado de baja: ni se le avisa ni su navegador ve nada
SELECT pg_temp.llamados();
UPDATE public.golf_jugadores SET activo = FALSE WHERE apodo = 'Eva';
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('09', 'Ya sin Eva'));
RESET ROLE;
SELECT pg_temp.comprobar(pg_temp.llamados() = '', 'a un jugador dado de baja no se le avisa');
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar(public.golf_aviso_ver('NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN') IS NULL, 'ni su navegador ve nada');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 0 FROM public.golf_avisos_suscripciones WHERE jugador = '00000000-0000-0000-0000-00000000000b'), 'y sus navegadores se sueltan: si vuelve, se apunta de nuevo');
-- pg_net vuelve a numerar tras una caida: el numero repetido es de la llamada de ahora, no de la de entonces
INSERT INTO public.golf_avisos_envios (peticion, endpoint, en) VALUES (424242, 'https://fcm.googleapis.com/fcm/send/de-entonces', NOW() - INTERVAL '1 day');
SELECT setval('net.http_request_queue_id_seq', 424241);
SELECT pg_temp.llamados();
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_enviar_mensaje(pg_temp.msj('29', 'Ana, tras la caida', '00000000-0000-0000-0000-0000000000aa', TRUE));
RESET ROLE;
SELECT pg_temp.comprobar((SELECT endpoint LIKE '%/ana-%' AND en > NOW() - INTERVAL '1 minute' FROM public.golf_avisos_envios WHERE peticion = 424242), 'un numero de peticion repetido se apunta a la llamada de ahora');

-- --- Todo cerrado por defecto ---
SELECT pg_temp.comprobar(NOT EXISTS (
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname IN ('golf_aviso_origen', 'golf_aviso_huella', 'golf_aviso_sin_leer', 'golf_aviso_llamar', 'golf_avisar_mensaje', 'golf_avisos_soltar', 'golf_avisos_origenes', 'golf_avisos_limpiar')
    AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))),
  'las funciones internas no las ejecuta nadie de fuera');
SELECT pg_temp.comprobar((SELECT array_agg(p.proname::text ORDER BY 1) = ARRAY['golf_aviso_ver'] FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname LIKE 'golf\_aviso%' AND has_function_privilege('anon', p.oid, 'EXECUTE')), 'sin sesion solo se puede preguntar con el secreto');
SELECT pg_temp.comprobar((SELECT bool_and(relrowsecurity) FROM pg_class WHERE relname LIKE 'golf\_avisos\_%' AND relkind = 'r' AND relnamespace = 'public'::regnamespace), 'las tablas de avisos tienen RLS');
SELECT pg_temp.comprobar((SELECT count(*) = 5 AND NOT bool_or(has_table_privilege(r, c.oid, p)) FROM pg_class c, unnest(ARRAY['anon', 'authenticated']) r, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) p
  WHERE c.relname LIKE 'golf\_avisos\_%' AND c.relkind = 'r' AND c.relnamespace = 'public'::regnamespace GROUP BY r, p LIMIT 1), 'y nadie de fuera las lee ni las toca, la de pruebas incluida');
ROLLBACK;
