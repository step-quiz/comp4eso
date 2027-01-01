// ═══════════════════════════════════════════════════════════════════════
// js/noms-feina.js — Posar els noms als alumnes que ja són a la graella i que
// encara no en tenen, mirant-ne el full si és obert.
// ═══════════════════════════════════════════════════════════════════════

import { plural, pla } from '../comu/base.js';
import { alumnes, canviaAlumne, passaA, situacio } from '../comu/feina.js';
import { creaRetalls } from '../comu/omr/retalls.js';
import { avisa } from '../comu/pantalla/avis.js';
import { dibuixaCapcalera, nomsLliures, zonaCapcalera } from './lectura.js';
import { obreNoms } from './noms.js';

const senseNom = (f) => alumnes(f).filter((a) => !a.nom && !situacio(a).buit);

/** Posa un nom a un alumne. Si és el d'un de la llista que no tenia respostes, el full i les respostes passen a aquell. */
function posaNom(f, id, nom) {
  const deLaLlista = alumnes(f).find(
    (a) => a.id !== id && pla(a.nom) === pla(nom) && situacio(a).buit,
  );
  return deLaLlista ? passaA(f, id, deLaLlista.id) : canviaAlumne(f, id, { nom });
}

/** Per a comu/pantalla/munta.js: { quants(f), obre() }. */
export const nomsDeLaFeina = (app) => ({
  quants: (f) => senseNom(f).length,
  async obre() {
    const f = app.feina.ara;
    const A = senseNom(f);
    const { noms } = await obreNoms({
      files: A.map((a) => ({
        full: a.full ? `Full ${a.full}` : 'Sense full',
        nom: '',
        dibuixa: (llenc) => dibuixa(app, f, a.full, llenc),
      })),
      llista: nomsLliures(f),
    });
    const fets = A.map((a, i) => [a.id, noms[i]]).filter(([, nom]) => nom);
    if (!fets.length) return;
    const ara = app.feina.ara;
    app.fes(() => fets.reduce((g, [id, nom]) => posaNom(g, id, nom), ara));
    avisa(`${plural(fets.length, 'nom posat', 'noms posats')}.`, {
      accio: { text: 'Desfer', fes: app.desfes },
      clau: 'noms',
    });
  },
});

/** La capçalera d'un full de la feina, si el document encara és obert. */
async function dibuixa(app, f, full, llenc) {
  const lectura = app.fulls.lectures.get(full);
  if (lectura) {
    const R = creaRetalls({ doc: null, formes: [lectura.forma] });
    await R.retall(llenc, { img: lectura.img, forma: 0 }, zonaCapcalera(lectura.forma));
    return R.buida();
  }
  const lloc = full && app.fulls.troba(f.documents, full);
  if (lloc) return dibuixaCapcalera(llenc, await lloc.doc.getPage(lloc.p));
  llenc.hidden = true;
}
