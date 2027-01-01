// ═══════════════════════════════════════════════════════════════════════
// js/prova.js — Les proves de 4t que es poden corregir, i com es veuen.
//
// Un «examen» és una prova de data/edicions.js amb dades: 'mat 2025-26'. Una
// feina en corregeix un de sol, i el seu id és el de la secció (f.activa).
// ═══════════════════════════════════════════════════════════════════════

import { COMPETENCIES, PROVES } from '../data/edicions.js';
import { reparteix } from './columnes.js';

/** Les que ja es poden corregir, la més nova primer. */
export const EXAMENS = PROVES.filter((p) => p.estat === 'be').map((p) => {
  const c = COMPETENCIES[p.comp];
  return { ...p, nom: `${c.nom} ${p.edicio}`, curt: `${c.curt} ${p.edicio}`, competencia: c };
});
const perId = new Map(EXAMENS.map((e) => [e.id, e]));

/** L'examen d'un id, o undefined si l'aplicació no el té. */
export const examen = (id) => perId.get(id);
export const examenDe = (f) => perId.get(f.activa);

/** Les edicions que tenen alguna prova per publicar: [{ edicio, quan }]. */
export const PENDENTS = [
  ...new Map(
    PROVES.filter((p) => p.estat === 'pendent').map(({ edicio, quan }) => [
      edicio,
      { edicio, quan },
    ]),
  ).values(),
];

/** Com es veu una resposta: la lletra de la casella, o el que hi diu si no són A, B, C… */
export const textDe = (examen, v, q) => examen.items[q].opcions['ABCDE'.indexOf(v)] ?? v;

/** El dibuix de la graella, per a comu/pantalla/graella.js. Sempre el mateix objecte per a cada examen. */
const columnes = new Map();
export function columnesDe(e) {
  if (!columnes.has(e.id)) {
    columnes.set(
      e.id,
      reparteix(e.blocs, e.items).map((trossos) => ({
        blocs: trossos.map(({ bloc, des, fins }) => ({
          titol: des === e.blocs[bloc].des ? e.blocs[bloc].nom : `${e.blocs[bloc].curt} (continua)`,
          curt: e.blocs[bloc].curt,
          color: e.blocs[bloc].color,
          preguntes: Array.from({ length: fins - des }, (_, i) => des + i),
        })),
      })),
    );
  }
  return columnes.get(e.id);
}
