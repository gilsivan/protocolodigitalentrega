#!/usr/bin/env python3
"""Gera icone e splash Android a partir do desenho vetorial em resources/logo-nuvilla.svg.
Tudo e desenhado em 4x e reduzido com LANCZOS: nada de upscale pixelado."""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
RES = RAIZ / "android/app/src/main/res"
GRAFITE = (43, 39, 33); PEDRA = (243, 238, 227); BRONZE = (192, 138, 62)
SS = 4  # supersampling

def bezier(p0, p1, p2, p3, n=120):
    pts = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        pts.append((u**3*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t**3*p3[0],
                    u**3*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t**3*p3[1]))
    return pts

def desenhar_marca(d, cx, cy, tamanho):
    """Marca N em caixa de `tamanho` px centrada em (cx, cy); coordenadas do SVG 108."""
    s = tamanho / 108.0
    def X(x): return cx + (x - 54) * s
    def Y(y): return cy + (y - 54) * s
    w = 9 * s
    for x in (34, 74):  # hastes pedra
        d.line([(X(x), Y(32)), (X(x), Y(76))], fill=PEDRA, width=round(w))
        for y in (32, 76):
            d.ellipse([X(x)-w/2, Y(y)-w/2, X(x)+w/2, Y(y)+w/2], fill=PEDRA)
    curva = [(X(x), Y(y)) for x, y in bezier((34, 32), (52, 32), (56, 76), (74, 76))]
    for (x, y) in curva:  # discos densos: curva lisa, sem costura do line/joint
        d.ellipse([x-w/2, y-w/2, x+w/2, y+w/2], fill=BRONZE)
    r = 6.5 * s  # origem
    d.ellipse([X(34)-r, Y(32)-r, X(34)+r, Y(32)+r], fill=BRONZE)
    r = 8 * s; lw = 5 * s  # destino: anel
    d.ellipse([X(74)-r, Y(76)-r, X(74)+r, Y(76)+r], fill=GRAFITE, outline=BRONZE, width=round(lw))
    r = 2.4 * s
    d.ellipse([X(74)-r, Y(76)-r, X(74)+r, Y(76)+r], fill=BRONZE)

def fonte(tamanho, negrito=False):
    nome = "DejaVuSerif-Bold.ttf" if negrito else "DejaVuSans.ttf"
    return ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/{nome}", tamanho)

def texto_centrado(d, cx, y, texto, f, cor, espacamento=0):
    larguras = [d.textlength(c, font=f) for c in texto]
    total = sum(larguras) + espacamento * (len(texto) - 1)
    x = cx - total / 2
    for c, larg in zip(texto, larguras):
        d.text((x, y), c, font=f, fill=cor); x += larg + espacamento
    return f.size

def splash(largura, altura):
    img = Image.new("RGB", (largura*SS, altura*SS), GRAFITE)
    d = ImageDraw.Draw(img)
    menor = min(largura, altura) * SS
    marca = menor * 0.52
    cy = altura * SS * 0.44
    desenhar_marca(d, largura*SS/2, cy, marca)
    y = cy + marca * 0.62
    y += texto_centrado(d, largura*SS/2, y, "PDE", fonte(round(menor*0.11), True), PEDRA, menor*0.02)
    texto_centrado(d, largura*SS/2, y + menor*0.035, "PROTOCOLO DIGITAL DE ENTREGA",
                   fonte(round(menor*0.032)), BRONZE, menor*0.012)
    return img.resize((largura, altura), Image.LANCZOS)

def icone(tamanho, redondo=False, transparente=False):
    img = Image.new("RGBA", (tamanho*SS, tamanho*SS), (0, 0, 0, 0) if transparente else GRAFITE + (255,))
    d = ImageDraw.Draw(img)
    if redondo:
        mascara = Image.new("L", img.size, 0)
        ImageDraw.Draw(mascara).ellipse([0, 0, tamanho*SS, tamanho*SS], fill=255)
        img.putalpha(mascara)
    # primeiro plano adaptativo: marca dentro da zona segura (66/108)
    escala = 1.0 if transparente else 0.86
    desenhar_marca(d, tamanho*SS/2, tamanho*SS/2, tamanho*SS*escala)
    return img.resize((tamanho, tamanho), Image.LANCZOS)

DENSIDADES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
for nome, tam in DENSIDADES.items():
    pasta = RES / f"mipmap-{nome}"
    icone(tam).save(pasta / "ic_launcher.png")
    icone(tam, redondo=True).save(pasta / "ic_launcher_round.png")
    icone(tam, transparente=True).save(pasta / "ic_launcher_foreground.png")

SPLASH = {"mdpi": (320, 480), "hdpi": (480, 800), "xhdpi": (720, 1280),
          "xxhdpi": (960, 1600), "xxxhdpi": (1280, 1920)}
for nome, (l, a) in SPLASH.items():
    splash(l, a).save(RES / f"drawable-port-{nome}/splash.png")
    splash(a, l).save(RES / f"drawable-land-{nome}/splash.png")
print("assets gerados")
