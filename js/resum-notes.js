// ═══════════════════════════════════════════════════════════════════════
// js/resum-notes.js — El que el resum del centre treu de cada fitxer: de
// quina prova és i quin percentatge té cada alumne. Lògica sense pantalla.
//
// S'entenen els Excel de resultats d'aquest corrector i de la versió anterior,
// les feines senceres («Tota la feina») i qualsevol taula que tingui una
// columna «Nom» i una altra «%».
// ═══════════════════════════════════════════════════════════════════════

import { pla } from '../comu/base.js';
import { alumnes } from '../comu/feina.js';
import { cursCurt } from './centre.js';
import { esCompleta, etiquetaDe } from './clau.js';
import { FORMAT_RESULTATS, examenDelLlibre, feinaDeLlibre, llegeixMeta } from './fitxer.js';
import { examenDe } from './prova.js';
import { NIVELLS, nivellDe, resultats } from './puntuacio.js';

/** Les competències que es poden resumir. Castellà i anglès encara no es corregeixen aquí, però se'n pot portar la taula. */
export const COMPETENCIES = [
  { id: 'cat', nom: 'Llengua catalana', color: '#d6def1' },
  { id: 'cast', nom: 'Llengua castellana', color: '#bfd2e9' },
  { id: 'eng', nom: 'Llengua anglesa', color: '#f5e5a6' },
  { id: 'mat', nom: 'Competència matemàtica', color: '#c8e0b8' },
  { id: 'ct', nom: 'Competència cientificotecnològica', color: '#e5c8d6' },
];

/** «69 %», «69,5%», «0.69» → un número, o null. */
function numero(text) {
  const n = parseFloat(
    String(text ?? '')
      .replace('%', '')
      .replace(',', '.'),
  );
  return Number.isFinite(n) ? n : null;
}

/** La taula de notes d'un full: [{ nom, pct }], o null si no hi ha les columnes «Nom» i «%». */
function taula(files) {
  const cap = files
    .slice(0, 10)
    .findIndex((f) => f.some((c) => c.toLowerCase() === 'nom') && f.includes('%'));
  if (cap < 0) return null;
  const fila = files[cap];
  const [nom, pct] = [fila.findIndex((c) => c.toLowerCase() === 'nom'), fila.lastIndexOf('%')];
  const notes = files
    .slice(cap + 1)
    .map((f) => ({ nom: f[nom] ?? '', pct: numero(f[pct]) }))
    .filter((n) => n.pct !== null && !/^(clau|% encerts)$/i.test(n.nom));
  return notes.length ? notes : null;
}

/** El que hi ha en un llibre: { comp, edicio, grup, curs, notes: [{ nom, pct }], avis }. comp és null si no se sap. */
export function notesDeLlibre(fulls, nomDelFitxer) {
  const M = llegeixMeta(fulls);
  const feina = M.dada('FORMAT') === FORMAT_RESULTATS ? null : feinaDeLlibre(fulls, nomDelFitxer);
  if (feina) return deFeina(feina.feina, M);

  const visibles = fulls.filter((x) => !x.ocult);
  const full = visibles.find((x) => taula(x.files));
  if (!full) throw new Error('No hi trobo cap taula amb les columnes «Nom» i «%».');
  let notes = taula(full.files);
  // en una taula feta a mà, els percentatges poden ser de 0 a 1
  if (M.dada('FORMAT') !== FORMAT_RESULTATS && notes.every((n) => n.pct <= 1))
    notes = notes.map((n) => ({ ...n, pct: 100 * n.pct }));
  const etiquetes = new Set(full.files.slice(0, 5).flat().map(etiquetaDe));
  const { examen } = examenDelLlibre(M, etiquetes);
  const [, comp, edicio] = /^(cat|cast|eng|mat|ct)[_-](\d{4}-\d\d)/.exec(nomDelFitxer) || [];
  return {
    comp: examen?.comp ?? comp ?? null,
    edicio: examen?.edicio ?? edicio ?? '',
    grup: M.dada('GRUP'),
    curs: cursCurt(M.dada('CURS')),
    notes,
    avis: '',
  };
}

/** Una feina sencera porta les respostes, i no les notes: es calculen amb la seva clau o amb l'oficial. */
function deFeina(f, M) {
  const e = examenDe(f);
  const seva = esCompleta(f.clau?.respostes) ? f.clau.respostes : null;
  const clau = seva || e.clau;
  if (!clau)
    throw new Error('És una feina sencera, però no porta la clau i no en puc treure les notes.');
  return {
    comp: e.comp,
    edicio: e.edicio,
    grup: f.nom,
    curs: cursCurt(M.dada('CURS')),
    notes: resultats(alumnes(f), clau, e).map((r) => ({ nom: r.alumne.nom, pct: r.nota.pct })),
    avis: seva ? '' : 'No portava la clau sencera: he fet servir l’oficial.',
  };
}

const empremta = (notes) =>
  notes
    .map((n) => `${pla(n.nom)}|${n.pct}`)
    .sort()
    .join('\n');

/**
 * Compara un fitxer amb els altres de la mateixa competència: { igualQue, comuns: [noms], amb }. igualQue: un altre que té
 * exactament els mateixos alumnes i les mateixes notes. comuns: els noms que també surten a un altre.
 */
export function comparaAmb(fitxer, altres) {
  const mateixos = altres.filter((g) => g.comp && g.comp === fitxer.comp);
  const igualQue = mateixos.find((g) => empremta(g.notes) === empremta(fitxer.notes)) || null;
  const noms = new Map(fitxer.notes.filter((n) => n.nom).map((n) => [pla(n.nom), n.nom]));
  for (const amb of mateixos) {
    const comuns = amb.notes.filter((n) => noms.has(pla(n.nom))).map((n) => n.nom);
    if (comuns.length) return { igualQue, comuns, amb };
  }
  return { igualQue, comuns: [], amb: null };
}

/** Quants alumnes de cada nivell hi ha en unes notes: { total, nivells: [{ nivell, quants, pct }] }. */
export function repartiment(notes) {
  const total = notes.length;
  return {
    total,
    nivells: NIVELLS.map((nivell) => {
      const quants = notes.filter((n) => nivellDe(Math.round(n.pct)) === nivell).length;
      return { nivell, quants, pct: total ? (100 * quants) / total : 0 };
    }),
  };
}

/** 12,5 → «12,5 %» i 30 → «30 %»: amb un decimal, si cal. */
export const pctText = (p) => `${(Math.round(10 * p) / 10).toString().replace('.', ',')} %`;
