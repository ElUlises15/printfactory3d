"""
Optimiza fotos para la web: las achica a 900 px de ancho máximo y las guarda en WebP.

Uso (desde la carpeta del sitio):
    pip install pillow
    python herramientas/optimizar_fotos.py foto1.jpg foto2.jpg --nombre mate-nuevo

Eso genera img/mate-nuevo-1.webp, img/mate-nuevo-2.webp, ... listas para poner en data.js.
"""
import argparse
from pathlib import Path

from PIL import Image, ImageOps

ANCHO_MAX = 900
CALIDAD = 78


def optimizar(origen: Path, destino: Path) -> None:
    im = ImageOps.exif_transpose(Image.open(origen)).convert("RGB")
    if im.width > ANCHO_MAX:
        alto = round(im.height * ANCHO_MAX / im.width)
        im = im.resize((ANCHO_MAX, alto), Image.LANCZOS)
    destino.parent.mkdir(parents=True, exist_ok=True)
    im.save(destino, "WEBP", quality=CALIDAD, method=6)
    print(f"{origen.name} -> {destino} ({destino.stat().st_size // 1024} KB)")


def main() -> None:
    p = argparse.ArgumentParser(description="Optimiza fotos para PrintFactory 3D")
    p.add_argument("fotos", nargs="+", type=Path)
    p.add_argument("--nombre", required=True, help="nombre base, ej: mate-nuevo")
    p.add_argument("--carpeta", default="img", type=Path)
    a = p.parse_args()
    for i, foto in enumerate(a.fotos, start=1):
        optimizar(foto, a.carpeta / f"{a.nombre}-{i}.webp")


if __name__ == "__main__":
    main()
