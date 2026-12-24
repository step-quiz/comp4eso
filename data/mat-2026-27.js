// ═══════════════════════════════════════════════════════════════════════
// data/mat-2026-27.js — Matemàtiques, prova 2026-27  ·  PENDING
//
// 4t d'ESO sits this test on 15 and 16 April 2027. Until the Agency (APE)
// publishes it, the arrays below stay empty and the wizard shows this
// edition as pending. Do not fill them with guesses.
//
// Source for every value: the PDF «Descripció general de la prova,
// especificacions dels ítems i clau de respostes». Procedure: NEW_EDITION.md.
// ═══════════════════════════════════════════════════════════════════════

// One entry per activity, in the order of the answer sheet, e.g.
//   { name: "Act. 1 · L'Ascensor", abbrev: 'ACT1', color: '#b03020', questions: 8 },
// Any number of activities and items works (the framework allows 4–10 and 30–40).
export const MAT_DEFAULT_AMBITS = [];

// Item index (0-based) → sentit: 'NUM' | 'EiM' | 'ALG' | 'EST'. One entry per item.
export const MAT_SENTIT_MAP = [];

// Labels, colours and order: same evaluation framework (March 2026). If the
// Agency changes it, define them here instead of re-exporting them.
export { MAT_SENTIT_INFO, SENTIT_ORDER } from './mat-2025-26.js';
