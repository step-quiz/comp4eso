// ═══════════════════════════════════════════════════════════════════════
// comu/base.js — Eines petites que fan servir tots els mòduls de pantalla.
// ═══════════════════════════════════════════════════════════════════════

const hiVa = (x) => x !== null && x !== undefined && x !== false;

/**
 * Crea un element: el('button', { className: 'boto', onclick }, 'Text', altreElement)
 * Les propietats amb guionet, `role` i `for` es posen com a atributs. Els fills nuls o falsos no hi van.
 */
export function el(nom, props, ...dins) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(props || {})) {
    if (!hiVa(v)) continue;
    if (k.includes('-') || k === 'role' || k === 'for') e.setAttribute(k, v);
    else e[k] = v;
  }
  e.append(...dins.filter(hiVa));
  return e;
}

/** Canvia el contingut d'un element, amb les mateixes regles que el(). */
export function omple(node, ...dins) {
  node.replaceChildren(...dins.filter(hiVa));
  return node;
}

/**
 * Fa que els fills d'un node siguin els que diu una llista, aprofitant els que ja hi són: no es perd ni el
 * focus ni el lloc on s'havia desplaçat. crea(dada) fa un fill, i posa(fill, dada) el posa al dia.
 */
export function sincronitza(node, dades, clau, crea, posa) {
  const vells = node.fillsPerClau || new Map();
  const nous = new Map();
  let lloc = node.firstChild;
  for (const d of dades) {
    const fill = vells.get(clau(d)) || crea(d);
    nous.set(clau(d), fill);
    if (fill === lloc) lloc = lloc.nextSibling;
    else node.insertBefore(fill, lloc);
    posa(fill, d);
  }
  for (const [k, fill] of vells) if (!nous.has(k)) fill.remove();
  node.fillsPerClau = nous;
}

/** 1440 → «1.440» */
export const enter = (n) => n.toLocaleString('ca');

/** 96.25 → «96,25» i 30 → «30» */
export const decimal = (n, xifres = 2) =>
  Number.isInteger(n) ? String(n) : n.toFixed(xifres).replace('.', ',');

/** «10.42» */
export const hora = (ms) => {
  const d = new Date(ms);
  return `${d.getHours()}.${String(d.getMinutes()).padStart(2, '0')}`;
};

export const plural = (n, un, molts) => `${enter(n)} ${n === 1 ? un : molts}`;

/** «a, b i c», o només les primeres coses si n'hi ha moltes: «a, b i 5 més». */
export function enumera(coses, max = 12) {
  const v = coses.length > max ? [...coses.slice(0, max), `${coses.length - max} més`] : [...coses];
  return v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} i ${v.at(-1)}`;
}

export const majuscula = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Per comparar noms: «Puig, Àngels» i «puig angels» són el mateix. */
export const pla = (text) =>
  senseAccents(text)
    .toLowerCase()
    .replace(/[.·’']/g, '')
    .replace(/[\s,]+/g, ' ')
    .trim();

export const senseAccents = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const espera = (ms) => new Promise((fet) => setTimeout(fet, ms));

/** Una funció que s'espera `ms` des de l'última crida. `.ja()` la fa de seguida si hi ha res pendent. */
export function endarrereix(fn, ms) {
  let rellotge = null;
  const fes = () => {
    clearTimeout(rellotge);
    rellotge = null;
    return fn();
  };
  const crida = () => {
    clearTimeout(rellotge);
    rellotge = setTimeout(fes, ms);
  };
  crida.ja = () => (rellotge === null ? undefined : fes());
  crida.anulla = () => {
    clearTimeout(rellotge);
    rellotge = null;
  };
  return crida;
}

/** Preferències del navegador. Si l'emmagatzematge està tapat, es treballa sense recordar-les. */
export const preferencies = {
  llegeix(nom, siNo = null) {
    try {
      return JSON.parse(localStorage.getItem(nom)) ?? siNo;
    } catch {
      return siNo;
    }
  },
  desa(nom, valor) {
    try {
      if (valor === null) localStorage.removeItem(nom);
      else localStorage.setItem(nom, JSON.stringify(valor));
      return true;
    } catch {
      return false;
    }
  },
};
