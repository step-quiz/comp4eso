// ═══════════════════════════════════════════════════════════════════════
// js/omr/revisio.js — Com queda cada full de 4t, i el que en convé saber.
//
// Lògica sense pantalla: la fan servir js/lectura.js i les proves. El registre
// d'un full és el de comu/omr/registre.js, i a més porta:
//   prova    si és d'una altra prova, de quina; null si no és cap de les conegudes
//   alumne   el nom, si se li ha posat: els fulls de 4t no porten cap codi
// ═══════════════════════════════════════════════════════════════════════

import { BLANC } from '../../comu/feina.js';
import { creaRegistre } from '../../comu/omr/registre.js';

/** Registre nou a partir del que torna Sessio.llegeix(). n: quants ítems té la prova. */
export const creaFull = (pag, nom, r, n) => ({
  ...creaRegistre(pag, nom, r, n),
  prova: r.prova ?? null,
  alumne: '',
});

/**
 * En un escaneig a doble cara, els fulls són a les pàgines senars i els dorsos a les parells, o al revés. Una pàgina
 * sense caselles allà on hi hauria d'haver un full no es pot deixar passar: potser s'ha escanejat malament.
 */
export function trobaPerduts(fulls) {
  const cares = [0, 0];
  const dorsos = [0, 0];
  fulls.forEach((f, i) => (f.estat === 'blanc' ? dorsos : cares)[i % 2]++);
  const cara = cares[0] >= cares[1] ? 0 : 1;
  const dobleCara = dorsos[1 - cara] >= 3 && cares[1 - cara] <= 0.1 * cares[cara];
  if (!dobleCara) return;
  fulls.forEach((f, i) => {
    if (f.estat !== 'blanc' || i % 2 !== cara) return;
    f.estat = 'perdut';
    f.error = 'No hi he trobat les caselles, i aquí hi hauria d’haver un full.';
  });
}

/** Les respostes en un sol text, per comparar-les, o null si n'hi ha tan poques que no volen dir res. */
const empremta = (respostes) =>
  respostes.filter((v) => v !== null && v !== BLANC).length < 5 ? null : respostes.join('');

/**
 * Fulls amb les mateixes respostes que un altre: potser és el mateix paper, escanejat dues vegades.
 * alumnes: els que ja són a la graella. Torna { entreElls: [[full, full]], jaHiSon: [full] }.
 */
export function repetits(fulls, alumnes = []) {
  const ja = new Set(alumnes.map((a) => empremta(a.respostes)).filter(Boolean));
  const primers = new Map();
  const R = { entreElls: [], jaHiSon: [] };
  for (const f of fulls) {
    const k = f.estat === 'llegit' && empremta(f.respostes);
    if (!k) continue;
    if (ja.has(k)) R.jaHiSon.push(f);
    if (primers.has(k)) R.entreElls.push([primers.get(k), f]);
    else primers.set(k, f);
  }
  return R;
}
