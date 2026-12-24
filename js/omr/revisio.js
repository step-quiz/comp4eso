// ═══════════════════════════════════════════════════════════════════════
// js/omr/revisio.js — Què cal que miri una persona, i com queda cada full.
//
// Lògica sense DOM: la fan servir js/omr-ui.js i les proves.
//
// Un «full» és el registre d'una pàgina del document:
//   estat       'llegit'     el lector l'ha llegit
//               'altra'      és d'una altra prova: no compta
//               'blanc'      pàgina sense caselles (la redacció, un dors): no compta
//               'perdut'     no s'ha pogut llegir; algú ha de dir què se'n fa
//               'manual'     és un full, i les respostes s'entraran a mà
//               'descartat'  no compta
//   respostes[], motius[]    'A'…'E', '_' o '!', i per què cal mirar-les (0 = segura)
//   esborrat    escaneig en blanc i negre pur que ha perdut traços: es compara tot amb el paper
//   vist        'paper' i els índexs d'ítem que ja ha confirmat una persona
//   alumne      el nom, si se li ha posat
// ═══════════════════════════════════════════════════════════════════════

const ESBORRAT = 128; // com a marques.js
const LLEU = 512;

/** Bits de «motiu», de més a menys important, amb el text que s'ensenya. */
const MOTIUS = [
  [4, 'Hi ha més d’una resposta marcada.'],
  [2, 'Hi ha una casella anul·lada i cap resposta nova.'],
  [8, 'La marca és molt fluixa.'],
  [32, 'Hi ha una casella que no és clara.'],
  [64, 'Només s’hi veu una ratlla, no una creu.'],
  [16, 'Hi ha tinta en una casella que no compta.'],
  [ESBORRAT, 'L’escaneig és en blanc i negre pur i s’hi han perdut traços: mira el paper.'],
  [1, 'El lector no n’està prou segur.'],
];
/** Els dos motius més importants. Que el lector no n'estigui segur només es diu si no n'hi ha cap altre. */
export const textMotiu = (m) =>
  MOTIUS.filter(([bit]) => ((m & ~LLEU) === 1 ? 1 : m & ~1) & bit)
    .slice(0, 2)
    .map(([, text]) => text)
    .join(' ');

const ESTATS = { ok: 'llegit', altra: 'altra', blanc: 'blanc' };

/** Registre nou a partir del que torna Sessio.llegeix(). Q: quants ítems té la prova. */
export function creaFull(pag, nom, r, Q) {
  const llegit = r.estat === 'ok';
  return {
    pag,
    nom,
    estat: ESTATS[r.estat] || 'perdut',
    error: r.err || null, // el fitxer no s'ha pogut obrir
    prova: r.prova ?? null, // si és d'una altra, de quina
    forma: llegit ? r.forma : null,
    img: null,
    bit1: llegit && r.bit1,
    esborrat: llegit && r.motius.every((m) => m & ESBORRAT),
    noCreus: (llegit && r.noCreus) || 0,
    respostes: llegit ? [...r.respostes] : Array(Q).fill(null),
    motius: llegit ? [...r.motius] : Array(Q).fill(0),
    vist: new Set(),
    alumne: '',
  };
}

export const compta = (f) => f.estat === 'llegit' || f.estat === 'manual';

/** En un escaneig a doble cara, els fulls són a les pàgines senars i els dorsos a les parells, o al revés. Una pàgina
    sense caselles allà on hi hauria d'haver un full no es pot deixar passar: potser s'ha escanejat malament. */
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

const pendent = (f, q) => f.motius[q] !== 0 && !(f.motius[q] & LLEU) && !f.vist.has(q);
const perComparar = (f) => f.esborrat && !f.vist.has('paper');

/** Els dubtes importants, per ordre de pàgina: { f, tipus: 'pagina' | 'paper' | 'resposta', q }. */
export function dubtes(fulls) {
  const D = [];
  for (const f of fulls) {
    if (f.estat === 'perdut') D.push({ f, tipus: 'pagina' });
    if (!compta(f)) continue;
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

/** Parelles de fulls amb les mateixes respostes: potser és el mateix full, escanejat dos cops. */
export function repetits(fulls) {
  const primers = new Map();
  const P = [];
  for (const f of fulls) {
    if (f.estat !== 'llegit' || f.respostes.filter((v) => v !== '_').length < 5) continue;
    const k = f.respostes.join('');
    if (primers.has(k)) P.push([primers.get(k), f]);
    else primers.set(k, f);
  }
  return P;
}

/** Els alumnes tal com els vol js/state.js, a continuació dels que ja hi ha. La graella no distingeix el blanc de la
    resposta no vàlida; el que ningú no ha confirmat hi va amb la marca de dubte.
    ja: quants alumnes hi ha. inici: pàgines que té, al davant, el document del visor. */
export function perCarregar(fulls, ja = 0, inici = 0) {
  const d = { order: [], map: {}, flags: {}, names: {}, pages: {}, marcades: 0 };
  fulls.filter(compta).forEach((f, i) => {
    const k = String(ja + i + 1);
    const dubte = f.motius.map((_, q) => perComparar(f) || pendent(f, q));
    d.order.push(k);
    d.map[k] = f.respostes.map((v) => (v === '!' ? '_' : v));
    d.flags[k] = dubte.map((x) => (x ? 2 : null));
    d.names[k] = f.alumne || `alum_${k}`;
    d.pages[k] = inici + f.pag;
    d.marcades += dubte.filter(Boolean).length;
  });
  return d;
}

/** El que se n'apunta al full «Log OMR» de l'Excel: una fila per alumne. etiqueta(q) és el nom de l'ítem. */
export function registre(fulls, d, etiqueta) {
  return fulls.filter(compta).map((f, i) => {
    const k = d.order[i];
    const mirades = [...f.vist].filter((q) => typeof q === 'number').sort((a, b) => a - b);
    const nota = [
      f.estat === 'manual' && 'Respostes entrades a mà.',
      f.vist.has('paper') && 'Comparat amb el paper.',
      mirades.length &&
        !f.vist.has('paper') &&
        `Confirmades per una persona: ${mirades.map(etiqueta).join(', ')}.`,
      f.noCreus && 'Marca amb tics o ratlles.',
      f.bit1 && 'Escanejat en blanc i negre pur.',
    ];
    return {
      page: f.nom,
      name: d.names[k],
      valid: d.map[k].filter((v) => v !== null).length,
      total: d.map[k].length,
      tricky: 0,
      doubt: d.flags[k].filter(Boolean).length,
      comment: nota.filter(Boolean).join(' '),
      failed: false,
    };
  });
}
