-- Partidas de MimesGolf: permisos, subidas repetidas y conflictos.
\set ON_ERROR_STOP 1
BEGIN;
CREATE FUNCTION pg_temp.comprobar(ok BOOLEAN, que TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION 'FALLA: %', que; END IF; RAISE NOTICE 'ok  %', que; END $$;
-- El SQL tiene que fallar con ese codigo de error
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

-- --- Estreno: codigo de prueba en lugar del real ---
DELETE FROM public.golf_estreno;
INSERT INTO public.golf_estreno VALUES (encode(sha256('codigo-de-prueba'), 'hex'));
SELECT pg_temp.entrar('ana@prueba.test', 'password');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_estrenar('codigo-de-prueba','Ana')$$, '42501', 'estreno: con contrasena no vale');
RESET ROLE;
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_estrenar('otro','Ana')$$, 'GF004', 'estreno: codigo malo');
SELECT pg_temp.falla($$SELECT public.golf_estrenar(NULL,'Ana')$$, 'GF004', 'estreno: sin codigo');
SELECT pg_temp.falla($$SELECT * FROM public.golf_estreno$$, '42501', 'estreno: el hash no se lee');
SELECT public.golf_estrenar('codigo-de-prueba', ' Ana ');
SELECT pg_temp.comprobar(public.golf_yo()->>'rol' = 'admin' AND public.golf_yo()->>'apodo' = 'Ana', 'estreno: Ana es admin');
RESET ROLE;
SELECT pg_temp.entrar('ajeno@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_estrenar('codigo-de-prueba','X')$$, 'GF004', 'estreno: solo sirve una vez');
RESET ROLE;

INSERT INTO public.golf_jugadores (id, apodo, email) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'Luis', 'luis@prueba.test'),
  ('00000000-0000-0000-0000-00000000000b', 'Eva', 'eva@prueba.test'),
  ('00000000-0000-0000-0000-00000000000c', 'Invitado', NULL);

-- Una partida de 9 con Luis y el invitado
CREATE TEMP TABLE datos AS SELECT
  (SELECT jsonb_agg(jsonb_build_object('n', n, 'par', 4, 'hcp', n)) FROM generate_series(1, 9) n) AS hoyos;
CREATE TEMP TABLE partida AS SELECT jsonb_build_object(
  'id', '00000000-0000-0000-0000-0000000000f1', 'campo', 'Prueba', 'campoId', '00000000-0000-0000-0000-0000000000c1',
  'fecha', '2026-12-26', 'hoyos', hoyos, 'modalidad', 'stableford', 'porcentaje', 100, 'ligaId', NULL,
  'jugadores', '[{"id":"00000000-0000-0000-0000-00000000000a","indice":18.4,"barra":"Amarillas","hcp":10},
                 {"id":"00000000-0000-0000-0000-00000000000c","indice":null,"barra":null,"hcp":15}]'::jsonb) AS p FROM datos;
GRANT SELECT ON datos, partida TO authenticated, anon;
CREATE FUNCTION pg_temp.apuntar(movil TEXT, hoyo INT, golpes INT, version INT, marca BIGINT DEFAULT 0) RETURNS JSONB LANGUAGE sql AS $$
  SELECT public.golf_apuntar('00000000-0000-0000-0000-0000000000f1', movil, jsonb_build_array(jsonb_build_object(
    'jugador', '00000000-0000-0000-0000-00000000000a', 'hoyo', hoyo, 'golpes', golpes, 'version', version, 'marca', marca))) -> 0 $$;

-- --- Quien no es jugador ---
SET LOCAL ROLE anon;
SELECT pg_temp.falla('SELECT public.golf_sincronizar()', '42501', 'anon no sincroniza');
RESET ROLE;
SELECT pg_temp.entrar('ajeno@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla('SELECT public.golf_sincronizar()', '42501', 'el ajeno no sincroniza');
SELECT pg_temp.falla('SELECT public.golf_crear_partida(p) FROM partida', '42501', 'el ajeno no crea partidas');
SELECT pg_temp.falla($$SELECT public.golf_crear_invitado(gen_random_uuid(),'X')$$, '42501', 'el ajeno no crea invitados');
SELECT pg_temp.falla($$SELECT public.golf_guardar_campo('{}')$$, '42501', 'el ajeno no guarda campos');
SELECT pg_temp.falla($$SELECT public.golf_guardar_liga('{}')$$, '42501', 'el ajeno no guarda ligas');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida(gen_random_uuid(),'{}')$$, '42501', 'el ajeno no edita partidas');
SELECT pg_temp.falla($$SELECT public.golf_apuntar(gen_random_uuid(),'m','[]')$$, '42501', 'el ajeno no apunta');
SELECT pg_temp.falla($$SELECT public.golf_abrir_partida(gen_random_uuid(),gen_random_uuid())$$, '42501', 'funcion interna cerrada');
SELECT pg_temp.falla('SELECT * FROM public.golf_' || t, '42501', 'tabla cerrada: ' || t)
  FROM unnest(ARRAY['campos','ligas','partidas','partida_jugadores','golpes','historial']) t;
RESET ROLE;

-- --- Luis crea y apunta ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_guardar_campo(jsonb_build_object('id','00000000-0000-0000-0000-0000000000c1','nombre','Prueba','hoyos',hoyos)) FROM datos;
SELECT public.golf_crear_invitado('00000000-0000-0000-0000-00000000000d', 'Primo');
SELECT public.golf_crear_invitado('00000000-0000-0000-0000-00000000000a', 'Pisado');
SELECT pg_temp.comprobar((SELECT count(*) FILTER (WHERE apodo = 'Primo') = 1 AND count(*) FILTER (WHERE apodo = 'Pisado') = 0 FROM public.golf_jugadores), 'crea un invitado y no pisa a un jugador');
SELECT pg_temp.falla($$SELECT public.golf_guardar_campo(jsonb_build_object('id',gen_random_uuid(),'nombre','X','hoyos','[{"n":1,"par":4,"hcp":1}]'::jsonb))$$, '23514', 'campo con 1 hoyo: rechazado');
SELECT pg_temp.falla($$SELECT public.golf_guardar_campo(jsonb_build_object('id',gen_random_uuid(),'nombre','X','hoyos',
  (SELECT jsonb_agg(jsonb_build_object('n',n,'par',4,'hcp',1)) FROM generate_series(1,9) n)))$$, '23514', 'campo con handicaps repetidos: rechazado');
SELECT public.golf_crear_partida(p) FROM partida;
SELECT public.golf_crear_partida(p) FROM partida;
SELECT pg_temp.comprobar(json_array_length(public.golf_sincronizar()->'partidas') = 1, 'subir dos veces la partida no la duplica');
SELECT pg_temp.comprobar((SELECT (j->>'indice')::numeric = 18.4 FROM json_array_elements(public.golf_sincronizar()->'jugadores') j WHERE j->>'apodo' = 'Luis'), 'el indice usado queda para la proxima');
SELECT pg_temp.comprobar(public.golf_sincronizar()::text NOT LIKE '%@prueba.test%', 'sincronizar no lleva correos');

SELECT pg_temp.comprobar(pg_temp.apuntar('movil-1', 1, 5, 0)->>'version' = '1', 'apunta un 5');
SELECT pg_temp.comprobar(pg_temp.apuntar('movil-1', 1, 5, 0)->>'version' = '1', 'repetir la subida no cambia nada');
SELECT pg_temp.comprobar(pg_temp.apuntar('movil-1', 1, 6, 0)->>'version' = '2', 'si se perdio la respuesta, el mismo movil puede corregir');
SELECT pg_temp.apuntar('movil-1', 3, 5, 0, 10), pg_temp.apuntar('movil-1', 3, 6, 0, 11), pg_temp.apuntar('movil-1', 3, 5, 0, 10);
SELECT pg_temp.comprobar((SELECT g->>'golpes' = '6' FROM json_array_elements(public.golf_sincronizar()->'partidas'->0->'golpes') g WHERE g->>'hoyo' = '3'), 'una subida atrasada no deshace la correccion');
SELECT pg_temp.apuntar('movil-1', 3, 6, 0, 13), pg_temp.apuntar('movil-1', 3, 7, 0, 12);
SELECT pg_temp.comprobar((SELECT g->>'golpes' = '6' FROM json_array_elements(public.golf_sincronizar()->'partidas'->0->'golpes') g WHERE g->>'hoyo' = '3'), 'ni aunque se vuelva al valor que ya habia');
SELECT pg_temp.falla($$SELECT pg_temp.apuntar('movil-1', 12, 5, 0)$$, 'GF006', 'hoyo que no se juega');
SELECT pg_temp.falla($$SELECT pg_temp.apuntar('movil-1', 2, 99, 0)$$, '23514', '99 golpes: rechazado');
RESET ROLE;

-- --- Otro movil ---
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(pg_temp.apuntar('movil-2', 1, 4, 0)->'conflicto'->>'golpes' = '6', 'otro movil con dato viejo: conflicto con lo guardado');
SELECT pg_temp.comprobar(pg_temp.apuntar('movil-2', 1, 4, 0)->'conflicto'->>'por' = 'Luis', 'el conflicto dice quien lo puso');
SELECT pg_temp.comprobar(pg_temp.apuntar('movil-2', 1, 4, 2)->>'version' = '3', 'habiendo visto la ultima version, puede corregir');
RESET ROLE;
SELECT pg_temp.comprobar((SELECT count(*) = 2 AND max(antes->>'golpes') = '6' FROM public.golf_historial WHERE antes->>'hoyo' = '1'), 'las correcciones dejan rastro');

-- --- Eva es del grupo pero no juega esta ---
SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(json_array_length(public.golf_sincronizar()->'partidas') = 1, 'Eva ve la partida');
SELECT pg_temp.falla($$SELECT pg_temp.apuntar('movil-3', 1, 3, 3)$$, 'GF003', 'Eva no apunta en una partida ajena');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f1','{"estado":"borrada"}')$$, 'GF003', 'Eva no la borra');
SELECT public.golf_crear_partida(p || '{"campo":"Robada"}') FROM partida;
SELECT pg_temp.comprobar(public.golf_sincronizar()->'partidas'->0->>'campo' = 'Prueba', 'reutilizar el id no pisa la partida de otro');
RESET ROLE;

-- --- Cerrar, corregir handicap, borrar ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f1', '{"estado":"cerrada","hcp":{"00000000-0000-0000-0000-00000000000a":12}}');
SELECT pg_temp.comprobar(public.golf_sincronizar()->'partidas'->0->'jugadores'->0->>'hcp' = '12', 'corrige los golpes recibidos');
SELECT pg_temp.falla($$SELECT pg_temp.apuntar('movil-1', 1, 3, 3)$$, 'GF001', 'cerrada no se apunta');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f1','{"estado":"rota"}')$$, '23514', 'estado inventado: rechazado');
SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f1', '{"estado":"borrada"}');
SELECT pg_temp.comprobar(json_array_length(public.golf_sincronizar()->'partidas') = 0, 'borrada no aparece');
SELECT pg_temp.comprobar(public.golf_sincronizar(now() - interval '1 hour')->'partidas'->0->>'estado' = 'borrada', 'los otros moviles se enteran del borrado');
SELECT pg_temp.falla($$SELECT public.golf_editar_partida('00000000-0000-0000-0000-0000000000f1','{"estado":"en_juego"}')$$, 'GF002', 'borrada no se recupera');
ROLLBACK;
