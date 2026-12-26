-- v21 de MimesGolf: el enlace para seguir una partida sin cuenta.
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
CREATE TEMP TABLE enlaces (cual TEXT PRIMARY KEY, enlace UUID);
GRANT SELECT, INSERT, UPDATE ON enlaces TO authenticated, anon;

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
SELECT pg_temp.comprobar((SELECT count(*) = 2 AND count(enlace) = 0 FROM public.golf_partidas), 'una partida nace sin enlace');

-- --- Quien puede pedir el enlace ---
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
SELECT pg_temp.falla($$SELECT public.golf_compartir_partida('00000000-0000-0000-0000-0000000000d1')$$, '42501', 'anon no pide enlaces');
SELECT pg_temp.falla($$SELECT enlace FROM public.golf_partidas$$, '42501', 'anon no lee la tabla de partidas');
RESET ROLE;
SELECT pg_temp.entrar('ajeno@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_compartir_partida('00000000-0000-0000-0000-0000000000d1')$$, '42501', 'quien no esta en la lista no pide enlaces');
SELECT pg_temp.falla($$SELECT enlace FROM public.golf_partidas$$, '42501', 'ni lee la tabla de partidas');
RESET ROLE;
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_compartir_partida('00000000-0000-0000-0000-0000000000d1')$$, 'GF003', 'quien no juega en la partida no la comparte');
SELECT pg_temp.falla($$SELECT public.golf_compartir_partida('00000000-0000-0000-0000-0000000000d1', false)$$, 'GF003', 'ni anula el enlace de otros');
SELECT pg_temp.falla($$SELECT public.golf_compartir_partida(gen_random_uuid())$$, 'GF002', 'una partida que no existe no se comparte');
SELECT pg_temp.falla($$SELECT enlace FROM public.golf_partidas$$, '42501', 'un jugador tampoco lee los enlaces de la tabla');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(enlace) = 0 FROM public.golf_partidas), 'los intentos fallidos no crean enlaces');

SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
INSERT INTO enlaces VALUES ('primero', public.golf_compartir_partida('00000000-0000-0000-0000-0000000000d1'));
SELECT pg_temp.comprobar((SELECT enlace IS NOT NULL FROM enlaces WHERE cual = 'primero'), 'quien juega en ella recibe un enlace');
SELECT pg_temp.comprobar(public.golf_compartir_partida('00000000-0000-0000-0000-0000000000d1') = (SELECT enlace FROM enlaces WHERE cual = 'primero'),
  'pedirlo otra vez devuelve el mismo');
RESET ROLE;
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_compartir_partida('00000000-0000-0000-0000-0000000000d1') = (SELECT enlace FROM enlaces WHERE cual = 'primero'),
  'el admin tambien puede pedirlo, y es el mismo');
RESET ROLE;

-- --- Lo que ve quien tiene el enlace, sin sesion ---
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
CREATE TEMP TABLE visto AS SELECT public.golf_ver_partida((SELECT enlace FROM enlaces WHERE cual = 'primero'))::jsonb AS v;
SELECT pg_temp.comprobar((SELECT v->>'campo' = 'Prueba' AND v->>'estado' = 'en_juego' AND jsonb_array_length(v->'hoyos') = 4
  AND v->'juegos'->0->>'formato' = 'stableford' FROM visto), 'con el enlace se ve la partida');
SELECT pg_temp.comprobar((SELECT v->'jugadores'->0->>'apodo' = 'Luis' AND v->'jugadores'->1->>'apodo' = 'Invitado'
  AND v->'jugadores'->0->>'color' = '#2c5f8a' AND (v->'jugadores'->0->>'hcp')::int = 18 FROM visto), 'con apodos, colores y golpes de ventaja');
SELECT pg_temp.comprobar((SELECT v->'jugadores'->1->'color' = 'null' FROM visto), 'un color que no es un color no sale');
SELECT pg_temp.comprobar((SELECT v->'ajustes' = '{"ciegos":2}' AND NOT (v->'juegos'->0 ? 'valor')
  AND v::text NOT LIKE '%cervezas%' AND v::text NOT LIKE '%solo para el grupo%' FROM visto),
  'de los ajustes sale lo justo, y de los juegos no sale lo que vale el punto');
SELECT pg_temp.comprobar((SELECT v::text NOT LIKE '%@%' AND v::text NOT ILIKE '%email%' AND v::text NOT LIKE '%18.4%'
  AND v::text NOT LIKE '%A por todas%' AND v::text NOT LIKE '%Eva%' AND v::text NOT LIKE '%Ana%'
  AND v::text NOT ILIKE '%indice%' AND v::text NOT LIKE '%Amarillas%'
  AND NOT (v ? 'id') AND NOT (v ? 'enlace') AND NOT (v ? 'creadaPor') FROM visto),
  'sin correos, sin el indice de nadie, sin el resto del perfil y sin nadie mas del grupo');
SELECT pg_temp.comprobar((SELECT (SELECT array_agg((g->>'hoyo')::int ORDER BY (g->>'hoyo')::int) FROM jsonb_array_elements(v->'golpes') g) = ARRAY[1, 2] FROM visto),
  'final a ciegas: los hoyos tapados no salen del servidor');
SELECT pg_temp.comprobar(public.golf_ver_partida(gen_random_uuid()) IS NULL, 'un enlace inventado no ve nada');
SELECT pg_temp.comprobar(public.golf_ver_partida(NULL) IS NULL, 'sin enlace no se ve nada (tampoco las partidas sin compartir)');
SELECT pg_temp.comprobar(public.golf_ver_partida('00000000-0000-0000-0000-0000000000d1') IS NULL, 'el id de la partida no sirve de enlace');
SELECT pg_temp.falla($$SELECT public.golf_sincronizar()$$, '42501', 'con el enlace no se abre nada mas: anon sigue sin sincronizar');
SELECT pg_temp.falla($$SELECT public.golf_apuntar('00000000-0000-0000-0000-0000000000d1', 'x', '[]')$$, '42501', 'ni apunta');
RESET ROLE;

-- --- El grupo sabe que esta compartida, sin ver el enlace ---
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
CREATE TEMP TABLE bajado AS SELECT public.golf_sincronizar()::jsonb AS v;
SELECT pg_temp.comprobar((SELECT (SELECT array_agg((x->>'compartida')::boolean ORDER BY x->>'id') FROM jsonb_array_elements(v->'partidas') x) = ARRAY[true, false] FROM bajado),
  'cualquier jugador ve que partidas estan compartidas');
SELECT pg_temp.comprobar((SELECT v::text NOT LIKE '%' || (SELECT enlace::text FROM enlaces WHERE cual = 'primero') || '%' AND v::text NOT ILIKE '%enlace%' FROM bajado),
  'pero el enlace no baja con la sincronizacion');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 1 AND bool_and(por = '00000000-0000-0000-0000-00000000000a' AND despues = '{"compartida":true}')
  FROM public.golf_historial WHERE despues ? 'compartida'), 'queda apuntado quien la compartio, una sola vez y sin el enlace');

-- --- Descuidos y datos torcidos fallan hacia lo seguro ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_compartir_partida('00000000-0000-0000-0000-0000000000d1', NULL)$$, '22004', 'sin decir si se comparte o se anula no se toca nada');
SELECT pg_temp.comprobar(public.golf_compartir_partida('00000000-0000-0000-0000-0000000000d1') = (SELECT enlace FROM enlaces WHERE cual = 'primero'), 'y el enlace sigue siendo el mismo');
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000d1', '{"ajustes":{"ciegos":"2"}}');
RESET ROLE;
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar((SELECT json_array_length(public.golf_ver_partida(enlace)->'golpes') = 0 FROM enlaces WHERE cual = 'primero'),
  'un final a ciegas que no es un numero lo tapa todo antes que ensenar de mas');
RESET ROLE;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000d1', '{"ajustes":{}}');
RESET ROLE;
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar((SELECT json_array_length(public.golf_ver_partida(enlace)->'golpes') = 4 FROM enlaces WHERE cual = 'primero'),
  'sin final a ciegas se ven todos los hoyos apuntados');
RESET ROLE;

-- --- Al cerrar se descubre el final; al anular, el enlace muere ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000d1', '{"ajustes":{"ciegos":2}}');
SELECT public.golf_apuntar('00000000-0000-0000-0000-0000000000d1', 'movil-luis', (
  SELECT jsonb_agg(jsonb_build_object('jugador', '00000000-0000-0000-0000-00000000000c', 'hoyo', n, 'raya', true, 'version', 0, 'marca', n))
  FROM generate_series(1, 4) n));
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000d1', '{"estado":"cerrada"}');
RESET ROLE;
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar((SELECT json_array_length(public.golf_ver_partida(enlace)->'golpes') = 8 FROM enlaces WHERE cual = 'primero'),
  'cerrada la partida, el enlace ensena todos los hoyos');
RESET ROLE;

SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_compartir_partida('00000000-0000-0000-0000-0000000000d1', false) IS NULL, 'anular devuelve que ya no hay enlace');
RESET ROLE;
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar((SELECT public.golf_ver_partida(enlace) IS NULL FROM enlaces WHERE cual = 'primero'), 'el enlace anulado deja de valer');
RESET ROLE;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
INSERT INTO enlaces VALUES ('segundo', public.golf_compartir_partida('00000000-0000-0000-0000-0000000000d1'));
SELECT pg_temp.comprobar((SELECT count(DISTINCT enlace) = 2 FROM enlaces), 'y si se vuelve a compartir, el enlace es otro');
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000d1', '{"estado":"borrada"}');
RESET ROLE;
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
SELECT pg_temp.comprobar((SELECT public.golf_ver_partida(enlace) IS NULL FROM enlaces WHERE cual = 'segundo'), 'una partida borrada ya no se ve por su enlace');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT enlace IS NULL FROM public.golf_partidas WHERE id = '00000000-0000-0000-0000-0000000000d1'), 'y se queda sin enlace: no volveria a verse aunque se recuperase');
SELECT pg_temp.comprobar((SELECT bool_and(NOT has_sequence_privilege(r, 'public.golf_historial_id_seq', 'USAGE') AND NOT has_sequence_privilege(r, 'public.golf_historial_id_seq', 'UPDATE')
    AND NOT has_function_privilege(r, 'public.golf_partida_sin_enlace()', 'EXECUTE'))
  FROM unnest(ARRAY['anon', 'authenticated', 'public']) r), 'el contador del historial y la funcion del disparador no estan al alcance de nadie');

SELECT pg_temp.comprobar((SELECT bool_and(NOT has_function_privilege(r, 'public.golf_compartir_partida(uuid, boolean)', 'EXECUTE'))
  FROM unnest(ARRAY['anon', 'public']) r), 'compartir no esta abierta a anon ni a PUBLIC');
SELECT pg_temp.comprobar(NOT has_function_privilege('public', 'public.golf_ver_partida(uuid)', 'EXECUTE')
  AND has_function_privilege('anon', 'public.golf_ver_partida(uuid)', 'EXECUTE'), 'ver solo esta abierta a quien se le ha dado');
ROLLBACK;
