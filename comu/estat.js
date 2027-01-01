// ═══════════════════════════════════════════════════════════════════════
// comu/estat.js — On es guarda l'estat, amb desfer i refer.
//
// L'estat és un objecte que no es modifica mai: cada canvi en fa un de nou
// que comparteix amb l'anterior tot el que no ha canviat. Per això desfer és
// tornar a l'objecte d'abans, i per saber què s'ha de repintar n'hi ha prou
// de comparar amb ===.
// ═══════════════════════════════════════════════════════════════════════

const MEMORIA = 300; // passos que es poden desfer

/** enTornar(passat, ara): l'estat que queda en desfer o refer, si hi ha res d'ara que s'hagi de conservar. */
export function creaEstat(inicial, { enTornar = (passat) => passat } = {}) {
  let ara = inicial;
  let abans = [];
  let despres = [];
  const oients = new Set();

  const posa = (nou) => {
    const vell = ara;
    ara = nou;
    for (const fn of oients) fn(ara, vell);
    return ara;
  };

  return {
    get ara() {
      return ara;
    },
    get potDesfer() {
      return abans.length > 0;
    },
    get potRefer() {
      return despres.length > 0;
    },
    /** fn(estat) → estat nou. Un moviment del cursor no es desfà: { desfer: false }. */
    canvia(fn, { desfer = true } = {}) {
      const nou = fn(ara);
      if (nou === ara) return ara;
      if (desfer) {
        abans.push(ara);
        if (abans.length > MEMORIA) abans.shift();
        despres = [];
      }
      return posa(nou);
    },
    desfes() {
      if (!abans.length) return false;
      const passat = enTornar(abans.pop(), ara);
      despres.push(ara);
      posa(passat);
      return true;
    },
    refes() {
      if (!despres.length) return false;
      const futur = enTornar(despres.pop(), ara);
      abans.push(ara);
      posa(futur);
      return true;
    },
    /** Comença amb un altre estat, sense poder tornar a l'anterior. */
    substitueix(nou) {
      abans = [];
      despres = [];
      return posa(nou);
    },
    /** fn(nou, vell) a cada canvi. Torna la funció per deixar d'escoltar. */
    escolta(fn) {
      oients.add(fn);
      return () => oients.delete(fn);
    },
  };
}
