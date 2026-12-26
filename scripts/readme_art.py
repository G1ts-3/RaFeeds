"""Aset piksel untuk README. Jalankan dari root: python scripts/readme_art.py (butuh Pillow)."""
import math
import random
from PIL import Image, ImageDraw

BG, LINE, INK, DIM = '#101315', '#2A3033', '#F2F5F3', '#8E9A96'
MINT, PINK, BLUE, GOLD, VIOLET, RED = '#75E2BF', '#FF9CC8', '#7CC4FF', '#FFC85A', '#B8A2FF', '#FF6B61'
SCALE = 3


# Huruf 5x7. Tiap baris adalah lima bit.
GLYPHS = {
    'A': '0E11111F111111', 'B': '1E11111E11111E', 'C': '0E11101010110E', 'D': '1E11111111111E',
    'E': '1F10101E10101F', 'F': '1F10101E101010', 'G': '0E11101711110F', 'H': '1111111F111111',
    'I': '0E04040404040E', 'J': '0702020202120C', 'K': '11121418141211', 'L': '1010101010101F',
    'M': '111B1515111111', 'N': '11191513111111', 'O': '0E11111111110E', 'P': '1E11111E101010',
    'R': '1E11111E141211', 'S': '0F10100E01011E', 'T': '1F040404040404', 'U': '1111111111110E',
    'V': '11111111110A04', 'W': '1111111515150A', 'X': '11110A040A1111', 'Y': '11110A04040404',
    '0': '0E11131519110E', '8': '0E11110E11110E', '.': '00000000000C0C', ',': '000000000C0408',
    '+': '0004041F040400', '_': '0000000000001F', ' ': '00000000000000',
}


def text(img, xy, s, color, k=1):
    d = ImageDraw.Draw(img)
    for i, ch in enumerate(s.upper()):
        rows = bytes.fromhex(GLYPHS[ch])
        for r, bits in enumerate(rows):
            for c in range(5):
                if bits >> (4 - c) & 1:
                    x, y = xy[0] + (i * 6 + c) * k, xy[1] + r * k
                    d.rectangle((x, y, x + k - 1, y + k - 1), fill=color)


def width(s, k=1):
    return (len(s) * 6 - 1) * k


def mix(a, b, t):
    pa, pb = [[int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in (a, b)]
    return '#%02X%02X%02X' % tuple(round(x + (y - x) * t) for x, y in zip(pa, pb))


def chip(img, x, y, s, color):
    d = ImageDraw.Draw(img)
    w = width(s) + 8
    d.rectangle((x, y, x + w, y + 12), fill=mix(BG, color, 0.2))
    d.rectangle((x, y, x + w, y), fill=color)
    text(img, (x + 4, y + 4), s, color)
    return x + w + 5


def stars(d, w, h, t, seed=4, n=26):
    r = random.Random(seed)
    for _ in range(n):
        x, y, c, p = r.randrange(w), r.randrange(h), r.choice([MINT, PINK, BLUE, GOLD, VIOLET]), r.random() * 6.3
        if math.sin(t * 6.283 + p) > 0:
            d.point((x, y), c)


def save(name, frames, ms):
    big = [f.resize((f.width * SCALE, f.height * SCALE), Image.NEAREST) for f in frames]
    pal = big[-1].quantize(64, dither=Image.Dither.NONE)
    big = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in big]
    big[0].save('assets/' + name, save_all=True, append_images=big[1:], duration=ms, loop=0, optimize=True)


def card(kind, w):
    """Satu postingan pada layar HP."""
    img = Image.new('RGB', (w, 58), '#F7FAF8')
    d = ImageDraw.Draw(img)
    color = [MINT, PINK, BLUE, GOLD][kind]
    d.ellipse((3, 3, 10, 10), fill=color)
    d.rectangle((13, 4, 32, 5), fill='#26302C')
    d.rectangle((13, 8, 26, 8), fill='#A9B5B0')
    d.rectangle((0, 13, w, 48), fill=mix(BG, color, 0.55))
    if kind % 2:
        d.polygon([(w // 2 - 5, 24), (w // 2 - 5, 38), (w // 2 + 7, 31)], fill=INK)
    else:
        d.ellipse((w - 20, 17, w - 10, 27), fill=INK)
        d.polygon([(0, 48), (16, 28), (30, 44), (42, 34), (w, 48)], fill=mix(BG, color, 0.25))
    d.rectangle((4, 52, 7, 54), fill=RED)
    d.rectangle((w - 8, 51, w - 5, 55), fill='#26302C')
    return img


def hero():
    n, frames = 48, []
    strip = Image.new('RGB', (62, 58 * 5))
    for i in range(5):
        strip.paste(card(i % 4, 62), (0, i * 58))
    for f in range(n):
        t = f / n
        img = Image.new('RGB', (320, 140), BG)
        d = ImageDraw.Draw(img)
        stars(d, 320, 118, t)
        text(img, (20, 20), 'RAFEEDS', mix(BG, MINT, 0.3), 4)
        text(img, (18, 18), 'RAFEEDS', MINT, 4)
        line = 'arsipmu, serasa scroll feed'
        text(img, (19, 56), line[: min(len(line), f)] + ('_' if f % 6 < 3 else ''), DIM)
        x = chip(img, 19, 72, 'BERANDA', MINT)
        x = chip(img, x, 72, 'VIDEO', PINK)
        chip(img, x, 72, 'STORY', VIOLET)
        x = chip(img, 19, 90, 'JELAJAH', BLUE)
        chip(img, x, 90, 'KOLEKSI', GOLD)
        d.rectangle((0, 120, 320, 140), fill='#171C1E')
        d.rectangle((0, 120, 320, 120), fill=LINE)
        for i in range(-1, 14):
            d.rectangle((i * 26 + f * 26 // n, 125, i * 26 + f * 26 // n + 10, 125), fill=LINE)
        text(img, (222, 129), 'ANDROID + WEB', DIM)
        # HP dengan feed yang bergulir per postingan.
        d.rounded_rectangle((226, 8, 293, 116), 7, fill='#050607', outline=MINT)
        step, part = divmod(t * 4, 1)
        y = round((step + (0 if part < 0.6 else 1 - (1 - (part - 0.6) / 0.4) ** 3)) * 58)
        img.paste(strip.crop((0, y, 62, y + 98)) if y + 98 <= strip.height else wrap(strip, y), (229, 13))
        d.rounded_rectangle((235, 98, 284, 107), 4, fill='#FFFFFF', outline='#C9D6D0')
        at = [0, 1, 2, 3][int(step) % 4]
        d.rounded_rectangle((237 + at * 12, 100, 246 + at * 12, 105), 2, fill=MINT)
        frames.append(img)
    save('hero.gif', frames, 110)


def wrap(strip, y):
    out = Image.new('RGB', (62, 98))
    out.paste(strip.crop((0, y, 62, strip.height)), (0, 0))
    out.paste(strip.crop((0, 58, 62, 156)), (0, strip.height - y))
    return out


def download():
    frames = []
    for f in range(8):
        img = Image.new('RGB', (127, 31), BG)
        d = ImageDraw.Draw(img)
        d.rectangle((5, 6, 124, 29), fill=mix(BG, MINT, 0.45))
        d.rectangle((2, 3, 121, 26), fill=MINT)
        d.rectangle((3, 2, 120, 2), fill='#C9F7E6')
        y = 7 + [0, 1, 2, 3, 3, 2, 1, 0][f]
        d.rectangle((15, y, 18, y + 5), fill=BG)
        d.polygon([(11, y + 5), (22, y + 5), (17, y + 10), (16, y + 10)], fill=BG)
        text(img, (31, 6), 'UNDUH RAFEEDS', BG)
        text(img, (31, 16), 'ANDROID 8.0+', mix(BG, MINT, 0.35))
        frames.append(img)
    save('download.gif', frames, 130)


def flow():
    n, frames = 40, []
    names = [('TIKTOK', MINT), ('X', INK), ('INSTAGRAM', PINK), ('SHOWROOM', VIOLET), ('IDN', GOLD)]
    for f in range(n):
        t = f / n
        img = Image.new('RGB', (320, 112), BG)
        d = ImageDraw.Draw(img)
        stars(d, 320, 112, t, 9, 14)
        for i, (s, c) in enumerate(names):
            y = 8 + i * 17
            d.rectangle((66, y + 6, 78, y + 6), fill=LINE)
            d.rectangle((6, y, 66, y + 12), fill=mix(BG, c, 0.2))
            d.rectangle((6, y, 7, y + 12), fill=c)
            text(img, (11, y + 3), s, c)
        d.rectangle((78, 14, 78, 82), fill=LINE)
        d.rectangle((78, 48, 314, 48), fill=LINE)
        for x, s, c in ((92, 'RAKEEPSAKE', GOLD), (174, 'DRIVE', BLUE), (228, 'RAFEEDS', MINT)):
            w = width(s) + 14
            d.rectangle((x, 30, x + w, 66), fill=mix(BG, c, 0.16))
            d.rectangle((x, 30, x + w, 31), fill=c)
            text(img, (x + 7, 45), s, c)
        for k in range(3):
            x = 78 + int(((t + k / 3) % 1) * 236)
            if not (92 <= x <= 166 or 174 <= x <= 218 or 228 <= x <= 284):
                d.rectangle((x, 47, x + 2, 49), fill=[MINT, PINK, GOLD][k])
        d.ellipse((294, 40, 310, 56), fill=MINT)
        d.point([(299, 46), (305, 46)], BG)
        d.rectangle((300, 51, 304, 51), fill=BG)
        d.point([(299, 50), (305, 50)], BG)
        text(img, (14, 98), 'POSTINGAN', DIM)
        text(img, (105, 98), 'SIMPAN', DIM)
        text(img, (176, 98), 'BACKUP', DIM)
        text(img, (236, 98), 'TONTON', DIM)
        frames.append(img)
    save('flow.gif', frames, 90)


def divider():
    c = [MINT, PINK, BLUE, GOLD, VIOLET]
    marks = ''.join(
        f'<rect x="{x}" y="9" width="10" height="10" fill="{c[i % 5]}"/><rect x="{x + 3}" y="12" width="4" height="4" fill="{BG}"/>'
        for i, x in enumerate(range(11, 960, 32))
    )
    with open('assets/divider.svg', 'w', encoding='utf-8') as f:
        f.write(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 28" width="960" height="28" shape-rendering="crispEdges">'
            f'<rect width="960" height="28" fill="{BG}"/><rect y="13" width="960" height="2" fill="{LINE}"/>{marks}</svg>\n'
        )


hero()
download()
flow()
divider()
