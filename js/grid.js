// ═══════════════════════════════════════════════════════════════════════
// js/grid.js — Grid construction, shared by the answer grid and the key editor.
//
// Blocks come from render.js's getAmbitRanges (COMPETENCIES registry), so any
// number of activities and items is laid out without touching this file.
// ═══════════════════════════════════════════════════════════════════════

import {
  getCurrentCompetencyId, getCurIdx, setQIdx,
} from './state.js';
import {
  getItemLabel, getItemType, getAmbitRanges, render,
} from './render.js';

/**
 * Splits consecutive blocks into the two grid columns, as evenly as possible
 * by number of items and without reordering them. Works for any number of
 * blocks; on a tie the first column gets the longer part.
 */
export function splitColumns(ranges) {
  const total = ranges.reduce((s, r) => s + r.questions, 0);
  let best = 1, bestDiff = Infinity, left = 0;
  for (let k = 1; k <= ranges.length; k++) {
    left += ranges[k - 1].questions;
    const diff = Math.abs(total - 2 * left);
    if (diff <= bestDiff) { best = k; bestDiff = diff; }
  }
  return [ranges.slice(0, best), ranges.slice(best)];
}

export function buildGrid() {
  const bar = document.getElementById('ambit-bar');
  bar.style.display = 'none';
  const grid = document.getElementById('grid');
  grid.innerHTML = '';
  grid.removeAttribute('style');
  grid.classList.remove('grid-narrow');
  const opts = {
    prefix: '',
    onClick: qi => {
      if (getCurIdx() >= 0) { setQIdx(qi); render(); }
    }
  };
  // 'default' is the pre-wizard placeholder: nothing to draw yet.
  if (getCurrentCompetencyId() !== 'default') buildColumns(grid, opts);
}

export function makeCell(qi, color, opts) {
  const label = getItemLabel(qi);
  const type  = getItemType(qi);
  const isVF  = type === 'vf';
  const isBin = type === 'bin';
  const c = document.createElement('div');
  c.className = 'cell';
  c.id        = `${opts.prefix}c${qi}`;
  c.dataset.v = '';
  if (isVF || isBin) c.dataset.vf = '1';
  c.style.borderLeftColor = color;
  c.innerHTML = `<span class="q-n${label.length > 2 ? ' wide' : ''}">${label}</span>`
              + `<span class="q-a" id="${opts.prefix}a${qi}">·</span>`
              + `<span class="cur"></span>`;
  c.addEventListener('click', () => opts.onClick(qi));
  return c;
}

/** Fills `grid` with the blocks of the active competency, in two columns. */
export function buildColumns(grid, opts) {
  grid.style.display = 'grid';
  grid.style.gridTemplateColumns = '1fr 1fr';
  grid.style.gap = '8px';
  grid.style.alignItems = 'stretch';
  grid.classList.add('grid-narrow');
  splitColumns(getAmbitRanges()).forEach(group => {
    const colEl = document.createElement('div');
    colEl.className = 'mat-col';
    group.forEach(range => {
      const sect = document.createElement('div');
      sect.className = 'sect';
      sect.style.flex = String(range.questions);
      const hdr = document.createElement('div');
      hdr.className = 'sect-hdr';
      hdr.style.background = range.color;
      hdr.textContent = range.name.toUpperCase();
      const cells = document.createElement('div');
      cells.className = 'cells';
      for (let i = 0; i < range.questions; i++) {
        cells.appendChild(makeCell(range.start + i, range.color, opts));
      }
      sect.appendChild(hdr);
      sect.appendChild(cells);
      colEl.appendChild(sect);
    });
    grid.appendChild(colEl);
  });
}
