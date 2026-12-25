-- v20 de MimesGolf: juegos por partida, extra por hoyo, perfil y ubicacion.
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

INSERT INTO auth.users (email, email_confirmed_at)
  SELECT e || '@prueba.test', now() FROM unnest(ARRAY['ana','luis','eva','ajeno']) e;
INSERT INTO auth.identities SELECT id, 'google', json_build_object('email', email, 'email_verified', true)::jsonb FROM auth.users;
INSERT INTO public.golf_jugadores (id, apodo, email, rol) VALUES
  ('00000000-0000-0000-0000-0000000000aa', 'Ana', 'ana@prueba.test', 'admin'),
  ('00000000-0000-0000-0000-00000000000a', 'Luis', 'luis@prueba.test', 'jugador'),
  ('00000000-0000-0000-0000-00000000000b', 'Eva', 'eva@prueba.test', 'jugador'),
  ('00000000-0000-0000-0000-00000000000c', 'Invitado', NULL, 'jugador');

-- Seis hoyos empezando por el 10, con dos juegos
CREATE TEMP TABLE partida AS SELECT jsonb_build_object(
  'id', '00000000-0000-0000-0000-0000000000f2', 'campo', 'Prueba', 'campoId', NULL,
  'fecha', '2026-12-27', 'modalidad', 'stableford', 'porcentaje', 95, 'ligaId', NULL,
  'hoyos', (SELECT jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'hcp', n) ORDER BY n) FROM generate_series(10, 15) n),
  'juegos', '[{"id":"a","formato":"stableford"},{"id":"b","formato":"skins","valor":1}]'::jsonb,
  'ajustes', '{"ciegos":2,"unidad":"cañas"}'::jsonb,
  'jugadores', '[{"id":"00000000-0000-0000-0000-00000000000a","indice":18.4,"barra":"Amarillas","hcp":6,"hcpCampo":6.47},
                 {"id":"00000000-0000-0000-0000-00000000000c","indice":null,"barra":null,"hcp":5,"hcpCampo":null}]'::jsonb) AS p;
GRANT SELECT ON partida TO authenticated, anon;
CREATE FUNCTION pg_temp.apuntar(movil TEXT, item JSONB) RETURNS JSONB LANGUAGE sql AS $$
  SELECT public.golf_apuntar('00000000-0000-0000-0000-0000000000f2', movil, jsonb_build_array(
    '{"jugador":"00000000-0000-0000-0000-00000000000a"}'::jsonb || item)) -> 0 $$;
CREATE FUNCTION pg_temp.hoyo(n INT) RETURNS JSON LANGUAGE sql AS $$
  SELECT g FROM json_array_elements(public.golf_sincronizar()->'partidas'->0->'golpes') g WHERE g->>'hoyo' = n::text $$;

-- --- Quien no es jugador no toca lo nuevo ---
SET LOCAL ROLE anon;
SELECT pg_temp.falla($$SELECT public.golf_guardar_perfil('{}')$$, '42501', 'anon no guarda perfiles');
SELECT pg_temp.falla($$SELECT public.golf_marcar_green(gen_random_uuid(),1,40,-3)$$, '42501', 'anon no marca greens');
SELECT pg_temp.falla($$SELECT public.golf_yo()$$, '42501', 'anon no pregunta quien es');
RESET ROLE;
SELECT pg_temp.entrar('ajeno@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_guardar_perfil('{"apodo":"Colado"}')$$, '42501', 'el ajeno no guarda perfiles');
SELECT pg_temp.falla($$SELECT public.golf_marcar_green(gen_random_uuid(),1,40,-3)$$, '42501', 'el ajeno no marca greens');
SELECT pg_temp.falla($$SELECT public.golf_juegos_ok('[]')$$, '42501', 'funcion interna cerrada: juegos_ok');
SELECT pg_temp.falla($$SELECT public.golf_hoyos_partida_ok('[]')$$, '42501', 'funcion interna cerrada: hoyos_partida_ok');
SELECT pg_temp.comprobar(public.golf_yo()->>'estado' = 'no_invitado', 'el ajeno sigue sin estar invitado');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 0 FROM public.golf_jugadores WHERE visto_en IS NOT NULL), 'preguntar sin ser miembro no deja rastro');

-- --- Primera entrada y perfil ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar((public.golf_yo()->>'nuevo')::boolean, 'la primera vez es nuevo');
SELECT pg_temp.comprobar((public.golf_yo()->>'nuevo')::boolean, 'y lo sigue siendo hasta que revisa su perfil');
SELECT pg_temp.falla($$SELECT public.golf_guardar_perfil('{"apodo":" ana "}')$$, 'GF007', 'no se coge el apodo de otro jugador');
SELECT public.golf_guardar_perfil('{"apodo":" Luisito ","indice":12.3,"perfil":{"color":"#0d4a33","barra":"Amarillas"}}');
SELECT pg_temp.comprobar(NOT (public.golf_yo()->>'nuevo')::boolean, 'con el perfil guardado ya no es nuevo');
SELECT public.golf_guardar_perfil('{"apodo":"luisito"}');
SELECT public.golf_guardar_perfil('{"apodo":"Luisito"}');
SELECT pg_temp.comprobar(public.golf_yo()->>'apodo' = 'Luisito' AND public.golf_yo()->>'indice' = '12.3'
  AND public.golf_yo()->'perfil'->>'barra' = 'Amarillas', 'cada uno ajusta su apodo, su indice y su perfil');
SELECT public.golf_guardar_perfil('{"perfil":{"color":"#ff5a36"}}');
SELECT pg_temp.comprobar(public.golf_yo()->>'apodo' = 'Luisito' AND public.golf_yo()->'perfil'->>'color' = '#ff5a36', 'lo que no se manda no cambia');
SELECT public.golf_guardar_perfil('{"rol":"admin","email":"otro@prueba.test","activo":false,"id":"00000000-0000-0000-0000-0000000000aa"}');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT rol = 'jugador' AND email = 'luis@prueba.test' AND activo FROM public.golf_jugadores WHERE apodo = 'Luisito'),
  'por el perfil no se cambia ni el rol, ni el correo, ni el alta');
SELECT pg_temp.comprobar((SELECT apodo = 'Ana' AND rol = 'admin' FROM public.golf_jugadores WHERE id = '00000000-0000-0000-0000-0000000000aa'),
  'ni se toca la fila de otro');
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_guardar_perfil('{"apodo":"  "}')$$, '23514', 'apodo vacio: rechazado');
SELECT pg_temp.falla($$SELECT public.golf_guardar_perfil('{"indice":99}')$$, '23514', 'indice imposible: rechazado');
SELECT pg_temp.falla($$SELECT public.golf_guardar_perfil('{"perfil":[1,2]}')$$, '23514', 'perfil que no es un objeto: rechazado');
SELECT pg_temp.falla($$SELECT public.golf_guardar_perfil(jsonb_build_object('perfil', jsonb_build_object('x', repeat('a', 7000))))$$, '23514', 'perfil enorme: rechazado');
SELECT pg_temp.falla($$UPDATE public.golf_jugadores SET perfil = '{}' WHERE apodo = 'Luisito'$$, '42501', 'el perfil no se escribe por la tabla');
SELECT pg_temp.falla($$SELECT visto_en FROM public.golf_jugadores$$, '42501', 'el ultimo acceso no se lee por la tabla');
SELECT pg_temp.comprobar((SELECT count(*) = 0 FROM public.golf_admin_jugadores()), 'Luis no ve la lista del admin');
SELECT pg_temp.comprobar((SELECT (j->>'invitado')::boolean FROM json_array_elements(public.golf_sincronizar()->'jugadores') j WHERE j->>'apodo' = 'Invitado')
  AND public.golf_sincronizar()::text NOT LIKE '%@prueba.test%', 'sincronizar dice quien es invitado sin llevar correos');
RESET ROLE;
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar((SELECT count(*) FILTER (WHERE visto_en IS NOT NULL) = 1 AND count(*) = 4 FROM public.golf_admin_jugadores()),
  'el admin ve quien ha entrado ya');
RESET ROLE;

-- --- Campo con ubicacion y greens ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_guardar_campo(jsonb_build_object('id', '00000000-0000-0000-0000-0000000000c2', 'nombre', 'Con mapa',
  'lat', 40.41678, 'lon', -3.70379,
  'hoyos', (SELECT jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'hcp', n)) FROM generate_series(1, 9) n)));
SELECT pg_temp.comprobar(public.golf_sincronizar()->'campos'->0->>'lat' = '40.4168' AND public.golf_sincronizar()->'campos'->0->>'lon' = '-3.7038', 'el campo guarda donde esta');
SELECT public.golf_guardar_campo(jsonb_build_object('id', '00000000-0000-0000-0000-0000000000c2', 'nombre', 'Con mapa 2',
  'hoyos', (SELECT jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'hcp', n)) FROM generate_series(1, 9) n)));
SELECT pg_temp.comprobar(public.golf_sincronizar()->'campos'->0->>'lat' = '40.4168' AND public.golf_sincronizar()->'campos'->0->>'nombre' = 'Con mapa 2',
  'un movil antiguo que edita el campo no borra la ubicacion');
SELECT pg_temp.falla($$SELECT public.golf_guardar_campo(jsonb_build_object('id', '00000000-0000-0000-0000-0000000000c2', 'nombre', 'Cojo', 'lat', 40,
  'hoyos', (SELECT jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'hcp', n)) FROM generate_series(1, 9) n)))$$, '22023', 'la ubicacion no se guarda a medias');
SELECT pg_temp.falla($$SELECT public.golf_guardar_campo(jsonb_build_object('id', gen_random_uuid(), 'nombre', 'Relleno',
  'hoyos', (SELECT jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'hcp', n, 'x', repeat('a', 300))) FROM generate_series(1, 9) n)))$$, '23514', 'la tarjeta de un campo no admite relleno');
SELECT public.golf_marcar_green('00000000-0000-0000-0000-0000000000c2', 7, 40.123456789, -3.987654321);
SELECT public.golf_marcar_green('00000000-0000-0000-0000-0000000000c2', 8, 40.2, -3.9);
SELECT pg_temp.comprobar(public.golf_sincronizar()->'campos'->0->'greens'->'7'->>0 = '40.12346' AND public.golf_sincronizar()->'campos'->0->'greens'->'8'->>1 = '-3.90000',
  'marca greens sin pisar los de otros hoyos');
SELECT public.golf_marcar_green('00000000-0000-0000-0000-0000000000c2', 7, NULL, NULL);
SELECT pg_temp.comprobar(public.golf_sincronizar()->'campos'->0->'greens'->'7' IS NULL AND public.golf_sincronizar()->'campos'->0->'greens'->'8' IS NOT NULL, 'y los borra');
SELECT pg_temp.falla($$SELECT public.golf_marcar_green('00000000-0000-0000-0000-0000000000c2', 19, 40, -3)$$, '22023', 'green de un hoyo imposible');
SELECT pg_temp.falla($$SELECT public.golf_marcar_green('00000000-0000-0000-0000-0000000000c2', 1, 140, -3)$$, '22023', 'green fuera del mapa');
SELECT pg_temp.falla($$SELECT public.golf_marcar_green('00000000-0000-0000-0000-0000000000c2', 1, 40, NULL)$$, '22023', 'green con media posicion');
SELECT pg_temp.falla($$SELECT public.golf_marcar_green(gen_random_uuid(), 1, 40, -3)$$, 'GF002', 'green de un campo que no existe');
SELECT pg_temp.falla($$SELECT public.golf_guardar_campo(jsonb_build_object('id',gen_random_uuid(),'nombre','X','lat',95,'lon',0,'hoyos',
  (SELECT jsonb_agg(jsonb_build_object('n',n,'par',4,'hcp',n)) FROM generate_series(1,9) n)))$$, '23514', 'campo fuera del mapa: rechazado');
SELECT pg_temp.falla($$SELECT public.golf_guardar_campo(jsonb_build_object('id',gen_random_uuid(),'nombre','X','hoyos',
  (SELECT jsonb_agg(jsonb_build_object('n',n,'par',4,'hcp',n)) FROM generate_series(1,6) n)))$$, '23514', 'un campo sigue siendo de 9 o 18 hoyos');

-- --- Partida con juegos, recorrido a medida y extra por hoyo ---
SELECT public.golf_crear_partida(p) FROM partida;
SELECT pg_temp.comprobar(json_array_length(public.golf_sincronizar()->'partidas'->0->'hoyos') = 6
  AND public.golf_sincronizar()->'partidas'->0->'hoyos'->0->>'n' = '10', 'partida de 6 hoyos empezando por el 10');
SELECT pg_temp.comprobar(public.golf_sincronizar()->'partidas'->0->'juegos'->1->>'formato' = 'skins'
  AND public.golf_sincronizar()->'partidas'->0->'ajustes'->>'ciegos' = '2', 'guarda los juegos y los ajustes');
SELECT pg_temp.comprobar(public.golf_sincronizar()->'partidas'->0->'jugadores'->0->>'hcpCampo' = '6.47'
  AND public.golf_sincronizar()->'partidas'->0->'jugadores'->1->>'hcpCampo' IS NULL, 'guarda el handicap de campo sin redondear');
SELECT pg_temp.falla($$SELECT public.golf_crear_partida(p || '{"id":"00000000-0000-0000-0000-0000000000f3","hoyos":[]}') FROM partida$$, '23514', 'partida sin hoyos: rechazada');
SELECT pg_temp.falla($$SELECT public.golf_crear_partida(p || '{"id":"00000000-0000-0000-0000-0000000000f3","hoyos":[{"n":1,"par":4,"hcp":1},{"n":1,"par":4,"hcp":2}]}') FROM partida$$, '23514', 'hoyo repetido: rechazada');
SELECT pg_temp.falla($$SELECT public.golf_crear_partida(p || '{"id":"00000000-0000-0000-0000-0000000000f3","juegos":[]}') FROM partida$$, '23514', 'lista de juegos vacia: rechazada');
SELECT pg_temp.falla($$SELECT public.golf_crear_partida(p || '{"id":"00000000-0000-0000-0000-0000000000f3","juegos":[{"id":"a","formato":"x"},{"id":"a","formato":"y"}]}') FROM partida$$, '23514', 'dos juegos con el mismo id: rechazada');
SELECT pg_temp.falla($$SELECT public.golf_crear_partida(p || '{"id":"00000000-0000-0000-0000-0000000000f3","juegos":[{"id":"a"}]}') FROM partida$$, '23514', 'juego sin formato: rechazada');
SELECT pg_temp.falla($$SELECT public.golf_crear_partida(p || '{"id":"00000000-0000-0000-0000-0000000000f3","juegos":{"id":"a","formato":"x"}}') FROM partida$$, '23514', 'juegos que no es una lista: rechazada');
SELECT pg_temp.falla($$SELECT public.golf_crear_partida(p || jsonb_build_object('id','00000000-0000-0000-0000-0000000000f3','ajustes', jsonb_build_object('x', repeat('a', 5000)))) FROM partida$$, '23514', 'ajustes enormes: rechazada');
SELECT public.golf_crear_partida(p - 'juegos' - 'ajustes' || '{"id":"00000000-0000-0000-0000-0000000000f4"}') FROM partida;
SELECT pg_temp.comprobar((SELECT x->'juegos' IS NULL OR x->>'juegos' IS NULL FROM json_array_elements(public.golf_sincronizar()->'partidas') x WHERE x->>'id' LIKE '%f4'),
  'un movil antiguo sigue creando partidas sin juegos');
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f4', '{"estado":"borrada"}');

SELECT pg_temp.comprobar(pg_temp.apuntar('movil-1', '{"hoyo":10,"version":0,"marca":1,"extra":{"lobo":"solo"}}')->>'version' = '1', 'apunta la eleccion del lobo antes que los golpes');
SELECT pg_temp.comprobar(pg_temp.hoyo(10)->>'golpes' IS NULL AND pg_temp.hoyo(10)->'extra'->>'lobo' = 'solo', 'y vuelve al sincronizar');
SELECT pg_temp.comprobar(pg_temp.apuntar('movil-1', '{"hoyo":10,"golpes":5,"version":1,"marca":2,"extra":{"lobo":"solo"}}')->>'version' = '2', 'despues apunta los golpes');
SELECT pg_temp.comprobar(pg_temp.apuntar('movil-1', '{"hoyo":10,"golpes":5,"version":2,"marca":3,"extra":{"lobo":"solo"}}')->>'version' = '2', 'repetir la subida con el mismo extra no cambia nada');
SELECT pg_temp.comprobar(pg_temp.apuntar('movil-1', '{"hoyo":10,"golpes":5,"version":2,"marca":4,"extra":{"lobo":"ciego"}}')->>'version' = '3', 'cambiar solo el extra es un cambio');
SELECT pg_temp.comprobar(pg_temp.apuntar('movil-1', '{"hoyo":10,"golpes":6,"version":3,"marca":5}')->>'version' = '4'
  AND pg_temp.hoyo(10)->'extra'->>'lobo' = 'ciego', 'un movil antiguo corrige los golpes sin borrar el extra');
SELECT pg_temp.comprobar(pg_temp.apuntar('movil-1', '{"hoyo":10,"golpes":6,"version":4,"marca":6,"extra":{}}')->>'version' = '5'
  AND pg_temp.hoyo(10)->>'extra' IS NULL, 'un extra vacio lo borra');
SELECT pg_temp.falla($$SELECT pg_temp.apuntar('movil-1', jsonb_build_object('hoyo',11,'golpes',4,'version',0,'extra', jsonb_build_object('x', repeat('a', 700))))$$, '23514', 'extra enorme: rechazado');
SELECT pg_temp.falla($$SELECT pg_temp.apuntar('movil-1', '{"hoyo":11,"golpes":4,"version":0,"extra":[1]}')$$, '23514', 'extra que no es un objeto: rechazado');
SELECT pg_temp.falla($$SELECT pg_temp.apuntar('movil-1', '{"hoyo":1,"golpes":4,"version":0}')$$, 'GF006', 'hoyo fuera del recorrido');
SELECT pg_temp.apuntar('movil-1', '{"hoyo":12,"golpes":4,"version":0,"marca":7,"extra":{"bingo":true}}');
RESET ROLE;

-- --- Otro movil: el conflicto trae tambien el extra ---
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(pg_temp.apuntar('movil-2', '{"hoyo":12,"golpes":4,"version":0,"extra":{"bongo":true}}')->'conflicto'->'extra'->>'bingo' = 'true',
  'otro movil con el extra distinto: conflicto con lo guardado');
RESET ROLE;

-- --- Cambios de cabecera ---
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2','{"juegos":[{"id":"z","formato":"golpes"}]}')$$, 'GF003', 'quien no juega no cambia los juegos');
RESET ROLE;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2',
  '{"juegos":[{"id":"a","formato":"stableford"},{"id":"c","formato":"matchplay"}],"ajustes":{"ciegos":0},
    "hcpCampo":{"00000000-0000-0000-0000-00000000000a":7.25},
    "anadir":[{"id":"00000000-0000-0000-0000-00000000000b","indice":20,"barra":null,"hcp":7,"hcpCampo":6.9}]}');
SELECT pg_temp.comprobar(public.golf_sincronizar()->'partidas'->0->'juegos'->1->>'formato' = 'matchplay'
  AND public.golf_sincronizar()->'partidas'->0->'ajustes'->>'ciegos' = '0', 'cambia juegos y ajustes a mitad de partida');
SELECT pg_temp.comprobar(public.golf_sincronizar()->'partidas'->0->'jugadores'->0->>'hcpCampo' = '7.25', 'corrige el handicap de campo');
SELECT pg_temp.comprobar(json_array_length(public.golf_sincronizar()->'partidas'->0->'jugadores') = 3
  AND public.golf_sincronizar()->'partidas'->0->'jugadores'->2->>'id' LIKE '%0b', 'quien llega tarde entra el ultimo');
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2', '{"anadir":[{"id":"00000000-0000-0000-0000-00000000000b","hcp":1}]}');
SELECT pg_temp.comprobar(public.golf_sincronizar()->'partidas'->0->'jugadores'->2->>'hcp' = '7', 'anadir dos veces al mismo no lo duplica ni lo pisa');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2','{"juegos":[]}')$$, '23514', 'no se puede dejar la lista de juegos vacia');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2', jsonb_build_object('anadir',
  (SELECT jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'hcp', 0)) FROM generate_series(1, 10))))$$, 'GF002', 'no se anade a quien no es jugador');
RESET ROLE;
UPDATE public.golf_jugadores SET activo = FALSE WHERE apodo = 'Invitado';
INSERT INTO public.golf_jugadores (id, apodo, activo) VALUES ('00000000-0000-0000-0000-00000000000d', 'De baja', FALSE);
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2','{"anadir":[{"id":"00000000-0000-0000-0000-00000000000d","hcp":0}]}')$$, 'GF002', 'no se anade a quien esta de baja');
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2', '{"estado":"cerrada"}');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2','{"anadir":[{"id":"00000000-0000-0000-0000-0000000000aa","hcp":0}]}')$$, 'GF001', 'a una partida cerrada no se le suma gente');
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2', '{"estado":"en_juego","anadir":[{"id":"00000000-0000-0000-0000-0000000000aa","hcp":3}]}');
SELECT pg_temp.comprobar(json_array_length(public.golf_sincronizar()->'partidas'->0->'jugadores') = 4, 'reabrir y anadir en el mismo cambio si vale');

-- --- Los datos con forma torcida no entran ---
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2','{"juegos":[{"id":"a","formato":"x"},{"id":"b"}]}')$$, '23514', 'juego sin formato');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2','{"juegos":[{"id":"a","formato":{"x":1}}]}')$$, '23514', 'formato que no es un texto');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2','{"juegos":[{"id":"a","formato":"x","quien":"todos"}]}')$$, '23514', 'quien que no es una lista');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2','{"juegos":[{"id":"a","formato":"x","quien":[1,2]}]}')$$, '23514', 'quien con algo que no es un id');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2','{"juegos":[{"id":"a","formato":"x","bandos":["a","b"]}]}')$$, '23514', 'bandos que no son listas');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2','{"juegos":[{"id":"a","formato":"x","bandos":[[1]]}]}')$$, '23514', 'bando con algo que no es un id');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2','{"juegos":[{"id":"a","formato":"x","hcp":{"a":"3"}}]}')$$, '23514', 'golpes a mano que no son numeros');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2','{"juegos":[{"id":"a","formato":"x","pct":"95"}]}')$$, '23514', 'porcentaje que no es un numero');
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f2',
  '{"juegos":[{"id":"a","formato":"stableford","pct":95},{"id":"b","formato":"skins","valor":1.5,"quien":["x"],"bandos":[["x"],["y","z"]],"hcp":{"x":-2},"opciones":{"a":true}}]}');
SELECT pg_temp.comprobar(public.golf_sincronizar()->'partidas'->0->'juegos'->1->>'valor' = '1.5', 'un juego completo y bien formado si entra');
RESET ROLE;
SELECT pg_temp.comprobar(NOT public.golf_hoyos_partida_ok('[{"n":1,"par":4,"hcp":1},{"n":2,"hcp":2}]'), 'hoyo sin par: no vale');
SELECT pg_temp.comprobar(NOT public.golf_hoyos_partida_ok('[{"n":"1","par":"4","hcp":"1"}]'), 'hoyo con textos por numeros: no vale');
SELECT pg_temp.comprobar(NOT public.golf_hoyos_partida_ok(jsonb_build_array(jsonb_build_object('n', 1, 'par', 4, 'hcp', 1, 'x', repeat('a', 2000)))), 'hoyo con relleno: no vale');
SELECT pg_temp.comprobar(public.golf_hoyos_partida_ok((SELECT jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'hcp', n)) FROM generate_series(1, 18) n)), '18 hoyos corrientes si valen');
SELECT pg_temp.comprobar((SELECT antes->'juegos'->1->>'formato' = 'skins' AND antes->'ajustes'->>'unidad' = 'cañas'
  FROM public.golf_historial WHERE despues ? 'juegos' ORDER BY id LIMIT 1), 'los juegos que se cambian quedan en el rastro');
SELECT pg_temp.comprobar((SELECT count(*) = 1 FROM pg_constraint WHERE conrelid = 'public.golf_partidas'::regclass AND pg_get_constraintdef(oid) LIKE '%golf_hoyos%'),
  'la partida tiene una sola regla de hoyos, la nueva');

-- --- Entrar funciona aunque no se pueda escribir (va lo ultimo: no hay vuelta atras) ---
UPDATE public.golf_jugadores SET visto_en = NULL WHERE TRUE;
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SET LOCAL transaction_read_only = on;
SELECT pg_temp.comprobar(public.golf_yo()->>'estado' = 'miembro', 'en solo lectura, entrar sigue funcionando');
ROLLBACK;
