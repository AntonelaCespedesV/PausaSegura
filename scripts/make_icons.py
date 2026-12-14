"""Genera los iconos PNG de la PWA (escudo con símbolo de pausa) sin dependencias."""
import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "frontend" / "assets" / "icons"
TEAL, WHITE = (17, 76, 67), (255, 255, 255)

# Contorno del escudo en una cuadrícula de 64x64 (mismo dibujo que logo.svg).
SHIELD = [(32, 6), (54, 14), (54, 30), (52, 40), (46, 48), (39, 54), (32, 58), (25, 54), (18, 48), (12, 40), (10, 30), (10, 14)]


def inside(x, y, polygon):
    hit, j = False, len(polygon) - 1
    for i, (xi, yi) in enumerate(polygon):
        xj, yj = polygon[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            hit = not hit
        j = i
    return hit


def bar(x, y, left):
    cx = min(max(x, left + 3), left + 3)
    cy = min(max(y, 24), 40)
    return (x - cx) ** 2 + (y - cy) ** 2 <= 9


def color(x, y, maskable):
    if maskable:  # fondo completo y dibujo dentro de la zona segura
        x, y = (x - 32) / 0.72 + 32, (y - 32) / 0.72 + 32
        background, shield, bars = TEAL, WHITE, TEAL
    else:
        background, shield, bars = None, TEAL, WHITE
    if inside(x, y, SHIELD):
        return bars if bar(x, y, 22) or bar(x, y, 36) else shield
    return background


def png(size, maskable, samples=3):
    rows = bytearray()
    for py in range(size):
        rows.append(0)
        for px in range(size):
            total, covered = [0, 0, 0], 0
            for sy in range(samples):
                for sx in range(samples):
                    c = color((px + (sx + .5) / samples) * 64 / size, (py + (sy + .5) / samples) * 64 / size, maskable)
                    if c:
                        covered += 1
                        total = [t + v for t, v in zip(total, c)]
            rgb = [round(t / covered) if covered else 0 for t in total]
            rows.extend((*rgb, round(255 * covered / samples ** 2)))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b"")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, size, maskable in (("icon-192.png", 192, False), ("icon-512.png", 512, False), ("icon-maskable-512.png", 512, True)):
        (OUT / name).write_bytes(png(size, maskable))
        print(name)
