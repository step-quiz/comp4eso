// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/alumnes.js — La columna amb tots els alumnes i com estan.
// ═══════════════════════════════════════════════════════════════════════

import { el, omple, plural, sincronitza } from '../base.js';
import { alumnes, onEs, situacio } from '../feina.js';
import { icona } from './icones.js';

/** Els que tenen algun dubte o han quedat a mitges. El que s'està escrivint ara no compta com a tal. */
export function pendents(f, idSeccio = f.activa) {
  const ara = onEs(f).a;
  return alumnes(f, idSeccio).filter((a) => {
    const s = situacio(a);
    return s.mirar > 0 || (!s.buit && !s.complet && a !== ara);
  });
}

/** noms: { quants(f), obre() } per posar els que falten mirant els fulls, si la prova en sap. */
export function creaAlumnes(app, { nouAlumne, llista, noms = null }) {
  const { prova } = app;
  const pestanyes = el('div', { className: 'pestanyes', role: 'tablist', 'aria-label': 'Nivells' });
  const titol = el('h2');
  const tots = el(
    'button',
    { type: 'button', className: 'xip', onclick: () => filtra(false) },
    'Tots',
  );
  const mirar = el('button', { type: 'button', className: 'xip', onclick: () => filtra(true) });
  const ul = el('ul');
  const buit = el('p', { className: 'buit' });
  const posaNoms = el('button', { type: 'button', className: 'boto petit', onclick: noms?.obre });
  const plega = el('button', {
    type: 'button',
    className: 'boto petit',
    onclick: () => app.recorda({ plegada: !app.pantalla.ara.plegada }),
  });
  const node = el(
    'section',
    { className: 'caixa alumnes', 'aria-label': 'Alumnes' },
    prova.seccions && pestanyes,
    el('header', null, titol, plega),
    el('div', { className: 'filtre' }, tots, mirar),
    ul,
    buit,
    el(
      'footer',
      null,
      posaNoms,
      el(
        'button',
        { type: 'button', className: 'boto petit', onclick: nouAlumne },
        icona('mes'),
        'Alumne',
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'boto petit',
          onclick: llista,
          title: 'Enganxar la llista de classe',
        },
        'Llista…',
      ),
    ),
  );
  const filtra = (nomesPendents) => app.mira({ nomesPendents });
  let f = null; //    la feina que s'està pintant
  let ara = null; //  i l'alumne on és el cursor

  function creaFila(a) {
    const fila = el(
      'button',
      {
        type: 'button',
        onclick: (e) => {
          app.mira({ fitxa: null });
          app.vesA(a.id);
          if (e.detail) document.querySelector('.graella')?.focus({ preventScroll: true });
        },
      },
      el('span', { className: 'codi' }),
      el('span', { className: 'nom' }),
      el('em'),
    );
    return el('li', null, fila);
  }
  function posaFila(li, a) {
    const fila = li.firstChild;
    const [codi, nom, com] = fila.children;
    codi.textContent = prova.codi ? a.codi : alumnes(f).indexOf(a) + 1;
    nom.textContent = a.nom || (prova.codi ? '' : 'sense nom');
    nom.classList.toggle('sense', !a.nom);
    const s = situacio(a);
    fila.classList.toggle('ara', a === ara);
    if (a === ara) fila.setAttribute('aria-current', 'true');
    else fila.removeAttribute('aria-current');
    com.className = s.mirar ? 'mirar' : s.complet ? 'fet' : 'poc';
    if (s.mirar) omple(com, icona('bandera', 'per mirar:'), ` ${s.mirar}`);
    else if (s.complet) omple(com, icona('fet', 'complet'));
    else if (s.buit) omple(com, f.documents.length && !a.full ? 'sense full' : '—');
    else omple(com, `${s.fets}/${s.total}`);
  }

  function pinta() {
    f = app.feina.ara;
    const { nomesPendents, plegada } = app.pantalla.ara;
    const A = alumnes(f);
    const P = pendents(f);
    ara = onEs(f).a;

    node.classList.toggle('plegada', plegada);
    omple(
      plega,
      icona(plegada ? 'desplega' : 'plega', plegada ? 'Obrir la llista' : 'Plegar la llista'),
    );
    plega.title = plegada ? 'Obrir la llista d’alumnes' : 'Plegar la llista';

    if (prova.seccions) {
      const crea = (id) =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            title: prova.seccions.nom(id),
            onclick: () => app.obreSeccio(id),
          },
          el('b', null, prova.seccions.curt(id)),
          el('span'),
        );
      sincronitza(
        pestanyes,
        prova.seccions.ids,
        (id) => id,
        crea,
        (b, id) => {
          const n = alumnes(f, id).length;
          b.setAttribute('aria-selected', String(id === f.activa));
          b.classList.toggle('sense', !n);
          b.lastChild.textContent = n || '–';
        },
      );
    }
    omple(
      titol,
      prova.seccions && f.activa ? prova.seccions.nom(f.activa) : 'Alumnes',
      ' ',
      el('small', null, A.length ? plural(A.length, 'alumne', 'alumnes') : 'cap alumne'),
    );
    tots.setAttribute('aria-pressed', String(!nomesPendents));
    mirar.setAttribute('aria-pressed', String(nomesPendents));
    mirar.textContent = `Per mirar ${P.length}`;

    const visibles = nomesPendents ? P : A;
    sincronitza(ul, visibles, (a) => a.id, creaFila, posaFila);
    buit.hidden = visibles.length > 0;
    buit.textContent = nomesPendents
      ? 'No queda res per mirar.'
      : 'Aquí hi sortiran els alumnes, a mesura que els entris o que llegeixis els fulls.';
    const senseNom = noms?.quants(f) ?? 0;
    posaNoms.hidden = !senseNom;
    posaNoms.textContent = `Posar ${plural(senseNom, 'nom', 'noms')}`;
    ul.querySelector('.ara')?.scrollIntoView({ block: 'nearest' });
  }
  return { node, pinta };
}
