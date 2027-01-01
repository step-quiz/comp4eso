// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/avis.js — Avisos d'una línia, que no tapen mai la feina.
//
//   avisa('Desat en aquest ordinador.')            surt a baix de tot, sobre la llegenda
//                                                  de tecles, i se'n va sol
//   avisa('No s’ha pogut desar.', { to: 'mal' })   surt sota la capçalera, fa lloc i es
//                                                  queda fins que el tanquen
// ═══════════════════════════════════════════════════════════════════════

import { el } from '../base.js';
import { finestraOberta } from './dialeg.js';
import { icona } from './icones.js';

const SEGONS = 5;
const MAXIM = 3;
const SIGNE = { be: 'fet', compte: 'avis', mal: 'avis' };

const zona = (classe) =>
  el('div', { className: `avisos ${classe}`, role: 'status', 'aria-live': 'polite' });
const breus = zona('breus');
const fixos = zona('fixos');

/**
 * to: 'be', 'compte' o 'mal'. accio: { text, fes }. clau: un avís amb la mateixa clau substitueix l'anterior.
 * Torna la funció que el tanca.
 */
export function avisa(text, { to = 'be', accio = null, clau = null, segons = null } = {}) {
  const dura = segons ?? (to === 'be' ? (accio ? 2 * SEGONS : SEGONS) : 0);
  const lloc = dura ? breus : fixos;
  // Amb una finestra oberta, la resta de la pàgina queda a sota: l'avís s'hi ha de posar dins
  const finestra = finestraOberta();
  if (finestra) finestra.append(lloc);
  else if (dura) document.body.append(lloc);
  else (document.querySelector('.capcalera') || document.body.firstElementChild).after(lloc);

  const tanca = () => {
    clearTimeout(rellotge);
    caixa.remove();
  };
  const caixa = el(
    'div',
    { className: `avis ${to}`, 'data-clau': clau },
    icona(SIGNE[to]),
    el('span', null, text),
    accio &&
      el(
        'button',
        {
          type: 'button',
          className: 'boto petit',
          onclick: () => {
            tanca();
            accio.fes();
          },
        },
        accio.text,
      ),
    el(
      'button',
      { type: 'button', className: 'boto petit tanca', onclick: tanca },
      icona('creu', 'Tancar l’avís'),
    ),
  );
  if (dura) breus.replaceChildren(); // de breus, només se'n veu un
  if (clau) for (const z of [breus, fixos]) z.querySelector(`[data-clau="${clau}"]`)?.remove();
  while (lloc.childElementCount >= MAXIM) lloc.firstElementChild.remove();
  lloc.append(caixa);
  const rellotge = dura ? setTimeout(tanca, dura * 1000) : null;
  return tanca;
}

/** Treu els avisos que ja no venen a tomb, per exemple en canviar de feina. */
export function treuAvisos() {
  breus.replaceChildren();
  fixos.replaceChildren();
}
