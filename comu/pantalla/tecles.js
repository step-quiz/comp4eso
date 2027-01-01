// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/tecles.js — Quina tecla fa què.
//
// Són les mateixes a tots els correctors, i no es poden canviar: les lletres
// de la fila del mig i els números valen alhora, i així serveixen tant per a
// qui escriu amb les dues mans com per a qui fa servir el teclat numèric.
// ═══════════════════════════════════════════════════════════════════════

import { el } from '../base.js';
import { obreFinestra } from './dialeg.js';

const OPCIO = { a: 0, s: 1, d: 2, f: 3, h: 4, 1: 0, 2: 1, 3: 2, 4: 3, 5: 4 };
const SOLES = {
  u: 'blanc',
  0: 'blanc',
  l: 'noValida',
  x: 'esborra',
  Backspace: 'esborra',
  '?': 'ajuda',
};
const MOU = { ArrowUp: 'amunt', ArrowDown: 'avall', ArrowLeft: 'esquerra', ArrowRight: 'dreta' };
const AMB_CTRL = { s: 'desa', z: 'desfes', y: 'refes' };

/**
 * Què vol dir una tecla: { fa, i, cap a on… }, o null si no és nostra.
 * opcions: els textos de la pregunta on és el cursor. Si són altres lletres (V i F), també es poden prémer.
 * Amb Ctrl, Alt o Cmd només ho són Ctrl+S, Ctrl+Z i Ctrl+Y: la resta és del navegador.
 * Una tecla mantinguda no escriu ni esborra més d'un cop.
 */
export function queFa(e, opcions = []) {
  if (e.isComposing || e.altKey) return null;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.ctrlKey || e.metaKey) {
    const fa = k === 'z' && e.shiftKey ? 'refes' : AMB_CTRL[k];
    return fa ? { fa } : null;
  }
  if (k in MOU) return { fa: 'mou', capA: MOU[k] };
  if (e.repeat) return null;
  const propia = opcions.indexOf(e.key.toUpperCase());
  if (propia >= 0 && !'ABCDE'.includes(opcions[propia])) return { fa: 'opcio', i: propia };
  if (k in OPCIO) return { fa: 'opcio', i: OPCIO[k] };
  if (k in SOLES) return { fa: SOLES[k] };
  if (k === 'PageDown') return { fa: 'alumne', pas: 1 };
  if (k === 'PageUp') return { fa: 'alumne', pas: -1 };
  if (k === 'Tab') return { fa: 'dubte', pas: e.shiftKey ? -1 : 1 };
  if (k === 'Enter') return { fa: 'retorn' };
  return null;
}

const t = (...tecles) => tecles.map((x) => el('kbd', null, x));

/** Les tecles d'una resposta, per escriure-les al costat del botó: «S o 2». */
export const teclesDe = (i) => ['A', 'S', 'D', 'F', 'H'][i] + ' o ' + (i + 1);

/** Quina tecla és cada opció d'una pregunta que no té per opcions A, B, C… Per a les altres, null. */
export const teclesPropies = (opcions) =>
  opcions.every((text, i) => text === 'ABCDE'[i])
    ? null
    : el(
        'p',
        { className: 'tecles-pregunta' },
        ...opcions.map((text, i) => el('span', null, el('kbd', null, 'ASDFH'[i]), ` ${text}`)),
      );

/** La llegenda de baix de tot: [tecles, què fan]. El botó de l'ajuda va a part. */
export const llegenda = (opcions) => [
  [t(...[...'ASDFH'].slice(0, opcions)), `${'ABCDE'[0]}–${'ABCDE'[opcions - 1]}`],
  [t('U'), 'en blanc'],
  [t('L'), 'no vàlida'],
  [t('X'), 'esborra'],
  [t('Tab'), 'dubte següent'],
  [t('AvPàg'), 'alumne següent'],
];

/** Totes, per a la finestra d'ajuda. */
export function taulaDeTecles(opcions = 5) {
  const lletres = [...'ABCDE'].slice(0, opcions);
  const fila = (tecles, que) => el('tr', null, el('td', null, ...tecles), el('td', null, que));
  const grup = (nom, ...files) =>
    el('tbody', null, el('tr', null, el('th', { colSpan: 2, scope: 'rowgroup' }, nom)), ...files);
  return el(
    'table',
    { className: 'tecles' },
    grup(
      'Escriure respostes',
      ...lletres.map((v, i) => fila([...t('ASDFH'[i]), ' o ', ...t(i + 1)], v)),
      fila([...t('U'), ' o ', ...t('0')], 'En blanc'),
      fila(t('L'), 'No vàlida: més d’una creu, o no s’entén'),
      fila([...t('X'), ' o ', ...t('⌫')], 'Esborrar'),
      fila(t('↵'), 'Donar per bo un dubte, o passar a l’alumne següent'),
    ),
    grup(
      'Moure’s',
      fila(t('↑', '↓', '←', '→'), 'Canviar de casella'),
      fila(t('Tab'), 'Dubte següent, de qualsevol alumne (amb Maj, l’anterior)'),
      fila([...t('AvPàg'), ' ', ...t('RePàg')], 'Alumne següent i anterior'),
      fila(t('Esc'), 'Sortir de les respostes, per anar pels botons amb Tab'),
    ),
    grup(
      'La feina',
      fila(t('Ctrl', 'Z'), 'Desfer (amb Ctrl Y es refà)'),
      fila(t('Ctrl', 'S'), 'Desar'),
      fila(t('?'), 'Ajuda'),
    ),
  );
}

/** Les tecles, un sol cop, a qui entra respostes per primera vegada. */
export function presentaTecles(opcions) {
  const lletres = [...'ABCDE'].slice(0, opcions);
  const casella = (dalt, baix) => el('div', null, el('b', null, dalt), ...baix);
  const f = obreFinestra({
    titol: 'Amb quines tecles s’escriu',
    mida: 'mitjana',
    classe: 'presentacio',
    cos: [
      el(
        'div',
        { className: 'tecles-grans' },
        ...lletres.map((v, i) =>
          casella(v, [...t('ASDFH'[i]), el('span', null, 'o'), ...t(i + 1)]),
        ),
      ),
      el(
        'div',
        { className: 'tecles-grans' },
        casella('En blanc', [...t('U'), el('span', null, 'o'), ...t('0')]),
        casella('No vàlida', t('L')),
        casella('Esborrar', t('X')),
      ),
      el(
        'p',
        null,
        'El cursor passa sol a la pregunta següent. Tens aquestes tecles sempre escrites a baix de tot.',
      ),
    ],
    peu: [
      el(
        'button',
        {
          type: 'button',
          className: 'boto principal',
          autofocus: true,
          onclick: () => f.tanca(true),
        },
        'Som-hi',
      ),
    ],
  });
  return f.resultat;
}
