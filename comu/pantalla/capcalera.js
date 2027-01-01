// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/capcalera.js — El títol, els quatre passos i els botons.
//
// Cada pas diu com està i, si es toca, hi porta. Els passos els dona la
// prova: [{ id, nom, detall, com, fes }], on `com` és 'fet', 'mirar', 'falta'
// o 'pendent'.
// ═══════════════════════════════════════════════════════════════════════

import { el, omple } from '../base.js';
import { icona } from './icones.js';

export function creaCapcalera(app, { passos, subtitol, desat, aInici, baixa, ajuda }) {
  const sub = el('span', { className: 'subtitol' });
  const llista = el('ol', { className: 'passos' });
  const estat = el('div', { className: 'desat' });
  const boto = (nom, text, titol, onclick) =>
    el('button', { type: 'button', className: 'boto', title: titol, onclick }, icona(nom), text);
  const botoBaixa = boto('baixa', 'Baixar', 'Baixar documents', baixa);

  const titol = el(
    'button',
    { type: 'button', className: 'titol', onclick: aInici },
    el('b', null, app.prova.titol),
    sub,
  );

  const node = el(
    'header',
    { className: 'capcalera' },
    titol,
    el('nav', { 'aria-label': 'Passos' }, llista),
    el(
      'div',
      { className: 'eines' },
      estat,
      botoBaixa,
      el(
        'button',
        { type: 'button', className: 'boto', title: 'Ajuda (?)', onclick: ajuda },
        el('b', { 'aria-hidden': 'true' }, '?'),
        'Ajuda',
      ),
    ),
  );

  function pinta() {
    const f = app.feina.ara;
    sub.textContent = sub.title = subtitol(f);
    titol.disabled = !f;
    titol.title = f ? 'Totes les feines' : '';
    botoBaixa.disabled = !f;
    botoBaixa.title = f ? 'Baixar documents' : 'Encara no hi ha res per baixar';
    omple(llista, ...passos(f).map(pas));
    pintaDesat();
  }
  function pas({ id, nom, detall, com, fes }, i, tots) {
    const ara = id === (app.feina.ara ? 'respostes' : 'fulls');
    return el(
      'li',
      null,
      el(
        'button',
        {
          type: 'button',
          className: `pas ${com}`,
          disabled: !fes,
          onclick: fes,
          'aria-current': ara ? 'step' : null,
          title: `Pas ${i + 1} de ${tots.length}: ${nom}`,
        },
        el('i', null, com === 'fet' ? icona('fet') : String(i + 1)),
        el('span', null, el('b', null, nom), el('small', null, detall)),
      ),
    );
  }
  function pintaDesat() {
    const d = app.feina.ara && desat();
    estat.hidden = !d;
    if (!d) return;
    estat.className = `desat ${d.com}`;
    omple(
      estat,
      d.com === 'be' && icona('fet'),
      d.fes
        ? el('button', { type: 'button', className: 'enllac', onclick: d.fes }, d.text)
        : d.text,
    );
  }
  return { node, pinta, pintaDesat };
}
