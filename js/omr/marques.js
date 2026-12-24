// ═══════════════════════════════════════════════════════════════════════
// js/omr/marques.js — Què vol dir el que hi ha dibuixat a una fila.
//
// El classificador (lector.c) mira les caselles d'una en una i, quan una no
// és clara, en dubta tota la fila. Aquí es mira la fila sencera, com ho fa
// una persona: si al costat d'una creu hi ha una casella ben plena, la plena
// està anul·lada encara que estigui mal feta, i no cal preguntar res.
//
// Els límits surten de 1.819 marques de fulls de debò (març i abril del 2026)
// i de les respostes d'un professor a 80 dubtes i 65 lectures a l'atzar.
// El fitxer és igual a step-quiz/comp4eso i a step-quiz/cangur.
// ═══════════════════════════════════════════════════════════════════════

import { mediana } from './lector.js';

const N = 80; // costat de la imatge d'una casella (PS a lector.c); el marc és a 12,9 píxels del centre
const [DINS, FORA] = [29, 51]; // l'interior: 22 × 22 píxels, sense arribar al marc

// Estats d'una casella (vegeu NC a lector.c)
const MARCA = 1;
const PLENA = 2;
export const ENCERCLADA = 3;

/** Bits de motiu: per què cal que algú miri la fila. Fins al 32 els posa lector.c. */
const INSEGURA = 1; // la probabilitat no arriba al 99 %
const ANULLADA = 2; // una casella plena i cap creu nova
const DIVERSES = 4; // més d'una marca
const FLUIXA = 8; // molt més clara que les altres marques de l'alumne
const NO_ES_CLARA = 32; // una casella no se sap si és plena o té una creu gruixuda
const CLARS = INSEGURA | ANULLADA | NO_ES_CLARA; // els que es poden treure mirant la fila sencera
const RATLLA = 64; // la marca triada és una sola ratlla, o un traç que ve de fora
const ESBORRAT = 128; // l'escaneig ha perdut traços, i potser també en aquesta fila (vegeu esborrades())
/** Dubte poc important: segurament s'ha llegit bé, i només es consulta si el professor vol. L'objectiu és preguntar al voltant
    d'un 1 % de respostes, i un 1 % més de poc importants; no pas no equivocar-se mai. */
export const LLEU = 512;

/** Tinta que compta com a traç, de 0 a 255, segons com pinta el bolígraf de l'alumne. */
export const llindarDe = (l) => 84 * (l.boli || 0.8);

/** Píxels amb tinta d'un rectangle de la casella b. */
const quants = (tinta, b, llindar, x0, x1, y0, y1) => {
  let n = 0;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) if (tinta[(b * N + y) * N + x] > llindar) n++;
  return n;
};
/** Part de l'interior que té tinta: 0,2–0,4 una creu normal, fins a 0,7 una de gruixuda, i més de 0,9 una casella plena. */
export const coberta = (tinta, b, llindar) =>
  quants(tinta, b, llindar, DINS, FORA, DINS, FORA) / (FORA - DINS) ** 2;

/** La forma de la marca. amplada: com s'escampa, 1 si és igual en totes direccions, com una X; cap a 0,5 un tic; menys de
    0,28 una sola ratlla (el quocient de les desviacions en els dos eixos principals). lluny: distància del seu centre al de
    la casella, en mitges cares. */
export function forma(tinta, b, llindar) {
  let [n, sx, sy, xx, xy, yy] = [0, 0, 0, 0, 0, 0];
  for (let y = DINS; y < FORA; y++)
    for (let x = DINS; x < FORA; x++) {
      if (tinta[(b * N + y) * N + x] <= llindar) continue;
      n++;
      sx += x;
      sy += y;
      xx += x * x;
      xy += x * y;
      yy += y * y;
    }
  if (n < 8) return { amplada: 0, lluny: 1 };
  const [mx, my] = [sx / n, sy / n];
  const [a, c, d] = [xx / n - mx * mx, xy / n - mx * my, yy / n - my * my];
  const q = Math.hypot((a - d) / 2, c);
  return {
    amplada: Math.sqrt(Math.max(0, (a + d) / 2 - q) / ((a + d) / 2 + q)),
    lluny: Math.hypot(mx - 39.5, my - 39.5) / 12.9,
  };
}
const UNA_RATLLA = 0.28;
const UN_TIC = 0.62;

/** Un tros ple més gros que l'encreuament de dos traços: la casella és a mig ennegrir, i no se sap què volia dir. */
export function taca(tinta, b, llindar, k = 1) {
  const [curt, llarg] = [Math.round(11 * k), Math.min(22, Math.round(18 * k))];
  for (const [w, h] of [
    [curt, llarg],
    [llarg, curt],
  ])
    for (let y = 28; y + h <= 52; y += 2)
      for (let x = 28; x + w <= 52; x++)
        if (quants(tinta, b, llindar, x, x + w, y, y + h) >= 0.95 * w * h) return true;
  return false;
}

/** Els motius definitius de cada fila, un cop s'ha vist tot el full. */
export function motius(files, noCreus, perdudes) {
  return files.map(({ motiu, ratlla }, i) => {
    if (perdudes[i]) return (motiu & ~LLEU) | ESBORRAT;
    if (ratlla && !noCreus) return motiu | RATLLA | (motiu ? 0 : LLEU);
    return motiu;
  });
}

/** Un alumne que marca sempre amb tics o ratlles: es diu un sol cop, i no a cada fila. Torna quantes marques són, o 0. */
export function senseCreus(files) {
  const marques = files.filter((f) => f.tic !== undefined);
  const tics = marques.filter((f) => f.tic).length;
  return tics >= 4 && tics > 0.4 * marques.length ? tics : 0;
}

/** Repassa la decisió d'una fila. fila: { ini, n, v, p, motiu }, amb v l'opció triada, −1 en blanc o −2 més d'una, i p la
    probabilitat que sigui així. recupera: si encerclar una casella plena la torna a fer valer. rodones: si es veurien; amb menys
    de quatre fulls no se sap què hi ha imprès al voltant de les caselles, i no es veuen. k: quantes vegades més gruixut s'hi
    veu un traç que a les caselles dels fulls d'ara, si les del full són més petites. Torna { v, motiu, tic, ratlla, plena }:
    si la marca no s'escampa com una X, si és una sola ratlla, i si la fila es queda en blanc perquè només hi ha caselles
    plenes. */
export function repassa(l, { ini, n, v, p, motiu }, { recupera, rodones = true, k = 1 }) {
  const llindar = llindarDe(l);
  const tinta = Array.from({ length: n }, (_, o) => coberta(l.tinta, ini + o, llindar));
  const prob = (o, estat) => l.probs[4 * (ini + o) + estat];
  const lleu = (m) => (m ? m | LLEU : 0);
  const [normal, gruixuda, molta] = [0.42 * k, 0.6 * k, 0.75 * k]; // tinta d'una creu, i la que ja és massa
  const plena = Math.min(0.97, 0.9 * k);

  // Dues marques, i una té molta més tinta: és un gargot per anul·lar-la. Es proposa l'altra, i es consulta
  if (v === -2) {
    const M = tinta
      .map((t, o) => ({ t, o }))
      .filter(({ o }) => l.estats[ini + o] === MARCA)
      .sort((a, b) => a.t - b.t);
    if (M.length !== 2 || M[1].t < 1.35 * M[0].t) return { v, motiu };
    v = M[0].o;
  }
  if (v === -1) {
    // En un escaneig d'1 bit, d'una creu fluixa en poden quedar quatre punts: allà no hi ha res que sigui segur
    if (l.bit1) return { v, motiu };
    // Amb la casella ben plena, està anul·lada. Si encerclar-la la recupera, potser hi ha una rodona que no s'ha vist
    const totes = tinta.some((t) => t > plena) && tinta.every((t) => t < 0.1 || t > plena);
    if (totes && recupera) {
      const capRodona = rodones && tinta.every((_, o) => prob(o, ENCERCLADA) < 0.002);
      return { v, plena: true, motiu: capRodona ? lleu(motiu) : motiu };
    }
    if (totes) return { v, plena: true, motiu: motiu & ~CLARS };
    // Un puntet no és cap marca. Una creu molt fluixa gairebé no té tinta, però el rastre ocupa tota la casella
    const puntet = tinta.every((_, o) => coberta(l.tinta, ini + o, 0.4 * llindar) < 0.1);
    return { v, motiu: puntet && motiu === INSEGURA ? 0 : motiu };
  }
  if (l.estats[ini + v] === ENCERCLADA) return { v, motiu: p < 0.98 ? motiu : lleu(motiu) };

  const altres = tinta.filter((_, o) => o !== v);
  const net = (t) => t < 0.05;
  const anulla = altres.some((t) => t > 0.75);
  // Una sola casella, gairebé plena: està anul·lada, però es consulta
  if (tinta[v] > 0.85 * k && altres.every(net))
    return { v: -1, plena: true, motiu: motiu | ANULLADA };

  const { amplada, lluny } = forma(l.tinta, ini + v, llindar);
  const marca = { v, tic: amplada < UN_TIC, ratlla: amplada < UNA_RATLLA };
  const esX = prob(v, MARCA) > (anulla ? 0.9 : 0.99);
  // Una creu normal, o gruixuda si és sola, i a les altres caselles res o una de plena: és com manen les instruccions
  if (
    esX &&
    tinta[v] < (altres.every(net) ? gruixuda : normal) &&
    amplada > UN_TIC &&
    altres.every((t) => net(t) || t > 0.75)
  )
    motiu &= ~CLARS;
  if (amplada < UN_TIC && lluny > 0.4) motiu |= RATLLA; // un tros de rodona de la fila del costat
  if (tinta[v] > gruixuda && prob(v, PLENA) > 0.002) motiu |= NO_ES_CLARA;
  // És important si la casella triada pot ser en realitat una d'anul·lada, si la marca és molt fluixa i si la fila no
  // s'entén. Amb el doble de tinta o més en una altra casella, i ben escampada, sí que s'entén: allà hi ha un gargot
  const massa =
    taca(l.tinta, ini + v, llindar, k) ||
    tinta[v] > molta ||
    (tinta[v] > gruixuda && prob(v, MARCA) < 0.95);
  if (massa) motiu |= NO_ES_CLARA;
  const gargot = (t) => t > 0.55 && t > 2 * tinta[v];
  const entes =
    motiu & DIVERSES || p < 0.98
      ? tinta[v] < normal && altres.some(gargot) && altres.every((t) => net(t) || gargot(t))
      : true;
  return { ...marca, motiu: massa || motiu & FLUIXA || !entes ? motiu : lleu(motiu) };
}

/** Tinta de dins de la casella b, sense arribar al marc: quants píxels en tenen i de quin to és, de 0 a 1. */
function interior(l, b) {
  let n = 0;
  let s = 0;
  for (let y = 31; y < 49; y++)
    for (let x = 31; x < 49; x++) {
      const t = l.tinta[b * N * N + y * N + x];
      if (t > 60) {
        n++;
        s += t;
      }
    }
  return { n, to: n ? s / n / 255 : 0 };
}

/** Un escaneig d'1 bit (cada punt és blanc o negre) es menja els bolígrafs fluixos: les marques surten picades o no
    surten. Es coneix perquè a les que queden els falta tinta i perquè a caselles «buides» hi ha punts solts.
    Torna quines files s'han de comparar amb el paper: si es veu que falten traços, totes, perquè on hi ha una marca
    n'hi podia haver dues; i si no, les que tenen una marca molt més plena que les altres, que pot ser una casella
    ennegrida amb forats. */
export function esborrades(l, files) {
  const marques = files.map(({ ini, v }) => (v >= 0 ? interior(l, ini + v) : null));
  const M = marques.filter(Boolean);
  const to = mediana(M.map((m) => m.to));
  const plena = 1.6 * mediana(M.map((m) => m.n));
  let picades = 0;
  for (const { ini, n, v } of files)
    for (let o = 0; o < n && v === -1; o++) {
      const punts = interior(l, ini + o).n;
      if (punts > 0 && punts <= 30) picades++;
    }
  const dubtoses = l.files.slice(0, files.length).filter((f) => f.motiu).length; // abans de repassa()
  const hiFalta =
    !M.length ||
    l.boli < 0.97 ||
    to < 0.56 ||
    picades > 2 ||
    (to < 0.62 && (picades > 0 || dubtoses > 7));
  return marques.map((m) => hiFalta || m?.n > plena);
}
