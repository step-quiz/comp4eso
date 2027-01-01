// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/graella.js — Les respostes d'un alumne.
//
// A dalt, qui és i, si hi ha la clau, quants punts té. A baix, sempre al
// mateix lloc, què convé saber de la casella on és el cursor i què fa Retorn.
// ═══════════════════════════════════════════════════════════════════════

import { el, omple } from '../base.js';
import { BLANC, NO_VALIDA, onEs, situacio } from '../feina.js';
import { icona } from './icones.js';
import { teclesPropies } from './tecles.js';

/** Amb tants dubtes en un sol full, val més comparar-lo tot amb el paper que no pas anar-hi d'un en un. */
const MOLTS = 10;

/** El text d'una resposta a la graella. */
export const lletra = (prova, v, q, f) =>
  v === null ? '' : v === BLANC ? '—' : v === NO_VALIDA ? '?' : prova.textValor(v, q, f);

const DIT = { [BLANC]: 'en blanc', [NO_VALIDA]: 'no vàlida' };
export const dita = (prova, v, q, f) => DIT[v] || prova.textValor(v, q, f);

/** Amb més files que aquestes en una columna, les caselles van més juntes. */
const FILES_AMPLES = 12;

/** Les columnes de caselles. Es fan servir aquí i a l'editor de la clau. */
export function creaCaselles(prova, feina, alClicar) {
  const caselles = [];
  const files = prova
    .columnes(feina)
    .map((c) => c.blocs.reduce((t, b) => t + 1 + b.preguntes.length, 0));
  const columnes = prova.columnes(feina).map(({ blocs }) =>
    el(
      'div',
      { className: 'columna' },
      ...blocs.flatMap(({ titol, curt, color, preguntes }) => {
        const cap = el(
          'div',
          { className: `titol-bloc ${color ? 'color' : ''}`, title: titol },
          el('span', { className: curt ? 'llarg' : '' }, titol),
          curt && el('span', { className: 'curt' }, curt),
        );
        if (color) cap.style.background = color;
        return [
          cap,
          ...preguntes.map((q) => {
            caselles[q] = el(
              'button',
              { type: 'button', className: 'casella', tabIndex: -1, onclick: () => alClicar(q) },
              el('span', null, prova.etiqueta(q, feina)),
              el('b'),
              el('small'),
            );
            return caselles[q];
          }),
        ];
      }),
    ),
  );
  const classes = [
    'columnes',
    Math.max(...files) > FILES_AMPLES && 'denses',
    caselles.some((_, q) => prova.etiqueta(q, feina).length > 2) && 'etiquetes-llargues',
  ];
  return {
    caselles,
    node: el('div', { className: classes.filter(Boolean).join(' ') }, ...columnes),
  };
}

/** Posa al dia una casella. petita: la lletra que surt al racó, si n'hi ha. */
export function posaCasella(casella, { text, petita = '', classes = [], dita: veu }) {
  const [, gran, raco] = casella.children;
  gran.textContent = text;
  raco.textContent = petita;
  casella.className = ['casella', ...classes].filter(Boolean).join(' ');
  casella.setAttribute('aria-label', veu);
}

/** despres(feina): què ve quan l'alumne és complet, { text, fes }. */
export function creaGraella(app, { edita, retorn, nouAlumne, despres }) {
  const { prova } = app;
  let forma = null; // el que ha tornat prova.columnes(): si canvia, es tornen a fer les caselles
  let C = null;
  let opcions = []; // els botons A, B, C… de les tauletes

  const qui = el('h2');
  const dades = el('span');
  const nota = el('span', { className: 'nota' });
  const zona = el('div', {
    className: 'graella',
    tabIndex: -1,
    role: 'group',
    'aria-label': 'Respostes',
  });
  const teclat = el('div', { className: 'teclat-dits' });
  const peu = el('div', { className: 'context', 'aria-live': 'polite' });
  const node = el(
    'section',
    { className: 'caixa respostes', 'aria-label': 'Respostes de l’alumne' },
    el('header', null, qui, el('div', { className: 'dades' }, dades, nota)),
    zona,
    teclat,
    peu,
  );

  const vesA = (q) => {
    app.vesAPregunta(q);
    zona.focus({ preventScroll: true });
  };

  function pinta() {
    const f = app.feina.ara;
    const { a, q } = onEs(f);
    node.classList.toggle('sense-alumne', !a);
    if (!a) return pintaBuida();

    const columnes = prova.columnes(f);
    if (columnes !== forma) {
      forma = columnes;
      C = creaCaselles(prova, f, vesA);
      omple(zona, C.node);
      omple(teclat, ...botonsPerAlsDits());
    }
    const { ambNotes } = app.pantalla.ara;
    const n = prova.nota(f, a);
    const veure = ambNotes && n?.text ? n : null;

    omple(
      qui,
      a.codi && prova.codi ? `${a.codi} · ` : '',
      el(
        'button',
        {
          type: 'button',
          className: `nom ${a.nom ? '' : 'falta'}`,
          title: 'Canviar les dades',
          onclick: () => edita('nom'),
        },
        a.nom || '+ nom',
      ),
      el('button', { type: 'button', className: 'boto petit', onclick: () => edita() }, 'Editar'),
    );
    const s = situacio(a);
    omple(
      dades,
      [a.model && `Model ${a.model}`, (s.fets < s.total || !a.model) && `${s.fets} de ${s.total}`]
        .filter(Boolean)
        .join(' · '),
    );
    pintaNota(n, ambNotes);

    a.respostes.forEach((v, k) => {
      const com = veure?.casella(k);
      posaCasella(C.caselles[k], {
        text: v === null && k !== q ? '·' : lletra(prova, v, k, f),
        petita: com === 'error' ? veure.correcta(k) : '',
        classes: [
          k === q && 'ara',
          a.motius[k] && 'mirar',
          v === null && 'falta',
          (v === BLANC || v === NO_VALIDA) && 'sense-lletra',
          com,
        ],
        dita: [
          `Pregunta ${prova.etiqueta(k, f)}`,
          v === null ? 'per entrar' : dita(prova, v, k, f),
          a.motius[k] && 'per mirar',
          com === 'error' && `la clau diu ${veure.correcta(k)}`,
        ]
          .filter(Boolean)
          .join(', '),
      });
    });
    const seves = q < a.respostes.length ? prova.opcions(q, f) : [];
    opcions.forEach((b, i) => {
      b.textContent = seves[i] ?? 'ABCDE'[i];
      b.disabled = i >= seves.length;
    });
    pintaContext(f, a, q, veure, teclesPropies(seves));
    // en una pantalla molt baixa no hi caben totes: la que s'escriu s'ha de veure
    if (zona.scrollHeight > zona.clientHeight) C.caselles[q]?.scrollIntoView({ block: 'nearest' });
  }

  function pintaBuida() {
    forma = null;
    omple(qui, 'Cap alumne');
    omple(dades, 'Afegeix-ne un per començar.');
    omple(nota);
    omple(zona);
    omple(teclat);
    omple(peu, boto('Afegir un alumne', nouAlumne, true));
  }

  function pintaNota(n, ambNotes) {
    if (!n) return omple(nota);
    if (!n.text)
      return omple(nota, el('span', { className: 'mut', title: n.perQueNo }, 'sense nota'));
    omple(
      nota,
      ambNotes && el('b', null, n.text),
      el(
        'button',
        {
          type: 'button',
          className: 'ull',
          'aria-pressed': String(ambNotes),
          title: ambNotes ? 'Amagar els punts i els errors' : 'Veure els punts i els errors',
          onclick: () => app.recorda({ ambNotes: !ambNotes }),
        },
        icona(ambNotes ? 'ull' : 'ullTancat', 'Punts i errors a la vista'),
      ),
    );
  }

  const boto = (text, onclick, principal, tecla = '↵') =>
    el(
      'button',
      { type: 'button', className: `boto ${principal ? 'principal' : ''}`, tabIndex: -1, onclick },
      text,
      tecla && el('kbd', null, tecla),
    );

  function pintaContext(f, a, q, veure, tecles) {
    const s = situacio(a);
    peu.className = 'context';
    if (q < s.total && a.motius[q]) {
      const v = a.respostes[q];
      peu.classList.add('mirar');
      return omple(
        peu,
        el('p', null, prova.motiu(a.motius[q])),
        tecles,
        v !== null &&
          boto(
            /^[A-E]$/.test(dita(prova, v, q, f))
              ? `Val la ${dita(prova, v, q, f)}`
              : `Val: ${dita(prova, v, q, f)}`,
            retorn,
            true,
          ),
        s.mirar >= MOLTS && boto('Tot és com al paper', app.confirmaTot, false, null),
      );
    }
    if (s.complet) {
      const { text, fes } = despres(f);
      peu.classList.add('complet');
      return omple(
        peu,
        el('p', null, icona('fet'), q < s.total ? ' Complet' : ' Alumne complet'),
        tecles,
        text && boto(text, fes, true),
      );
    }
    const pregunta = `Pregunta ${prova.etiqueta(Math.min(q, s.total - 1), f)}`;
    if (veure?.casella(q) === 'error')
      return omple(peu, el('p', null, `${pregunta}: la clau diu ${veure.correcta(q)}.`), tecles);
    omple(
      peu,
      el('p', { className: 'mut' }, q < s.total ? pregunta : 'Hi falten respostes.'),
      tecles,
    );
  }

  /** Per a les tauletes: les mateixes accions que el teclat, amb botons grossos. */
  function botonsPerAlsDits() {
    const b = (text, titol, onclick) =>
      el(
        'button',
        { type: 'button', className: 'boto', title: titol, tabIndex: -1, onclick },
        text,
      );
    opcions = Array.from({ length: app.maxOpcions() }, (_, i) =>
      b('', null, () => app.escriuOpcio(i)),
    );
    return [
      ...opcions,
      b('—', 'En blanc', () => app.escriu(BLANC)),
      b('?', 'No vàlida', () => app.escriu(NO_VALIDA)),
      b(icona('esborra', 'Esborrar'), 'Esborrar', app.esborra),
    ];
  }
  return { node, pinta, focus: () => zona.focus({ preventScroll: true }) };
}
