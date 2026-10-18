// ═══════════════════════════════════════════════════════════════════════
// data/competencies.js — Stable competency registry
//
// This file is the only data-layer module imported by code outside data/.
// It bundles the year-variable items/ranges behind a uniform getter API
// and adds a discriminator so consumers can tell items-based competencies
// (CAT, CT) from ambits-based ones (MAT).
//
// `layout` is the grid column distribution: an array of columns, where
// each column is an array of range indices. Consumers (grid.js) read it
// to lay out the competency-specific 2-column grid without hardcoding.
//
// `skills` is the per-item skill map used by the reports (reports.js):
// `map[i]` is the code of item i, `info` the labels and `order` the order.
//
// To migrate to a new academic year, only the three `import` paths below
// need to change: no other file names the year (js/ai-recognizer.js and
// js/reports.js read everything through COMPETENCIES).
// ═══════════════════════════════════════════════════════════════════════

import * as CAT  from './cat-2025-26.js';
import * as MAT  from './mat-2025-26.js';
import * as CIEN from './ct-2025-26.js';

const { CAT_ITEMS, CAT_RANGES } = CAT;
const { MAT_DEFAULT_AMBITS } = MAT;
const { CIEN_ITEMS, CIEN_RANGES } = CIEN;

export const COMPETENCIES = {
  cat: {
    kind:      'items-based',
    label:     'Llengua catalana',
    layout:    [[0, 1], [2]],
    getItems:  () => CAT_ITEMS,
    getRanges: () => CAT_RANGES,
    skills:    { map: CAT.CAT_PROCESS_MAP, info: CAT.CAT_PROCESS_INFO, order: CAT.CAT_PROCESS_ORDER },
  },
  mat: {
    kind:          'ambits-based',
    label:         'Matemàtiques',
    layout:        [[0, 1], [2, 3]],
    getItems:      () => null,           // ambits-based: no fixed items
    getRanges:     () => null,           // resolved at runtime via state.ambits
    defaultAmbits: MAT_DEFAULT_AMBITS,
    skills:        { map: MAT.MAT_SENTIT_MAP, info: MAT.MAT_SENTIT_INFO, order: MAT.SENTIT_ORDER },
  },
  ct: {
    kind:      'items-based',
    label:     'Científico-tecnològica',
    layout:    [[0, 1], [2]],
    getItems:  () => CIEN_ITEMS,
    getRanges: () => CIEN_RANGES,
    skills:    { map: CIEN.CIEN_DC_MAP, info: CIEN.CIEN_DC_INFO, order: CIEN.CIEN_DC_ORDER },
  },
};
