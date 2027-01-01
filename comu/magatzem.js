// ═══════════════════════════════════════════════════════════════════════
// comu/magatzem.js — Les feines desades en aquest navegador (IndexedDB).
//
// Es desen les respostes, els noms i la clau; els fulls escanejats, mai. Una
// feina que fa DIES que no es toca s'esborra sola.
// ═══════════════════════════════════════════════════════════════════════

export const DIES = 30;

const BASE = 'step-quiz';
const CALAIX = 'feines';
const DIA = 24 * 3600e3;

const promet = (peticio) =>
  new Promise((ok, no) => {
    peticio.onsuccess = () => ok(peticio.result);
    peticio.onerror = () => no(peticio.error);
  });

let base = null;
function obreBase() {
  base ??= new Promise((ok, no) => {
    const p = indexedDB.open(BASE, 1);
    p.onupgradeneeded = () => p.result.createObjectStore(CALAIX, { keyPath: 'id' });
    p.onsuccess = () => {
      p.result.onversionchange = () => {
        p.result.close();
        base = null;
      };
      ok(p.result);
    };
    p.onerror = () => no(p.error);
    p.onblocked = () => no(new Error('La base de dades està ocupada en una altra pestanya.'));
  }).catch((e) => {
    base = null;
    throw e;
  });
  return base;
}
const calaix = async (mode) => (await obreBase()).transaction(CALAIX, mode).objectStore(CALAIX);

export class Trepitjada extends Error {}

/**
 * Desa una feina. abans: quan es va desar per últim cop des d'aquí, o null si és el primer. Si des d'una altra
 * pestanya s'ha desat després, no es trepitja: llança Trepitjada. Torna l'hora en què ha quedat desada.
 */
export async function desa({ id, prova, resum, feina }, abans) {
  const c = await calaix('readwrite');
  const vella = await promet(c.get(id));
  if (vella && abans !== null && vella.desada !== abans) throw new Trepitjada();
  const desada = Math.max(Date.now(), (vella?.desada ?? 0) + 1);
  await promet(c.put({ id, prova, desada, resum, feina }));
  return desada;
}

/** Les feines d'una prova, de la més nova a la més vella, sense les respostes. */
export async function llista(prova) {
  const totes = await promet((await calaix('readonly')).getAll());
  return totes
    .filter((r) => r.prova === prova)
    .sort((a, b) => b.desada - a.desada)
    .map(({ id, desada, resum }) => ({ id, desada, resum }));
}

export async function llegeix(id) {
  return (await promet((await calaix('readonly')).get(id))) || null;
}

export async function esborra(id) {
  await promet((await calaix('readwrite')).delete(id));
}

/** Esborra les que ja han caducat. Torna quantes eren. */
export async function neteja(ara = Date.now()) {
  const c = await calaix('readwrite');
  const velles = (await promet(c.getAll())).filter((r) => ara - r.desada > DIES * DIA);
  await Promise.all(velles.map((r) => promet(c.delete(r.id))));
  return velles.length;
}
