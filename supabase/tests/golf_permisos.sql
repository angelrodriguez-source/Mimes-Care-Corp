-- Pruebas de permisos de MimesGolf. Cada comprobacion que falla aborta.
\set ON_ERROR_STOP 1
BEGIN;

CREATE FUNCTION pg_temp.comprobar(ok BOOLEAN, que TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS NOT TRUE THEN RAISE EXCEPTION 'FALLA: %', que; END IF;
  RAISE NOTICE 'ok  %', que;
END $$;

-- Ejecuta un SQL que TIENE que ser rechazado por permisos
CREATE FUNCTION pg_temp.denegado(q TEXT, que TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE q;
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'ok  %', que;
    RETURN;
  END;
  RAISE EXCEPTION 'FALLA (se permitio): %', que;
END $$;

-- Cuantas filas toca un UPDATE (la RLS filtra en silencio, no da error)
CREATE FUNCTION pg_temp.filas(q TEXT) RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE n INTEGER;
BEGIN EXECUTE q; GET DIAGNOSTICS n = ROW_COUNT; RETURN n; END $$;

CREATE FUNCTION pg_temp.entrar(correo TEXT, metodo TEXT) RETURNS VOID LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object(
    'sub', (SELECT id FROM auth.users WHERE email = correo),
    'amr', json_build_array(json_build_object('method', metodo, 'timestamp', 1)))::text, true);
$$;

INSERT INTO auth.users (email, email_confirmed_at, raw_user_meta_data) VALUES
  ('Admin@Prueba.test', now(), '{"full_name":"Ana Apellido Secreto"}'),
  ('luis@prueba.test',  now(), '{}'),
  ('ajeno@prueba.test', now(), '{}'),
  ('sinverificar@prueba.test', now(), '{}'),
  -- entro con SU Google y despues cambio el correo de la cuenta al de Marta
  ('marta@prueba.test', now(), '{}');
INSERT INTO auth.identities (user_id, provider, identity_data)
  SELECT id, 'google', json_build_object(
    'email', CASE email WHEN 'marta@prueba.test' THEN 'intruso@prueba.test' ELSE email END,
    'email_verified', email <> 'sinverificar@prueba.test')::jsonb
  FROM auth.users;
INSERT INTO public.golf_jugadores (apodo, email, rol) VALUES
  ('Ana', 'admin@prueba.test', 'admin'),
  ('Luis', 'luis@prueba.test', 'jugador'),
  ('Sin', 'sinverificar@prueba.test', 'jugador'),
  ('Marta', 'marta@prueba.test', 'jugador'),
  ('Cunado', NULL, 'jugador');

SELECT pg_temp.comprobar((SELECT p.display_name = 'Ana' FROM public.profiles p JOIN auth.users u USING (id) WHERE u.email = 'Admin@Prueba.test'), 'del nombre de Google solo se guarda el de pila');
SELECT pg_temp.comprobar((SELECT count(*) = 4 FROM public.mimes m JOIN auth.users u ON u.id IN (m.dueno_id, m.cuidador_id) WHERE u.email = 'luis@prueba.test'), 'el alta de Mimes sigue creando sus 4 Mimes');

-- --- Sin sesion ---
SELECT set_config('request.jwt.claims', '', true);
SET LOCAL ROLE anon;
SELECT pg_temp.denegado('SELECT id FROM public.golf_jugadores', 'anon no lee jugadores');
SELECT pg_temp.denegado('SELECT public.golf_yo()', 'anon no llama a golf_yo');
SELECT pg_temp.denegado($$SELECT public.log_pm(gen_random_uuid(),1,'x','x',1)$$, 'anon no llama a log_pm');
SELECT pg_temp.denegado($$SELECT public.create_starter_mime(gen_random_uuid())$$, 'anon no crea Mimes iniciales');
RESET ROLE;

-- --- Registrado en Mimes, pero fuera de la lista ---
SELECT pg_temp.entrar('ajeno@prueba.test', 'oauth');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_yo()->>'estado' = 'no_invitado', 'el ajeno recibe no_invitado');
SELECT pg_temp.comprobar((SELECT count(id) = 0 FROM public.golf_jugadores), 'el ajeno no ve jugadores');
SELECT pg_temp.comprobar((SELECT count(*) = 0 FROM public.golf_admin_jugadores()), 'el ajeno no ve correos');
SELECT pg_temp.denegado($$INSERT INTO public.golf_jugadores (apodo,email) VALUES ('Yo','ajeno@prueba.test')$$, 'el ajeno no se anade solo');
SELECT pg_temp.denegado($$SELECT public.log_pm(gen_random_uuid(),1,'x','x',1)$$, 'un registrado no llama a log_pm');
RESET ROLE;

-- --- Correo de la lista, pero la sesion se abrio con contrasena ---
SELECT pg_temp.entrar('luis@prueba.test', 'password');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_yo()->>'estado' = 'sin_google', 'con contrasena se pide Google');
SELECT pg_temp.comprobar((SELECT count(id) = 0 FROM public.golf_jugadores), 'con contrasena no ve jugadores');
RESET ROLE;

-- --- Correo de Google sin verificar ---
SELECT pg_temp.entrar('sinverificar@prueba.test', 'oauth');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_yo()->>'estado' = 'no_invitado', 'sin verificar no entra');
RESET ROLE;

-- --- Intruso que cambio el correo de su cuenta al de una jugadora ---
SELECT pg_temp.entrar('marta@prueba.test', 'oauth');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_yo()->>'estado' = 'no_invitado', 'cambiar el correo de la cuenta no suplanta a nadie');
RESET ROLE;

-- --- Jugador normal ---
SELECT pg_temp.entrar('luis@prueba.test', 'oauth');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_yo()->>'apodo' = 'Luis', 'Luis entra');
SELECT pg_temp.comprobar((SELECT count(id) = 5 FROM public.golf_jugadores), 'Luis ve a los 5 jugadores');
SELECT pg_temp.denegado('SELECT email FROM public.golf_jugadores', 'Luis no lee correos');
SELECT pg_temp.comprobar((SELECT count(*) = 0 FROM public.golf_admin_jugadores()), 'Luis no ve correos por la funcion');
SELECT pg_temp.denegado($$INSERT INTO public.golf_jugadores (apodo) VALUES ('X')$$, 'Luis no anade jugadores');
SELECT pg_temp.comprobar(pg_temp.filas($$UPDATE public.golf_jugadores SET apodo = 'X'$$) = 0, 'Luis no edita jugadores');
SELECT pg_temp.denegado($$UPDATE public.golf_jugadores SET rol = 'admin'$$, 'Luis no se hace admin');
SELECT pg_temp.denegado('DELETE FROM public.golf_jugadores', 'Luis no borra');
RESET ROLE;

-- --- Admin (su cuenta tiene mayusculas en el correo) ---
SELECT pg_temp.entrar('Admin@Prueba.test', 'oauth');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_yo()->>'rol' = 'admin', 'el admin entra aunque su correo lleve mayusculas');
SELECT pg_temp.comprobar((SELECT count(email) = 4 FROM public.golf_admin_jugadores()), 'el admin ve los correos');
INSERT INTO public.golf_jugadores (apodo, email) VALUES ('Eva', 'eva@prueba.test');
SELECT pg_temp.denegado($$INSERT INTO public.golf_jugadores (apodo,rol) VALUES ('Otro','admin')$$, 'el admin no nombra admins desde la app');
SELECT pg_temp.comprobar(pg_temp.filas($$UPDATE public.golf_jugadores SET activo = false WHERE apodo = 'Ana'$$) = 0, 'el admin no puede darse de baja a si mismo');
SELECT pg_temp.comprobar(pg_temp.filas($$UPDATE public.golf_jugadores SET activo = false WHERE apodo = 'Luis'$$) = 1, 'el admin da de baja a Luis');
RESET ROLE;

SELECT pg_temp.entrar('luis@prueba.test', 'oauth');
SET LOCAL ROLE authenticated;
SELECT pg_temp.comprobar(public.golf_yo()->>'estado' = 'no_invitado', 'Luis, dado de baja, ya no entra');
-- Mimes sigue funcionando tras cerrar log_pm
SELECT pg_temp.comprobar((public.add_points(5, 'cheat', 'prueba')->>'puntos_mimes') IS NOT NULL, 'add_points sigue registrando PM');
RESET ROLE;

ROLLBACK;
