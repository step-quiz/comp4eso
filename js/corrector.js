// ═══════════════════════════════════════════════════════════════════════
// js/corrector.js — Les proves de 4t explicades a la pantalla comuna.
//
// És l'objecte `prova` que rep creaApp(): què vol dir cada peça és al
// contracte de comu/README.md. De quin examen es tracta ho diu f.activa.
// ═══════════════════════════════════════════════════════════════════════

import { pla, plural } from '../comu/base.js';
import { situacio } from '../comu/feina.js';
import { textMotiu } from '../comu/omr/motius.js';
import { llegeixLlista } from './llista.js';
import { columnesDe, examenDe, textDe } from './prova.js';
import { comHaAnat, puntua } from './puntuacio.js';

export const quart = {
  id: 'comp4eso',
  titol: 'Competències bàsiques',

  seccions: null, // cada feina és d'una sola prova
  numPreguntes: (f) => examenDe(f).items.length,
  etiqueta: (q, f) => examenDe(f).items[q].etiqueta,
  columnes: (f) => columnesDe(examenDe(f)),
  opcions: (q, f) => examenDe(f).items[q].opcions,
  textValor: (v, q, f) => textDe(examenDe(f), v, q),
  motiu: textMotiu,

  codi: null, // els fulls oficials no en porten: qui és cadascú ho diu el nom
  models: null,
  compara: null,

  llista: {
    explicacio: 'Un alumne per fila. Les columnes que no són el nom ni els cognoms no hi fan nosa.',
    clau: (a) => pla(a.nom),
    llegeix: (text, f) => {
      const noms = llegeixLlista(text);
      return {
        seccions: noms.length ? [{ seccio: f.activa, alumnes: noms.map((nom) => ({ nom })) }] : [],
        problema: 'No hi trobo cap nom.',
      };
    },
  },

  /** La nota de l'alumne que es veu, o null si encara no hi ha clau o l'alumne és a mitges. */
  nota(f, alumne) {
    const clau = f.clau?.respostes;
    if (!clau || situacio(alumne).buit) return null;
    if (clau.includes(null)) return { perQueNo: 'La clau no és completa' };
    const { fets, total } = situacio(alumne);
    if (fets < total) return null; // a mig entrar, la nota només despistaria
    const e = examenDe(f);
    const n = puntua(alumne.respostes, clau, e);
    return {
      text: `${plural(n.fets, 'encert', 'encerts')} · ${n.pct} %`,
      casella: (q) => comHaAnat(alumne.respostes[q], clau[q]),
      correcta: (q) => textDe(e, clau[q], q),
    };
  },
};
