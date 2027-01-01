// ═══════════════════════════════════════════════════════════════════════
// formulari.js — El full de respostes de l'avaluació de final d'etapa.
//
// Cada competència té el seu full: files de quatre opcions (a–d), de cinc
// (A–E) i de dues (V/F, Sí/No…) repartides en dues columnes. Les posicions no
// estan escrites enlloc: es dedueixen dels fulls escanejats, i així serveix
// per a la prova de cada any. El que sí que se sap és quantes opcions té cada
// ítem, perquè ho diuen les dades de la prova (data/): amb això es comprova
// que el full és el que toca i es descarten les altres caselles que hi ha
// (la valoració de la dificultat, les optatives).
//
//   reconeix()  diu de quina prova és un full, i quina fila és cada ítem;
//   resultat()  passa la lectura d'una pàgina a respostes i dubtes.
// ═══════════════════════════════════════════════════════════════════════
import { mediana, tancaForma } from './lector.js';
import { esborrades, motius, repassa, senseCreus } from '../../comu/omr/marques.js';

const LLETRES = 'ABCDE';

// Valor a partir del qual una casella es dona per vista. Entre 0 i CLARA n'hi ha de molt tapades, però també hi ha text
// imprès que s'assembla a un marc
const CLARA = 0.2;

/** Valor de cada casella possible, de −0,3 a 0,7: alt si s'hi ha vist un quadrat o hi ha el marc imprès, negatiu si no hi
    ha res. Un quadrat que només surt en un full de molts pot venir d'una pàgina mal encaixada: allà mana el marc. */
function indicis(F, marcs) {
  const vista = (b) => F.caselles[b].vist >= Math.max(1, 0.1 * F.np);
  const s = F.caselles.map((_, b) => mediana(marcs.map((m) => m[b])));
  const bo = mediana(s.filter((_, b) => vista(b))) || 1;
  return s.map((v, b) => {
    const g = Math.min(1, v / bo) - 0.3;
    return vista(b) ? Math.max(g, 0.5) : g;
  });
}

/** Les files en l'ordre de lectura: la columna de l'esquerra de dalt a baix, i després la de la dreta. Sense els llocs on
    només hi ha paper: allà no hi pot haver cap casella. */
function filesDe(F, g, paper) {
  const M = new Map();
  F.caselles.forEach((c, b) => {
    if (c.bloc < 0 || paper[b]) return;
    const k = `${c.bloc}|${c.linia}`;
    if (!M.has(k)) M.set(k, { bloc: c.bloc, y: c.linia, b: [] });
    M.get(k).b.push(b);
  });
  const files = [...M.values()].sort((a, b) => a.bloc - b.bloc || a.y - b.y);
  for (const f of files) {
    f.b.sort((p, q) => g[q] - g[p]); // les caselles més clares, primer
    f.clares = f.b.filter((b) => g[b] > CLARA).length;
    // Una fila que només s'ha suposat ha de tenir almenys dues caselles clares
    f.hiEs = f.clares > 1 || f.b.some((b) => F.caselles[b].vist);
  }
  // Amb pocs fulls, entre dues files seguides val encara que no s'hi vegi res: entre dues taules hi sol haver més espai
  const pas = mediana(passos(files));
  const aProp = (f, h) =>
    h?.bloc === f.bloc && h.hiEs && Math.abs(Math.abs(h.y - f.y) / pas - 1) < 0.2;
  for (const [i, f] of files.entries())
    f.forat = !f.hiEs && F.np < 4 && aProp(f, files[i - 1]) && aProp(f, files[i + 1]);
  return files.filter((f) => f.hiEs || f.forat);
}
/** Les files seguides, juntes: una taula, o un tros. Dins d'un tros, tot el que té caselles és un ítem; però les optatives i
    la valoració, que van a part, no ho són cap. */
function trossos(files) {
  const pas = mediana(passos(files));
  const T = [];
  files.forEach((f, i) => {
    const h = files[i - 1];
    if (h?.bloc === f.bloc && f.y - h.y < 1.5 * pas) T.at(-1).push(i);
    else T.push([i]);
  });
  return T;
}
const passos = (files) =>
  files.flatMap((f, i) => (f.bloc === files[i - 1]?.bloc ? [f.y - files[i - 1].y] : []));

/** Les caselles de cada ítem. files: les files que són ítems, amb les opcions de cadascun a f.n. Torna null si n'hi ha cap
    que no se sap quines són.
    1. Les n més clares, si són prou clares. Si n'hi ha de tapades, les n millors quan no n'hi ha més o quan les altres
       queden lluny; només es miren les columnes on hi ha caselles en altres files.
    2. De les files que quedin, les de les mateixes columnes que l'ítem resolt de n opcions més proper, per dalt o per
       baix. Si no diuen el mateix, mana el que es veu dels marcs. */
function tria(F, g, files) {
  const lluny = (b, c) => Math.abs(F.caselles[b].x - F.caselles[c].x);
  const hiSon = (B, v) => B.every((b) => g[b] <= CLARA || v.includes(b)); // les que es veuen hi han de ser
  const perClaredat = (f) => {
    const { b: B, n } = f;
    if (g[B[n - 1]] > CLARA) return B.slice(0, n);
    const altres = files.filter((h) => h !== f && h.bloc === f.bloc);
    const enColumna = (b) => (h) => h.b.some((c) => g[c] > CLARA && lluny(b, c) < 4);
    const bones = B.filter((b) => altres.filter(enColumna(b)).length > 1);
    const [ultima, seguent] = [g[bones[n - 1]], g[bones[n]]];
    const separades = bones.length === n || (ultima > 0 && seguent < ultima - 0.2);
    return separades && hiSon(B, bones.slice(0, n)) ? bones.slice(0, n) : null;
  };
  const T = new Map(files.map((f) => [f, perClaredat(f)]));

  const resoltes = files.filter((h) => T.get(h));
  const comLaVeina = (f) => {
    const iguals = resoltes
      .filter((h) => h.n === f.n && h.bloc === f.bloc)
      .map((h) => ({ y: h.y, v: T.get(h).map((c) => f.b.find((b) => lluny(b, c) < 4)) }))
      .filter(({ v }) => !v.includes(undefined) && hiSon(f.b, v));
    const [p, q] = [iguals.filter((h) => h.y < f.y).at(-1), iguals.find((h) => h.y > f.y)]
      .filter(Boolean)
      .map(({ v }) => ({ v, es: v.reduce((s, b) => s + g[b], 0) }))
      .sort((u, w) => w.es - u.es);
    if (!p) return null;
    return !q || p.es - q.es > 0.12 || p.v.every((b) => q.v.includes(b)) ? p.v : null;
  };
  const caselles = files.flatMap((f) => T.get(f) || comLaVeina(f));
  return caselles.includes(null) ? null : caselles;
}

/** Reparteix els ítems per les files, en ordre. esperat[i] = opcions de l'ítem i. Pot saltar-se files que no en siguin
    cap. Torna { punts, caselles }, o null si no quadra. */
function reparteix(F, files, g, esperat) {
  const positiu = (b) => Math.max(0, g[b]);
  const suma = (v, f = Number) => v.reduce((s, x) => s + f(x), 0);
  // Com quadra una fila amb un ítem de n opcions, i què costa deixar-la sense cap. Un forat vol un ítem si pot ser
  const encaix = (f, n) => {
    if (f.b.length < n) return -Infinity;
    if (f.forat) return 0;
    return suma(f.b.slice(0, n), (b) => g[b]) - suma(f.b.slice(n), positiu);
  };
  const salt = (f) => (f.clares > 1 ? -Infinity : f.forat ? -2 : -0.6 * suma(f.b, positiu));
  const J = esperat.length;
  let fins = Array(J + 1).fill(-Infinity); // fins[j]: millor suma amb els primers j ítems ja col·locats
  fins[0] = 0;
  const cami = trossos(files).map((tros) => {
    let seg = fins;
    const triats = tros.map((i) => {
      const abans = seg;
      const triat = Array(J + 1).fill(false);
      seg = abans.map((v, j) => {
        const sense = v + salt(files[i]);
        const amb = j ? abans[j - 1] + encaix(files[i], esperat[j - 1]) : -Infinity;
        triat[j] = amb > sense;
        return triat[j] ? amb : sense;
      });
      return triat;
    });
    const lliure = tros.length === 1 || tros.every((i) => files[i].clares < 3);
    const usat = seg.map((v, j) => !lliure || v > fins[j]);
    fins = seg.map((v, j) => (usat[j] ? v : fins[j]));
    return { tros, triats, usat };
  });
  if (fins[J] === -Infinity) return null;
  const items = Array(J);
  let j = J;
  for (const { tros, triats, usat } of cami.reverse())
    if (usat[j]) for (let k = tros.length - 1; k >= 0; k--) if (triats[k][j]) items[--j] = tros[k];
  // Si el full no és el d'aquesta prova, o hi falta una fila, les altres encara es poden repartir, però corregudes.
  // Una casella molt tapada, amb el marc mig perdut, només és mitja falla si la fila del costat la té a la mateixa columna
  const deCostat = (b, i) =>
    [files[i - 1], files[i + 1]].some(
      (f) =>
        f?.bloc === files[i].bloc &&
        f.b.some((c) => g[c] > CLARA && Math.abs(F.caselles[c].x - F.caselles[b].x) < 4),
    );
  const falta = (x, i) => (g[x] >= 0 ? 0 : g[x] > -0.2 && deCostat(x, i) ? 0.5 : 1);
  const falles = items.map((i, j) =>
    files[i].forat ? 0 : suma(files[i].b.slice(0, esperat[j]), (x) => falta(x, i)),
  );
  const deMes = items.map((i, j) => Math.max(0, files[i].clares - esperat[j]));
  const encaixa = falles.every((n) => n < 2) && suma(falles) <= 0.1 * J + 1 && suma(deMes) <= 1;
  if (!encaixa || sobren(files, items)) return null;
  const caselles = tria(
    F,
    g,
    items.map((i, j) => ({ ...files[i], n: esperat[j] })),
  );
  return caselles && { punts: fins[J], caselles };
}
/** Queda alguna fila amb caselles enmig dels ítems d'una columna? Les optatives i la valoració són a dalt o a baix de tot. */
function sobren(files, items) {
  const enter = new Set(items);
  return files.some((f, i) => {
    if (enter.has(i) || f.clares < 2) return false;
    const seus = items.filter((k) => files[k].bloc === f.bloc);
    return seus.some((k) => k < i) && seus.some((k) => k > i);
  });
}

/** De quina prova és el full? proves[k][i] = opcions de l'ítem i; la primera és la que hi ha oberta i guanya els empats.
    Torna { prova, tria } o { files }, amb les opcions que s'han trobat a cada fila. */
export function reconeix(F, marcs, proves, paper = []) {
  const g = indicis(F, marcs);
  const files = filesDe(F, g, paper);
  let millor = null;
  proves.forEach((esperat, prova) => {
    const r = reparteix(F, files, g, esperat);
    if (r && (!millor || r.punts > millor.r.punts + 0.5)) millor = { prova, r };
  });
  if (!millor) return { files: files.map((f) => f.clares) };
  return { prova: millor.prova, tria: new Set(millor.r.caselles) };
}

/** Es queda només amb les caselles triades. F.files[i] passa a ser l'ítem i. */
export function tanca(F, marcs, tria) {
  F.caselles.forEach((c, b) => {
    c.segura = tria.has(b);
    c.fora = !c.segura;
  });
  return tancaForma(F, marcs);
}

// ─── De la lectura als dubtes ─────────────────────────────────────────
/** Lectura d'una pàgina en dades. respostes: 'A'…'E' segons la posició, '_' en blanc, '?' més d'una. */
export function resultat(F, l) {
  const files = l.files.map((f, i) => {
    const fila = { ...f, ini: F.files[i].ini, n: F.files[i].n };
    return { ...fila, ...repassa(l, fila, { recupera: true, rodones: F.np >= 4 }) };
  });
  const noCreus = senseCreus(files);
  const perdudes = l.bit1 ? esborrades(l, files) : [];
  return {
    noCreus,
    respostes: files.map(({ v }) => (v === -1 ? '_' : v === -2 ? '?' : LLETRES[v])),
    motius: motius(files, noCreus, perdudes),
  };
}
