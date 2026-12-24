"""Entrena el classificador de caselles (buida, marca, plena, encerclada) i escriu js/omr/pesos.h.

    python3 entrena.py          una mitja hora; després, sh ../../js/omr/build.sh i python3 avalua.py --tot

El lector resumeix cada casella en 12 mesures (vegeu features() a lector.c). Aquí es comparen amb el que
s'hi ha marcat de debò, en fulls simulats amb moltes més correccions de les habituals, i s'entrena una xarxa
petita. Cal scikit-learn. Per fer-ho amb fulls reals n'hi ha prou de posar, a F, les mesures (FEATS=1 a
llegeix.mjs) i, a Y, l'estat de cada casella mirat per una persona.
"""

import multiprocessing as mp
import warnings
from pathlib import Path

import numpy as np

from avalua import llegeix, simula
from fulls import full

PESOS = Path(__file__).parent / "../../js/omr/pesos.h"
CASOS = [
    ("mat", "gris"),
    ("ct", "gris"),
    ("cat", "gris"),
    ("ct", "dur"),
    ("cat", "dur"),
    ("mat", "foto"),
    ("ct", "foto"),
]
GRUPS, FULLS = 8, 20
BUIDA, MARCA, PLENA, ENCERCLADA = range(4)


def recull(cas):
    """Mesures, estat real i número de full de les caselles d'un grup."""
    nom, mode, llavor = cas
    imatges, V = simula(nom, mode, llavor, FULLS, estres=llavor % 4 != 3)
    o = llegeix(imatges, nom, feats=True)
    if "error" in o:
        return None
    r, F, Y, S = np.random.default_rng(llavor), [], [], []
    for i, (v, p) in enumerate(zip(V, o["pagines"])):
        if p["estat"] != "ok":
            continue
        for b, f in enumerate(
            np.reshape(p["feats"], (-1, 12))
        ):  # en el mateix ordre que full()["cas"]
            tipus = v["marques"].get(b)
            y = {None: BUIDA, "plena": PLENA, "cercle": ENCERCLADA}.get(tipus, MARCA)
            if y == BUIDA and r.random() > 0.25:  # de caselles buides en sobren
                continue
            if y != BUIDA and f[0] < 0.03 and f[8] < 0.3:  # la marca s'ha perdut en escanejar
                continue
            F.append(f), Y.append(y), S.append(llavor * 100 + i)
    return np.array(F), np.array(Y), np.array(S)


def entrena(F, Y, S):
    from sklearn.exceptions import ConvergenceWarning
    from sklearn.metrics import confusion_matrix
    from sklearn.neural_network import MLPClassifier

    warnings.filterwarnings("ignore", category=ConvergenceWarning)  # 110 voltes ja són prou
    prova = S % 5 == 0  # un full sencer de cada cinc
    mu, sd = F[~prova].mean(0), F[~prova].std(0) + 1e-6
    Z = (F - mu) / sd
    millor = None
    for llavor in range(6):
        m = MLPClassifier(
            (28,), alpha=1e-3, max_iter=110, random_state=llavor, learning_rate_init=3e-3
        )
        P = m.fit(Z[~prova], Y[~prova]).predict_proba(Z[prova])
        nll = -np.log(np.clip(P[np.arange(len(P)), Y[prova]], 1e-9, 1)).mean()
        encert = 100 * (P.argmax(1) == Y[prova]).mean()
        print("llavor %d: NLL %.5f, encert %.3f %%" % (llavor, nll, encert), flush=True)
        if millor is None or nll < millor[0]:
            millor = nll, m, P
    _, m, P = millor
    print("Confusió als fulls de prova (files: de debò)\n", confusion_matrix(Y[prova], P.argmax(1)))

    # Temperatura: que un 0,99 vulgui dir 99 de cada 100
    L = np.log(np.clip(P, 1e-12, 1))
    escales = np.linspace(0.4, 1.3, 37)
    nlls = []
    for t in escales:
        q = np.exp(L * t)
        q /= q.sum(1, keepdims=True)
        nlls.append(-np.log(np.clip(q[np.arange(len(q)), Y[prova]], 1e-9, 1)).mean())
    return m, mu, sd, float(escales[int(np.argmin(nlls))]), int((~prova).sum())


def escriu(m, mu, sd, temperatura, n):
    num = lambda v: "%.6gf" % v if set("%.6g" % v) & set(".e") else "%.6g.f" % v
    vector = lambda a: "{" + ", ".join(map(num, np.ravel(a))) + "}"
    matriu = lambda M: "{" + ",\n ".join(map(vector, M)) + "}"
    (A1, A2), (b1, b2) = m.coefs_, m.intercepts_
    entrada, amagades = A1.shape
    avis = "Generat per proves/omr/entrena.py amb %d caselles SIMULADES. Cal reentrenar-la amb fulls reals."
    linies = [
        "/* %s */" % (avis % n),
        "#define OMR_HID %d" % amagades,
        "static const float W_MU[%d] = %s;" % (entrada, vector(mu)),
        "static const float W_IS[%d] = %s;" % (entrada, vector(1 / sd)),
        "static const float W_A1[%d][%d] = %s;" % (entrada, amagades, matriu(A1)),
        "static const float W_B1[%d] = %s;" % (amagades, vector(b1)),
        "static const float W_A2[%d][4] = %s;" % (amagades, matriu(A2)),
        "static const float W_B2[4] = %s;" % vector(b2),
        "static const float W_TEMP = %.4gf;" % temperatura,
    ]
    PESOS.write_text("\n".join(linies) + "\n", encoding="utf-8")


if __name__ == "__main__":
    full("mat"), full("ct"), full("cat")
    casos = [(*c, 5000 + 100 * i + g) for i, c in enumerate(CASOS) for g in range(GRUPS)]
    with mp.Pool() as pool:
        R = [x for x in pool.map(recull, casos, chunksize=1) if x]
    F, Y, S = (np.concatenate(x) for x in zip(*R))
    quantes = np.bincount(Y)
    print(
        "%d caselles de %d grups: buides, marques, plenes i encerclades = %s"
        % (len(Y), len(R), quantes)
    )
    escriu(*entrena(F, Y, S))
