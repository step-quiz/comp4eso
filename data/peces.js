// ═══════════════════════════════════════════════════════════════════════
// data/peces.js — Les peces amb què es descriu una prova: els tipus de
// pregunta que hi ha als fulls de respostes i com se n'escriu la clau.
//
// Un ítem és una fila de caselles del full:
//   { etiqueta, tipus, opcions, llargues }
//     etiqueta   el número que hi ha imprès: '11', '14.1'
//     opcions    el nom curt de cada casella: ['V', 'F'], ['Av', 'In']
//     llargues   el nom sencer, si és un altre: ['Avantatge', 'Inconvenient']
// La resposta es desa sempre com la lletra de la casella: 'A' la primera, 'B'
// la segona, etc., encara que al full hi digui una altra cosa.
// ═══════════════════════════════════════════════════════════════════════

import { senseAccents } from '../comu/base.js';

export const LLETRES = 'ABCDE';

/** Els ítems d'un tram: (11, 13) → 11, 12 i 13; ('14.1', '14.4') → 14.1, 14.2, 14.3 i 14.4. */
function tram(des, fins, tipus, opcions, llargues = opcions) {
  const [, davant, n] = /^(?:(\d+)\.)?(\d+)$/.exec(des);
  const m = +/(\d+)$/.exec(fins)[1];
  return Array.from({ length: m - n + 1 }, (_, i) => ({
    etiqueta: `${davant ? `${davant}.` : ''}${+n + i}`,
    tipus,
    opcions,
    llargues,
  }));
}

export const abcd = (des, fins = des) => tram(des, fins, 'abcd', [...'ABCD']);
export const abcde = (des, fins = des) => tram(des, fins, 'abcde', [...'ABCDE']);
export const vf = (des, fins = des) => tram(des, fins, 'vf', ['V', 'F'], ['Vertader', 'Fals']);
/** Dues caselles amb una paraula cada una, com diu al full: bin('2.1', '2.4', 'Avantatge', 'Inconvenient'). */
export const bin = (des, fins, primera, segona) =>
  tram(des, fins, 'bin', [primera.slice(0, 2), segona.slice(0, 2)], [primera, segona]);

const LLETRA = /^[A-E]$/i;
const SEPARADORS = /^[\s,;.:|/·–—-]+/;

/**
 * Text → la resposta de cada ítem ('A'…'E'), o null si no quadra amb els ítems de punta a punta.
 *
 * Cada resposta es pot escriure com surt al full (V, Av, Avantatge) o amb la lletra de la casella (A la primera, B la
 * segona), però tota la clau ha de ser d'una de les dues maneres: «AC» podria ser «Ac» o la A d'una i la C de la següent.
 */
export function respostesDe(text, items) {
  const perNoms = (it, resta) => {
    const noms = [...it.llargues, ...it.opcions].map((nom, k) => [nom, k % it.opcions.length]);
    return noms.find(([nom]) => resta.toLowerCase().startsWith(senseAccents(nom).toLowerCase()));
  };
  const perLletres = (it, resta) => {
    const k = LLETRES.indexOf(resta[0].toUpperCase());
    return LLETRA.test(resta[0]) && k < it.opcions.length ? [resta[0], k] : null;
  };
  const net = senseAccents(text.normalize('NFC')); // «Si» també val per «Sí»
  for (const entesa of [perNoms, perLletres]) {
    let resta = net.replace(SEPARADORS, '');
    const R = [];
    for (const it of items) {
      const trobat = resta && entesa(it, resta);
      if (!trobat) break;
      R.push(LLETRES[trobat[1]]);
      resta = resta.slice(trobat[0].length).replace(SEPARADORS, '');
    }
    if (R.length === items.length && !resta) return R;
  }
  return null;
}
