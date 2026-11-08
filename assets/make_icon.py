"""App-ikon: mastery-emblemet på en mørk badge, så det skiller sig ud på alle baggrunde."""
import os, sys
from PIL import Image, ImageDraw, ImageFilter

SRC = sys.argv[1]           # assets/mastery-10.png
OUT = sys.argv[2]           # ud-mappe
N = 1024

crest = Image.open(SRC).convert("RGBA")
crest = crest.crop(crest.getchannel("A").point(lambda v: 255 if v > 12 else 0).getbbox())


def radial(size, inner, outer, center=(0.5, 0.42), reach=0.75):
    """Radial gradient (lys i midten, mørk ude)."""
    w, h = size
    g = Image.new("L", (256, 256))
    px = g.load()
    for y in range(256):
        for x in range(256):
            d = ((x / 255 - center[0]) ** 2 + (y / 255 - center[1]) ** 2) ** .5 / reach
            px[x, y] = max(0, min(255, int(255 * d)))
    g = g.resize(size, Image.BICUBIC)
    a = Image.new("RGBA", size, inner + (255,))
    b = Image.new("RGBA", size, outer + (255,))
    return Image.composite(b, a, g)


def badge(shape, small=False):
    """small=True: til 16-48 px - badgen fylder hele feltet og emblemet er større."""
    img = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    m = 0 if small else 28
    mask = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(mask)
    if shape == "square":
        d.rounded_rectangle((m, m, N - m, N - m), radius=170 if small else 210, fill=255)
    else:
        d.ellipse((m, m, N - m, N - m), fill=255)
    # baggrund: dyb navy med en lilla/guld glød bag emblemet
    bg = radial((N, N), (58, 44, 92), (8, 11, 20))
    img.paste(bg, (0, 0), mask)
    glow = Image.new("L", (N, N), 0)
    ImageDraw.Draw(glow).ellipse((N * .22, N * .2, N * .78, N * .76), fill=120)
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    gl = Image.new("RGBA", (N, N), (230, 190, 120, 255)); gl.putalpha(Image.composite(glow, Image.new("L", (N, N), 0), mask))
    img.alpha_composite(gl)
    # guldkant
    rim = Image.new("L", (N, N), 0)
    dr = ImageDraw.Draw(rim)
    inset = m + (44 if small else 26)
    if shape == "square":
        r = 170 if small else 210
        dr.rounded_rectangle((m, m, N - m, N - m), radius=r, fill=255)
        dr.rounded_rectangle((inset, inset, N - inset, N - inset), radius=r - (inset - m), fill=0)
    else:
        dr.ellipse((m, m, N - m, N - m), fill=255)
        dr.ellipse((inset, inset, N - inset, N - inset), fill=0)
    gold = Image.new("RGBA", (N, N))
    gd = ImageDraw.Draw(gold)
    for y in range(N):
        t = y / N
        c = tuple(int(a + (b - a) * t) for a, b in zip((250, 232, 190), (130, 92, 40)))
        gd.line([(0, y), (N, y)], fill=c + (255,))
    img.alpha_composite(Image.composite(gold, Image.new("RGBA", (N, N), (0, 0, 0, 0)), rim))
    # emblemet, stort og centreret (lidt løftet, så vingerne fylder bredden)
    # I de små størrelser er emblemet så stort, at vingespidserne skæres af ved kanten.
    target_w = int(N * (1.16 if small else 0.84 if shape == "square" else 0.80))
    k = target_w / crest.width
    cr = crest.resize((target_w, int(crest.height * k)), Image.LANCZOS)
    shadow = cr.getchannel("A").filter(ImageFilter.GaussianBlur(14)).point(lambda v: v * 160 // 255)
    sh = Image.new("RGBA", cr.size, (0, 0, 0, 255)); sh.putalpha(shadow)
    pos = ((N - cr.width) // 2, (N - cr.height) // 2 + (20 if small else 10))
    layer = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    layer.alpha_composite(sh, (pos[0], pos[1] + 14))
    layer.alpha_composite(cr, pos)
    if small:   # hold emblemet inden for badgen
        layer.putalpha(Image.composite(layer.getchannel("A"), Image.new("L", (N, N), 0), mask))
    img.alpha_composite(layer)
    return img


def small(im, s):
    out = im.resize((s, s), Image.LANCZOS)
    if s <= 48:
        out = out.filter(ImageFilter.UnsharpMask(radius=0.6, percent=70, threshold=1))
    return out


if __name__ == "__main__":
    big, little = badge("square"), badge("square", small=True)
    big.save(os.path.join(OUT, "icon_1024.png"))
    little.save(os.path.join(OUT, "icon_small_1024.png"))
    sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
    imgs = [small(little if s <= 48 else big, s) for s in sizes]
    imgs[-1].save(os.path.join(OUT, "icon.ico"), sizes=[(s, s) for s in sizes], append_images=imgs[:-1])
    # sammenligning: gammel (stor udgave nedskaleret) mod ny lille udgave, på mørk og rødbrun
    sheet = Image.new("RGBA", (420, 200), (28, 28, 32, 255))
    d = ImageDraw.Draw(sheet)
    d.rectangle((210, 0, 420, 200), fill=(120, 52, 44))
    for bx in (0, 210):
        for row, src in enumerate((big, little)):
            x = bx + 14
            for s in (16, 24, 32, 48):
                sheet.alpha_composite(small(src, s), (x, 30 + row * 90 + (48 - s) // 2))
                x += s + 14
    d.text((14, 8), "foer", fill=(200, 200, 200)); d.text((14, 98), "nu", fill=(200, 200, 200))
    sheet.save(os.path.join(OUT, "icon_compare.png"))
    print("ok")
