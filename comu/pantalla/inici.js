// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/inici.js — La pantalla d'inici: una sola porta d'entrada.
// ═══════════════════════════════════════════════════════════════════════

import { el, hora, omple } from '../base.js';
import { DIES } from '../magatzem.js';
import { icona } from './icones.js';

/** «avui, 10.42», «ahir, 9.05» o «12 de març, 17.30» */
export function quan(ms, ara = Date.now()) {
  const dia = (x) => new Date(x).setHours(0, 0, 0, 0);
  const fa = Math.round((dia(ara) - dia(ms)) / (24 * 3600e3));
  const nom =
    fa === 0
      ? 'avui'
      : fa === 1
        ? 'ahir'
        : new Date(ms).toLocaleDateString('ca', { day: 'numeric', month: 'long' });
  return `${nom}, ${hora(ms)}`;
}

/**
 * opcions: [{ text, detall, fes }]. feines(): promesa de [{ id, desada, resum }], on resum és { titol, detall }.
 */
export function creaInici(app, { presentacio, opcions, triaFitxers, feines, continua, esborra }) {
  const desades = el('section', { className: 'feines', hidden: true });
  const node = el(
    'main',
    { className: 'inici' },
    el(
      'section',
      { className: 'zona-fitxers' },
      icona('puja'),
      el('h2', null, 'Deixa aquí els fulls, la clau o un Excel'),
      el(
        'button',
        { type: 'button', className: 'boto principal', onclick: triaFitxers },
        'Triar fitxers',
      ),
      ...presentacio,
    ),
    desades,
    el(
      'section',
      null,
      el('h3', null, 'També pots'),
      el(
        'ul',
        { className: 'files' },
        ...opcions.map(({ text, detall, fes }) =>
          el(
            'li',
            null,
            el(
              'button',
              { type: 'button', onclick: fes },
              el('span', null, el('b', null, text), detall && el('small', null, detall)),
              icona('dreta'),
            ),
          ),
        ),
      ),
    ),
  );

  async function pintaFeines() {
    let L = [];
    try {
      L = await feines();
    } catch (e) {
      console.warn('[inici] No puc llegir les feines desades:', e.message);
    }
    desades.hidden = !L.length;
    omple(
      desades,
      el('h3', null, 'Continuar una feina'),
      el(
        'ul',
        { className: 'files' },
        ...L.map(({ id, desada, resum }, i) =>
          el(
            'li',
            null,
            el(
              'div',
              null,
              el(
                'span',
                null,
                el('b', null, resum.titol),
                el('small', null, `${resum.detall} · ${quan(desada)}`),
              ),
              el(
                'button',
                {
                  type: 'button',
                  className: 'boto petit perill',
                  onclick: () => esborra(id, resum),
                },
                'Esborrar',
              ),
              el(
                'button',
                {
                  type: 'button',
                  className: `boto petit ${i ? '' : 'principal'}`,
                  onclick: () => continua(id),
                },
                'Continuar',
              ),
            ),
          ),
        ),
      ),
      el(
        'p',
        { className: 'mut' },
        `Només en aquest navegador. S’esborren soles al cap de ${DIES} dies de no tocar-les.`,
      ),
    );
  }
  function pinta() {
    const surt = !app.feina.ara;
    if (surt && node.hidden !== false) pintaFeines();
    node.hidden = !surt;
  }
  node.hidden = true;
  return { node, pinta, pintaFeines };
}
