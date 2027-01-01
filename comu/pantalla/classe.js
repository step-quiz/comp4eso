// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/classe.js — Enganxar la llista de classe des d'un full de càlcul.
//
// Els alumnes que ja hi eren agafen el nom de la llista; els altres s'hi
// afegeixen sense cap resposta, i així es veu qui falta.
// ═══════════════════════════════════════════════════════════════════════

import { el, enumera, omple, plural } from '../base.js';
import { afegeix, alumnes, canviaAlumne, nouAlumne, obreSeccio } from '../feina.js';
import { avisa } from './avis.js';
import { obreFinestra } from './dialeg.js';

/** Posa una llista a una feina: { feina, nous, noms }. L = [{ seccio, alumnes: [{ codi, nom }] }]. */
function posaLlista(f, L, { numPreguntes, compara, ordre, clau = (a) => a.codi }) {
  const compte = { nous: 0, noms: 0 };
  const activa = f.activa;
  let g = f;
  for (const { seccio, alumnes: A } of L) {
    g = obreSeccio(g, seccio, ordre);
    const hi = new Map(alumnes(g, seccio).map((a) => [clau(a), a]));
    for (const { codi, nom } of A) {
      const vell = hi.get(clau({ codi, nom }));
      if (!vell || !nom || vell.nom === nom) continue;
      g = canviaAlumne(g, vell.id, { nom });
      compte.noms++;
    }
    const nous = A.filter((a) => !hi.has(clau(a)));
    compte.nous += nous.length;
    g = afegeix(
      g,
      seccio,
      nous.map((a) => nouAlumne(numPreguntes, a)),
      compara,
    );
  }
  return {
    feina: activa ? obreSeccio(g, activa, ordre) : obreSeccio(g, L[0].seccio, ordre),
    ...compte,
  };
}

export function enganxaLlista(app) {
  const { prova } = app;
  const text = el('textarea', {
    rows: 9,
    spellcheck: false,
    'aria-label': 'Llista d’alumnes',
    oninput: () => mira(),
  });
  const que = el('p', { className: 'resum-llista', 'aria-live': 'polite' });
  const boto = el(
    'button',
    { type: 'button', className: 'boto principal', disabled: true, onclick: () => posa() },
    'Posar-los',
  );
  const w = obreFinestra({
    titol: 'Enganxar la llista de classe',
    cos: [
      el(
        'p',
        null,
        'Al Google Sheets o a l’Excel, selecciona les columnes dels alumnes i copia-les (Ctrl+C). Aquí, enganxa-les (Ctrl+V). ',
        prova.llista.explicacio,
      ),
      text,
      que,
    ],
    peu: [
      el(
        'button',
        { type: 'button', className: 'boto', onclick: () => w.demanaTancar() },
        'Cancel·lar',
      ),
      boto,
    ],
  });
  let L = [];
  function mira() {
    const r = prova.llista.llegeix(text.value, app.feina.ara);
    L = r.seccions;
    const buida = !text.value.trim();
    que.className = `resum-llista ${L.length ? 'be' : 'mal'}`;
    omple(
      que,
      !buida &&
        (L.length
          ? `He entès ${enumera(L.map((x) => plural(x.alumnes.length, 'alumne', 'alumnes') + (prova.seccions ? ` de ${prova.seccions.nom(x.seccio)}` : '')))}.`
          : r.problema),
    );
    boto.disabled = !L.length;
  }
  function posa() {
    const opcions = {
      numPreguntes: prova.numPreguntes(app.feina.ara),
      compara: prova.compara,
      ordre: prova.seccions?.ids,
      clau: prova.llista.clau,
    };
    const { feina, nous, noms } = posaLlista(app.feina.ara, L, opcions);
    w.tanca(true);
    app.fes(() => feina);
    const fets = [
      nous && `${plural(nous, 'alumne nou', 'alumnes nous')}`,
      noms && `${plural(noms, 'nom posat', 'noms posats')}`,
    ].filter(Boolean);
    avisa(
      fets.length ? `Llista posada: ${enumera(fets)}.` : 'Ja hi eren tots, amb el mateix nom.',
      { accio: fets.length ? { text: 'Desfer', fes: app.desfes } : null, clau: 'llista' },
    );
  }
  text.focus();
  return w.resultat;
}
