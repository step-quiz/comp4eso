// ═══════════════════════════════════════════════════════════════════════
// js/clau.js — La clau de respostes: entendre-la i comprovar-la.
//
// Una clau és { examen: 'mat 2025-26', respostes: [lletra o null] }. Totes les
// funcions són pures.
//
// S'entenen la clau que porta el fitxer d'una feina (el full «Clau»), una taula
// amb una fila de números i una de respostes, el text que es copia del PDF
// oficial o d'un Excel, i els fitxers .txt de la versió anterior.
// ═══════════════════════════════════════════════════════════════════════

import { respostesDe } from '../data/peces.js';
import { COMPETENCIES, EDICIO_ANTIGA } from '../data/edicions.js';
import { EXAMENS, examen } from './prova.js';

const clauBuida = (e) => Array(e.items.length).fill(null);
export const esCompleta = (respostes) => !!respostes && respostes.every(Boolean);
export const esLaOficial = (e, respostes) =>
  !!e.clau && !!respostes && e.clau.every((v, q) => v === respostes[q]);

/** Una casella escrita («Av», «V», «c», «A») → la lletra de l'opció, o null. */
export function lletraDe(text, item) {
  const t = String(text ?? '').trim();
  return t ? (respostesDe(t, [item])?.[0] ?? null) : null;
}

const neta = (text) => String(text ?? '').trim();
/** «14.1», «14,1» i «14.1)» són la mateixa pregunta. */
export const etiquetaDe = (text) =>
  /^(\d+)(?:[.,](\d+))?[.)]?$/.exec(neta(text))?.slice(1).filter(Boolean).join('.');

/** Busca una fila (o una columna) amb els números de les preguntes i, al costat, les respostes. */
function enTaula(files, e) {
  const lloc = new Map(e.items.map((it, q) => [it.etiqueta, q]));
  for (const [r, fila] of files.entries()) {
    const cols = fila.flatMap((c, k) =>
      lloc.has(etiquetaDe(c)) ? [[k, lloc.get(etiquetaDe(c))]] : [],
    );
    if (cols.length < e.items.length / 2) continue;
    for (const altra of files.slice(r + 1, r + 4)) {
      const R = clauBuida(e);
      for (const [k, q] of cols) R[q] = lletraDe(altra[k], e.items[q]);
      if (R.filter(Boolean).length >= e.items.length / 2) return R;
    }
  }
  return null;
}
const girada = (files) =>
  Array.from({ length: Math.max(0, ...files.map((f) => f.length)) }, (_, c) =>
    files.map((f) => f[c] ?? ''),
  );

/** Les respostes que hi ha en unes files de caselles, o null si no s'hi troba cap clau d'aquest examen. */
export function deFiles(files, e) {
  const F = files.map((f) => f.map(neta)).filter((f) => f.some(Boolean));
  const taula = enTaula(F, e) || enTaula(girada(F), e);
  if (taula) return taula;
  // sense números: una fila o una columna que tingui exactament les respostes
  for (const G of [F, girada(F)])
    for (const fila of G) {
      const R = respostesDe(fila.join(' '), e.items);
      if (R) return R;
    }
  return respostesDe(F.flat().join(' '), e.items);
}

/** Text enganxat: una taula copiada d'un full de càlcul, o les respostes seguides amb números o sense. */
export function deText(text, e) {
  const files = text.split(/\r?\n/).map((l) => l.split('\t'));
  if (files.some((f) => f.length > 1)) {
    const R = deFiles(files, e);
    if (R) return R;
  }
  // «1. C  2. C  3. D» o una pregunta per línia; «14.1» és una pregunta, i no pas la 14 i un 1
  const parells = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*[.):–—-]*\s*(\p{L}+)/gu)];
  const R = clauBuida(e);
  for (const [, numero, valor] of parells) {
    const q = e.items.findIndex((it) => it.etiqueta === etiquetaDe(numero));
    if (q >= 0) R[q] = lletraDe(valor, e.items[q]);
  }
  if (R.filter(Boolean).length >= e.items.length / 2) return R;
  return respostesDe(text, e.items);
}

/**
 * Un fitxer .txt de la versió anterior: { examen, respostes }, o null si no ho és. Llança un error si no es pot fer
 * servir. compPerDefecte: la competència dels que no en diuen cap.
 */
export function deTxt(text, compPerDefecte = null) {
  const dada = (nom) => new RegExp(`^${nom}=(.*)$`, 'm').exec(text)?.[1].trim();
  const [comp, valors] = [dada('COMPETENCIA') || compPerDefecte, dada('RESPOSTES')];
  if (!comp || !valors) return null;
  const edicio = dada('EDICIO') || EDICIO_ANTIGA;
  const e = examen(`${comp} ${edicio}`);
  if (!e)
    throw new Error(
      `Aquesta clau és de ${COMPETENCIES[comp]?.nom ?? comp} ${edicio}, i aquesta prova encara no la tinc.`,
    );
  const V = valors.split(',').map(neta);
  if (V.length !== e.items.length)
    throw new Error(
      `Aquesta clau té ${V.length} respostes, i la prova de ${e.nom} en té ${e.items.length}.`,
    );
  // sempre hi ha la lletra de la casella: A la primera, B la segona
  const bona = (v, q) => (e.items[q].opcions['ABCDE'.indexOf(v)] && v ? v : null);
  return { examen: e.id, respostes: V.map((v, q) => bona(v.toUpperCase(), q)) };
}

/** De quins exàmens pot ser una clau que no ho diu: els que n'aprofiten més respostes. Gairebé sempre n'hi ha un de sol. */
export function serveixPer(files) {
  const quantes = (e) => (deFiles(files, e) || []).filter(Boolean).length;
  const Q = EXAMENS.map(quantes);
  return EXAMENS.filter((_, i) => Q[i] && Q[i] === Math.max(...Q));
}
