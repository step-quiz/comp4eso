// ═══════════════════════════════════════════════════════════════════════
// comu/omr/zones.js — On és cada cosa en un full que ha passat pel lector.
//
// Una forma és el que torna Sessio.descriu(): { W, H, caselles, files }. Les
// primeres files són les preguntes; les altres, amb `camp`, identifiquen el
// full. Una zona és [x0, y0, x1, y1] en unitats de la forma, on el costat
// d'una casella fa 10,84. forma.marge és el que ocupa el número de la
// pregunta a l'esquerra de la primera casella, si no és el de sempre.
// ═══════════════════════════════════════════════════════════════════════

/** Les caselles de les files que compleixen una condició: [[x, y, mitja cara]]. */
export const casellesDe = (forma, condicio) =>
  forma.files.filter(condicio).flatMap((f) => forma.caselles.slice(f.ini, f.ini + f.n));

/** El rectangle que les conté, amb marges a esquerra, dreta, dalt i baix. */
export const zona = (C, e, d, t, b) => [
  Math.min(...C.map((c) => c[0])) - e,
  Math.min(...C.map((c) => c[1])) - t,
  Math.max(...C.map((c) => c[0])) + d,
  Math.max(...C.map((c) => c[1])) + b,
];

const MARGE = 42;
const margeDe = (forma) => forma.marge ?? MARGE;

/** La fila d'una pregunta, amb el número i les lletres impreses. */
export function zonaFila(forma, q) {
  const primera = (f) => forma.caselles[f.ini][0];
  // el número va a l'esquerra de la columna, encara que aquesta fila comenci més a la dreta que les veïnes
  const veines = casellesDe(
    forma,
    (f) => !f.camp && Math.abs(primera(f) - primera(forma.files[q])) < 60,
  );
  const fila = zona(
    casellesDe(forma, (_, i) => i === q),
    0,
    12,
    17,
    17,
  );
  return [Math.min(...veines.map((c) => c[0])) - margeDe(forma), ...fila.slice(1)];
}

/** Totes les preguntes juntes, amb els títols de les columnes. */
export const zonaPreguntes = (forma) =>
  zona(
    casellesDe(forma, (f) => !f.camp),
    margeDe(forma) + 4,
    20,
    42,
    24,
  );
