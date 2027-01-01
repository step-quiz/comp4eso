// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/dialeg.js — Les finestres, amb botons que diuen què fan.
//
// Són elements <dialog>: el navegador s'ocupa que el teclat no en surti i
// que n'hi pugui haver una sobre l'altra. Un clic a fora no les tanca mai,
// perquè no es perdi el que s'hi hagi escrit.
// ═══════════════════════════════════════════════════════════════════════

import { el, omple } from '../base.js';
import { icona } from './icones.js';

let numero = 0;

/** La finestra que hi ha a sobre de tot, o null. */
export const finestraOberta = () => [...document.querySelectorAll('dialog[open]')].at(-1) || null;

/**
 * Obre una finestra. Torna { caixa, cos, peu, tanca, resultat }, on `resultat` és la promesa del valor
 * amb què es tanca: el que rebi tanca(), o null si es tanca amb Esc o amb la creu.
 *   mida           'petita', 'mitjana' o 'gran'
 *   potTancar      es crida abans de tancar amb Esc o la creu; si torna false, es queda oberta
 */
export function obreFinestra({
  titol,
  cos = [],
  peu = [],
  mida = 'mitjana',
  classe = '',
  potTancar,
}) {
  const id = `finestra-${++numero}`;
  const abans = document.activeElement;
  let acabat;
  const resultat = new Promise((ok) => (acabat = ok));

  const tanca = (valor = null) => {
    if (!caixa.isConnected) return;
    caixa.close();
    caixa.remove();
    if (abans?.isConnected) abans.focus({ preventScroll: true });
    acabat(valor);
  };
  const demanaTancar = () => {
    if (potTancar?.() !== false) tanca(null);
  };

  const h = el('h2', { id }, titol);
  const zonaCos = el('div', { className: 'finestra-cos' }, ...cos);
  const zonaPeu = el('footer', { className: 'finestra-peu', hidden: !peu.length }, ...peu);
  const caixa = el(
    'dialog',
    { className: `finestra ${mida} ${classe}`, 'aria-labelledby': id },
    el(
      'header',
      { className: 'finestra-cap' },
      h,
      el(
        'button',
        {
          type: 'button',
          className: 'boto petit tanca',
          onclick: demanaTancar,
          title: 'Tancar (Esc)',
        },
        icona('creu', 'Tancar'),
      ),
    ),
    zonaCos,
    zonaPeu,
  );
  // Es mira la tecla, i no l'esdeveniment «cancel»: si no, amb dos Esc seguits el navegador la tanca igualment
  caixa.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    demanaTancar();
  });
  caixa.addEventListener('cancel', (e) => {
    if (e.target !== caixa) return;
    e.preventDefault();
    demanaTancar();
  });
  document.body.append(caixa);
  caixa.showModal();
  return {
    caixa,
    cos: zonaCos,
    peu: zonaPeu,
    tanca,
    demanaTancar,
    resultat,
    posaTitol: (text) => (h.textContent = text),
    posaPeu(...botons) {
      omple(zonaPeu, ...botons);
      zonaPeu.hidden = !zonaPeu.childElementCount;
    },
  };
}

const paragrafs = (text) =>
  (Array.isArray(text) ? text : [text]).map((t) => (typeof t === 'string' ? el('p', null, t) : t));

/**
 * Pregunta amb botons. opcions: [{ text, valor, principal, perill }], de menys a més recomanada.
 * Torna el valor de la triada, o null si es tanca sense triar. El focus va a la que faci menys mal.
 */
export function tria({ titol, text, opcions, mida = 'petita' }) {
  const botons = opcions.map(({ text: t, valor, principal, perill }) =>
    el(
      'button',
      {
        type: 'button',
        className: `boto ${principal ? 'principal' : ''} ${perill ? 'perill' : ''}`,
        onclick: () => f.tanca(valor),
      },
      t,
    ),
  );
  const f = obreFinestra({ titol, cos: paragrafs(text), peu: botons, mida, classe: 'pregunta' });
  const segura = opcions.findIndex((o) => !o.perill && o.principal);
  botons[segura >= 0 ? segura : opcions.findIndex((o) => !o.perill)]?.focus();
  return f.resultat;
}

/** Pregunta de sí o no. `si` diu què passarà; `no`, què passa si no. Torna true o false. */
export const confirma = async ({ titol, text, si, no = 'Deixar-ho com està', perill = false }) =>
  (await tria({
    titol,
    text,
    opcions: [
      { text: no, valor: false, principal: perill },
      { text: si, valor: true, principal: !perill, perill },
    ],
  })) === true;

/** Una explicació que s'ha de llegir, amb un sol botó. */
export const explica = ({ titol, text, boto = 'Entesos' }) =>
  tria({ titol, text, opcions: [{ text: boto, valor: true, principal: true }] });
