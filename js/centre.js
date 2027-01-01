// ═══════════════════════════════════════════════════════════════════════
// js/centre.js — El centre i el curs que surten als informes.
//
// No són de cap feina: els recorda el navegador. El curs que s'hi ha escrit
// només val mentre dura aquell any acadèmic.
// ═══════════════════════════════════════════════════════════════════════

import { preferencies } from '../comu/base.js';

const RECORDAT = 'comp4eso-centre'; // { centre, curs, any }
const VELL = 'cb4-centre'; //          el de la versió anterior: { centre, curs }

/** El curs en marxa, d'1 de setembre a 31 d'agost: «2026-27». */
export function cursActual(avui = new Date()) {
  const y = avui.getFullYear() - (avui.getMonth() < 8 ? 1 : 0);
  return `${y}-${String(y + 1).slice(2)}`;
}

/** «2026-2027», «2026/27» i «2026-27» són el mateix curs. */
export const cursCurt = (text) =>
  text.trim().replace(/^(\d{4})\s*[-–/]\s*(?:\d\d)?(\d\d)$/, '$1-$2');

/** { centre, curs }. centre és '' mentre no se n'ha escrit cap. */
export function dadesDelCentre() {
  const d = preferencies.llegeix(RECORDAT);
  if (d)
    return { centre: d.centre, curs: d.any === cursActual() ? cursCurt(d.curs) : cursActual() };
  const { centre = '' } = preferencies.llegeix(VELL, {});
  return { centre: centre === 'Institut' ? '' : centre, curs: cursActual() }; // «Institut» volia dir que no n'hi havia
}

export function posaCentre(canvis) {
  preferencies.desa(RECORDAT, { ...dadesDelCentre(), ...canvis, any: cursActual() });
}
