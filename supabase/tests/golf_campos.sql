-- v23 de MimesGolf: los campos dicen quien los toca, se retiran los repetidos y los greens se ponen de golpe.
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
-- El campo tal como llega en la sincronizacion
CREATE FUNCTION pg_temp.campo(id TEXT) RETURNS JSON LANGUAGE sql AS $$
  SELECT c FROM json_array_elements(public.golf_sincronizar() -> 'campos') c WHERE c ->> 'id' = id $$;
CREATE FUNCTION pg_temp.tarjeta(id TEXT, nombre TEXT, par INTEGER DEFAULT 4) RETURNS JSONB LANGUAGE sql AS $$ SELECT jsonb_build_object(
  'id', id, 'nombre', nombre, 'lat', 43.5358, 'lon', -6.9535, 'barras', '[{"nombre":"Amarillas","valor":68.2,"slope":120}]'::jsonb,
  'hoyos', (SELECT jsonb_agg(jsonb_build_object('n', n, 'par', par, 'hcp', n) ORDER BY n) FROM generate_series(1, 9) n)) $$;

INSERT INTO auth.users (email, email_confirmed_at)
  SELECT e || '@prueba.test', now() FROM unnest(ARRAY['ana','luis','eva','ajeno']) e;
INSERT INTO auth.identities SELECT id, 'google', json_build_object('email', email, 'email_verified', true)::jsonb FROM auth.users;
INSERT INTO public.golf_jugadores (id, apodo, email, rol) VALUES
  ('00000000-0000-0000-0000-0000000000aa', 'Ana', 'ana@prueba.test', 'admin'),
  ('00000000-0000-0000-0000-00000000000a', 'Luis', 'luis@prueba.test', 'jugador'),
  ('00000000-0000-0000-0000-00000000000b', 'Eva', 'eva@prueba.test', 'jugador');
-- Un campo de antes de esta version: sin fecha de alta ni ultimo editor
INSERT INTO public.golf_campos (id, nombre, hoyos, creado_por)
  SELECT '00000000-0000-0000-0000-0000000000c0', 'De antes', pg_temp.tarjeta('x', 'x') -> 'hoyos', '00000000-0000-0000-0000-00000000000b';

-- --- Nadie de fuera ---
SELECT pg_temp.salir();
SET LOCAL ROLE anon;
SELECT pg_temp.falla($$SELECT public.golf_poner_greens(gen_random_uuid(), '{"1":[40,-3]}')$$, '42501', 'anon no pone greens');
SELECT pg_temp.falla($$SELECT public.golf_retirar_campo(gen_random_uuid(), TRUE)$$, '42501', 'ni retira campos');
SELECT pg_temp.falla($$SELECT public.golf_historial_campo(gen_random_uuid())$$, '42501', 'ni ve su historial');
SELECT pg_temp.falla($$SELECT count(*) FROM public.golf_campos_historial$$, '42501', 'ni lee la tabla del historial');
RESET ROLE;
SELECT pg_temp.entrar('ajeno@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c0', '{"1":[40,-3]}')$$, '42501', 'quien no es jugador no pone greens');
SELECT pg_temp.falla($$SELECT public.golf_retirar_campo('00000000-0000-0000-0000-0000000000c0', TRUE)$$, '42501', 'ni retira');
SELECT pg_temp.falla($$SELECT public.golf_historial_campo('00000000-0000-0000-0000-0000000000c0')$$, '42501', 'ni ve el historial');
SELECT pg_temp.falla($$SELECT public.golf_campo_apuntar('00000000-0000-0000-0000-0000000000c0', '00000000-0000-0000-0000-00000000000a', 'creado')$$, '42501', 'ni escribe en el historial por su cuenta');
SELECT pg_temp.falla($$SELECT public.golf_greens_ok('{}')$$, '42501', 'ni usa la comprobacion interna');
SELECT pg_temp.falla($$INSERT INTO public.golf_campos_historial (campo_id, por, que) VALUES ('00000000-0000-0000-0000-0000000000c0', '00000000-0000-0000-0000-00000000000a', 'creado')$$, '42501', 'ni escribe en la tabla');
RESET ROLE;

-- --- Quien lo crea y quien lo toca ---
SELECT pg_temp.entrar('luis@prueba.test');
SET LOCAL ROLE authenticated;
SELECT pg_temp.falla($$SELECT public.golf_campo_apuntar('00000000-0000-0000-0000-0000000000c0', '00000000-0000-0000-0000-00000000000a', 'creado')$$, '42501', 'un jugador tampoco escribe en el historial a mano');
SELECT pg_temp.comprobar(pg_temp.campo('00000000-0000-0000-0000-0000000000c0') ->> 'editadoPor' = '00000000-0000-0000-0000-00000000000b'
  AND pg_temp.campo('00000000-0000-0000-0000-0000000000c0') ->> 'creadoEn' IS NULL
  AND (pg_temp.campo('00000000-0000-0000-0000-0000000000c0') ->> 'retirado')::boolean IS FALSE,
  'un campo de antes sale con quien lo creo como ultimo editor, sin fecha de alta y sin retirar');

SELECT public.golf_guardar_campo(pg_temp.tarjeta('00000000-0000-0000-0000-0000000000c1', 'Castropol'));
SELECT pg_temp.comprobar(pg_temp.campo('00000000-0000-0000-0000-0000000000c1') ->> 'creadoPor' = '00000000-0000-0000-0000-00000000000a'
  AND pg_temp.campo('00000000-0000-0000-0000-0000000000c1') ->> 'editadoPor' = '00000000-0000-0000-0000-00000000000a'
  AND pg_temp.campo('00000000-0000-0000-0000-0000000000c1') ->> 'creadoEn' IS NOT NULL, 'el campo nuevo dice quien lo creo y cuando');
SELECT pg_temp.comprobar(public.golf_historial_campo('00000000-0000-0000-0000-0000000000c1') -> 0 ->> 'que' = 'creado'
  AND json_array_length(public.golf_historial_campo('00000000-0000-0000-0000-0000000000c1')) = 1, 'y queda apuntado en su historial');
RESET ROLE;

SELECT pg_temp.entrar('eva@prueba.test');
SET LOCAL ROLE authenticated;
-- Guardar sin cambiar nada (lo que hace un movil que reenvia): ni rastro ni cambio de editor
SELECT public.golf_guardar_campo(pg_temp.tarjeta('00000000-0000-0000-0000-0000000000c1', 'Castropol'));
SELECT pg_temp.comprobar(pg_temp.campo('00000000-0000-0000-0000-0000000000c1') ->> 'editadoPor' = '00000000-0000-0000-0000-00000000000a'
  AND json_array_length(public.golf_historial_campo('00000000-0000-0000-0000-0000000000c1')) = 1, 'guardar lo mismo no cambia el editor ni deja rastro');
SELECT public.golf_guardar_campo(pg_temp.tarjeta('00000000-0000-0000-0000-0000000000c1', 'Golf de Castropol', 5));
SELECT pg_temp.comprobar(pg_temp.campo('00000000-0000-0000-0000-0000000000c1') ->> 'editadoPor' = '00000000-0000-0000-0000-00000000000b'
  AND pg_temp.campo('00000000-0000-0000-0000-0000000000c1') ->> 'creadoPor' = '00000000-0000-0000-0000-00000000000a'
  AND pg_temp.campo('00000000-0000-0000-0000-0000000000c1') ->> 'nombre' = 'Golf de Castropol', 'cuando otra lo corrige, es ella la ultima editora y el creador sigue siendo el');
SELECT pg_temp.comprobar(h -> 0 ->> 'que' = 'tarjeta' AND h -> 0 ->> 'por' = '00000000-0000-0000-0000-00000000000b'
  AND h -> 0 -> 'detalle' ->> 'nombre' = 'Castropol' AND h -> 0 -> 'detalle' -> 'hoyos' -> 0 ->> 'par' = '4'
  AND h -> 1 ->> 'que' = 'creado', 'el historial guarda la tarjeta de antes, de lo ultimo a lo primero')
  FROM public.golf_historial_campo('00000000-0000-0000-0000-0000000000c1') h;
-- Un movil con una version anterior no manda el sitio: no se pierde
SELECT public.golf_guardar_campo(pg_temp.tarjeta('00000000-0000-0000-0000-0000000000c1', 'Golf de Castropol', 5) - 'lat' - 'lon');
SELECT pg_temp.comprobar((pg_temp.campo('00000000-0000-0000-0000-0000000000c1') ->> 'lat')::numeric = 43.5358, 'guardar sin sitio no borra el sitio');

-- --- Greens de golpe ---
SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c1', '{"1":[43.535812345,-6.953512345],"2":[43.5361,-6.9541],"9":[43.5349,-6.9528]}');
SELECT pg_temp.comprobar(pg_temp.campo('00000000-0000-0000-0000-0000000000c1') -> 'greens' -> '1' ->> 0 = '43.53581'
  AND pg_temp.campo('00000000-0000-0000-0000-0000000000c1') -> 'greens' -> '9' ->> 1 = '-6.95280', 'pone varios greens a la vez, con cinco decimales');
SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c1', '{"2":null,"3":[43.5371,-6.9551]}');
SELECT pg_temp.comprobar(g -> '2' IS NULL AND g -> '3' IS NOT NULL AND g -> '1' IS NOT NULL AND g -> '9' IS NOT NULL,
  'borra el que va a null, pone el nuevo y deja los demas')
  FROM (SELECT pg_temp.campo('00000000-0000-0000-0000-0000000000c1') -> 'greens' AS g) x;
SELECT public.golf_marcar_green('00000000-0000-0000-0000-0000000000c1', 4, 43.5381, -6.9561);
SELECT pg_temp.comprobar(h -> 0 ->> 'que' = 'greens' AND (h -> 0 -> 'detalle' -> 'hoyos')::jsonb = '[1, 2, 3, 4, 9]' AND h -> 1 ->> 'que' <> 'greens',
  'los greens que va tocando el mismo jugador se juntan en un solo apunte, con todos los hoyos')
  FROM public.golf_historial_campo('00000000-0000-0000-0000-0000000000c1') h;
-- Reenviar lo mismo, o borrar uno que no estaba: ni rastro
SELECT public.golf_marcar_green('00000000-0000-0000-0000-0000000000c1', 4, 43.5381, -6.9561);
SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c1', '{"17":null,"3":[43.5371,-6.9551]}');
SELECT pg_temp.comprobar((h -> 0 -> 'detalle' -> 'hoyos')::jsonb = '[1, 2, 3, 4, 9]', 'reenviar los mismos greens no apunta nada')
  FROM public.golf_historial_campo('00000000-0000-0000-0000-0000000000c1') h;
SELECT pg_temp.falla($$SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c1', '{}')$$, '22023', 'greens vacios');
SELECT pg_temp.falla($$SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c1', '[]')$$, '22023', 'greens que no son un objeto');
SELECT pg_temp.falla($$SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c1', '{"19":[43,-6]}')$$, '22023', 'green de un hoyo imposible');
SELECT pg_temp.falla($$SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c1', '{"0":null}')$$, '22023', 'ni para borrarlo');
SELECT pg_temp.falla($$SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c1', '{"1":[143,-6]}')$$, '22023', 'green fuera del mapa');
SELECT pg_temp.falla($$SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c1', '{"1":[43]}')$$, '22023', 'green con media posicion');
SELECT pg_temp.falla($$SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c1', '{"1":["43","-6"]}')$$, '22023', 'green con texto');
SELECT pg_temp.falla($$SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c1', '{"1":[null,-6]}')$$, '22023', 'green con un hueco');
SELECT pg_temp.falla($$SELECT public.golf_poner_greens('00000000-0000-0000-0000-0000000000c1', '{"1":{"lat":43}}')$$, '22023', 'green que no es un punto');
SELECT pg_temp.falla($$SELECT public.golf_poner_greens(gen_random_uuid(), '{"1":[43,-6]}')$$, 'GF002', 'greens de un campo que no existe');

-- --- Retirar el repetido ---
SELECT public.golf_guardar_campo(pg_temp.tarjeta('00000000-0000-0000-0000-0000000000c2', 'Castropol otra vez'));
SELECT pg_temp.falla($$SELECT public.golf_retirar_campo('00000000-0000-0000-0000-0000000000c1', TRUE)$$, 'GF003', 'no retira el campo que creo otro');
SELECT public.golf_retirar_campo('00000000-0000-0000-0000-0000000000c2', TRUE);
SELECT pg_temp.comprobar((pg_temp.campo('00000000-0000-0000-0000-0000000000c2') ->> 'retirado')::boolean
  AND (pg_temp.campo('00000000-0000-0000-0000-0000000000c1') ->> 'retirado')::boolean IS FALSE, 'quien lo creo lo retira, y sigue viajando marcado como retirado');
SELECT public.golf_retirar_campo('00000000-0000-0000-0000-0000000000c2', TRUE);
SELECT pg_temp.comprobar(json_array_length(public.golf_historial_campo('00000000-0000-0000-0000-0000000000c2')) = 2, 'retirarlo dos veces no apunta dos veces');
SELECT pg_temp.falla($$SELECT public.golf_retirar_campo(gen_random_uuid(), TRUE)$$, 'GF002', 'retirar un campo que no existe');
RESET ROLE;

UPDATE public.golf_campos SET actualizado_en = '2026-01-05T00:00:00Z' WHERE id = '00000000-0000-0000-0000-0000000000c2';
SELECT pg_temp.entrar('ana@prueba.test');
SET LOCAL ROLE authenticated;
-- Los greens que reenvia otro jugador sin cambiar nada no lo ponen a su nombre
SELECT public.golf_marcar_green('00000000-0000-0000-0000-0000000000c1', 4, 43.5381, -6.9561);
SELECT pg_temp.comprobar(pg_temp.campo('00000000-0000-0000-0000-0000000000c1') ->> 'editadoPor' <> '00000000-0000-0000-0000-0000000000aa', 'un green reenviado sin cambios no cambia quien lo toco por ultima vez');
SELECT public.golf_marcar_green('00000000-0000-0000-0000-0000000000c1', 5, 43.5391, -6.9571);
SELECT pg_temp.comprobar(pg_temp.campo('00000000-0000-0000-0000-0000000000c1') ->> 'editadoPor' = '00000000-0000-0000-0000-0000000000aa'
  AND h -> 0 ->> 'por' = '00000000-0000-0000-0000-0000000000aa' AND (h -> 0 -> 'detalle' -> 'hoyos')::jsonb = '[5]' AND h -> 1 ->> 'que' = 'greens',
  'el green que marca otro jugador si, con su propio apunte')
  FROM public.golf_historial_campo('00000000-0000-0000-0000-0000000000c1') h;
SELECT public.golf_retirar_campo('00000000-0000-0000-0000-0000000000c2', FALSE);
SELECT pg_temp.comprobar((pg_temp.campo('00000000-0000-0000-0000-0000000000c2') ->> 'retirado')::boolean IS FALSE
  AND public.golf_historial_campo('00000000-0000-0000-0000-0000000000c2') -> 0 ->> 'que' = 'recuperado', 'un administrador lo recupera aunque no sea suyo');
SELECT pg_temp.comprobar((pg_temp.campo('00000000-0000-0000-0000-0000000000c2') ->> 'editadoEn')::timestamptz = '2026-01-05T00:00:00Z'
  AND pg_temp.campo('00000000-0000-0000-0000-0000000000c2') ->> 'editadoPor' <> '00000000-0000-0000-0000-0000000000aa',
  'retirar y recuperar no cuenta como cambio de la tarjeta: ni fecha ni autor');
SELECT public.golf_retirar_campo('00000000-0000-0000-0000-0000000000c1', TRUE);
SELECT pg_temp.comprobar((pg_temp.campo('00000000-0000-0000-0000-0000000000c1') ->> 'retirado')::boolean, 'y retira el de cualquiera');
-- Una partida en un campo retirado sigue ahi, con su campo
SELECT public.golf_crear_partida(jsonb_build_object(
  'id', '00000000-0000-0000-0000-0000000000d1', 'campo', 'Golf de Castropol', 'campoId', '00000000-0000-0000-0000-0000000000c1',
  'fecha', '2026-12-30', 'modalidad', 'stableford', 'porcentaje', 95, 'ligaId', NULL, 'juegos', '[{"id":"a","formato":"stableford","valor":2}]'::jsonb, 'ajustes', '{}'::jsonb,
  'hoyos', pg_temp.tarjeta('x', 'x') -> 'hoyos',
  'jugadores', '[{"id":"00000000-0000-0000-0000-0000000000aa","indice":12,"barra":"Amarillas","hcp":12,"hcpCampo":12}]'::jsonb));
SELECT pg_temp.comprobar((SELECT p ->> 'campoId' FROM json_array_elements(public.golf_sincronizar() -> 'partidas') p) = '00000000-0000-0000-0000-0000000000c1',
  'en un campo retirado se puede seguir jugando: nada se borra');
RESET ROLE;

-- --- El historial no crece sin fin ---
SELECT public.golf_campo_apuntar('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000a', 'greens', jsonb_build_object('hoyos', jsonb_build_array(n % 18 + 1)))
  FROM generate_series(1, 60) n;
SELECT pg_temp.comprobar((SELECT count(*) FILTER (WHERE que = 'greens') = 20 AND count(*) FILTER (WHERE que = 'creado') = 1
    AND count(*) FILTER (WHERE que IN ('retirado', 'recuperado')) = 2
  FROM public.golf_campos_historial WHERE campo_id = '00000000-0000-0000-0000-0000000000c2'),
  'de los greens se guardan los ultimos 20 apuntes, y no echan del historial el alta ni lo demas');
SELECT public.golf_campo_apuntar('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000a', 'tarjeta', jsonb_build_object('nombre', 'v' || n))
  FROM generate_series(1, 60) n;
SELECT pg_temp.comprobar((SELECT count(*) FILTER (WHERE que NOT IN ('greens', 'creado')) = 40 AND count(*) FILTER (WHERE que = 'creado') = 1
    AND count(*) FILTER (WHERE que = 'greens') = 20 AND bool_or(detalle ->> 'nombre' = 'v60') AND NOT bool_or(detalle ->> 'nombre' = 'v1')
  FROM public.golf_campos_historial WHERE campo_id = '00000000-0000-0000-0000-0000000000c2'),
  'de lo demas, los ultimos 40; el alta no se borra nunca');
SELECT pg_temp.comprobar((SELECT count(*) FROM public.golf_campos_historial WHERE campo_id = '00000000-0000-0000-0000-0000000000c1') > 3, 'sin tocar el de los demas');

-- --- Todo cerrado por defecto ---
SELECT pg_temp.comprobar(NOT EXISTS (
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname IN ('golf_greens_ok', 'golf_campo_apuntar')
    AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))),
  'las funciones internas no las ejecuta nadie de fuera');
SELECT pg_temp.comprobar(NOT EXISTS (
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname IN ('golf_poner_greens', 'golf_retirar_campo', 'golf_historial_campo', 'golf_guardar_campo', 'golf_marcar_green')
    AND has_function_privilege('anon', p.oid, 'EXECUTE')), 'y las de campos, nadie sin sesion');
SELECT pg_temp.comprobar((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.golf_campos_historial'::regclass), 'la tabla del historial tiene RLS');
SELECT pg_temp.comprobar(NOT has_sequence_privilege('anon', 'public.golf_campos_historial_id_seq', 'USAGE')
  AND NOT has_sequence_privilege('authenticated', 'public.golf_campos_historial_id_seq', 'USAGE'), 'y su contador tampoco se toca desde fuera');
ROLLBACK;
