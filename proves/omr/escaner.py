"""Del paper a la imatge: un escàner amb els seus defectes, o una foto de mòbil.

Les dues funcions tornen (imatge, dades): dades["A"] porta els píxels del paper als de la imatge.
"""

import cv2
import numpy as np


def _jpeg(im, qualitat):
    return cv2.imdecode(cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, qualitat])[1], 0)


def escaneja(r, paper, dur=1.0, bit=False):
    """dur multiplica els girs, les ombres, el soroll i la brutícia: 1 és normal i 1,8 molt dolent.
    bit: en blanc i negre pur. Si no es demana, hi surt un 7 % de les pàgines."""
    h0, w0 = paper.shape
    dpi = int(r.choice([150, 200, 240, 300], p=[0.15, 0.35, 0.10, 0.40]))
    k, mm = dpi / 300, dpi / 25.4
    w, h = int(round(w0 * k)), int(round(h0 * k))

    # Gir, escala i desplaçament. Un 3 % dels fulls entren del revés
    angle = float(np.clip(r.normal(0, 0.7 * dur), -3.5, 3.5))
    reves = r.random() < 0.03
    escala = k * r.uniform(0.975, 1.015)
    estirat = 1 + r.normal(0, 0.0025)
    a = np.deg2rad(angle + (180 if reves else 0))
    ca, sa = np.cos(a) * escala, np.sin(a) * escala
    A = np.array([[ca * estirat, -sa, 0], [sa * estirat, ca, 0]], np.float32)
    c = A[:, :2] @ np.array([w0 / 2, h0 / 2])
    A[:, 2] = [
        w / 2 - c[0] + r.normal(0, 1.2) * mm * dur,
        h / 2 - c[1] + r.normal(0, 1.2) * mm * dur,
    ]
    if k < 1:
        s = max(0.01, 0.42 / k - 0.25)
        g = cv2.GaussianBlur(paper, (0, 0), r.uniform(s, s + 0.55))
    else:
        g = cv2.GaussianBlur(paper, (0, 0), r.uniform(0.3, 0.9))
    fora = int(r.choice([255, 250, 200, 60, 20], p=[0.5, 0.2, 0.1, 0.1, 0.1]))
    if r.random() < 0.5 * dur:  # el paper no avança igual tota l'estona
        dy, fase = r.uniform(0, 0.45) * mm, r.uniform(0, 6.3)
        freq, dx = r.uniform(0.5, 1.8), r.uniform(0, 0.25) * mm
        B = cv2.invertAffineTransform(A)
        yy = np.arange(h, dtype=np.float32)
        X, Y = np.meshgrid(np.arange(w, dtype=np.float32), yy)
        X = X + (dx * np.sin(2 * np.pi * (freq * 0.7) * yy / h + fase * 2))[:, None]
        Y = Y + (dy * np.sin(2 * np.pi * freq * yy / h + fase))[:, None]
        mx, my = (B[i, 0] * X + B[i, 1] * Y + B[i, 2] for i in (0, 1))
        im = cv2.remap(
            g, mx.astype(np.float32), my.astype(np.float32), cv2.INTER_LINEAR, borderValue=fora
        )
    else:
        im = cv2.warpAffine(g, A, (w, h), flags=cv2.INTER_LINEAR, borderValue=fora)

    # To del paper i de la tinta, ombra i soroll
    im = im.astype(np.float32)
    blanc, negre = r.uniform(232, 255), r.uniform(5, 60 * dur)
    im = negre + im * (blanc - negre) / 255
    gx, gy = r.normal(0, 0.03 * dur, 2)
    im *= (1 + gx * np.linspace(-1, 1, w, dtype=np.float32))[None, :] * (
        1 + gy * np.linspace(-1, 1, h, dtype=np.float32)
    )[:, None]
    if r.random() < 0.5:
        n = r.normal(0, 1, (h // 2 + 1, w // 2 + 1)).astype(np.float32)
        n = cv2.resize(n, (w, h), interpolation=cv2.INTER_LINEAR)
    else:
        n = r.normal(0, 1, (h, w)).astype(np.float32)
    im += n * r.uniform(1, 8 * dur)

    # Ratlles del vidre brut, plecs i pols
    if r.random() < 0.10 * dur:
        for _ in range(r.integers(1, 4)):
            x = r.integers(0, w)
            im[:, x : x + max(1, int(round(r.uniform(0.5, 1.6) * k * 1.3)))] -= r.uniform(40, 150)
    if r.random() < 0.05 * dur:
        y = r.integers(0, h)
        im[y : y + 2] -= r.uniform(20, 60)
    for _ in range(int(r.uniform(0, 50 * dur))):
        x, y = r.integers(0, w), r.integers(0, h)
        radi = int(max(1, r.uniform(0.5, 2.6) * k))
        cv2.circle(im, (int(x), int(y)), radi, float(r.uniform(20, 150)), -1)

    im = np.clip(im, 0, 255).astype(np.uint8)
    if r.random() < 0.07 or bit:  # en blanc i negre pur es perden els traços fluixos
        im = np.where(im > r.uniform(0.55, 0.72) * blanc, 255, 0).astype(np.uint8)
        return im, dict(mode="1 bit", A=A)
    return _jpeg(im, int(r.uniform(35, 93))), dict(mode="gris", A=A)


def fotografia(r, paper, dur=0.8):
    """Perspectiva, taula al voltant, ombra i desenfocament."""
    h0, w0 = paper.shape
    k = r.uniform(0.62, 1.0)
    w, h = int(w0 * k * 1.10), int(h0 * k * 1.10)
    mx, my = 0.05 * w, 0.05 * h
    cantons = np.array([[mx, my], [w - mx, my], [w - mx, h - my], [mx, h - my]])
    cantons = cantons + r.normal(0, 0.016 * dur, (4, 2)) * w
    a = np.deg2rad(r.normal(0, 2.0 * dur))
    gir = np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]])
    cantons = (cantons - [w / 2, h / 2]) @ gir + [w / 2, h / 2]
    origen = np.float32([[0, 0], [w0, 0], [w0, h0], [0, h0]])
    A = cv2.getPerspectiveTransform(origen, np.float32(cantons))
    g = cv2.GaussianBlur(paper, (0, 0), max(0.3, 0.5 / k))
    taula = float(r.integers(40, 150))
    im = cv2.warpPerspective(g, A, (w, h), flags=cv2.INTER_LINEAR, borderValue=taula)
    im = r.uniform(15, 45) + im.astype(np.float32) * r.uniform(0.72, 0.86)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    t = r.uniform(0, 6.28)
    d = (np.cos(t) * (x / w - 0.5) + np.sin(t) * (y / h - 0.5)) * 2
    im *= 1 - r.uniform(0.05, 0.32) * dur * (1 / (1 + np.exp(-d * r.uniform(1.5, 6))))
    im += r.normal(0, r.uniform(1, 5), im.shape).astype(np.float32)
    im = cv2.GaussianBlur(im, (0, 0), r.uniform(0.4, 1.0))
    im = _jpeg(np.clip(im, 0, 255).astype(np.uint8), int(r.uniform(60, 92)))
    return im, dict(mode="foto", A=A)
