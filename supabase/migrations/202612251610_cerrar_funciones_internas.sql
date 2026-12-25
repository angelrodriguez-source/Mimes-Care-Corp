-- ============================================================
-- v17 — Cierre de dos fugas de Mimes que afectan a la base compartida
--
-- 1) log_pm y create_starter_mime son funciones internas, pero solo se
--    revocaron a PUBLIC. En Supabase anon y authenticated reciben
--    EXECUTE por privilegios por defecto, asi que se podian llamar desde
--    fuera. Las usan otras funciones SECURITY DEFINER, que corren como el
--    propietario y no se ven afectadas.
--
-- 2) Al entrar con Google se guardaba el nombre COMPLETO en profiles, que
--    puede leer cualquier usuario registrado. Los amigos de MimesGolf
--    entran con la misma cuenta: a partir de ahora solo se guarda el
--    nombre de pila. El nombre que alguien escribe al registrarse se
--    respeta, y las filas existentes no se tocan.
-- ============================================================

REVOKE ALL ON FUNCTION public.log_pm(UUID, INTEGER, TEXT, TEXT, INTEGER)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_starter_mime(UUID)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, display_name)
    VALUES (NEW.id, COALESCE(
      NULLIF(btrim(NEW.raw_user_meta_data->>'display_name'), ''),
      NULLIF(split_part(btrim(NEW.raw_user_meta_data->>'full_name'), ' ', 1), ''),
      NULLIF(split_part(btrim(NEW.raw_user_meta_data->>'name'), ' ', 1), ''),
      'Jugador'
    ));

    INSERT INTO public.mimes (dueno_id, nombre, personalidad, color_theme) VALUES
        (NEW.id, 'Aventurero', 'aventurero', 'celeste'),
        (NEW.id, 'Tranquilo', 'tranquilo', 'lila'),
        (NEW.id, 'Pícaro', 'picaro', 'melocoton');

    -- Mime inicial: sin dueno, a cargo del propio jugador
    PERFORM public.create_starter_mime(NEW.id);

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
