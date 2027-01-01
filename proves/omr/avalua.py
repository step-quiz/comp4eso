"""Mesura el lector amb fulls simulats: què demana revisar i en què s'equivoca sense avisar.

    python3 avalua.py                        repàs ràpid (uns 2 minuts)
    python3 avalua.py --tot                  la mesura sencera que hi ha a js/omr/README.md (uns 20)
    python3 avalua.py mat gris 4 25 [100]    un sol cas: full, mode, grups, fulls per grup i llavor

Fulls: cat, mat, ct, doble (el de llengua escanejat amb el dors, on hi ha la redacció), barrejat (les tres proves al
mateix document, amb la de matemàtiques oberta: les altres dues s'han de deixar estar) i "fals 9 6 8 11" (un full de
quatre blocs que no és de cap prova coneguda: s'ha de rebutjar).
Modes: gris (escàner normal), dur (escàner dolent), bit (en blanc i negre pur), foto, reves i tombat (tota la pila
posada cap per avall, o de costat, a l'escàner) i ratlla (el vidre brut fa la mateixa ratlla vertical a tots els fulls,
damunt d'una columna de caselles).
Columnes: «importants» són els dubtes que el lector consulta sempre, i «lleus», els que només ensenya si el professor vol.
Un «error» és una resposta mal llegida que no és entre els importants. No es busca la perfecció: l'objectiu és preguntar al
voltant d'un 1 % de respostes importants i un 1 % de lleus, amb menys de 5 errors per cada 10.000.
Cal node, numpy, opencv-python i pillow.
"""

import json
import multiprocessing as mp
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import cv2
import numpy as np

from fulls import full, proves
from simula import pagina, pagina_redaccio

cv2.setNumThreads(1)  # la feina ja es reparteix en processos, i amb fils d'OpenCV s'encallen
AQUI = Path(__file__).parent
RAM = "/dev/shm" if os.path.isdir("/dev/shm") else None
LLEU = 512  # bit dels dubtes poc importants, com a comu/omr/motius.js
LLARG = 2340  # com a js/omr/pagines.js
RAPID = [
    ("mat", "gris", 1, 25),
    ("ct", "gris", 1, 25),
    ("cat", "dur", 1, 25),
    ("ct", "bit", 1, 25),
    ("mat", "foto", 1, 25),
    ("doble", "gris", 1, 15),
    ("barrejat", "gris", 1, 12),
    ("mat", "reves", 1, 10),
    ("cat", "tombat", 1, 10),
    ("mat", "ratlla", 1, 15),
    ("fals 8 5 8 12", "gris", 1, 10),
    ("ct", "gris", 6, 1),
]
TOT = [
    ("mat", "gris", 10, 25),
    ("ct", "gris", 10, 25),
    ("cat", "gris", 10, 25),
    ("mat", "dur", 4, 25),
    ("ct", "dur", 4, 25),
    ("cat", "dur", 4, 25),
    ("mat", "bit", 4, 25),
    ("ct", "bit", 4, 25),
    ("cat", "bit", 4, 25),
    ("mat", "foto", 4, 25),
    ("ct", "foto", 4, 25),
    ("cat", "foto", 4, 25),
    ("doble", "gris", 6, 25),
    ("barrejat", "gris", 6, 12),
    ("mat", "reves", 3, 25),
    ("ct", "tombat", 3, 25),
    ("cat", "reves", 3, 25),
    ("mat", "ratlla", 6, 25),
    ("ct", "ratlla", 6, 25),
    ("cat", "ratlla", 6, 25),
    ("mat", "gris", 20, 3),
    ("ct", "gris", 20, 3),
    ("cat", "gris", 20, 3),
    ("mat", "gris", 40, 1),
    ("ct", "gris", 40, 1),
    ("cat", "gris", 40, 1),
    ("fals 9 6 8 11", "gris", 4, 6),
    ("fals 8 5 8 12", "gris", 20, 1),
    ("fals 8 5 8 10", "gris", 20, 1),
]
GIRS = {"reves": 2, "tombat": 1}  # quarts de volta de tota la pila


def al_navegador(im, mode):
    """La pàgina tal com arriba al lector: un PDF es dibuixa sempre amb el costat llarg de LLARG píxels."""
    k = LLARG / max(im.shape)
    if k == 1 or (k > 1 and mode == "foto"):
        return im
    mida = round(im.shape[1] * k), round(im.shape[0] * k)
    return cv2.resize(im, mida, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)


def llegeix(imatges, oberta, feats=False):
    """El que en diu el lector, amb la prova oberta al davant i les altres al darrere, com fa el web."""
    noms = sorted(proves(), key=lambda nom: nom != oberta)
    opcions = json.dumps([[i["n"] for i in proves()[nom]["items"]] for nom in noms])
    with tempfile.TemporaryDirectory(dir=RAM) as d:
        for i, im in enumerate(imatges):
            cap = b"P5\n%d %d\n255\n" % (im.shape[1], im.shape[0])
            Path(d, "%d.pgm" % i).write_bytes(cap + im.tobytes())
        ordre = ["node", str(AQUI / "llegeix.mjs"), d, str(len(imatges)), opcions]
        q = subprocess.run(
            ordre, capture_output=True, text=True, env={**os.environ, "FEATS": "1" if feats else ""}
        )
    if q.returncode:
        return dict(error=q.stderr[-400:])
    o = json.loads(q.stdout)
    if "error" not in o and noms[o["prova"]] != oberta:
        return dict(error="Diu que els fulls són de %s" % noms[o["prova"]])
    return o


def simula(nom, mode, llavor, n, estres=False):
    """Torna (imatges, veritats). La veritat d'una pàgina que no s'ha de llegir és None."""
    noms = {"doble": ["cat"], "barrejat": ["mat", "ct", "cat"]}.get(nom, [nom])
    fals = nom.startswith("fals")
    P = []
    for k, x in enumerate(noms):
        for i in range(n):
            com = "gris" if mode in GIRS or mode == "ratlla" else mode
            im, v = pagina(x, com, llavor * 1000 + 300 * k + i, estres)
            im = np.ascontiguousarray(np.rot90(al_navegador(im, mode), GIRS.get(mode, 0)))
            if mode == "ratlla":
                r = np.random.default_rng(llavor)
                centres = sorted({round(c[0]) for c in full(x)["cas"]})
                c = int((r.choice(centres) / full(x)["im"].shape[1]) * im.shape[1] + r.normal(0, 4))
                im[:, c : c + 2] = np.maximum(im[:, c : c + 2], 90) - 90
            P.append((im, v if x == noms[0] and not fals else None))
            if nom in ("doble", "barrejat") and x == "cat":
                im = pagina_redaccio(mode, llavor * 1000 + 950 + i)
                P.append((al_navegador(im, mode), None))
    if nom == "barrejat" and llavor % 2:
        P = [P[i] for i in np.random.default_rng(llavor).permutation(len(P))]
    return [p[0] for p in P], [p[1] for p in P]


def mesura(cas):
    """Un grup: el simula, el llegeix i el compara. Torna els comptes i la llista d'errors."""
    nom, mode, llavor, n = cas
    imatges, V = simula(nom, mode, llavor, n)
    fals = nom.startswith("fals")
    o = llegeix(imatges, "mat" if fals else {"doble": "cat", "barrejat": "mat"}.get(nom, nom))
    c = dict.fromkeys("fulls perduts resp rev lleu err".split(), 0)
    if "error" in o:
        c["fulls"] = c["perduts"] = sum(v is not None for v in V)
        return cas, c, 0, [] if fals else ["grup %d: %s" % (llavor, o["error"])]
    mal = []
    for i, (v, p) in enumerate(zip(V, o["pagines"])):
        on = "llavor %d, pàgina %d" % (llavor, i)
        if v is None:
            if p["estat"] in ("ok", "dubtos"):
                c["err"] += 1
                mal.append(on + ": ha llegit una pàgina que no tocava")
            continue
        c["fulls"] += 1
        if p["estat"] != "ok":
            c["perduts"] += 1
            continue
        bon = ["?_"[x + 2] if x < 0 else "ABCDE"[x] for x in v["resp"]]
        for q, (a, b, m) in enumerate(zip(p["respostes"], bon, p["motius"])):
            c["resp"] += 1
            important = m > 0 and not m & LLEU
            c["rev"] += important
            c["lleu"] += m & LLEU > 0
            if a != b and not important:
                c["err"] += 1
                com = " (dubte lleu)" if m else ""
                mal.append("%s, ítem %d: hi diu %s i ha llegit %s%s" % (on, q + 1, b, a, com))
    return cas, c, o["ms"], mal


def main(casos):
    print(
        "%-22s %5s %7s %9s %10s %7s %7s"
        % ("", "fulls", "perduts", "respostes", "importants", "lleus", "errors")
    )
    total, errors = {}, 0
    with mp.Pool() as P:
        for nom, mode, G, n, llavor in casos:
            R = P.map(mesura, [(nom, mode, llavor + g, n) for g in range(G)], chunksize=1)
            c = {k: sum(r[1][k] for r in R) for k in R[0][1]}
            for k in c:
                total[k] = total.get(k, 0) + c[k]
            fila("%s %s%s" % (nom, mode, " d'un en un" if n == 1 else ""), c)
            for r in R:
                errors += len(r[3])
                for x in r[3]:
                    print("    " + x)
    fila("TOTAL", total)
    return errors / max(1, total["resp"])


def fila(nom, c):
    if not c["fulls"]:
        print("%-22s %s" % (nom, "ha llegit fulls que no tocava" if c["err"] else "rebutjats tots"))
        return
    pc = lambda k: "%.2f %%" % (100 * c[k] / max(1, c["resp"]))
    print(
        "%-22s %5d %7d %9d %10s %7s %7d"
        % (nom, c["fulls"], c["perduts"], c["resp"], pc("rev"), pc("lleu"), c["err"]),
        flush=True,
    )


if __name__ == "__main__":
    a = sys.argv[1:]
    full("mat"), full("ct"), full("cat")  # es dibuixen un sol cop, abans de repartir la feina
    if a and a[0] != "--tot":
        casos = [(a[0], a[1], int(a[2]), int(a[3]), int(a[4]) if len(a) > 4 else 100)]
    else:
        casos = [(*c, 1000 * (i + 1001)) for i, c in enumerate(TOT if a else RAPID)]
    sys.exit(main(casos) > 5e-4)
