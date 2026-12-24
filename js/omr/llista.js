// ═══════════════════════════════════════════════════════════════════════
// js/omr/llista.js — Llista de la classe, per posar nom als fulls.
//
// Els fulls oficials no porten cap codi que es pugui llegir: el nom l'ha de
// posar una persona mirant la capçalera. Amb la llista enganxada n'hi ha prou
// d'escriure'n el començament, o d'omplir-los tots de cop si els fulls van en
// el mateix ordre. Lògica sense DOM.
// ═══════════════════════════════════════════════════════════════════════

const CAPCALERA =
  /^(n[uú]m\.?|n\.?|nom|noms|cognoms?|primer cognom|segon cognom|alumnes?|alumnat|grup|classe)$/i;

/** «Àngels» i «angels» han de quadrar. */
export const pla = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f·.’']/g, '')
    .trim();

/** Text enganxat → noms, un per línia. S'hi admeten columnes, el número de llista al davant i la capçalera; les
    caselles amb xifres o amb una sola lletra (grup, correu, S/N) no es miren. */
export function llegeixLlista(text) {
  return text
    .split(/\r?\n/)
    .map((linia) => {
      const camps = linia
        .split(/[\t;]/)
        .map((c) => c.replace(/^\s*"(.*)"\s*$/, '$1').replace(/^\s*\d+\s*[.,)ª-]*\s*/, ''))
        .filter((c) => /\p{L}{2}/u.test(c) && !/[\d@]/.test(c));
      if (camps.every((c) => CAPCALERA.test(c.trim()))) return '';
      return camps.join(' ').replace(/\s+/g, ' ').trim();
    })
    .filter(Boolean);
}

/** El primer nom lliure de la llista que quadra amb el que s'ha escrit: cada tros ha de començar una paraula del nom,
    i es prefereix el nom que comença igual. */
export function suggereix(text, llista, usats) {
  const trossos = pla(text)
    .split(/[\s,]+/)
    .filter(Boolean);
  if (!trossos.length) return '';
  const quadren = llista.filter((nom) => {
    const paraules = pla(nom).split(/[\s,-]+/);
    return !usats.has(nom) && trossos.every((t) => paraules.some((p) => p.startsWith(t)));
  });
  return quadren.find((nom) => pla(nom).startsWith(trossos[0])) || quadren[0] || '';
}

/** Posa els noms de la llista per ordre. Els fulls que ja en tenien un també canvien. */
export const perOrdre = (llista, n) => Array.from({ length: n }, (_, i) => llista[i] || '');

/** L'alumne del full i no l'ha entregat: el seu nom salta, i els de sota pugen un lloc. */
export function salta(noms, i, llista) {
  const nous = [...noms.slice(0, i), ...noms.slice(i + 1)];
  const ultim = Math.max(...nous.map((n) => llista.indexOf(n)), llista.indexOf(noms[i]));
  return [...nous, llista[ultim + 1] || ''];
}
