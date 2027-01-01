// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/peu.js — Les tecles, sempre escrites a baix de tot.
// ═══════════════════════════════════════════════════════════════════════

import { el, omple } from '../base.js';
import { llegenda } from './tecles.js';

export function creaPeu(app, { ajuda }) {
  const node = el('footer', { className: 'peu', 'aria-label': 'Tecles' });
  let opcions = 0;
  function pinta() {
    const f = app.feina.ara;
    node.hidden = !f;
    if (!f) return;
    const n = app.maxOpcions();
    if (n === opcions) return;
    opcions = n;
    omple(
      node,
      ...llegenda(n).map(([tecles, que]) => el('span', null, ...tecles, que)),
      el(
        'button',
        { type: 'button', className: 'enllac', onclick: ajuda },
        el('kbd', null, '?'),
        'totes les tecles',
      ),
    );
  }
  return { node, pinta };
}
