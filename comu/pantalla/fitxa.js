// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/fitxa.js — Les dades d'un alumne: entrar-ne un o corregir-lo.
//
// Ocupa el lloc de la graella, i així el full es veu mentre s'escriu qui és.
// Amb codi, n'hi ha prou amb el teclat: «1 0 8», «b» per al model i Retorn.
// Si la prova no en té, qui és ho diu el nom.
// ═══════════════════════════════════════════════════════════════════════

import { el, omple, pla, plural } from '../base.js';
import { alumnes, nouAlumne, numFulls, onEs, passaA, situacio } from '../feina.js';
import { avisa } from './avis.js';
import { confirma } from './dialeg.js';

/** El primer de la llista que no té respostes, a partir d'on s'és. */
function seguentBuit(f, ultim = onEs(f).a) {
  const A = alumnes(f);
  const des = Math.max(0, A.indexOf(ultim));
  return [...A.slice(des), ...A.slice(0, des)].find((a) => situacio(a).buit);
}

/** El codi que segurament toca: el del que ve a la llista o, si ja en tenen tots, el número de després. */
function codiSuggerit(f, ultim = onEs(f).a) {
  const A = alumnes(f);
  if (!A.length) return '';
  const buit = seguentBuit(f, ultim);
  if (buit) return buit.codi;
  const usats = new Set(A.map((a) => a.codi));
  let n = Number(ultim?.codi) || 0;
  do n++;
  while (usats.has(String(n)));
  return String(n);
}

export function creaFitxa(app, { alComencar, jaEstan }) {
  const { prova } = app;
  let ara = null; //       { nova, id }: el que s'està escrivint
  let model = '';

  const titol = el('h2');
  const codi = el('input', {
    type: 'text',
    id: 'fitxa-codi',
    inputMode: 'numeric',
    autocomplete: 'off',
    maxLength: prova.codi?.xifres ?? 10,
    oninput() {
      this.value = this.value.replace(/\D/g, '');
      mira();
    },
    onkeydown(e) {
      // al camp del codi només s'hi escriuen xifres: les lletres trien el model
      const m = e.key.toUpperCase();
      if (!prova.models?.includes(m) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      triaModel(m);
    },
  });
  const nom = el('input', {
    type: 'text',
    id: 'fitxa-nom',
    autocomplete: 'off',
    maxLength: 80,
    oninput: () => mira(),
  });
  const noms = el('datalist', { id: 'fitxa-noms' }); // els de la llista que encara no tenen respostes
  if (!prova.codi) nom.setAttribute('list', noms.id);
  const models = (prova.models || []).map((m) =>
    el(
      'button',
      { type: 'button', role: 'radio', className: 'boto', onclick: () => triaModel(m) },
      m,
    ),
  );
  const full = el('input', {
    type: 'text',
    id: 'fitxa-full',
    inputMode: 'numeric',
    autocomplete: 'off',
    maxLength: 4,
    oninput: () => mira(),
  });
  const avis = el('div', { className: 'avis-fitxa', 'aria-live': 'polite' });
  const desa = el('button', { type: 'submit', className: 'boto principal' });
  const altres = el('div', { className: 'altres' });

  const camp = (text, id, dins, nota) =>
    el(
      'div',
      { className: 'camp' },
      el('label', { className: 'etiqueta', for: id }, text),
      dins,
      nota && el('p', { className: 'nota' }, nota),
    );
  const campFull = camp('Full', 'fitxa-full', full, 'El número de la pàgina. Buit, si no en té.');
  const node = el(
    'form',
    {
      className: 'caixa fitxa',
      onsubmit: (e) => {
        e.preventDefault();
        accepta();
      },
      onkeydown: (e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        tanca();
      },
    },
    titol,
    prova.codi && camp('Codi', 'fitxa-codi', codi, prova.codi.nota),
    camp('Nom', 'fitxa-nom', nom),
    noms,
    prova.models &&
      el(
        'div',
        { className: 'camp', role: 'radiogroup', 'aria-label': 'Model' },
        el('span', { className: 'etiqueta' }, 'Model'),
        el('div', { className: 'models' }, ...models),
      ),
    campFull,
    avis,
    el(
      'div',
      { className: 'botons' },
      el('button', { type: 'button', className: 'boto', onclick: () => tanca() }, 'Cancel·lar'),
      desa,
    ),
    altres,
  );

  const triaModel = (m) => {
    model = m;
    mira();
  };
  const tanca = () => app.mira({ fitxa: null, fullSolt: null });
  /** Qui ja hi és amb el codi que s'ha escrit o, si la prova no en té, amb el mateix nom. */
  function elMateix() {
    const quadra = prova.codi
      ? (a) => codi.value && a.codi === codi.value
      : (a) => pla(nom.value) && pla(a.nom) === pla(nom.value);
    return alumnes(app.feina.ara).find((a) => a.id !== ara.id && quadra(a));
  }

  /** El que no deixa continuar: { text, altre } o null. `complet` és false mentre encara s'està escrivint. */
  function problema(complet) {
    const altre = elMateix();
    if (altre && !situacio(altre).buit) {
      const respostes = plural(situacio(altre).fets, 'resposta', 'respostes');
      const qui = prova.codi
        ? `El ${altre.codi} ja hi és${altre.nom ? `: ${altre.nom}` : ''}`
        : `${altre.nom} ja hi és`;
      return { altre, text: `${qui}, amb ${respostes}.` };
    }
    const total = numFulls(app.feina.ara);
    if (full.value && !(+full.value >= 1 && +full.value <= total))
      return { text: `Els fulls van de l’1 al ${total}.` };
    if (!complet) return null;
    if (prova.codi && !prova.codi.patro.test(codi.value))
      return { text: prova.codi.error, camp: codi };
    if (prova.models && !model) return { text: 'Tria el model de la prova.' };
    return null;
  }

  /** Posa al dia el que depèn del que s'ha escrit. Torna true si es pot continuar. */
  function mira(complet = false) {
    models.forEach((b) => b.setAttribute('aria-checked', String(b.textContent === model)));
    const p = problema(complet);
    const altre = elMateix();
    const esALaLlista = altre && !p?.altre;
    if (prova.codi && esALaLlista && altre.nom && !nom.dataset.escrit) nom.value = altre.nom;
    codi.setAttribute('aria-invalid', String(!!p && (p.camp === codi || !!p.altre)));
    omple(
      avis,
      p && el('p', { className: 'mal' }, p.text),
      p?.altre &&
        ara.nova &&
        el(
          'button',
          { type: 'button', className: 'boto petit', onclick: () => (tanca(), app.vesA(altre.id)) },
          'Anar-hi',
        ),
      esALaLlista &&
        el(
          'p',
          { className: 'be' },
          `És a la llista${prova.codi && altre.nom ? `: ${altre.nom}` : ''}.`,
          !ara.nova && ' Hi passaran el full i les respostes.',
        ),
    );
    if (complet) p?.camp?.focus();
    return !p;
  }

  function accepta() {
    if (!mira(true)) return;
    const f = app.feina.ara;
    const dades = { codi: codi.value, nom: nom.value.trim(), model };
    if (!ara.nova) {
      const altre = elMateix();
      if (altre) {
        const { id } = ara;
        tanca();
        app.fes((g) => passaA(g, id, altre.id));
        return prova.codi && dades.nom && app.canviaAlumne(altre.id, { nom: dades.nom });
      }
      const nou = full.value ? +full.value : null;
      app.canviaAlumne(ara.id, prova.codi ? dades : { nom: dades.nom });
      if (nou !== alumnes(f).find((a) => a.id === ara.id).full) app.posaFull(ara.id, nou);
      return tanca();
    }
    const altre = elMateix();
    const seu = app.pantalla.ara.fullSolt;
    // sense codi se l'ha reconegut pel nom, i el bo és el de la llista
    const nomBo = prova.codi ? dades.nom : altre?.nom;
    if (altre) app.canviaAlumne(altre.id, { nom: nomBo, model, full: altre.full ?? seu });
    const id = altre
      ? altre.id
      : app.afegeixAlumne(nouAlumne(prova.numPreguntes(f), { ...dades, full: seu }));
    tanca();
    app.vesA(id);
    alComencar();
  }

  async function esborra() {
    const a = alumnes(app.feina.ara).find((x) => x.id === ara.id);
    const qui = a.nom || (prova.codi ? `el ${a.codi}` : app.nomDe(a));
    const { fets } = situacio(a);
    const si = await confirma({
      titol: `Vols esborrar ${qui}?`,
      text: fets
        ? `Té ${plural(fets, 'resposta entrada', 'respostes entrades')}. Ho pots desfer amb Ctrl+Z.`
        : 'Encara no té cap resposta.',
      si: 'Esborrar',
      no: 'No',
      perill: true,
    });
    if (!si) return;
    tanca();
    app.treuAlumne(a.id);
    avisa(`Has esborrat ${qui}.`, { accio: { text: 'Desfer', fes: app.desfes }, clau: 'esborrat' });
  }

  /** Obre la fitxa segons el que diu app.pantalla: es crida a cada canvi, i només fa res quan en comença una. */
  function pinta() {
    const { fitxa } = app.pantalla.ara;
    node.hidden = !fitxa;
    if (fitxa === ara) return;
    ara = fitxa;
    if (!fitxa) return;
    const f = app.feina.ara;
    const a = fitxa.nova ? null : alumnes(f).find((x) => x.id === fitxa.id);
    titol.textContent = a ? 'Dades de l’alumne' : 'Alumne nou';
    codi.value = a ? a.codi : prova.codi ? codiSuggerit(f) : '';
    nom.value = a ? a.nom : prova.codi ? '' : (seguentBuit(f)?.nom ?? '');
    omple(
      noms,
      ...alumnes(f)
        .filter((x) => x.nom && situacio(x).buit)
        .map((x) => el('option', { value: x.nom })),
    );
    nom.dataset.escrit = '';
    model = a?.model ?? '';
    full.value = a?.full ?? '';
    campFull.hidden = !a || !numFulls(f);
    desa.textContent = a ? 'Desar' : 'Començar ↵';
    omple(
      altres,
      a
        ? el(
            'button',
            { type: 'button', className: 'boto petit perill', onclick: esborra },
            'Esborrar l’alumne',
          )
        : alumnes(f).length > 0 &&
            el(
              'button',
              { type: 'button', className: 'enllac', onclick: () => (tanca(), jaEstan()) },
              'Ja els he entrat tots',
            ),
    );
    mira();
    const primer = fitxa.camp === 'nom' || !prova.codi ? nom : codi;
    primer.focus();
    primer.select();
  }
  nom.addEventListener('input', () => (nom.dataset.escrit = nom.value ? '1' : ''));
  return { node, pinta };
}
