// ═══════════════════════════════════════════════════════════════════════
// js/fitxer.js — Tota la feina d'un grup en un sol Excel, i tornar-la a obrir.
//
// El full «Respostes» porta el número, el nom i les respostes de cada alumne,
// escrites com surten al paper («—» en blanc, «?» no vàlida). Es pot corregir
// a mà: el que es llegeix en obrir-lo és el que s'hi veu. El full «Clau» en
// porta una còpia, i el full amagat _meta, la resta (de quina prova és, els
// dubtes i el full de cadascú), sempre pel número de l'alumne, perquè no es
// barregi si algú n'ordena les files.
//
// També s'obren els fitxers de la versió anterior («…_respostes_cb4eso.xlsx»).
// ═══════════════════════════════════════════════════════════════════════

import {
  BLANC,
  NO_VALIDA,
  afegeix,
  alumnes,
  nouAlumne,
  novaFeina,
  obreSeccio,
} from '../comu/feina.js';
import { INSEGURA } from '../comu/omr/motius.js';
import { COMPETENCIES, EDICIO_ANTIGA } from '../data/edicions.js';
import { deFiles, etiquetaDe, lletraDe } from './clau.js';
import { EXAMENS, examen, examenDe, textDe } from './prova.js';

const FORMAT = 'step-quiz-feina-1';
export const FORMAT_RESULTATS = 'step-quiz-resultats-1';

const escrita = (e, v, q) =>
  v === null ? '' : v === BLANC ? '—' : v === NO_VALIDA ? '?' : textDe(e, v, q);

/** Les columnes de les preguntes, per a comu/excel.js. */
export const columnesDePreguntes = (e) =>
  e.items.map(({ etiqueta }) => ({ titol: etiqueta, ample: etiqueta.length > 2 ? 6 : 5 }));

/** El que ha contestat cadascú. */
export function fullDeRespostes(f) {
  const e = examenDe(f);
  const A = alumnes(f);
  return {
    nom: 'Respostes',
    columnes: [{ titol: 'Núm.', ample: 6 }, { titol: 'Nom', ample: 28 }, ...columnesDePreguntes(e)],
    files: A.map((a, i) => [i + 1, a.nom, ...a.respostes.map((v, q) => escrita(e, v, q))]),
    marca: (r, c) => c > 1 && A[r].motius[c - 2] !== 0,
  };
}

export const fullDeClau = ({ examen: id, respostes }) => {
  const e = examen(id);
  return {
    nom: 'Clau',
    columnes: [{ titol: 'Pregunta', ample: 24 }, ...columnesDePreguntes(e)],
    files: [[e.nom, ...respostes.map((v, q) => escrita(e, v, q))]],
  };
};

/** El full amagat que diu de què és un llibre: files de [nom, valors…]. */
export const fullDeMeta = (files) => ({
  nom: '_meta',
  columnes: [{}, {}, {}, {}],
  files,
  ocult: true,
});

/** Tots els fulls del llibre d'una feina. centre: { centre, curs }. */
export function fullsDeFeina(f, { centre, curs }) {
  const A = alumnes(f);
  const dubtes = (a) => Object.fromEntries(a.motius.flatMap((m, q) => (m ? [[q + 1, m]] : [])));
  return [
    fullDeRespostes(f),
    ...(f.clau ? [fullDeClau(f.clau)] : []),
    fullDeMeta([
      ['FORMAT', FORMAT],
      ['PROVA', f.prova],
      ['EXAMEN', f.activa],
      ['GRUP', f.nom],
      ['CENTRE', centre],
      ['CURS', curs],
      ['CREADA', new Date(f.creada).toISOString()],
      ...f.documents.map((d) => ['DOCUMENT', d.pagines, ...d.fitxers]),
      ...A.flatMap((a, i) => (a.full ? [['FULL', i + 1, a.full]] : [])),
      ...A.flatMap((a, i) =>
        a.motius.some(Boolean) ? [['DUBTES', i + 1, JSON.stringify(dubtes(a))]] : [],
      ),
    ]),
  ];
}

// ─── Tornar-la a obrir ───────────────────────────────────────────────

/** Les files de _meta: dada('GRUP') en torna el primer valor i totes('FULL'), totes les files. */
export function llegeixMeta(fulls) {
  const files = fulls.find((x) => x.nom === '_meta')?.files || [];
  return {
    dada: (nom) => files.find((m) => m[0] === nom)?.[1] || '',
    totes: (nom) => files.filter((m) => m[0] === nom).map((m) => m.slice(1)),
  };
}

/** De quin examen és un llibre: { examen } o { perQueNo }. */
export function examenDelLlibre(M, etiquetes) {
  const comp = M.dada('COMPETENCIA');
  const id = M.dada('EXAMEN') || (comp && `${comp} ${M.dada('EDICIO') || EDICIO_ANTIGA}`);
  if (id) {
    const e = examen(id);
    if (e) return { examen: e };
    const [c, edicio] = id.split(' ');
    return {
      perQueNo: `és de ${COMPETENCIES[c]?.nom ?? c} ${edicio}, i aquesta prova encara no la tinc`,
    };
  }
  const bons = EXAMENS.filter((e) => e.items.every((it) => etiquetes.has(it.etiqueta)));
  const justos = bons.filter(
    (e) => e.items.length === Math.max(...bons.map((x) => x.items.length)),
  );
  return justos.length === 1
    ? { examen: justos[0] }
    : { perQueNo: 'no diu de quina prova és, i les preguntes no m’ho aclareixen' };
}

/** La fila que porta els números de les preguntes, i a quina columna és cada cosa. */
function capcalera(files, e) {
  const lloc = new Map(e.items.map((it, q) => [it.etiqueta, q]));
  let millor = null;
  for (const [r, fila] of files.slice(0, 5).entries()) {
    const preguntes = new Map(); // columna → pregunta
    fila.forEach((c, k) => {
      const q = lloc.get(etiquetaDe(c));
      if (q !== undefined) preguntes.set(k, q);
    });
    if (preguntes.size > (millor?.preguntes.size ?? 0)) millor = { r, preguntes };
  }
  if (new Set(millor?.preguntes.values()).size < e.items.length) return null;
  // als fitxers antics, «Nom» ocupava dues files i el número era a l'última columna, «Codi»
  const on = (...noms) => {
    for (const fila of files.slice(0, millor.r + 1)) {
      const k = fila.findIndex((c) => noms.includes(c.toLowerCase()));
      if (k >= 0) return k;
    }
    return -1;
  };
  return { ...millor, nom: on('nom', 'alumne'), num: on('núm.', 'num.', 'num', 'codi') };
}

/**
 * Entén un llibre: { feina, avisos, centre }, o null si no hi ha cap taula de respostes. Llança un error si n'hi ha una
 * que no es pot fer servir.
 */
export function feinaDeLlibre(fulls, nomDelFitxer) {
  const visibles = fulls.filter((x) => !x.ocult);
  const full = visibles.find((x) => x.nom === 'Respostes');
  if (!full) return null;
  const M = llegeixMeta(fulls);
  if (M.dada('PROVA') === 'cangur')
    throw new Error(
      `${nomDelFitxer} és una feina del corrector del Cangur, i aquí no es pot obrir.`,
    );
  const { examen: e, perQueNo } = examenDelLlibre(
    M,
    new Set(full.files.slice(0, 5).flat().map(etiquetaDe)),
  );
  if (!e) throw new Error(`No puc obrir ${nomDelFitxer}: ${perQueNo}.`);
  const cap = capcalera(full.files, e);
  if (!cap) throw new Error(`No puc obrir ${nomDelFitxer}: les preguntes no són les de ${e.nom}.`);

  const fullsDe = new Map(M.totes('FULL').map(([n, full]) => [n, +full || null]));
  for (const p of M.dada('PAGES').split(',')) {
    const [codi, pagina] = p.split('=');
    if (codi) fullsDe.set(codi, +pagina || null);
  }
  const motiusDe = new Map(M.totes('DUBTES').map(([n, text]) => [n, llegeixDubtes(text)]));
  for (const [codi, ...marques] of fulls.find((x) => x.nom === '_flags')?.files.slice(1) || [])
    motiusDe.set(codi, new Map(marques.map((v, q) => [q, +v ? INSEGURA : 0])));

  const vistos = new Set();
  const avisos = [];
  let estranyes = 0;
  const A = [];
  for (const fila of full.files.slice(cap.r + 1)) {
    const casella = (k) => (k < 0 ? '' : (fila[k] ?? '').trim());
    const nom = casella(cap.nom);
    const respostes = Array(e.items.length).fill(null);
    for (const [k, q] of cap.preguntes) {
      const text = casella(k);
      respostes[q] = resposta(text, e.items[q]);
      if (text && respostes[q] === null) estranyes++;
    }
    if (!nom && respostes.every((v) => v === null)) continue;
    // si algú ha enganxat files d'un altre fitxer, hi pot haver números repetits: del segon no se'n sap ni el full
    const num = casella(cap.num) || String(A.length + 1);
    const seu = !vistos.has(num);
    vistos.add(num);
    const motius = respostes.map((v, q) => (seu && motiusDe.get(num)?.get(q)) || 0);
    A.push(
      nouAlumne(e.items.length, {
        nom: /^alum_\d+$/.test(nom) ? '' : nom, // el que hi posava la versió anterior si no en tenia
        respostes,
        motius,
        full: seu ? (fullsDe.get(num) ?? null) : null,
      }),
    );
  }
  if (!A.length) throw new Error(`A ${nomDelFitxer} no hi ha cap alumne.`);
  if (estranyes)
    avisos.push(
      `Hi ha ${estranyes === 1 ? 'una casella' : `${estranyes} caselles`} de ${nomDelFitxer} que no entenc: les he deixat per entrar`,
    );

  const clau = clauDelLlibre(fulls, e);
  const f = novaFeina('comp4eso', {
    nom: M.dada('GRUP'),
    clau: clau && { examen: e.id, respostes: clau },
    documents: M.totes('DOCUMENT').map(([n, ...noms]) => ({
      pagines: +n,
      fitxers: noms.filter(Boolean),
    })),
    creada: Date.parse(M.dada('CREADA')) || Date.now(),
  });
  return {
    feina: afegeix(obreSeccio(f, e.id), e.id, A),
    avisos,
    centre: M.dada('CENTRE'),
  };
}

/** La clau que porta el full «Clau» d'un llibre, o null. */
function clauDelLlibre(fulls, e) {
  const full = fulls.find((x) => x.nom === 'Clau' && !x.ocult);
  return full ? deFiles(full.files, e) : null;
}

function resposta(text, item) {
  if (text === NO_VALIDA) return NO_VALIDA;
  if (/^[—–\-_]$/.test(text)) return BLANC;
  return lletraDe(text, item);
}
function llegeixDubtes(text) {
  try {
    return new Map(Object.entries(JSON.parse(text)).map(([q, m]) => [+q - 1, m]));
  } catch {
    return new Map();
  }
}
