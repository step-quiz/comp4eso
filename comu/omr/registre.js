// ═══════════════════════════════════════════════════════════════════════
// comu/omr/registre.js — El que se sap de cada pàgina llegida, i què n'ha de
// mirar una persona. Lògica sense pantalla.
//
// Un «full» és el registre d'una pàgina del document:
//   estat       'llegit'     el lector l'ha llegit
//               'altra'      és d'una altra prova: no compta
//               'blanc'      pàgina sense caselles: no compta
//               'perdut'     no s'ha pogut llegir; algú ha de dir què se'n fa
//               'manual'     és un full, i les respostes s'entraran a mà
//               'descartat'  no compta
//   respostes[], motius[]    'A'…'E', BLANC o NO_VALIDA, i per què cal mirar-les (0 = segura)
//   esborrat    escaneig en blanc i negre pur que ha perdut traços: es compara tot amb el paper
//   vist        'paper' i els índexs de pregunta que ja ha confirmat una persona
//   img, forma  la pàgina redreçada, i quina de les formes que ha après el lector té
//   passat      ja és a la graella
// Cada prova hi afegeix el que li calgui: el codi, el nom…
// ═══════════════════════════════════════════════════════════════════════

import { ESBORRAT, LLEU } from './motius.js';

const ESTATS = { ok: 'llegit', altra: 'altra', blanc: 'blanc' };

/** Registre nou. r: el que torna Sessio.llegeix(). n: quantes respostes té un full. */
export function creaRegistre(pag, nom, r, n) {
  const llegit = r.estat === 'ok';
  return {
    pag,
    nom,
    estat: ESTATS[r.estat] || 'perdut',
    error: r.err || null, // el fitxer no s'ha pogut obrir
    forma: llegit ? r.forma : null,
    img: null,
    bit1: llegit && r.bit1,
    esborrat: llegit && r.motius.every((m) => m & ESBORRAT),
    noCreus: (llegit && r.noCreus) || 0,
    respostes: llegit ? [...r.respostes] : Array(n).fill(null),
    motius: llegit ? [...r.motius] : Array(n).fill(0),
    vist: new Set(),
    passat: false,
  };
}

export const compta = (f) => f.estat === 'llegit' || f.estat === 'manual';

const pendent = (f, q) => f.motius[q] !== 0 && !(f.motius[q] & LLEU) && !f.vist.has(q);
export const perComparar = (f) => f.esborrat && !f.vist.has('paper');
export const quantesPendents = (f) => f.motius.filter((_, q) => pendent(f, q)).length;

/**
 * Els dubtes importants, per ordre de pàgina: { f, tipus: 'pagina' | 'id' | 'paper' | 'resposta', q }.
 * senseIdentificar(f) diu si d'un full no se sap prou bé de qui és.
 */
export function dubtes(fulls, senseIdentificar = () => false) {
  const D = [];
  for (const f of fulls) {
    if (f.estat === 'perdut') D.push({ f, tipus: 'pagina' });
    if (!compta(f)) continue;
    if (senseIdentificar(f)) D.push({ f, tipus: 'id' });
    if (perComparar(f)) D.push({ f, tipus: 'paper' });
    else f.motius.forEach((_, q) => pendent(f, q) && D.push({ f, tipus: 'resposta', q }));
  }
  return D;
}

/** Els que només es miren si el professor vol: segurament s'han llegit bé, i si no els mira es donen per bons. */
export function dubtesLleus(fulls) {
  const sensePaper = fulls.filter((f) => compta(f) && !perComparar(f));
  const queden = (f, q) => f.motius[q] & LLEU && !f.vist.has(q);
  return sensePaper.flatMap((f) =>
    f.motius.flatMap((_, q) => (queden(f, q) ? [{ f, tipus: 'resposta', q }] : [])),
  );
}

/** El que passa d'un full a nouAlumne() de comu/feina.js. Una resposta que es dubta i que ningú no ha mirat hi va amb
    el que se n'ha llegit i el motiu, i a la graella surt marcada. */
export const perALaGraella = (f) => ({
  respostes: [...f.respostes],
  motius: f.motius.map((m, q) => (pendent(f, q) ? m : 0)),
  full: f.pag,
});
