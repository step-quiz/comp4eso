// ═══════════════════════════════════════════════════════════════════════
// comu/feina.js — El que té obert un professor, i tot el que s'hi pot fer.
//
// Funcions pures: reben una feina i en tornen una altra, o la mateixa si no
// ha canviat res. Aquí no hi ha pantalla ni se sap quina prova es corregeix.
//
// Una feina:
//   id, prova, nom, creada       qui és («nom» és el del grup, i pot ser buit)
//   seccions, activa             les pestanyes (els nivells del Cangur) i l'id de la que es veu
//   clau                         la clau de respostes, amb la forma que vulgui cada prova, o null
//   documents                    [{ fitxers: [noms], pagines }] els fulls que s'han obert, en ordre
//   seguent                      el número del proper alumne
//   simulada                     true si els fulls són inventats
// Una secció:  { id, alumnes, cursor: { alumne: id, q } }
// Un alumne:   { id, codi, nom, model, respostes: [n], motius: [n], full }
//   respostes  una lletra, BLANC, NO_VALIDA o null si encara no s'ha entrat
//   motius     0, o per què cal mirar-la (bits de comu/omr/motius.js, que aquí tant fan)
//   full       el número del full, comptant tots els documents seguits, o null
// ═══════════════════════════════════════════════════════════════════════

export const BLANC = '_';
export const NO_VALIDA = '?';

// ─── Fer-ne de noves ─────────────────────────────────────────────────

export const novaFeina = (prova, canvis = {}) => ({
  id: crypto.randomUUID(),
  prova,
  nom: '',
  creada: Date.now(),
  seccions: [],
  activa: null,
  clau: null,
  documents: [],
  seguent: 1,
  simulada: false,
  ...canvis,
});

/** Un alumne tal com el volen afegeix() i mescla(): el número l'hi posen elles. */
export const nouAlumne = (n, { codi, nom = '', model = '', respostes, motius, full = null }) => ({
  id: 0,
  codi: String(codi ?? ''),
  nom,
  model,
  respostes: respostes ? [...respostes] : Array(n).fill(null),
  motius: motius ? [...motius] : Array(n).fill(0),
  full,
});

// ─── Mirar-la ────────────────────────────────────────────────────────

export const seccio = (f, id = f.activa) => f.seccions.find((s) => s.id === id) || null;
export const alumnes = (f, id) => seccio(f, id)?.alumnes || [];
export const totsElsAlumnes = (f) => f.seccions.flatMap((s) => s.alumnes);
/** Les seccions on hi ha algú. */
export const ambAlumnes = (f) => f.seccions.filter((s) => s.alumnes.length);

/** Els companys de secció d'un alumne, amb ell inclòs. */
export const alumnesDe = (f, { id }) =>
  f.seccions.find((s) => s.alumnes.some((a) => a.id === id))?.alumnes || [];

/** L'alumne i la casella on és el cursor: { s, a, q }. a és null si la secció és buida. */
export function onEs(f) {
  const s = seccio(f);
  const a = s?.alumnes.find((x) => x.id === s.cursor.alumne) || null;
  return { s, a, q: a ? s.cursor.q : 0 };
}

/** L'alumne que té un full, en qualsevol secció: { s, a } o null. */
export function deQuiEs(f, full) {
  for (const s of f.seccions) {
    const a = s.alumnes.find((x) => x.full === full);
    if (a) return { s, a };
  }
  return null;
}

/** Com està un alumne: { fets, total, mirar, buit, complet }. */
export function situacio(a) {
  const total = a.respostes.length;
  const fets = a.respostes.filter((v) => v !== null).length;
  const mirar = a.motius.filter(Boolean).length;
  return { fets, total, mirar, buit: !fets && !mirar, complet: fets === total && !mirar };
}

/** El mateix d'un conjunt. Els que no tenen res escrit són els que falten, i no compten com a mitges. */
export function resum(A) {
  const S = A.map(situacio);
  const comencats = S.filter((s) => !s.buit);
  return {
    alumnes: A.length,
    comencats: comencats.length,
    complets: comencats.filter((s) => s.complet).length,
    mirar: S.reduce((t, s) => t + s.mirar, 0),
    ambDubtes: S.filter((s) => s.mirar).length,
  };
}

export const numFulls = (f) => f.documents.reduce((t, d) => t + d.pagines, 0);

/** El primer full que no és de ningú, a partir d'un de donat. */
export function fullLliure(f, des = 1) {
  const ocupats = new Set(totsElsAlumnes(f).map((a) => a.full));
  const total = numFulls(f);
  for (let k = 0; k < total; k++) {
    const n = ((des - 1 + k) % total) + 1;
    if (!ocupats.has(n)) return n;
  }
  return null;
}

// ─── Canvis petits ───────────────────────────────────────────────────

const ambSeccio = (f, id, fn) => {
  const seccions = f.seccions.map((s) => (s.id === id ? fn(s) : s));
  return seccions.every((s, i) => s === f.seccions[i]) ? f : { ...f, seccions };
};
const ambAlumne = (f, idSeccio, idAlumne, fn) =>
  ambSeccio(f, idSeccio, (s) => {
    const A = s.alumnes.map((a) => (a.id === idAlumne ? fn(a) : a));
    return A.every((a, i) => a === s.alumnes[i]) ? s : { ...s, alumnes: A };
  });
const ambCursor = (f, idSeccio, cursor) =>
  ambSeccio(f, idSeccio, (s) =>
    s.cursor.alumne === cursor.alumne && s.cursor.q === cursor.q ? s : { ...s, cursor },
  );
const posat = (v, i, x) => (v[i] === x ? v : v.map((y, j) => (j === i ? x : y)));

export const canvia = (f, canvis) => ({ ...f, ...canvis });

// ─── Seccions ────────────────────────────────────────────────────────

/** Obre una secció. Si no hi era, la crea al lloc que li toca segons `ordre`, la llista de tots els ids. */
export function obreSeccio(f, id, ordre = [id]) {
  if (seccio(f, id)) return f.activa === id ? f : { ...f, activa: id };
  const nova = { id, alumnes: [], cursor: { alumne: null, q: 0 } };
  const seccions = [...f.seccions, nova].sort((a, b) => ordre.indexOf(a.id) - ordre.indexOf(b.id));
  return { ...f, seccions, activa: id };
}

// ─── El cursor ───────────────────────────────────────────────────────

/** On és millor començar amb un alumne: el primer dubte, si no el primer buit, i si no el final. */
function perOnComencar(a) {
  const dubte = a.motius.findIndex(Boolean);
  if (dubte >= 0) return dubte;
  const buit = a.respostes.indexOf(null);
  return buit >= 0 ? buit : a.respostes.length;
}

/** Va a un alumne de la secció activa o d'una altra. Sense q, a la casella que li toca. */
export function vesA(f, idAlumne, q = null) {
  const s = f.seccions.find((x) => x.alumnes.some((a) => a.id === idAlumne));
  if (!s) return f;
  const a = s.alumnes.find((x) => x.id === idAlumne);
  return ambCursor(obreSeccio(f, s.id), s.id, { alumne: a.id, q: q ?? perOnComencar(a) });
}

/** L'alumne d'abans (−1) o de després (+1). Als extrems no es mou. */
export function alumneDelCostat(f, pas) {
  const { s, a } = onEs(f);
  if (!a) return f;
  const altre = s.alumnes[s.alumnes.indexOf(a) + pas];
  return altre ? vesA(f, altre.id) : f;
}

export const vesAPregunta = (f, q) => {
  const { s, a } = onEs(f);
  return a ? ambCursor(f, s.id, { alumne: a.id, q }) : f;
};

/**
 * El dubte de després (+1) o d'abans (−1) del cursor, de qualsevol alumne de la secció, donant la volta.
 * En un alumne començat, una casella buida també s'ha de mirar.
 */
export function dubteDelCostat(f, pas = 1) {
  const { s, a, q } = onEs(f);
  if (!a) return f;
  const llocs = s.alumnes.flatMap((x) => {
    const buit = situacio(x).buit;
    return x.respostes.flatMap((v, k) => (x.motius[k] || (v === null && !buit) ? [{ x, k }] : []));
  });
  if (!llocs.length) return f;
  const ordre = ({ x, k }) => s.alumnes.indexOf(x) * 1e4 + k;
  const ara = ordre({ x: a, k: q });
  const altre =
    pas > 0
      ? llocs.find((l) => ordre(l) > ara) || llocs[0]
      : llocs.findLast((l) => ordre(l) < ara) || llocs.at(-1);
  return vesA(f, altre.x.id, altre.k);
}

/**
 * On porta una fletxa des d'una casella. `columnes` són llistes de preguntes, com es veuen: amunt i avall segueixen el
 * número, i als costats es va a la mateixa alçada, encara que les columnes no tinguin les mateixes files.
 */
export function casellaDelCostat(q, direccio, columnes) {
  const n = columnes.flat().length;
  if (q >= n) return n - 1; // havia acabat: torna a l'última
  if (direccio === 'amunt') return Math.max(0, q - 1);
  if (direccio === 'avall') return Math.min(n - 1, q + 1);
  const c = columnes.findIndex((col) => col.includes(q));
  const altra = columnes[c + (direccio === 'dreta' ? 1 : -1)];
  if (!altra) return q;
  const alt = columnes[c].indexOf(q) / Math.max(1, columnes[c].length - 1);
  return altra[Math.round(alt * (altra.length - 1))];
}

export const mouCasella = (f, direccio, columnes) =>
  vesAPregunta(f, casellaDelCostat(onEs(f).q, direccio, columnes));

// ─── Les respostes ───────────────────────────────────────────────────

/** Escriu una resposta on és el cursor i passa a la següent. En acabar, el cursor queda fora: q = n. */
export function escriu(f, valor) {
  const { s, a, q } = onEs(f);
  if (!a || q >= a.respostes.length) return f;
  const g = ambAlumne(f, s.id, a.id, (x) => ({
    ...x,
    respostes: posat(x.respostes, q, valor),
    motius: posat(x.motius, q, 0),
  }));
  return vesAPregunta(g, q + 1);
}

/** Dona per bo el que s'ha llegit en un dubte, i passa al següent. */
export function confirma(f) {
  const { s, a, q } = onEs(f);
  if (!a || !a.motius[q] || a.respostes[q] === null) return f;
  return dubteDelCostat(ambAlumne(f, s.id, a.id, (x) => ({ ...x, motius: posat(x.motius, q, 0) })));
}

/** Dona per bo tot el que s'ha llegit d'un alumne. Les caselles buides continuen buides. */
export function confirmaTot(f) {
  const { s, a } = onEs(f);
  if (!a) return f;
  const queda = (m, q) => (a.respostes[q] === null ? m : 0);
  return dubteDelCostat(ambAlumne(f, s.id, a.id, (x) => ({ ...x, motius: x.motius.map(queda) })));
}

/**
 * Esborra la casella on és el cursor si hi ha res escrit; si no, la d'abans.
 * A la primera casella buida només es mou a l'última de l'alumne anterior: mai no s'esborra el que no es veu.
 */
export function esborra(f) {
  const { s, a, q } = onEs(f);
  if (!a) return f;
  const ple = (k) => a.respostes[k] !== null && a.respostes[k] !== undefined;
  const k = ple(q) ? q : q - 1;
  if (k < 0) {
    const abans = s.alumnes[s.alumnes.indexOf(a) - 1];
    return abans ? vesA(f, abans.id, abans.respostes.length - 1) : f;
  }
  const g = ambAlumne(f, s.id, a.id, (x) => ({
    ...x,
    respostes: posat(x.respostes, k, null),
    motius: posat(x.motius, k, 0),
  }));
  return vesAPregunta(g, k);
}

// ─── Els alumnes ─────────────────────────────────────────────────────

/** Posa alumnes a una secció, amb un número per a cadascun i en l'ordre que digui `compara`. */
export function afegeix(f, idSeccio, nous, compara = null) {
  let { seguent } = f;
  const A = nous.map((a) => ({ ...a, id: seguent++ }));
  const g = ambSeccio({ ...f, seguent }, idSeccio, (s) => {
    const alumnes = [...s.alumnes, ...A];
    if (compara) alumnes.sort(compara);
    const cursor = s.cursor.alumne ? s.cursor : { alumne: alumnes[0]?.id ?? null, q: 0 };
    return { ...s, alumnes, cursor };
  });
  return g;
}

/** Canvia el codi, el nom, el model o el full d'un alumne. */
export function canviaAlumne(f, idAlumne, canvis, compara = null) {
  const s = f.seccions.find((x) => x.alumnes.some((a) => a.id === idAlumne));
  if (!s) return f;
  const g = ambAlumne(f, s.id, idAlumne, (a) => ({ ...a, ...canvis }));
  return compara ? ambSeccio(g, s.id, (x) => ({ ...x, alumnes: x.alumnes.toSorted(compara) })) : g;
}

/** Treu un alumne. El cursor passa al que ocupa el seu lloc. */
export function treuAlumne(f, idAlumne) {
  const s = f.seccions.find((x) => x.alumnes.some((a) => a.id === idAlumne));
  if (!s) return f;
  const lloc = s.alumnes.findIndex((a) => a.id === idAlumne);
  return ambSeccio(f, s.id, (x) => {
    const A = x.alumnes.filter((a) => a.id !== idAlumne);
    if (x.cursor.alumne !== idAlumne) return { ...x, alumnes: A };
    const a = A[Math.min(lloc, A.length - 1)];
    return { ...x, alumnes: A, cursor: { alumne: a?.id ?? null, q: a ? perOnComencar(a) : 0 } };
  });
}

/**
 * Afegeix alumnes que poden ser-hi ja, i diu què ha passat: { feina, nous, omplerts, iguals }.
 * Un de nou és el mateix que un de vell si `clau` en torna el mateix valor.
 * Si el vell no té cap resposta, s'omple; si en té, mana `quins`: 'nous' o 'vells'.
 * El nom de la llista de classe es conserva sempre que n'hi hagi.
 */
export function mescla(f, idSeccio, nous, { clau = (a) => a.codi, quins = 'nous', compara } = {}) {
  const vells = new Map(alumnes(f, idSeccio).map((a) => [clau(a), a]));
  const compte = { nous: 0, omplerts: 0, iguals: 0 };
  const afegir = [];
  let g = f;
  for (const a of nous) {
    const vell = clau(a) ? vells.get(clau(a)) : null;
    if (!vell) {
      afegir.push(a);
      compte.nous++;
      continue;
    }
    vells.delete(clau(a)); // si n'arriben dos d'iguals, el segon no ha de tapar el primer
    const buit = situacio(vell).buit;
    compte[buit ? 'omplerts' : 'iguals']++;
    if (!buit && quins === 'vells') continue;
    const { model, respostes, motius, full } = a;
    g = canviaAlumne(g, vell.id, { nom: vell.nom || a.nom, model, respostes, motius, full });
  }
  return { feina: afegeix(g, idSeccio, afegir, compara), ...compte };
}

/** El full, les respostes i el model passen d'un alumne a un altre, i a l'inrevés: el que canvia és de qui són. */
export function intercanvia(f, idA, idB) {
  const tots = totsElsAlumnes(f);
  const [a, b] = [idA, idB].map((id) => tots.find((x) => x.id === id));
  if (!a || !b || a === b) return f;
  const contingut = ({ model, respostes, motius, full }) => ({ model, respostes, motius, full });
  return canviaAlumne(canviaAlumne(f, a.id, contingut(b)), b.id, contingut(a));
}

/** El full i les respostes d'un alumne passen a un altre que no en tenia. Si del primer no se'n sabia ni el nom, sobra. */
export function passaA(f, idA, idB) {
  const g = intercanvia(f, idA, idB);
  const a = totsElsAlumnes(g).find((x) => x.id === idA);
  return vesA(a?.nom ? g : treuAlumne(g, idA), idB);
}

/** Diu de qui és un full. Si ja el tenia un altre, l'altre es queda sense. */
export function posaFull(f, idAlumne, full) {
  const vell = full && deQuiEs(f, full)?.a;
  const g = vell && vell.id !== idAlumne ? canviaAlumne(f, vell.id, { full: null }) : f;
  return canviaAlumne(g, idAlumne, { full });
}

/** Apunta un document nou i diu a partir de quin número van els seus fulls: { feina, inici }. */
export function afegeixDocument(f, document) {
  const inici = numFulls(f);
  return { feina: { ...f, documents: [...f.documents, document] }, inici };
}
