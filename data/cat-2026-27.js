// ═══════════════════════════════════════════════════════════════════════
// data/cat-2026-27.js — Llengua catalana, prova 2026-27  ·  PENDING
//
// 4t d'ESO sits this test on 15 and 16 April 2027. Until the Agency (APE)
// publishes it, the arrays below stay empty and the wizard shows this
// edition as pending. Do not fill them with guesses.
//
// Source for every value: the PDF «Descripció de les proves, especificacions
// i claus de respostes» (one PDF for the three languages in 2025-26).
// Procedure: NEW_EDITION.md.
// ═══════════════════════════════════════════════════════════════════════

// One entry per box row of the answer sheet, in order, e.g.
//   { label: '11', type: 'abcd' },  { label: '14.1', type: 'vf' },
export const CAT_ITEMS = [];

// Contiguous blocks over CAT_ITEMS: start inclusive, end exclusive, e.g.
//   { name: 'Comprensió Oral', abbrev: 'CO', color: '#b03020', start: 0, end: 10, questions: 10 },
export const CAT_RANGES = [];

// Item index (0-based) → cognitive process: 'LOI' | 'RID' | 'III' | 'RVC'.
export const CAT_PROCESS_MAP = [];

// Same framework as 2025-26. Define them here if the Agency changes it.
export { CAT_PROCESS_INFO, CAT_PROCESS_ORDER } from './cat-2025-26.js';
