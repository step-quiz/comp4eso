"""Marques fetes a mà: X, caselles ennegrides i encerclades, tics i ratlles, amb el pols i el bolígraf de cada alumne.

Totes les funcions dibuixen en una màscara quadrada de 2R píxels centrada a la casella; H és la mitja
cara de la casella. pinta() la passa al paper com a tinta translúcida.
"""

import cv2
import numpy as np

R = 110


def pols(r):
    """Com marca un alumne: amb què, amb quina força i amb quina cura."""
    eina = r.choice(["blau", "negre", "llapis"], p=[0.62, 0.33, 0.05])
    foscor = {
        "blau": r.uniform(0.50, 0.80),
        "negre": r.uniform(0.75, 0.98),
        "llapis": r.uniform(0.35, 0.60),
    }
    return dict(
        eina=eina,
        foscor=foscor[eina],
        gruix=r.uniform(4.2, 9.5),
        mida=np.clip(r.normal(1.15, 0.28), 0.6, 2.0),
        descentrat=r.uniform(0.04, 0.22),
        gir=r.normal(0, 6),
        corba=r.uniform(0, 0.22),
        farciment=r.choice(["zig", "massis", "creuat"], p=[0.55, 0.25, 0.20]),
        cobertura=r.uniform(0.55, 1.0),
        descuit=r.uniform(0, 1),
        rodona=r.uniform(1.6, 2.4),  # radi amb què encercla una casella: el cantó és a 1,41
        variat=r.random() < 0.06,  # no fa sempre X: també tics, ratlles i més
    )


def _trac(m, punts, gruix):
    q = np.round((np.asarray(punts) + R) * 16).astype(np.int32).reshape(-1, 1, 2)
    cv2.polylines(m, [q], False, 255, max(1, int(round(gruix))), cv2.LINE_AA, 4)


def _corba(p0, p1, c, n=24):
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * p0 + 2 * t * (1 - t) * c + t**2 * p1


def marca(m, r, s, H, tipus="x"):
    h = H * s["mida"] * r.uniform(0.85, 1.15)
    c = r.normal(0, s["descentrat"] * H, 2)
    a = np.deg2rad(45 + s["gir"] + r.normal(0, 5))
    g = s["gruix"] * r.uniform(0.85, 1.15)

    def ratlla(angle, abans=1.0, despres=1.0):
        d = np.array([np.cos(angle), np.sin(angle)])
        n = np.array([-d[1], d[0]])
        p0 = c - d * h * 1.35 * abans + n * r.normal(0, 0.10 * h)
        p1 = c + d * h * 1.35 * despres + n * r.normal(0, 0.10 * h)
        _trac(m, _corba(p0, p1, (p0 + p1) / 2 + n * r.normal(0, s["corba"] * h)), g)

    if tipus == "x":
        ratlla(a, r.uniform(0.75, 1.15), r.uniform(0.75, 1.15))
        altra = a + np.pi / 2 + np.deg2rad(r.normal(0, 8))
        ratlla(altra, r.uniform(0.75, 1.15), r.uniform(0.75, 1.15))
        if r.random() < 0.06 * (1 + s["descuit"]):  # repassa un dels traços
            ratlla(a + r.normal(0, 0.08))
        if r.random() < 0.04 * (1 + s["descuit"]):
            ratlla(a + np.pi / 2 + r.normal(0, 0.08))
    elif tipus == "tic":
        cua = np.array([1.2, -1.1]) * r.uniform(0.8, 1.3)
        _trac(m, [c + H * np.array(q) for q in ([-0.8, -0.1], [-0.2, 0.75], cua)], g)
    elif tipus == "ratlla":
        ratlla(-np.pi / 4 + r.normal(0, 0.15))
    elif tipus == "mes":
        ratlla(r.normal(0, 0.1), 0.8, 0.8)
        ratlla(np.pi / 2 + r.normal(0, 0.1), 0.8, 0.8)


def ennegreix(m, r, s, H):
    """Una casella anul·lada: gairebé sempre hi havia una X a sota."""
    if r.random() < 0.85:
        marca(m, r, s, H)
    g = s["gruix"] * r.uniform(0.9, 1.3)
    e = H * r.uniform(0.86, 1.12)
    c = r.normal(0, 0.06 * H, 2)
    cobertura = np.clip(s["cobertura"] * r.uniform(0.9, 1.1), 0.5, 1)
    if s["farciment"] == "massis":
        n = 28
        t = np.linspace(0, 2 * np.pi, n, endpoint=False)
        quadrat = [np.sign(f(t)) * np.abs(f(t)) ** 0.45 for f in (np.cos, np.sin)]
        q = np.stack(quadrat, 1) * e * (1 + r.normal(0, 0.05, (n, 1))) + c
        cv2.fillPoly(m, [np.round((q + R) * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
        return
    creuat = s["farciment"] == "creuat"
    for passada in range(2 if creuat else 1):  # ziga-zaga, un cop o dos
        pas = g / cobertura * (1.35 if creuat else 1.0)
        a = np.deg2rad(r.uniform(-60, 60) + 90 * passada)
        n = max(3, int(2.3 * e / pas))
        punts = []
        for i in range(n + 1):
            y = -1.15 * e + 2.3 * e * i / n
            x = e * r.uniform(0.88, 1.12)
            anada = [
                [-x, y + r.normal(0, 0.12 * pas)],
                [x, y + pas * 0.5 + r.normal(0, 0.12 * pas)],
            ]
            punts += anada if i % 2 else anada[::-1]
        ca, sa = np.cos(a), np.sin(a)
        q = np.clip(np.array(punts) @ np.array([[ca, sa], [-sa, ca]]), -1.22 * e, 1.22 * e) + c
        _trac(m, q, g)


def encercla(m, r, s, H):
    """Recupera una casella ennegrida: una rodona al voltant, que no sempre es tanca."""
    ennegreix(m, r, s, H)
    radi = H * s["rodona"] * r.uniform(0.92, 1.1)
    ax, ay = radi * r.uniform(0.9, 1.15), radi * r.uniform(0.85, 1.05)
    t = np.linspace(0, 1, 60)
    a = r.uniform(0, 2 * np.pi) + np.deg2rad(r.uniform(300, 430)) * t
    k = 1 + r.normal(0, 0.09) * t + 0.04 * np.sin(3 * a + r.uniform(0, 6))
    c = r.normal(0, 0.14 * H, 2)
    _trac(
        m,
        np.stack([ax * k * np.cos(a), ay * k * np.sin(a)], 1) + c,
        s["gruix"] * r.uniform(0.85, 1.1),
    )


def escriu(paper, r, s, x, y, llarg, alt=16):
    """Una ratlla de lletra lligada, de llarg píxels: un nom o una línia de la redacció."""
    n = max(8, int(llarg / 14))
    px = np.linspace(0, llarg, n) + r.normal(0, 9, n)
    py = np.cumsum(r.normal(0, alt * 0.8, n)) * 0.12 + r.normal(0, alt, n)
    y0, h = int(y - 4 * alt), int(8 * alt)
    franja = paper[max(0, y0) : y0 + h]
    m = np.zeros_like(franja)
    q = np.round((np.stack([px + x, py + y - max(0, y0)], 1)) * 16).astype(np.int32)
    cv2.polylines(m, [q], False, 255, max(2, int(s["gruix"] * 0.7)), cv2.LINE_AA, 4)
    franja[:] = (franja * (1 - m / 255.0 * s["foscor"])).astype(np.uint8)


_textura = None


def pinta(paper, r, s, x, y, dibuixa):
    """Passa al paper, al voltant de (x, y), el que dibuixa(m) fa en una màscara."""
    global _textura
    if _textura is None:
        soroll = np.random.default_rng(0).normal(0, 1, (1024, 1024)).astype(np.float32)
        _textura = cv2.GaussianBlur(soroll, (0, 0), 1.6)
        _textura /= _textura.std()
    x0, y0 = int(round(x)) - R, int(round(y)) - R
    m = np.zeros((2 * R, 2 * R), np.uint8)
    dibuixa(m)
    tx, ty = r.integers(0, 1024 - 2 * R, 2)
    gra = np.abs(_textura[ty : ty + 2 * R, tx : tx + 2 * R]) * (1.8 if s["eina"] == "llapis" else 1)
    a = s["foscor"] * r.uniform(0.92, 1.05) * np.clip(1 - 0.13 * gra, 0.3, 1)
    ys = slice(max(0, y0), min(paper.shape[0], y0 + 2 * R))
    xs = slice(max(0, x0), min(paper.shape[1], x0 + 2 * R))
    dins = (slice(ys.start - y0, ys.stop - y0), slice(xs.start - x0, xs.stop - x0))
    tinta = (m[dins].astype(np.float32) / 255) * a[dins]
    paper[ys, xs] = (paper[ys, xs] * (1 - np.clip(tinta, 0, 1))).astype(np.uint8)
