# 09 - MimesGolf: plan y flujo de desarrollo

App privada para un grupo de amigos: apuntar las partidas de golf que juegan
juntos, montar ligas y guardar el detalle de los golpes. Sin uso comercial.
Es la portada del sitio; Mimes Care Corp queda como acceso secundario, abajo.

El plan paso una revision adversarial doble (seguridad y producto) el
2026-12-25. Lo que cambio por ella esta marcado con [R].

## Restricciones

- GitHub Pages + Supabase free tier, coste 0.
- **El repo es publico**: ni correos ni nombres reales en codigo, migraciones, pruebas o logs.
- Solo entran los correos que decida el administrador.
- Se usa en el campo: movil, sol, una mano, cobertura mala.
- El usuario trabaja desde el movil y no revisa codigo.

## Decisiones

1. **Una sola SPA**, con el golf aislado en `mimes-app/src/golf/`.
   Rutas: `/` portada, `/golf/*` privado, `/mimes/*` el juego. Las rutas viejas redirigen.
2. **Mismo proyecto de Supabase.** Tablas con prefijo `golf_` y GRANT explicito
   (obligatorio desde el 2026-10-30). Escribir siempre
   `REVOKE ... FROM PUBLIC, anon, authenticated`: revocar solo a PUBLIC no cierra nada. [R]
3. **Jugador y acceso son cosas distintas.** [R] `golf_jugadores` tiene id propio y
   correo opcional. Sin correo es un invitado al que otro le apunta. Las partidas
   apuntaran al id, asi que cambiar de correo no rompe el historial. Nadie se borra: se da de baja.
4. **Solo se entra con Google.** [R] Con contrasena, alguien podria registrarse con el
   correo de un amigo y esperar a que confirme el enlace. `golf_mi_id()` exige sesion
   OAuth y compara el correo que dio Google (`auth.identities`), nunca `auth.users.email`,
   que el usuario puede cambiar. Requiere que Google siga
   siendo el unico proveedor OAuth del proyecto.
5. **Los correos solo los ve el admin**; el resto ve apodos. El admin no puede darse de
   baja a si mismo ni nombrar otros admins desde la app: no se queda fuera por error.
6. **El registro de Mimes sigue abierto.** La lista solo cierra el golf. Cada golfista
   nuevo recibe tambien sus Mimes, porque la cuenta es la misma.
7. **La app abre sin cobertura.** [R] La ultima identidad confirmada se guarda en el
   movil y el service worker descarga MimesGolf entero. Sin esto, con la sesion caducada
   y sin red tardaba unos 51 s y acababa en el login.

## Fases

**F0 Esqueleto (hecho).** Portada, acceso por lista, gestion de jugadores, arranque
sin cobertura, CI con pruebas de permisos.

**F1 Apuntar una partida.** Guardando primero en el movil desde el primer dia [R]:
anadirlo despues obligaria a rehacer ids, guardado y errores.
- Campo → recorrido → barra. Cada barra con slope y valor de campo, por sexo y para 18/9 hoyos. [R]
- Al empezar se copia en la partida el par y handicap de cada hoyo y, por jugador, su
  indice, barra, slope, valor de campo y golpes recibidos. Si luego cambian, las partidas viejas no. [R]
- Hoyo con tres estados: pendiente, golpes o raya. [R]
- Un anotador por grupo, que se puede traspasar. Reabrir una tarjeta deja rastro. [R]
- Los puntos se calculan siempre a partir de los golpes; no se guardan.
- **Copia de seguridad antes de la primera partida real** [R]: el free tier no tiene
  backups. Exportar desde la app, y volcado periodico fuera de este repo (es publico).

**F2 En vivo.** Varios anotadores a la vez, con aviso si dos apuntan distinto.

**F3 Ligas.** Temporada, clasificacion, modalidades.

**F4 Detalle de golpes y estadisticas.**

## Preguntas abiertas (bloquean F1)

1. Que app usan ahora, que les gusta y que les desespera de ella.
2. A que juegan: Stableford, medal, match, parejas. Handicap entero o al 95 %.
3. Quien lleva la tarjeta: uno por todos, cada uno la suya o se marcan entre ellos.
4. Cuantos salen, en cuantos grupos, y si vienen invitados.
5. En que campos, desde que barras, y si hacen a menudo solo 9 hoyos.

## Flujo de desarrollo

1. El usuario cuenta lo que quiere y se escribe aqui como criterios comprobables.
2. Se trabaja en una rama. CI pasa los tests en cada push y no publica nada.
3. Tests obligatorios donde equivocarse sale caro: calculo de resultados (Vitest) y
   permisos (`scripts/test-db.sh`, contra un Postgres que imita los privilegios de Supabase).
4. Revision adversarial, por un agente que no ha escrito el codigo, solo si el cambio
   toca permisos, migraciones o sincronizacion. [R] Para el resto es ceremonia.
5. Antes de ensenarlo: recorrido en un navegador movil, incluido el modo avion.
6. Capturas al usuario. Cuando dice "publica", va a `main`.
7. En `main`: tests → migraciones → frontend. Si algo falla, no se publica.
   Las migraciones solo anaden, porque hay moviles con la version anterior abierta. [R]
8. No se publica en dia de partida. [R]

## Puesta en marcha: primer administrador

Una sola vez, en Supabase > SQL Editor, despues de publicar:

```sql
INSERT INTO public.golf_jugadores (apodo, email, rol)
VALUES ('TU APODO', lower('TU-CORREO-DE-GOOGLE'), 'admin');
```

A partir de ahi, el resto se anade desde Jugadores.
