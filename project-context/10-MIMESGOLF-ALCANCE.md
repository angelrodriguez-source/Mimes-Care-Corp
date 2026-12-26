# 10 - MimesGolf: alcance de la definicion funcional completa

El 2026-12-25 el usuario entrego una definicion funcional completa («App de golf
completa») y pidio construirla por rondas: crear, revisar (diseño, jugabilidad,
conexiones, seguridad) y volver a empezar. Puede publicarse sin preguntar si pasa todas
las pruebas y no se pierde nada de lo ya apuntado.

Este archivo es la memoria de ese trabajo: que pide el documento, que se ha hecho y que
no cabe. **Actualizarlo al acabar cada ronda.** El documento original no se copia al repo
(lleva nombre real y el repo es publico).

Estados: ✅ hecho · 🔨 en curso · ⏭ despues · ✖ no cabe (motivo)

## Decisiones de base

- Sigue siendo una PWA en GitHub Pages + Supabase free, privada, con lista de correos
  que solo gestiona el administrador. «Jugar sin cuenta» = invitados que apunta otro.
- **Modulo de administrador solo para el admin**: correos permitidos (con el correo
  basta), altas, bajas, quien ha entrado ya. Cada jugador completa y ajusta su perfil.
- Modelo: una partida lleva **varios juegos** (`juegos` JSONB) sobre la misma tarjeta.
  Cada golpe se apunta una vez; el motor (`logica/motor/`) calcula todos los juegos.
- Lo que un juego necesita ademas de los golpes (pareja del lobo, bingo-bango-bongo,
  concursos, borrones) viaja en `golf_golpes.extra` y hereda versiones y conflictos.
- Formatos de una sola bola por equipo: la tarjeta es por equipos y el resultado se
  guarda en la fila del primer miembro. No cuentan para estadisticas individuales.
- Handicap: por jugador se guarda el handicap de campo sin redondear (`hcp_campo`) y
  cada juego aplica su porcentaje WHS, visible y editable. `hcp` sigue siendo los golpes
  del juego principal (ligas y estadisticas).
- Migraciones solo aditivas: hay moviles con la version anterior abierta.
- Nombres «Borron» y «Multiplicador»: provisionales del documento, se usan tal cual.

## Principios del documento → como se cumplen

1. Jugar antes que configurar → repetir la ultima partida en un toque, plantillas.
2. Un golpe se anota una vez → motor unico.
3. Sin cobertura → ya estaba (cola local); se mantiene para todo lo nuevo.
4. Nadie se queda fuera → invitados (✅) + enlace de solo lectura para seguirla en directo (✅).
5. Reglas a la vista → cada juego explica resultado y desempate.
6. Datos del jugador → copia JSON (✅), golpes en CSV (✅), PDF (⏭).

## Mapa de funciones

### Empezar una partida
- 🔨 Repetir (ultima partida, un toque) y plantillas
- ⏭ Campo detectado por ubicacion (necesita coordenadas del campo: se guardan al marcar greens)
- ⏭ Entrar con QR (el enlace a la partida ya sirve a quien esta en la lista)
- ✅ Invitados con nombre y handicap · ✖ «reclamar la vuelta al crear cuenta» (no hay alta libre)
- 🔨 Formato sugerido (cuantos, competir o pasar el rato, tiempo → 3 formatos)
- 🔨 Equipos equilibrados (por handicap o sorteo)
- 🔨 Vuelta a medida (18, 9, 12, 6 o los que se elijan; salida desde cualquier hoyo)
- 🔨 Tipos de vuelta: normal, practica, simulador (las dos ultimas fuera de estadisticas)

### Jugar
- 🔨 Una pantalla para el grupo, par ya puesto, confirmar hoyo completo
- 🔨 Golpes de ventaja a la vista (puntos junto al nombre)
- 🔨 Solo se pide lo necesario segun los juegos activos
- ✅ Golpe a golpe (palo y donde acaba cada golpe; de ahi salen golpes, putts, bunker y penalidad) para cualquier jugador
- ✅ Fotos unidas al hoyo o a la partida
- ⏭ Voz · ✖ reloj · ✖ foto de tarjeta (OCR)
- ✅ Varios marcadores con contraste (conflictos) · ✅ deshacer con registro
- 🔨 «Que me juego» antes de cada hoyo y resumen tras el hoyo
- 🔨 Clasificacion en vivo por juego · ⏭ proyeccion
- 🔨 Final a ciegas · ⏭ press (Nassau) · 🔨 concursos
- ⏭ Orden de salida recomendado · ⏭ tiempo por hoyo
- 🔨 Alto contraste, letra grande, una mano

### Formatos (34) — ver `logica/motor/catalogo.ts`
- 🔨 Individuales (12), duelos y trios (5), alianzas (2), parejas (6), equipos (9)
- ⏭ Creador de formatos
- 🔨 Reglas para casos limite como «reglas de la casa»
- 🔨 Reparto entre amigos (quien debe que a quien, minimo de pagos)

### Handicap
- ✅ Porcentajes WHS por formato, visibles y editables
- ✖ Oficial RFEG (sin acuerdo ni acceso; se mete a mano). El perfil guarda la licencia, sin consulta automatica
- ✅ Amistoso (`logica/handicap.ts`): mejores de las ultimas 20 vueltas de 18 hoyos, con
  doble bogey neto y la tabla del sistema mundial; se ve en «Estadisticas» y se puede usar
  como indice · ⏭ de grupo

### Torneos y ligas
- ✅ Liga de temporada (suma de puntos, N mejores)
- ⏭ Torneo de varias rondas, Ryder, eliminatoria, pagina publica, modo television

### GPS y caddie
- ✅ Catalogo de campos con su ubicacion (OpenStreetMap, ES/PT/AD): al empezar una partida
  propone el campo donde estais y «Nuevo campo» lo busca por nombre o cercania
- ✅ Tarjeta de casi todos los campos de España ya rellena al elegirlo (pares, handicaps,
  barras) y metros del hoyo desde tu barra. Sale de internet: se repasa antes de guardar
- ✅ Distancia al centro del green: los greens los marca el grupo la primera vez que pasa
  (`DistanciaGreen.vue`) y quedan para todos. Sin mapas ni datos de pago
- ✅ Seccion Campos: un campo para todo el grupo, con quien lo dio de alta y quien lo
  cambio, aviso de repetidos, retirar el que sobra y el centro del green de cada hoyo
  (del mapa cuando lo trae, o pegando las coordenadas)
- ✅ Caddy virtual dentro de la partida: lo que queda hasta el green (GPS, tarjeta o a mano) y
  el palo recomendado con las distancias que cada uno pone en «Yo» · ⏭ que aprenda las
  distancias de lo jugado
- ✖ Mapas, obstaculos, caddie con desnivel y viento (necesitan datos de campos de pago)

### Estadisticas
- ✅ Nivel rapido y normal · ⏭ evolucion, mejores hoyos, por campo, comparacion
- ⏭ Tres frases tras la vuelta · ✖ golpes ganados por posicion (necesita mapas)

### Perfil
- 🔨 Perfil propio: apodo, indice, barra habitual, mano, nivel de anotacion
- 🔨 Perfil de otro: tu y el, forma reciente, palmares, formatos favoritos
- ⏭ Rasgos de juego · ✖ niveles de visibilidad, menores, clubes (grupo privado)

### Social
- 🔨 La peña es el grupo entero: ranking, enfrentamientos, revancha
- ✅ Retos de la peña y personales, e insignias · ✅ foto de perfil · ✅ fotos de las partidas
- ✅ Muro de la peña: publicaciones con foto y texto en cualquier momento, junto a las fotos de las partidas, con «me gusta» · ⏭ comentarios
- ✅ Chat de la peña y mensajes privados entre jugadores (solo texto)
- ✅ Tocar a un jugador en cualquier pantalla para escribirle · ✅ insultos y halagos con frase y emoticono, de una lista de la peña · ✅ avisos (notificaciones push) de mensajes nuevos
- ⏭ Convocatoria · ✖ videos (almacenamiento), seguidores

### Dispositivos y datos
- ✅ Sin cobertura · ✖ reloj, pantalla de bloqueo, conexion directa entre moviles
- ✅ Exportar los golpes a CSV (`logica/exportar.ts`, desde «Yo») · ⏭ PDF · ⏭ importar historial · ✖ API publica · ✖ ingles (grupo español)

## Rondas

| Ronda | Contenido | Estado |
|-------|-----------|--------|
| R1 | Motor de reglas (34 formatos), migracion v20 | ✅ publicado |
| R2 | Rediseño, pantalla de juego, nueva partida | ✅ publicado |
| R3 | Admin, perfiles, peña, reparto, concursos, final a ciegas, handicap amistoso, racha y palmares | ✅ publicado |
| R4 | Tres revisiones independientes, campos por ubicacion, enlace en directo | ✅ publicado |
| R5 | Foto de perfil, golpe a golpe, fotos de las partidas, retos e insignias, guia interactiva (v22) | ✅ publicado |
| R6+ | Revisar → corregir → publicar; despues los ⏭ por valor | |
