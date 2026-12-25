-- La API de Supabase rechaza DELETE y UPDATE sin WHERE (extension safeupdate),
-- y un Postgres normal no. Se buscan en el codigo de todas las funciones.
\set ON_ERROR_STOP 1
DO $$
DECLARE v_malas TEXT;
BEGIN
  SELECT string_agg(DISTINCT p.proname, ', ') INTO v_malas
  FROM pg_proc p,
       regexp_split_to_table(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), ';') AS sentencia
  WHERE p.pronamespace = 'public'::regnamespace
    AND sentencia ~* '\m(DELETE\s+FROM|UPDATE)\s+(public\.)?\w+(\s+\w+)?\s*(SET\M|$)'
    AND sentencia !~* '\mDO\s+UPDATE\M'
    AND sentencia !~* '\mWHERE\M';
  IF v_malas IS NOT NULL THEN
    RAISE EXCEPTION 'FALLA: DELETE o UPDATE sin WHERE en: %', v_malas;
  END IF;
  RAISE NOTICE 'ok  ninguna funcion borra o actualiza sin WHERE';
END $$;
