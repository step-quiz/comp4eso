// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/dequi.js — «No és seu…»: dir de quin alumne és un full.
//
// Les respostes són del full, no de l'alumne: si s'havien entrat o llegit
// mirant-lo, canvien d'alumne amb ell.
// ═══════════════════════════════════════════════════════════════════════

import { el, majuscula, omple, pla } from '../base.js';
import { alumnes, deQuiEs, intercanvia, passaA, posaFull, situacio } from '../feina.js';
import { avisa } from './avis.js';
import { confirma, obreFinestra } from './dialeg.js';

export function preguntaDeQuiEs(app, full) {
  const f = app.feina.ara;
  const amo = deQuiEs(f, full)?.a;
  const ambRespostes = amo && !situacio(amo).buit;

  const cerca = el('input', {
    type: 'search',
    placeholder: app.prova.codi ? 'Codi o nom' : 'Nom',
    'aria-label': 'Busca un alumne',
    oninput: () => pinta(),
  });
  const llista = el('ul', { className: 'tria-alumne' });
  const w = obreFinestra({
    titol: `De qui és el full ${full}?`,
    cos: [
      el(
        'p',
        null,
        amo ? `Ara és de ${app.nomDe(amo)}. ` : 'Ara no és de cap alumne. ',
        ambRespostes && 'Les respostes que hi ha a la graella aniran amb el full.',
      ),
      cerca,
      llista,
    ],
    peu: [
      amo &&
        el(
          'button',
          { type: 'button', className: 'boto', onclick: () => corregeix() },
          app.prova.codi
            ? 'Sí que és seu, però té el codi o el nom malament'
            : 'Sí que és seu, però el nom és un altre',
        ),
      amo &&
        !ambRespostes &&
        el(
          'button',
          { type: 'button', className: 'boto', onclick: () => deNingu() },
          'No és de cap alumne',
        ),
    ].filter(Boolean),
  });

  function pinta() {
    const que = pla(cerca.value.trim());
    const A = alumnes(f).filter((a) => a !== amo && pla(`${a.codi} ${a.nom}`).includes(que));
    omple(
      llista,
      ...A.map((a) =>
        el(
          'li',
          null,
          el(
            'button',
            { type: 'button', onclick: () => es(a) },
            el('span', null, app.nomDe(a)),
            el('small', null, a.full ? `full ${a.full}` : 'sense full'),
          ),
        ),
      ),
      !A.length && el('li', { className: 'mut' }, 'No hi ha cap altre alumne que es digui així.'),
    );
  }

  async function es(a) {
    if (ambRespostes) {
      const xoca = !situacio(a).buit;
      const si =
        !xoca ||
        (await confirma({
          titol: 'Intercanviar els fulls i les respostes?',
          text: `${majuscula(app.nomDe(a))} ja té respostes. El seu full i les seves respostes passaran a ${app.nomDe(amo)}, i a l’inrevés.`,
          si: 'Intercanviar-los',
          no: 'No',
        }));
      if (!si) return;
      w.tanca(true);
      app.fes((g) => (xoca ? intercanvia : passaA)(g, amo.id, a.id));
    } else {
      w.tanca(true);
      app.fes((g) => posaFull(amo && a.full ? posaFull(g, amo.id, a.full) : g, a.id, full));
    }
    app.vesA(a.id);
    avisa(`El full ${full} ara és de ${app.nomDe(a)}.`, {
      accio: { text: 'Desfer', fes: app.desfes },
      clau: 'full',
    });
  }
  function corregeix() {
    w.tanca(true);
    app.vesA(amo.id);
    app.mira({ fitxa: { id: amo.id } });
  }
  function deNingu() {
    w.tanca(true);
    app.posaFull(amo.id, null);
    app.mira({ fullSolt: full });
  }
  pinta();
  cerca.focus();
  return w.resultat;
}
