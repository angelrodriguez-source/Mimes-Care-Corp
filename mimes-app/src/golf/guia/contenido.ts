/**
 * contenido.ts — La guia de uso: un recorrido de ejemplo por toda la app.
 *
 * Cada paso es una captura real (`public/guia/<imagen>.webp`) con sus marcas
 * numeradas: `marcas` explica cada numero, en el mismo orden en que
 * `marcas.json` dice donde cae sobre la imagen. Las capturas y sus
 * coordenadas salen juntas del recorrido automatico; si cambia una pantalla,
 * se regeneran las dos cosas.
 */
import posiciones from './marcas.json'

export interface Paso {
  imagen: string
  titulo: string
  texto: string
  /** Lo que señala cada numero de la captura */
  marcas?: string[]
  truco?: string
}

export interface Capitulo {
  id: string
  titulo: string
  /** Una frase: para que sirve esta parte */
  entrada: string
  pasos: Paso[]
}

export interface Marca { n: number; x: number; y: number }

/** Donde cae cada numero, en % del ancho y del alto de la captura */
export const marcasDe = (imagen: string): Marca[] => (posiciones as Record<string, Marca[]>)[imagen] ?? []

/** Tamaño de las capturas, para reservar el hueco antes de que carguen */
export const CAPTURA = { ancho: 780, alto: 1520 }

export const CAPITULOS: Capitulo[] = [
  {
    id: 'entrar',
    titulo: 'Entrar',
    entrada: 'Solo entra quien está en la lista del grupo. Se entra con la cuenta de Google, sin contraseñas nuevas.',
    pasos: [
      {
        imagen: 'portada',
        titulo: 'La portada',
        texto: 'Abre la dirección de la app en el móvil. La primera vez te pedirá tu cuenta de Google; después entras de un toque.',
        marcas: [
          'Entrar con Google. Si tu correo no está en la lista, te lo dice y te enseña con qué cuenta has probado: pásaselo a quien lleva la lista.',
          'Esta guía, siempre a mano desde aquí y desde «Yo».',
        ],
        truco: 'Ponla en la pantalla de inicio y se abre como una app. iPhone: Compartir → «Añadir a pantalla de inicio». Android: menú ⋮ → «Instalar aplicación».',
      },
      {
        imagen: 'bienvenida',
        titulo: 'Tu ficha, la primera vez',
        texto: 'Al entrar por primera vez repasas cuatro cosas. Todas se pueden cambiar luego en «Yo».',
        marcas: [
          'Apodo: cómo te ve el grupo en marcadores y tarjetas. No puede repetirse.',
          'Índice de hándicap: el de la federación o el que uséis entre vosotros. Si no tienes, déjalo vacío y juegas sin golpes de ventaja.',
          'El color de tu ficha, para encontrarte de un vistazo.',
          'Cuánto quieres apuntar: «Rápido» son solo los golpes; «Normal» y «Completo» añaden putts, salida, penalidades y búnker para tus estadísticas.',
        ],
      },
    ],
  },
  {
    id: 'inicio',
    titulo: 'El inicio',
    entrada: 'La pantalla desde la que sale todo: empezar a jugar, volver a una partida y ver las últimas.',
    pasos: [
      {
        imagen: 'inicio',
        titulo: 'Qué hay en el inicio',
        texto: 'Si hay una partida en juego, aparece arriba del todo para volver a ella de un toque.',
        marcas: [
          'Nueva partida: eliges campo, jugadores y a qué jugáis.',
          'Repetir la última: mismo campo, misma gente y mismos juegos. Un toque y estáis en el hoyo 1.',
          'Tus plantillas: combinaciones que has guardado con nombre («Los sábados»).',
          'Últimas partidas: toca una para ver su marcador y su tarjeta.',
          'El estado de tus datos: «Todo subido», o un aviso si hay cambios que aún no han subido.',
          'El menú: Inicio, Ligas, Números, Peña y Yo.',
        ],
      },
    ],
  },
  {
    id: 'campo',
    titulo: 'Añadir un campo',
    entrada: 'Un campo se copia de la tarjeta una sola vez y queda para todo el grupo.',
    pasos: [
      {
        imagen: 'campo',
        titulo: 'Copiar la tarjeta',
        texto: 'Desde «Nueva partida» → «Añadir otro campo», o desde «Campos» en el inicio.',
        marcas: [
          'Búscalo en el mapa: por nombre o municipio, o «Cerca de mí». Trae el nombre, los hoyos y dónde está.',
          'El nombre, y si es de 18 o de 9 hoyos.',
          'El par de cada hoyo: toca para pasar de 4 a 5 y a 3.',
          'El hándicap del hoyo (su dificultad, del 1 al 18), tal como viene en la tarjeta. Con él se reparten los golpes de ventaja.',
        ],
      },
      {
        imagen: 'campo-barras',
        titulo: 'Barras, valor y slope',
        texto: 'Con estos dos números la app calcula los golpes que recibe cada uno en este campo. Si no los sabes, déjalos vacíos: se juega con el índice tal cual.',
        marcas: [
          'El valor de campo de esas barras.',
          'El slope. Puedes añadir más barras (blancas, rojas…) con «Añadir barra».',
          'Guardar: el campo queda para todo el grupo. A los demás les aparece al abrir la app.',
        ],
      },
      {
        imagen: 'buscar-campo',
        titulo: 'Encontrarlo en el mapa',
        texto: 'La app trae un catálogo de campos de España sacado de OpenStreetMap. Tu ubicación no sale del móvil: la distancia se calcula ahí.',
        marcas: [
          'Escribe el nombre o el municipio.',
          'Toca el campo: se rellenan el nombre y el sitio. Los pares y hándicaps siguen saliendo de la tarjeta.',
          '«Cerca de mí» ordena los campos por distancia.',
        ],
      },
      {
        imagen: 'campo-cerca',
        titulo: 'El campo más cercano',
        texto: 'Al empezar una partida, «El más cercano» mira dónde estás. Si estáis en un campo que ya tenéis, lo deja elegido.',
        marcas: [
          'Si estáis en un campo que aún no tiene el grupo, lo avisa.',
          '«Añadirlo» abre la ficha con el nombre y el sitio ya puestos.',
        ],
      },
    ],
  },
  {
    id: 'empezar',
    titulo: 'Empezar una partida',
    entrada: 'Dónde, quién y a qué. La app recuerda lo de la última vez: normalmente solo hay que cambiar lo que sea distinto hoy.',
    pasos: [
      {
        imagen: 'nueva',
        titulo: 'Dónde y quién juega',
        texto: 'En el ejemplo juegan Ana, Luis, Eva y Primo, un invitado.',
        marcas: [
          'El campo.',
          'El recorrido: los 18, solo la ida, solo la vuelta o los hoyos que elijáis.',
          'Quién juega: toca los nombres de la peña.',
          'Un invitado: escribe su nombre y «Añadir». No necesita cuenta; le apuntáis vosotros.',
          'La ficha de cada uno, con su hándicap de campo ya calculado. El lápiz cambia las barras o los golpes.',
        ],
      },
      {
        imagen: 'elegir-juego',
        titulo: 'A qué jugamos',
        texto: 'Hay 34 formatos. La app propone los que encajan con cuántos sois.',
        marcas: [
          'Según el plan: a competir, de relax o con prisa.',
          'Las propuestas para vuestro número de jugadores. Cada una dice en una línea cómo se juega.',
          'Debajo, todos los formatos por familias: individuales, por equipos, duelos…',
        ],
      },
      {
        imagen: 'nueva-juegos',
        titulo: 'Varios juegos a la vez',
        texto: 'Podéis jugar a varias cosas en la misma vuelta (Stableford, Skins, Wolf y Mejor bola en el ejemplo). Los golpes se apuntan una vez y valen para todos.',
        marcas: [
          '«Hacer principal»: el juego principal manda en la tarjeta y en los golpes de ventaja con los que se cuentan ligas y números.',
          'Añadir otro juego.',
          'Más opciones: liga, tipo de partida, final a ciegas, concursos y plantilla.',
        ],
      },
      {
        imagen: 'ajustar-juego',
        titulo: 'Ajustar un juego',
        texto: '«Ajustar» abre las reglas de ese juego: el porcentaje de hándicap y los golpes que recibe cada uno, que puedes cambiar a mano.',
        marcas: [
          'Lo que vale cada punto, si os jugáis algo. Vacío: solo por el honor.',
          '«Listo» cuando esté a vuestro gusto. «Cómo se juega» explica el formato y sus desempates.',
        ],
      },
      {
        imagen: 'parejas',
        titulo: 'Equipos y parejas',
        texto: 'En los juegos por equipos, la app reparte y vosotros corregís.',
        marcas: [
          'Toca un nombre para pasarlo a la pareja siguiente.',
          '«Igualar por hándicap» hace los equipos más parejos posibles.',
          '«Sortear», si preferís que decida la suerte.',
        ],
      },
      {
        imagen: 'nueva-opciones',
        titulo: 'Más opciones y a jugar',
        texto: 'Todo es opcional: con campo, jugadores y un juego ya se puede empezar.',
        marcas: [
          'Tipo de partida: las de práctica y simulador no cuentan para ligas ni números.',
          'Final a ciegas: los resultados de los últimos hoyos no se ven hasta cerrar la partida.',
          'En qué lleváis las cuentas: puntos, euros o cañas. La app solo lleva la cuenta.',
          'Concursos por hoyo: bola más cercana, drive más largo…',
          'Guardar como plantilla: con un nombre, esta combinación queda en el inicio.',
          'Empezar.',
        ],
      },
    ],
  },
  {
    id: 'apuntar',
    titulo: 'Apuntar los golpes',
    entrada: 'Una pantalla para todo el grupo. Lo normal son dos o tres toques por hoyo.',
    pasos: [
      {
        imagen: 'hoyo',
        titulo: 'El hoyo',
        texto: 'Cada jugador empieza en el par del hoyo: solo se toca a quien ha hecho otra cosa.',
        marcas: [
          'Las cuatro pestañas de la partida: Apuntar, Marcador, Tarjeta y Más.',
          'Los hoyos: toca uno para ir a él. Los acabados quedan marcados.',
          '«Qué me juego»: lo que hay en el aire en este hoyo, juego por juego.',
          'Lo que pide algún juego antes de jugar. Aquí, el lobo elige compañero.',
          '+ y −: los golpes de cada uno.',
          'El punto junto al nombre dice que recibe golpe en este hoyo. «Ver detalle» abre putts, salida, penalidad y búnker.',
          'Confirmar hoyo: a quien no hayas tocado se le apunta el par, y pasa al siguiente.',
        ],
      },
      {
        imagen: 'resumen',
        titulo: 'Qué ha pasado en el hoyo',
        texto: 'Al confirmar, la app cuenta quién se ha llevado qué en cada juego.',
        marcas: [
          'El resumen del hoyo que acabáis de jugar.',
          'Deshacer: quita lo último que has apuntado. Siempre está a mano.',
          'Para corregir un hoyo antiguo, toca su número y cámbialo: todo se recalcula.',
        ],
      },
      {
        imagen: 'detalle',
        titulo: 'El detalle de un jugador',
        texto: 'Toca el nombre de alguien para apuntarle algo más que los golpes.',
        marcas: [
          'Raya: levantó la bola. En Stableford son cero puntos y la vuelta sigue.',
          '«Listo» para volver al hoyo.',
        ],
        truco: 'Los números grandes ponen los golpes de un toque, sin ir sumando con el +.',
      },
      {
        imagen: 'concurso',
        titulo: 'Concursos',
        texto: 'En los hoyos con concurso aparece su casilla al apuntar.',
        marcas: ['Toca quién se lo ha llevado. Sale luego en el marcador.'],
      },
      {
        imagen: 'distancia',
        titulo: 'Distancia al green',
        texto: 'Con permiso de ubicación, la app dice cuántos metros quedan al centro del green.',
        marcas: [
          'La primera vez que jugáis un hoyo, alguien toca «Marcarlo» desde el centro del green. Desde entonces lo tiene todo el grupo, para siempre.',
        ],
      },
    ],
  },
  {
    id: 'moviles',
    titulo: 'Sin cobertura y con varios móviles',
    entrada: 'Todo se guarda primero en el móvil. En el campo no hace falta cobertura: sube solo cuando vuelve.',
    pasos: [
      {
        imagen: 'duda',
        titulo: 'Si dos apuntan cosas distintas',
        texto: 'Cualquiera de la partida puede apuntar desde su móvil, y a los demás les aparece en unos segundos. Si dos móviles apuntan lo mismo, o cosas que no chocan, se juntan solos.',
        marcas: [
          'Si chocan, la app no pisa a nadie: pregunta cuál vale.',
          'Elige una de las dos. Hasta entonces, la partida no se puede cerrar.',
        ],
        truco: 'En el inicio, junto a tu nombre, ves si está «Todo subido» o si hay cambios esperando cobertura.',
      },
    ],
  },
  {
    id: 'marcador',
    titulo: 'Marcador, tarjeta y cuentas',
    entrada: 'Cómo va cada juego en cada momento, y al acabar, quién paga qué.',
    pasos: [
      {
        imagen: 'marcador',
        titulo: 'El marcador',
        texto: 'Un panel por cada juego, ordenado de primero a último.',
        marcas: [
          'El juego y cómo va, dicho en una frase.',
          '«Hoyo a hoyo»: qué pasó en cada uno.',
          '«Reglas y hándicap»: cómo se cuenta, cómo se desempata y los golpes que recibe cada uno.',
        ],
      },
      {
        imagen: 'final',
        titulo: 'Cuentas y cerrar',
        texto: 'Si algún juego tiene valor, la app hace las cuentas con los menos pagos posibles.',
        marcas: [
          'Quién paga a quién. La app solo lleva la cuenta: no mueve dinero.',
          '«De dónde sale»: el desglose juego a juego.',
          'Cerrar partida: queda en el historial y cuenta para ligas y números. Se puede reabrir para corregir.',
          'Compartir resultado: un resumen en texto para el grupo de mensajes.',
          'Que la sigan en directo: lo vemos más abajo.',
        ],
      },
      {
        imagen: 'tarjeta',
        titulo: 'La tarjeta',
        texto: 'La tarjeta clásica, con todos los jugadores.',
        marcas: [
          'El par de cada hoyo. Un círculo es un resultado bajo par; un cuadrado, sobre par; una raya, bola levantada.',
          'Los totales de la ida y de la vuelta.',
        ],
      },
    ],
  },
  {
    id: 'mas',
    titulo: 'Cambiar la partida sobre la marcha',
    entrada: 'La pestaña «Más» es para lo que cambia a mitad de vuelta.',
    pasos: [
      {
        imagen: 'mas',
        titulo: 'Los juegos',
        texto: 'Se pueden añadir, quitar o ajustar juegos con la partida empezada: todo se recalcula desde el hoyo 1.',
        marcas: [
          'El juego principal.',
          '«Ajustar» cambia sus reglas, sus golpes o lo que vale.',
          '«Hacer principal» pone otro juego al mando.',
        ],
      },
      {
        imagen: 'mas-abajo',
        titulo: 'Hándicaps, quien llega tarde y lo demás',
        texto: 'Más abajo están la liga, el tipo de partida, el final a ciegas y borrar la partida.',
        marcas: [
          'El hándicap de campo de cada uno, por si hay que corregirlo.',
          'Alguien llega tarde: entra en el hoyo por el que vais y los anteriores le quedan con raya.',
          'La partida: a qué liga cuenta y de qué tipo es.',
        ],
      },
    ],
  },
  {
    id: 'directo',
    titulo: 'Que os sigan en directo',
    entrada: 'Para la familia, o para el que hoy no ha podido venir: un enlace con el marcador al momento.',
    pasos: [
      {
        imagen: 'directo-enlace',
        titulo: 'Pedir el enlace',
        texto: 'En «Marcador», abajo, toca «Que la sigan en directo». Hace falta cobertura en ese momento.',
        marcas: [
          'El enlace de esta partida. Es secreto: solo la ve quien lo tenga.',
          'Cópialo o mándalo por donde quieras.',
          '«Anular» lo corta: quien lo tuviera deja de ver la partida. Puede anularlo cualquiera que juegue en ella.',
        ],
      },
      {
        imagen: 'directo-espectador',
        titulo: 'Lo que ve quien lo abre',
        texto: 'Sin cuenta y sin instalar nada. Ve el marcador de cada juego y la tarjeta, y no puede tocar nada. No ve correos, ni a nadie más del grupo, ni las cuentas.',
        marcas: [
          'Se pone al día solo mientras la partida está en juego.',
          'El mismo marcador que veis vosotros.',
        ],
      },
    ],
  },
  {
    id: 'grupo',
    titulo: 'Ligas, números y la peña',
    entrada: 'Lo que queda cuando se cierran las partidas.',
    pasos: [
      {
        imagen: 'ligas',
        titulo: 'Ligas',
        texto: 'Una liga suma los puntos Stableford de las partidas que apuntéis a ella.',
        marcas: [
          '«Nueva» crea una liga. Puedes decidir que solo cuenten las mejores partidas de cada uno.',
          'La clasificación, con partidas y victorias.',
          'Las partidas que cuentan para esta liga.',
        ],
      },
      {
        imagen: 'numeros',
        titulo: 'Números',
        texto: 'Tus estadísticas, o las de cualquiera del grupo.',
        marcas: [
          'De quién son los números.',
          'El hándicap amistoso: lo calcula la app con vuestras vueltas de 18 hoyos. No es el oficial de la federación.',
          'La racha: tus últimos puestos, y victorias, podios y partidas.',
          'Cómo juegas: medias, y si apuntas putts y salidas, mucho más.',
        ],
      },
      {
        imagen: 'pena',
        titulo: 'La peña',
        texto: 'Todos los del grupo, con su índice.',
        marcas: [
          'El cara a cara contigo: cuántas veces habéis quedado uno por delante del otro.',
          '«Sus números» abre sus estadísticas.',
          'Los invitados: no tienen cuenta, les apuntáis vosotros.',
          '«Lista» solo le sale a quien lleva la lista de jugadores.',
        ],
      },
    ],
  },
  {
    id: 'yo',
    titulo: 'Tu perfil y tus datos',
    entrada: 'En «Yo» ajustas tu ficha y te llevas tus datos cuando quieras.',
    pasos: [
      {
        imagen: 'perfil',
        titulo: 'Tu perfil',
        texto: 'Tu ficha la llevas tú.',
        marcas: [
          'Tu apodo.',
          'Tu índice. Cámbialo cuando te lo cambien: las partidas ya jugadas no se tocan.',
          'Las barras desde las que sueles salir, para que salgan puestas.',
          'El color de tu ficha.',
          'Cuánto apuntas de cada hoyo.',
        ],
      },
      {
        imagen: 'perfil-copia',
        titulo: 'Plantillas y copias',
        texto: 'Tus datos son tuyos.',
        marcas: [
          'Tus plantillas guardadas. La papelera las borra.',
          'Administración: solo le sale a quien lleva la lista.',
          'Guardar una copia de todo: un archivo con partidas, campos y ligas.',
          'Golpes para hoja de cálculo: cada golpe apuntado, en un CSV que abre Excel o Google Sheets.',
        ],
      },
    ],
  },
  {
    id: 'admin',
    titulo: 'Llevar la lista de jugadores',
    entrada: 'Solo para quien administra el grupo: decidir quién entra.',
    pasos: [
      {
        imagen: 'admin',
        titulo: 'La lista',
        texto: 'Esta pantalla solo la ve el administrador. Los correos no los ve nadie más.',
        marcas: [
          'Añadir jugador: con su correo de Google basta. El apodo y lo demás lo ajusta cada uno al entrar.',
          'Quién ha entrado ya.',
          'Quién está en la lista pero aún no ha entrado.',
          'El lápiz corrige el correo o el apodo. «Baja» le quita el acceso sin borrar sus partidas.',
        ],
      },
    ],
  },
]

/** Lo que conviene saber antes de fiarse de la app para todo */
export const AVISOS: { titulo: string; texto: string }[] = [
  { titulo: 'Es una web, no una app de tienda', texto: 'Funciona en cualquier móvil sin instalar nada, pero no tiene reloj propio ni avisos en la pantalla de bloqueo.' },
  { titulo: 'El hándicap es amistoso', texto: 'Se calcula con vuestras vueltas, con las mismas cuentas que el oficial, pero no sustituye al de la federación.' },
  { titulo: 'La app no mueve dinero', texto: 'Lleva la cuenta de lo que os jugáis; pagar es cosa vuestra.' },
  { titulo: 'La distancia al green la marcáis vosotros', texto: 'No hay mapas de los campos: el centro de cada green se marca una vez y queda para el grupo.' },
]
