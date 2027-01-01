// ═══════════════════════════════════════════════════════════════════════
// js/puntuacio.js — Els encerts, els nivells i com ha anat cada pregunta.
//
// Cada encert val un punt. Una resposta equivocada, una de no vàlida i una en
// blanc valen zero: aquí els errors no resten.
// ═══════════════════════════════════════════════════════════════════════

import { BLANC, NO_VALIDA, situacio } from '../comu/feina.js';

/** Els nivells d'assoliment, de més baix a més alt, i on acaba cadascun (en %, sense incloure'l). */
export const NIVELLS = [
  { id: 'NA', nom: 'Baix', fins: 50, color: '#b32c1f' },
  { id: 'AS', nom: 'Mitjà-baix', fins: 66.67, color: '#8f5600' },
  { id: 'AN', nom: 'Mitjà-alt', fins: 83.34, color: '#1a5276' },
  { id: 'AE', nom: 'Alt', fins: Infinity, color: '#17693a' },
];

export const percentatge = (fets, total) => Math.round((100 * fets) / total);
/** El nivell que correspon a un percentatge ja arrodonit. */
export const nivellDe = (pct) => NIVELLS.find((n) => pct < n.fins);

const compte = (fets, total) => {
  const pct = percentatge(fets, total);
  return { fets, total, pct, nivell: nivellDe(pct) };
};

/**
 * La nota d'un alumne: { fets, total, pct, nivell, errors, blancs, noValides, blocs: [compte], habilitats: [{ id, ...compte }] },
 * on un compte és { fets, total, pct, nivell }. El que encara no s'ha entrat compta com a blanc.
 */
export function puntua(respostes, clau, examen) {
  const encerts = examen.items.map((_, q) => respostes[q] !== null && respostes[q] === clau[q]);
  const quants = (test) => respostes.filter((v) => test(v ?? BLANC)).length;
  const de = (Q) => compte(Q.filter((q) => encerts[q]).length, Q.length);
  const tots = examen.items.map((_, q) => q);
  const total = de(tots);
  const blancs = quants((v) => v === BLANC);
  const noValides = quants((v) => v === NO_VALIDA);
  return {
    ...total,
    blancs,
    noValides,
    errors: total.total - total.fets - blancs - noValides,
    blocs: examen.blocs.map((b) => de(tots.slice(b.des, b.fins))),
    habilitats: Object.keys(examen.competencia.habilitats.noms).flatMap((id) => {
      const Q = tots.filter((q) => examen.habilitats[q] === id);
      return Q.length ? [{ id, ...de(Q) }] : [];
    }),
  };
}

/** Una fila per alumne amb respostes: { alumne, nota, falten }. */
export const resultats = (alumnes, clau, examen) =>
  alumnes
    .filter((a) => !situacio(a).buit)
    .map((alumne) => ({
      alumne,
      nota: puntua(alumne.respostes, clau, examen),
      falten: examen.items.length - situacio(alumne).fets,
    }));

/**
 * Com ha anat cada pregunta: { q, encerts, n, pct, blancs, noValides, errades: [{ v, quants }] }, amb les respostes
 * equivocades de la més triada a la menys.
 */
export function perPregunta(alumnes, clau, examen) {
  const A = alumnes.filter((a) => !situacio(a).buit);
  return examen.items.map((_, q) => {
    const R = A.map((a) => a.respostes[q] ?? BLANC);
    const quants = (v) => R.filter((x) => x === v).length;
    const encerts = quants(clau[q]);
    return {
      q,
      n: A.length,
      encerts,
      pct: percentatge(encerts, A.length),
      blancs: quants(BLANC),
      noValides: quants(NO_VALIDA),
      errades: [...'ABCDE']
        .filter((v) => v !== clau[q] && quants(v))
        .map((v) => ({ v, quants: quants(v) }))
        .sort((a, b) => b.quants - a.quants),
    };
  });
}

/** Encert, error o blanc, per pintar una casella. null si encara no se sap. */
export function comHaAnat(valor, correcta) {
  if (valor === null || !correcta) return null;
  if (valor === BLANC) return 'blanc';
  return valor === correcta ? 'encert' : 'error';
}
