"""Els fulls de respostes de l'avaluació de 4t d'ESO, dibuixats a 300 ppp amb les mides dels oficials.

Els ítems surten de data/ (vegeu dades.mjs) i les posicions, dels fulls en blanc que publica l'Agència. D'una
prova sense mides mesurades se'n dibuixa un de semblant, i d'una d'inventada també: "fals 9 6 8 11" en té quatre
blocs d'ítems de quatre opcions, i serveix per comprovar que un full desconegut no es llegeix com si fos conegut.

full(nom) torna un dict: im (grisos), cas = [(x, y, mitja cara, ítem, opció)] i n (opcions de cada ítem).
redaccio() és la segona pàgina del full de llengua, on s'escriu el text.

Per provar-ho amb els fulls de debò: FULLS=carpeta amb mat.png, cat.png i ct.png (el PDF oficial, a A4).
"""

import functools
import json
import os
import subprocess
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

MM = 300 / 25.4  # píxels per mil·límetre
AMPLE, ALT = 2480, 3508
LLETRA = "/usr/share/fonts/truetype/liberation/LiberationSans-%s.ttf"
COSTAT, FILA = 3.81, 6.715  # casella i distància entre files, en mm
ESQUERRA = (42.8, 58.6, 74.5, 90.7)
# Primer ítem de la columna de la dreta, x de les caselles d'aquella columna i y de la primera fila de cada tros
MIDES = {
    "mat": (13, (131.9, 147.9, 163.75, 180.0), (91.16, 160.83, 91.16, 154.10)),
    "cat": (25, (131.5, 147.4, 163.3, 179.4), (92.29, 172.75, 92.29)),
    "ct": (22, (125.2, 140.8, 156.6, 172.85, 186.8), (90.43, 192.39, 95.06, 145.45)),
}
ETIQUETES = {"Av": "Avantatge", "In": "Inconvenient", "Ac": "Actiu", "Pa": "Passiu"}
ETIQUETES |= {"Po": "Positiu", "Ne": "Negatiu", "Sí": "SÍ", "No": "NO"}


@functools.cache
def proves():
    q = subprocess.run(
        ["node", str(Path(__file__).parent / "dades.mjs")],
        capture_output=True,
        text=True,
        check=True,
    )
    P = {}
    for p in json.loads(q.stdout):  # de cada competència, la prova més nova
        P.setdefault(p["nom"], p)
    return P


def inventada(nom):
    mides = [int(n) for n in nom.split()[1:]]
    items = [dict(label=str(i + 1), type="abcd", n=4) for i in range(sum(mides))]
    blocs = [dict(nom="Act. %d" % (i + 1), n=n) for i, n in enumerate(mides)]
    return dict(nom=nom, edicio="", titol="Prova inventada", blocs=blocs, items=items)


class Paper:
    """Un ImageDraw que parla en mil·límetres i apunta on hi ha cada casella."""

    def __init__(self):
        self.im = Image.new("L", (AMPLE, ALT), 255)
        self.d = ImageDraw.Draw(self.im)
        self.cas = []

    def text(self, x, y, s, mm, negreta=False, ancora="lm", color=30):
        lletra = ImageFont.truetype(
            LLETRA % ("Bold" if negreta else "Regular"), round(mm * MM * 1.37)
        )
        self.d.text((x * MM, y * MM), s, font=lletra, fill=color, anchor=ancora)

    def rect(self, x0, y0, x1, y1, vora=130, gruix=3, fons=None):
        caixa = (x0 * MM, y0 * MM, x1 * MM, y1 * MM)
        self.d.rectangle(caixa, outline=vora, width=gruix, fill=fons)

    def linia(self, x0, y0, x1, y1, color=130, gruix=3):
        self.d.line((x0 * MM, y0 * MM, x1 * MM, y1 * MM), fill=color, width=gruix)

    def casella(self, x, y, costat=COSTAT, item=None, opcio=None):
        h = costat * MM / 2
        caixa = [round(v * MM + s) for v, s in ((x, -h), (y, -h), (x, h), (y, h))]
        self.d.rectangle(caixa, outline=30, width=3, fill=255)
        if item is not None:
            self.cas.append((x * MM, y * MM, h, item, opcio))


@functools.cache
def full(nom):
    prova = proves().get(nom) or inventada(nom)
    p = Paper()
    capcalera(p, prova["titol"], "FULL DE RESPOSTES")
    regles(p)
    respostes(p, prova)
    if nom == "ct":
        optatives(p)
    valoracio(p)
    im = np.array(p.im)
    if os.environ.get("FULLS") and nom in proves():
        im = cv2.imread(os.path.join(os.environ["FULLS"], nom + ".png"), 0)
        im = cv2.resize(im, (AMPLE, ALT), interpolation=cv2.INTER_CUBIC)
    return dict(im=im, cas=p.cas, nom=nom, n=[i["n"] for i in prova["items"]])


@functools.cache
def redaccio():
    p = Paper()
    capcalera(p, "Llengua catalana", "FULL DE RESPOSTES. PART 2")
    p.rect(17.8, 44.5, 192, 50.5, 209, 0, 209)
    p.text(20, 47.5, "REDACCIÓ", 3.2, True)
    p.rect(17.8, 51.8, 192, 60)
    p.text(20, 56, "Utilitza aquesta pàgina per a la redacció definitiva.", 3.2)
    p.rect(17.8, 61.3, 192, 279)
    p.text(20, 65.5, "QUIN INSTRUMENT T’AGRADARIA TOCAR?", 3.2, True)
    p.text(20, 268, "Nombre de paraules escrites", 2.7)
    p.rect(72, 264.7, 87, 271, 30, 3)
    return np.array(p.im)


def capcalera(p, titol, que):
    for x, y in ((8.2, 22.6), (195, 8.5), (8.2, 289), (195, 289)):
        p.rect(x - 2, y - 2, x + 2, y + 2, 30, 0, 30)
    p.text(18, 17.5, "Avaluació", 3.9, True)
    p.text(18, 23, "de final d’etapa", 3.9, True, color=120)
    p.text(18, 28, "ESO", 3.4, True)
    p.text(18, 33, "quart", 3.4, True, color=120)
    p.text(18, 38, "CURS " + "2025-2026", 2.4, True)
    p.linia(64.5, 15.5, 64.5, 39, 130, 4)
    p.text(70.7, 17.3, que, 3.3, True)
    banda = Image.new("L", (round(58 * MM), round(5 * MM)), 125)
    lletra = ImageFont.truetype(LLETRA % "Bold", round(2.4 * MM * 1.37))
    ImageDraw.Draw(banda).text(
        (29 * MM, 2.5 * MM), "competència", font=lletra, fill=255, anchor="mm"
    )
    p.im.paste(banda.rotate(2, expand=True, fillcolor=255), (round(76 * MM), round(24.5 * MM)))
    p.rect(74, 30, 116, 35, 85, 0, 85)
    p.text(95, 32.5, titol.lower(), 2.4, True, "mm", 255)
    p.rect(102.4, 35, 108.4, 41, 30, 3, 255)
    p.text(105.4, 38, "7", 4, ancora="mm")
    if "PART 2" in que:
        return
    for x in np.arange(147.8, 192, 2.2):  # l'espai de l'etiqueta, amb la vora discontínua
        for y in (15.6, 38.4):
            p.linia(x, y, min(192, x + 1.2), y, 150, 2)
    for y in np.arange(15.6, 38.4, 2.2):
        for x in (147.8, 192):
            p.linia(x, y, x, min(38.4, y + 1.2), 150, 2)
    for i, s in enumerate(("ENGANXA", "L’ETIQUETA IDENTIFICATIVA", "EN AQUEST ESPAI")):
        p.text(169.9, 22.3 + 5 * i, s, 2.3, ancora="mm", color=120)


def regles(p):
    p.rect(18.2, 41.6, 192, 73.8)
    linies = (
        "Només hi ha una resposta correcta per a cada pregunta.",
        "Si t’equivoques, omple tot el quadrat i marca de nou amb una X la resposta correcta.",
        "Per tornar a marcar com a correcta una resposta",
        "emplenada prèviament, encercla-la.",
        "No facis servir cap corrector (líquid, cinta).",
    )
    for i, s in enumerate(linies):
        p.text(19.5, 45 + 6.35 * i, ("" if i == 3 else "• ") + s, 2.75)
    for i, (y, bona) in enumerate(((57.7, "a"), (63.5, "b"), (69.3, "a"))):  # els tres exemples
        if i % 2:
            p.rect(120.5, y - 2.9, 148, y + 2.9, 237, 0, 237)
        p.text(123.8, y, str(i + 1), 2.6, True, "mm")
        for o, x in enumerate((133.4, 143.2)):
            p.text(x - 4.3, y, "ab"[o], 2.7, True, "mm")
            p.casella(x, y, 2.9)
        for x, que in ((133.4, "xpc"[i]), (143.2, " xp"[i])):
            if que == "x":
                p.linia(x - 1.8, y - 1.8, x + 1.8, y + 1.8, 20, 5)
                p.linia(x + 1.8, y - 1.8, x - 1.8, y + 1.8, 20, 5)
            if que in "pc":
                p.rect(x - 1.4, y - 1.3, x + 1.5, y + 1.3, 20, 0, 20)
            if que == "c":
                caixa = [(x - 2.6) * MM, (y - 2.4) * MM, (x + 2.6) * MM, (y + 2.4) * MM]
                p.d.ellipse(caixa, outline=20, width=6)
        p.text(150, y, "← Resposta correcta: ", 2.5)
        p.text(187, y, bona, 2.5, True)


def respostes(p, prova):
    items = prova["items"]
    mig = (len(items) + 1) // 2
    tall, dreta, inicis = MIDES.get(prova["nom"], (mig, (131.9, 147.9, 163.75, 180.0, 194.0), ()))
    if prova["edicio"] != "2025-26":  # sense mides: un full semblant
        tall, inicis = mig, ()
    trossos, i = (
        [],
        0,
    )  # (primer ítem, quants, títol): un bloc es pot partir entre les dues columnes
    for b in prova["blocs"]:
        fi = i + b["n"]
        talls = [i, tall, fi] if i < tall < fi else [i, fi]
        trossos += [(a, z - a, b["nom"]) for a, z in zip(talls, talls[1:])]
        i = fi
    y = None
    for k, (i, n, titol) in enumerate(trossos):
        xs = ESQUERRA if i < tall else dreta
        if inicis:
            y = inicis[k]
        elif i in (0, tall):
            y = 91.0
        else:
            y += 16.2
        taula(p, items[i : i + n], i, titol, xs, y)
        y += FILA * (n - 1)


def taula(p, items, i0, titol, xs, y):
    x0, x1 = xs[0] - 24.8, xs[3] + (19.2 if len(xs) > 4 else 6.6)
    y0 = y - FILA / 2
    p.rect(x0, y0 - 6.6, x1, y0, fons=209)
    p.text(x0 + 1, y0 - 3.3, titol.upper(), 2.7, True)
    for k, it in enumerate(items):
        cy = y + FILA * k
        p.rect(x0, cy - FILA / 2, x1, cy + FILA / 2, fons=237 if k % 2 else 255)
        p.text(x0 + 7, cy, it["label"], 3.3, True, "mm")
        if it["type"] == "vf":
            lloc = [(xs[0], "V"), (xs[1], "F")]
        elif it["type"] == "bin":
            a, b = (ETIQUETES.get(s, s) for s in it["binLabels"])
            lloc = [(xs[0], a), (xs[1], b)] if len(a) < 4 else [(xs[1], a), (xs[3], b)]
        else:
            lloc = list(zip(xs, "abcde" if it["n"] == 4 else "ABCDE"))[: it["n"]]
        for o, (x, s) in enumerate(lloc):
            p.text(x - 3, cy, s, 3.3 if len(s) < 8 else 2.8, True, "rm")
            p.casella(x, cy, item=i0 + k, opcio=o)
    p.linia(x0 + 13.5, y0, x0 + 13.5, y0 + FILA * len(items))


def optatives(p):
    p.rect(105, 249, 192, 254, 209, 0, 209)
    p.text(106, 251.5, "QUINES MATÈRIES OPTATIVES CURSES?", 2.5, True)
    p.rect(105, 254, 192, 268.8, 209, 4)
    for x, y, s in (
        (142.1, 257.5, "Biologia i Geologia"),
        (180.2, 257.5, "Tecnologia"),
        (142.0, 264.8, "Física i Química"),
        (180.1, 264.8, "No en curso cap"),
    ):
        p.text(x - 3, y, s, 2.5, True, "rm")
        p.casella(x, y)


def valoracio(p):
    p.rect(18, 271.2, 192, 276.2, 209, 0, 209)
    p.text(19, 273.7, "COM VALORES LA DIFICULTAT D’AQUESTA PROVA?", 2.5, True)
    p.rect(18, 276.2, 192, 281.8, 209, 4)
    for x, s in (
        (39.1, "Molt fàcil"),
        (79.7, "Fàcil"),
        (121.9, "Difícil"),
        (171.9, "Molt difícil"),
    ):
        p.text(x - 3, 279.4, s, 2.5, True, "rm")
        p.casella(x, 279.4)
    p.rect(102.4, 286, 108.4, 292, 30, 3)
    p.text(105.4, 289, "7", 4, ancora="mm")


if __name__ == "__main__":  # python3 fulls.py carpeta → un PNG en blanc de cada full
    import sys

    for nom in proves():
        Image.fromarray(full(nom)["im"]).save("%s/%s.png" % (sys.argv[1], nom))
    Image.fromarray(redaccio()).save("%s/redaccio.png" % sys.argv[1])
