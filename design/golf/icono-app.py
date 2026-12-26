"""icono-app.py — El icono de la app instalada, hecho con el dibujo de «Inicio» (la bola).

Uso: python3 design/golf/icono-app.py   (desde la raiz; necesita Pillow)
Deja en mimes-app/public: icon-180 (iPhone), icon-192 e icon-512 (Android y navegador),
icon-maskable-512 (Android recorta el icono en circulo: el dibujo va mas pequeño) y favicon.ico.
"""
from PIL import Image, ImageDraw

MAESTRO = 'design/golf/iconos/inicio.png'
SALIDA = 'mimes-app/public/'
CIELO_ARRIBA, CIELO_ABAJO = (168, 226, 245), (226, 246, 240)
CESPED, CESPED_HONDO = (108, 194, 74), (63, 154, 60)
LIENZO = 1024  # se pinta en grande y se reduce: bordes limpios


def icono(parte: float, sube: float) -> Image.Image:
    """El dibujo ocupando `parte` del alto, sobre cielo y una loma de cesped."""
    fondo = Image.new('RGB', (LIENZO, LIENZO))
    lapiz = ImageDraw.Draw(fondo)
    for y in range(LIENZO):
        t = y / (LIENZO - 1)
        lapiz.line([(0, y), (LIENZO, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(CIELO_ARRIBA, CIELO_ABAJO)))
    # Dos lomas: la de atras mas oscura
    lapiz.ellipse([LIENZO * 0.35, LIENZO * 0.70, LIENZO * 1.45, LIENZO * 1.5], fill=CESPED_HONDO)
    lapiz.ellipse([-LIENZO * 0.45, LIENZO * 0.74, LIENZO * 0.95, LIENZO * 1.6], fill=CESPED)
    dibujo = Image.open(MAESTRO).convert('RGBA')
    lado = round(LIENZO * parte)
    dibujo = dibujo.resize((lado, lado), Image.LANCZOS)
    fondo.paste(dibujo, ((LIENZO - lado) // 2, round((LIENZO - lado) / 2 - LIENZO * sube)), dibujo)
    return fondo


def guarda(imagen: Image.Image, nombre: str, lado: int) -> None:
    imagen.resize((lado, lado), Image.LANCZOS).save(SALIDA + nombre, optimize=True)


entero = icono(0.80, 0.0)
guarda(entero, 'icon-180.png', 180)
guarda(entero, 'icon-192.png', 192)
guarda(entero, 'icon-512.png', 512)
guarda(icono(0.60, 0.01), 'icon-maskable-512.png', 512)
entero.resize((64, 64), Image.LANCZOS).save(SALIDA + 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
