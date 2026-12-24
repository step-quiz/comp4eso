// ═══════════════════════════════════════════════════════════════════════
// data/ct-2026-27.js — Ciència, tecnologia i enginyeria, prova 2026-27  ·  PENDING
//
// 4t d'ESO sits this test on 15 and 16 April 2027. Until the Agency (APE)
// publishes it, the arrays below stay empty and the wizard shows this
// edition as pending. Do not fill them with guesses.
//
// Source for every value: the PDF «Descripció general de la prova,
// especificacions dels ítems i clau de respostes». Procedure: NEW_EDITION.md.
// ═══════════════════════════════════════════════════════════════════════

// One entry per box row of the answer sheet, in order. Types: 'abcd', 'abcde',
// 'vf', 'bin'. 'bin' needs the two short labels shown in the cell, e.g.
//   { label: '2.1', type: 'bin', binLabels: ['Av', 'In'] },
export const CIEN_ITEMS = [];

// Contiguous blocks over CIEN_ITEMS: start inclusive, end exclusive, e.g.
//   { name: "Act. 1 · L'Hidrogen Verd", abbrev: 'ACT1', color: '#7A3090', start: 0, end: 13, questions: 13 },
export const CIEN_RANGES = [];

// Item index (0-based) → competency descriptor: 'DC1' | 'DC2' | 'DC3' | 'DC4'.
export const CIEN_DC_MAP = [];

// Same framework as 2025-26. Define them here if the Agency changes it.
export { CIEN_DC_INFO, CIEN_DC_ORDER } from './ct-2025-26.js';
