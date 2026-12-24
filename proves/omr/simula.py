"""Classes que omplen el full de respostes de 4t d'ESO, amb la veritat al costat.

    im, v = pagina("mat", "gris", llavor)

v és la veritat: resp (índex d'opció de cada ítem; -1 en blanc, -2 més d'una resposta), marques (índex de
casella → "x", "tic", "ratlla", "mes", "plena" o "cercle"), mode ("gris", "1 bit" o "foto") i A (vegeu
escaner.py). En compta com a resposta una X i una casella plena i encerclada, com diuen les instruccions del full.
"""

import cv2
import numpy as np

import ma
from escaner import escaneja, fotografia
from fulls import MM, full, redaccio

# Què fa un alumne en un ítem. estres: moltes més correccions, per entrenar el classificador
QUE = ["una", "correccio", "dues correccions", "recuperada", "anulada", "dues"]
REAL = [0.940, 0.047, 0.003, 0.006, 0.0015, 0.0025]
ESTRES = [0.46, 0.27, 0.06, 0.13, 0.03, 0.05]


class Alumne:
    """Un alumne amb un full a les mans."""

    def __init__(self, r, f):
        self.r, self.f = r, f
        self.paper = f["im"].copy()
        self.pols = ma.pols(r)
        self.casella = {c[3:]: b for b, c in enumerate(f["cas"])}
        self.marques = {}

    def _pinta(self, b, pols, dibuixa):
        x, y, H = self.f["cas"][b][:3]
        ma.pinta(self.paper, self.r, pols, x, y, lambda m: dibuixa(m, self.r, pols, H))

    def _tipus(self):
        if not self.pols["variat"]:
            return "x"
        return str(self.r.choice(["x", "tic", "ratlla", "mes"], p=[0.4, 0.35, 0.15, 0.1]))

    def marca(self, b, fantasma=None):
        """fantasma: el pols d'una marca que es veu però no compta (un esborrat)."""
        tipus = self._tipus()
        self._pinta(b, fantasma or self.pols, lambda m, r, s, H: ma.marca(m, r, s, H, tipus))
        if not fantasma:
            self.marques[b] = tipus

    def ennegreix(self, b):
        self._pinta(b, self.pols, ma.ennegreix)
        self.marques[b] = "plena"

    def encercla(self, b):
        self._pinta(b, self.pols, ma.encercla)
        self.marques[b] = "cercle"

    def respon(self, en_blanc, probs):
        r, resp = self.r, []
        for i, n in enumerate(self.f["n"]):
            ordre = [int(o) for o in r.permutation(n)]
            b = [self.casella[i, o] for o in ordre]
            que = "blanc" if r.random() < en_blanc else r.choice(QUE, p=probs)
            if que in ("correccio", "dues correccions"):
                self.ennegreix(b[1])
            if que == "dues correccions" and n > 2:
                self.ennegreix(b[2])
            if que == "recuperada":  # havia canviat d'idea, i torna a la primera
                self.encercla(b[0])
                self.ennegreix(b[1])
            elif que == "anulada":
                self.ennegreix(b[0])
            elif que != "blanc":
                self.marca(b[0])
            if que == "dues":
                self.marca(b[1])
            resp.append(-1 if que in ("blanc", "anulada") else -2 if que == "dues" else ordre[0])
            for o in range(n):
                if self.casella[i, o] not in self.marques and r.random() < 0.004:  # mal esborrada
                    pols = {**self.pols, "foscor": r.uniform(0.06, 0.17)}
                    self.marca(self.casella[i, o], pols)
        return resp

    def opina(self):
        """La valoració del final i les optatives: caselles que no són de cap ítem."""
        lloc = [(x, 279.4) for x in (39.1, 79.7, 121.9, 171.9)]
        if self.f["nom"] == "ct":
            lloc = [lloc, [(142.1, 257.5), (180.2, 257.5), (142.0, 264.8), (180.1, 264.8)]]
        else:
            lloc = [lloc]
        for grup in lloc:
            if self.r.random() < 0.8:
                x, y = grup[self.r.integers(4)]
                dibuixa = lambda m: ma.marca(m, self.r, self.pols, 22.5)
                ma.pinta(self.paper, self.r, self.pols, x * MM, y * MM, dibuixa)

    def signa(self):
        """L'etiqueta de l'Agència, o el nom escrit a mà a prop."""
        r = self.r
        if r.random() < 0.5:
            x, y = (147.8 + r.normal(0, 1.5)) * MM, (16 + r.normal(0, 1)) * MM
            w, h = 44 * MM, 22 * MM
            a = np.deg2rad(r.normal(0, 1.5))
            q = np.array([[0, 0], [w, 0], [w, h], [0, h]]) @ [
                [np.cos(a), np.sin(a)],
                [-np.sin(a), np.cos(a)],
            ]
            cv2.fillPoly(self.paper, [np.int32(q + [x, y])], 250, cv2.LINE_AA)
            for k in range(3):
                lloc = int(x + 25), int(y + 60 + 55 * k)
                text = str(r.integers(10**9, 10**10))
                cv2.putText(
                    self.paper, text, lloc, cv2.FONT_HERSHEY_SIMPLEX, 1.4, 40, 3, cv2.LINE_AA
                )
        else:
            x, y = r.uniform(75, 125) * MM, r.uniform(12, 30) * MM
            ma.escriu(self.paper, r, self.pols, x, y, r.uniform(25, 60) * MM)


def imatge(r, paper, mode):
    if mode == "foto":
        return fotografia(r, paper)
    return escaneja(r, paper, 1.8 if mode == "dur" else 1.0, mode == "bit")


def pagina(nom, mode, llavor, estres=False):
    """mode: "gris" (escàner normal), "dur" (escàner dolent), "bit" (en blanc i negre pur) o "foto"."""
    r = np.random.default_rng(llavor)
    a = Alumne(r, full(nom))
    en_blanc = r.uniform(0.02, 0.25) if estres else np.clip(r.normal(0.03, 0.05), 0, 0.5)
    resp = a.respon(en_blanc, ESTRES if estres else REAL)
    a.opina()
    if r.random() < 0.8:
        a.signa()
    im, d = imatge(r, a.paper, mode)
    v = dict(
        resp=resp, marques=a.marques, variat=a.pols["variat"], mode=d["mode"], A=d["A"].tolist()
    )
    return im, v


def pagina_redaccio(mode, llavor):
    """El dors del full de llengua, amb el text escrit a mà."""
    r = np.random.default_rng(llavor)
    paper, pols = redaccio().copy(), ma.pols(r)
    for k in range(r.integers(4, 22)):
        ma.escriu(paper, r, pols, 21 * MM, (76 + 8.6 * k) * MM, r.uniform(90, 160) * MM)
    return imatge(r, paper, mode)[0]
