// ═══════════════════════════════════════════════════════════════════════
// js/omr/simulador.js — Fulls de 4t inventats, amb els dubtes que es triïn.
//
// Fa fitxers JPG com els d'un escàner i diu què hi ha posat. El lector els
// llegeix igual que els de debò: no sap que són simulats.
// ═══════════════════════════════════════════════════════════════════════
import { Paper, atzar, contesta, reparteix } from '../../comu/omr/paper.js';

/** Situacions que poden fer dubtar. exemple: com es diu a la llista de comprovació. */
export const MENES = [
  { id: 'dues', lloc: 'resposta', text: 'Dues creus a la mateixa pregunta', exemple: 'dues creus' },
  { id: 'fluixa', lloc: 'resposta', text: 'Una creu molt fluixa', exemple: 'creu molt fluixa' },
  {
    id: 'anullada',
    lloc: 'resposta',
    text: 'Una casella anul·lada i cap resposta nova',
    exemple: 'anul·lada, sense resposta nova',
  },
  {
    id: 'guixada',
    lloc: 'resposta',
    text: 'Una casella guixada de pressa i una creu a una altra',
    exemple: 'una de guixada i una creu',
  },
  {
    id: 'ratlla',
    lloc: 'resposta',
    text: 'Una sola ratlla en comptes d’una creu',
    exemple: 'una sola ratlla',
  },
  { id: 'mitja', lloc: 'resposta', text: 'Una casella a mig omplir', exemple: 'a mig omplir' },
  {
    id: 'tapat',
    lloc: 'pagina',
    text: 'Un full mig tapat per un altre paper',
    exemple: 'full mig tapat',
  },
];

/** El que no és cap dubte: les correccions que manen les instruccions, i un tic, que s'entén. */
const CLARES = ['corregida', 'recuperada', 'tic'];

const COSTAT = 3.81;
const FILA = 6.715;
const COLUMNES = [
  [42.8, 58.6, 74.5, 90.7, 103.4],
  [131.9, 147.9, 163.75, 180, 194],
];
/** examen: js/prova.js. nom: el que diu a la capçalera. */
function dibuixa(p, examen, nom) {
  for (const [x, y] of [
    [8.2, 22.6],
    [195, 8.5],
    [8.2, 289],
    [195, 289],
  ])
    p.rect(x - 2, y - 2, x + 2, y + 2, { fons: '#1c1c1c' });
  p.text(18, 18, 'Full de respostes', 4.4, { negreta: true });
  p.text(18, 25, examen.nom, 3.4, { negreta: true, color: '#777' });
  p.rect(96, 13, 138, 23, { fons: '#777', vora: null });
  p.text(117, 18, 'SIMULACIÓ', 3.6, { negreta: true, alinea: 'center', color: '#fff' });
  p.rect(147.8, 15.6, 192, 38.4, { vora: '#aaa' });
  p.text(169.9, 27, nom, 4.2, { alinea: 'center', color: '#333' });
  p.rect(18.2, 44, 192, 73.8);
  [
    'Només hi ha una resposta correcta per a cada pregunta.',
    'Si t’equivoques, omple tot el quadrat i marca amb una X la resposta correcta.',
    'Per recuperar una resposta que has omplert, encercla-la.',
  ].forEach((s, i) => p.text(21, 51 + 8 * i, `• ${s}`, 2.9));

  const { items, blocs } = examen;
  const tall = Math.ceil(items.length / 2);
  const Y = [91, 91];
  for (const b of blocs)
    for (const col of [0, 1]) {
      const [a, z] = col ? [Math.max(b.des, tall), b.fins] : [b.des, Math.min(b.fins, tall)];
      if (a < z) Y[col] = taula(p, items.slice(a, z), a, b.nom, COLUMNES[col], Y[col]);
    }

  p.rect(18, 271.2, 192, 281.8);
  p.text(19, 273.7, 'COM VALORES LA DIFICULTAT D’AQUESTA PROVA?', 2.5, { negreta: true });
  for (const [x, s] of [
    [39.1, 'Molt fàcil'],
    [79.7, 'Fàcil'],
    [121.9, 'Difícil'],
    [171.9, 'Molt difícil'],
  ]) {
    p.text(x - 3, 279, s, 2.4, { negreta: true, alinea: 'right' });
    p.casella(null, x, 279, COSTAT);
  }
}

/** Les files d'un bloc. Torna on comença el següent. */
function taula(p, items, i0, titol, xs, y) {
  const x0 = xs[0] - 24.8;
  const x1 = Math.max(xs[3] + 9, ...items.map((it) => xs[it.opcions.length - 1] + 3)); // que hi càpiga una rodona
  p.rect(x0, y - FILA / 2 - 6.6, x1, y - FILA / 2, { fons: '#d1d1d1' });
  p.text(x0 + 1, y - FILA / 2 - 3.3, titol.toUpperCase(), 2.6, { negreta: true });
  items.forEach((it, k) => {
    const cy = y + FILA * k;
    p.rect(x0, cy - FILA / 2, x1, cy + FILA / 2, { fons: k % 2 ? '#ededed' : '#fff' });
    p.text(x0 + 7, cy, it.etiqueta, 3.3, { negreta: true, alinea: 'center' });
    const noms = { bin: it.llargues, abcd: [...'abcd'] }[it.tipus] || it.opcions;
    const llocs = noms[0].length > 3 ? [xs[1], xs[3]] : xs.slice(0, noms.length);
    llocs.forEach((x, o) => {
      p.text(x - 3, cy, noms[o], noms[o].length < 8 ? 3.2 : 2.7, {
        negreta: true,
        alinea: 'right',
      });
      p.casella(`${i0 + k}|${o}`, x, cy, COSTAT);
    });
  });
  p.rect(x0 + 13.5, y - FILA / 2, x0 + 13.5, y + FILA * (items.length - 0.5));
  return y + FILA * (items.length - 1) + 16.2;
}

/**
 * Fa n fulls d'un examen. clau: la que se suposa que és bona; cada alumne n'encerta més o menys segons com en sap.
 * menes: ids de MENES, que surten `quants` cops cada una. correccions: si també n'hi ha de ben fetes, que no fan dubtar.
 * progres(k) s'espera abans de cada full.
 * Torna { fitxers, veritat: [{ nom, respostes, dubtes: [{ lloc, q, mena }] }] }; una resposta null vol dir que ni una
 * persona ho podria dir.
 */
export async function fesFulls({
  examen,
  clau,
  n,
  menes,
  quants,
  correccions,
  llavor,
  progres = () => {},
}) {
  const r = atzar(llavor);
  const Q = examen.items.length;
  const triades = MENES.filter((m) => menes.includes(m.id));
  const plans = reparteix(r, n, Q, triades, quants);
  const fitxers = [];
  const veritat = [];
  for (const [i, pla] of plans.entries()) {
    await progres(i);
    const nom = `simulat ${String(i + 1).padStart(2, '0')}`;
    const p = new Paper(r);
    dibuixa(p, examen, nomSimulat(i));
    const dubtes = [];
    const clares = new Map(correccions ? CLARES.map((mena) => [r.sencer(Q), mena]) : []);
    const sap = 0.35 + 0.6 * r();
    const respostes = examen.items.map(({ opcions }, q) => {
      const mena = pla.respostes.get(q);
      if (mena) dubtes.push({ lloc: 'resposta', q, mena });
      const bona = r() < sap ? 'ABCDE'.indexOf(clau[q]) : r.sencer(opcions.length);
      return contesta(p, q, opcions.length, bona, mena || clares.get(q) || 'x');
    });
    if (pla.pagina) {
      p.tapa();
      dubtes.push({ lloc: 'pagina', mena: pla.pagina });
    }
    fitxers.push(await p.escaneja(nom));
    veritat.push({ nom, respostes, dubtes });
  }
  return { fitxers, veritat };
}
export const nomSimulat = (i) => `Simulat ${i + 1}`;
