// ═══════════════════════════════════════════════════════════════════════
// comu/fitxers.js — Fitxers que entren i fitxers que surten.
// ═══════════════════════════════════════════════════════════════════════

import { el, senseAccents } from './base.js';

const ES_FULL = /\.(pdf|jpe?g|png|webp)$/i;
const ES_LLIBRE = /\.xlsx?$/i;
const TIPUS_FULL = /^(application\/pdf|image\/(jpeg|png|webp))$/;

/** El que es pot triar o deixar anar a la pantalla d'inici. */
export const ACCEPTA = '.pdf,.jpg,.jpeg,.png,.webp,.xlsx,.xls,application/pdf,image/*';

/** Separa els fitxers que arriben: { fulls, llibres, textos, altres }. */
export function classifica(fitxers) {
  const r = { fulls: [], llibres: [], textos: [], altres: [] };
  for (const f of fitxers) {
    if (ES_FULL.test(f.name) || TIPUS_FULL.test(f.type)) r.fulls.push(f);
    else if (ES_LLIBRE.test(f.name)) r.llibres.push(f);
    else if (/\.txt$/i.test(f.name)) r.textos.push(f);
    else r.altres.push(f);
  }
  return r;
}

/** Obre el selector de fitxers del navegador. Torna els triats, o una llista buida. */
export function triaFitxers({ accepta = ACCEPTA, uns = true } = {}) {
  return new Promise((ok) => {
    const camp = el('input', { type: 'file', accept: accepta, multiple: uns, hidden: true });
    camp.onchange = () => {
      ok([...camp.files]);
      camp.remove();
    };
    camp.oncancel = () => {
      ok([]);
      camp.remove();
    };
    document.body.append(camp); // el Safari no obre un camp que no és a la pàgina
    camp.click();
  });
}

/** Fitxers que es deixen anar a qualsevol lloc de la finestra. rep(fitxers) */
export function escoltaFitxers(rep) {
  let dins = 0; // dragenter i dragleave salten a cada element de sota: es compten
  const marca = (si) => document.body.classList.toggle('arrossegant', si);
  const porta = (e) => e.dataTransfer?.types.includes('Files');
  addEventListener('dragenter', (e) => {
    if (porta(e) && ++dins === 1) marca(true);
  });
  addEventListener('dragleave', (e) => {
    if (porta(e) && --dins <= 0) marca(false);
  });
  addEventListener('dragover', (e) => {
    if (porta(e)) e.preventDefault();
  });
  addEventListener('drop', (e) => {
    if (!porta(e)) return;
    e.preventDefault();
    dins = 0;
    marca(false);
    rep([...e.dataTransfer.files]);
  });
}

/** Baixa un fitxer amb el nom que es digui. */
export function baixa(blob, nom) {
  const a = el('a', { href: URL.createObjectURL(blob), download: nom });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60e3); // el Safari encara el necessita una estona
}

/** «2027-03-18», amb l'hora d'aquí. */
export function data(d = new Date()) {
  const dos = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** nomFitxer(['cangur', '3ESO'], 'xlsx') → «cangur_3ESO_2027-03-18.xlsx» */
export const nomFitxer = (parts, extensio) =>
  `${[...parts, data()]
    .filter(Boolean)
    .map((p) => senseAccents(String(p)).replace(/[^\w.-]+/g, '-'))
    .join('_')}.${extensio}`;
