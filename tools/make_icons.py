"""Génère les icônes PNG de l'app (pixel art 16x16 agrandi). Usage : python3 tools/make_icons.py"""
import struct
import zlib
import random
from pathlib import Path

N = 16
random.seed(7)
GREENS = [(44, 95, 46), (52, 106, 50), (60, 119, 55), (69, 131, 60)]
px = [[random.choice(GREENS) for _ in range(N)] for _ in range(N)]

def put(x, y, c):
    if 0 <= x < N and 0 <= y < N:
        px[y][x] = c

INK = (26, 19, 32)
BLADE = (233, 237, 244)
EDGE = (154, 163, 181)
GOLD = (233, 185, 58)
GRIP = (91, 58, 36)

def sword(flip):
    pts = []
    for i in range(10):  # lame diagonale
        x, y = 3 + i, 12 - i
        pts.append((x, y, BLADE if i % 3 else EDGE))
    for (x, y, c) in pts:
        if flip:
            x = N - 1 - x
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            xx, yy = x + dx, y + dy
            if px[yy][xx] in GREENS if 0 <= xx < N and 0 <= yy < N else False:
                put(xx, yy, INK)
    for (x, y, c) in pts:
        put(N - 1 - x if flip else x, y, c)
    gx = [(2, 11), (4, 13), (3, 12)]
    for (x, y) in gx:
        put(N - 1 - x if flip else x, y, GOLD)
    for (x, y) in [(2, 13), (1, 14)]:
        put(N - 1 - x if flip else x, y, GRIP)

sword(False)
sword(True)

def png(path, scale):
    size = N * scale
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            raw.extend(px[y // scale][x // scale])
    def chunk(t, data):
        c = struct.pack('>I', len(data)) + t + data
        return c + struct.pack('>I', zlib.crc32(t + data) & 0xFFFFFFFF)
    data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
    data += chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b'')
    Path(path).write_bytes(data)

out = Path(__file__).resolve().parent.parent / 'icons'
out.mkdir(exist_ok=True)
for name, target in (('icon-180.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)):
    scale = max(1, round(target / N))
    png(out / name, scale)
print('ok')
