// ═══════════════════════════════════════════════════════════════════════
// data/competencies.js — Registry of test editions and competencies
//
// The only data-layer module imported by code outside data/, and the only
// file in the project that names an academic year.
//
// Two different years live in the app, and they must not be confused:
//   · the EDITION of the test (this file): which paper is being corrected;
//   · the ACADEMIC YEAR in which the students sit it (state.centreCfg.curs).
// A released test can be used in a later year, so they need not match.
//
// An edition can be published one competency at a time. A data file whose
// arrays are still empty is "pending": the wizard lists it as disabled. As
// soon as it is filled in and passes check(), it becomes selectable and the
// default. No other file has to change. Procedure: NEW_EDITION.md.
//
// `COMPETENCIES` is a live binding: it always holds the active edition.
// Read it at call time; never copy its contents at module load.
//
// `skills` is the per-item skill map used by the reports (reports.js):
// `map[i]` is the code of item i, `info` the labels and `order` the order.
// ═══════════════════════════════════════════════════════════════════════

import * as CAT_2627 from './cat-2026-27.js';
import * as MAT_2627 from './mat-2026-27.js';
import * as CT_2627  from './ct-2026-27.js';
import * as CAT_2526 from './cat-2025-26.js';
import * as MAT_2526 from './mat-2025-26.js';
import * as CT_2526  from './ct-2025-26.js';

// Newest first: the first edition with complete data is the default one.
const SOURCES = [
  { id: '2026-27', when: '15 i 16 d’abril de 2027', cat: CAT_2627, mat: MAT_2627, ct: CT_2627 },
  { id: '2025-26', when: '',                        cat: CAT_2526, mat: MAT_2526, ct: CT_2526 },
];

// Edition assumed for .xlsx and .txt files saved before files carried one.
export const LEGACY_EDITION = '2025-26';

// Item type → number of boxes in its row of the answer sheet.
export const OPTIONS = { abcd: 4, abcde: 5, vf: 2, bin: 2 };

function build({ cat, mat, ct }) {
  return {
    cat: {
      kind:      'items-based',
      label:     'Llengua catalana',
      getItems:  () => cat.CAT_ITEMS,
      getRanges: () => cat.CAT_RANGES,
      skills:    { map: cat.CAT_PROCESS_MAP, info: cat.CAT_PROCESS_INFO, order: cat.CAT_PROCESS_ORDER },
    },
    mat: {
      kind:          'ambits-based',
      label:         'Matemàtiques',
      getItems:      () => null,           // ambits-based: no fixed items
      getRanges:     () => null,           // resolved at runtime via state.ambits
      defaultAmbits: mat.MAT_DEFAULT_AMBITS,
      skills:        { map: mat.MAT_SENTIT_MAP, info: mat.MAT_SENTIT_INFO, order: mat.SENTIT_ORDER },
    },
    ct: {
      kind:      'items-based',
      label:     'Científico-tecnològica',
      getItems:  () => ct.CIEN_ITEMS,
      getRanges: () => ct.CIEN_RANGES,
      skills:    { map: ct.CIEN_DC_MAP, info: ct.CIEN_DC_INFO, order: ct.CIEN_DC_ORDER },
    },
  };
}

/** Number of items of a competency, for either kind. */
export function countItems(comp) {
  const items = comp.getItems();
  return items ? items.length : comp.defaultAmbits.reduce((s, a) => s + a.questions, 0);
}

/**
 * Boxes of every row of the answer sheet, in item order. It is how the optical
 * reader (js/omr/) tells which test a scanned sheet belongs to.
 */
export function optionCounts(comp) {
  const items = comp.getItems();
  return items ? items.map(it => OPTIONS[it.type]) : Array(countItems(comp)).fill(OPTIONS.abcd);
}

/**
 * Consistency check of one competency of one edition.
 * @returns {{status: 'ok'|'pending'|'error', problems: string[]}} problems in Catalan
 */
export function check(comp) {
  const total = countItems(comp);
  const { map, info, order } = comp.skills;
  if (total === 0 && map.length === 0) return { status: 'pending', problems: [] };

  const p = [];
  if (map.length !== total) p.push(`la prova té ${total} ítems, però el mapa d'habilitats en té ${map.length}`);
  map.forEach((code, i) => { if (!info[code]) p.push(`ítem en posició ${i + 1}: el codi «${code}» no existeix`); });
  order.forEach(code => { if (!info[code]) p.push(`l'ordre d'habilitats cita «${code}», que no existeix`); });

  const items = comp.getItems();
  if (items) {
    const seen = new Set();
    items.forEach((it, i) => {
      if (seen.has(it.label)) p.push(`l'etiqueta «${it.label}» està repetida`);
      seen.add(it.label);
      if (!OPTIONS[it.type]) p.push(`ítem ${it.label || i + 1}: tipus «${it.type}» desconegut`);
      if (it.type === 'bin' && it.binLabels?.length !== 2) p.push(`ítem ${it.label}: calen dues binLabels`);
    });
    let next = 0;
    comp.getRanges().forEach(r => {
      if (r.start !== next || r.end - r.start !== r.questions) p.push(`bloc ${r.abbrev}: start, end i questions no quadren`);
      next = r.end;
    });
    if (next !== items.length) p.push(`els blocs cobreixen ${next} ítems de ${items.length}`);
  } else {
    comp.defaultAmbits.forEach(a => {
      if (!Number.isInteger(a.questions) || a.questions < 1) p.push(`activitat ${a.abbrev}: «questions» ha de ser un enter positiu`);
    });
  }
  return { status: p.length ? 'error' : 'ok', problems: p };
}

/** All editions, newest first: { id, when, competencies, checks: {cat, mat, ct} } */
export const EDITIONS = SOURCES.map(src => {
  const competencies = build(src);
  const checks = Object.fromEntries(Object.entries(competencies).map(([id, c]) => [id, check(c)]));
  if (typeof document !== 'undefined') {   // tools/check-data.mjs prints its own list
    for (const [id, c] of Object.entries(checks)) {
      c.problems.forEach(msg => console.error(`[dades ${id} ${src.id}] ${msg}`));
    }
  }
  return { id: src.id, when: src.when, competencies, checks };
});

/** Can this competency be corrected with this edition? (data present and consistent) */
export function isAvailable(editionId, compId) {
  return EDITIONS.find(e => e.id === editionId)?.checks[compId]?.status === 'ok';
}

/** Newest edition available for a competency (or for any, if compId is omitted). */
export function defaultEdition(compId) {
  return EDITIONS.find(e => compId
    ? e.checks[compId]?.status === 'ok'
    : Object.values(e.checks).some(c => c.status === 'ok'))?.id;
}

// ── Active edition ──
let _edition = defaultEdition();
export let COMPETENCIES = EDITIONS.find(e => e.id === _edition).competencies;

export const getEdition = () => _edition;

export function setEdition(editionId) {
  const e = EDITIONS.find(x => x.id === editionId);
  if (!e) throw new Error(`Edició desconeguda: ${editionId}`);
  _edition = e.id;
  COMPETENCIES = e.competencies;
}
