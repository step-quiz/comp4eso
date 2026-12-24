// ═══════════════════════════════════════════════════════════════════════
// js/startup.js — Startup wizard, applyCompetency, deferred-action plumbing.
//
// Owns the 'pendingAfterKey' / 'pendingAfterWarning' flags that tie the
// startup flow together (centre → key/student → pdf).
// ═══════════════════════════════════════════════════════════════════════

import {
  COMPETENCIES, EDITIONS, getEdition, setEdition, defaultEdition, isAvailable,
} from '../data/competencies.js';
import {
  setCurrentCompetencyId, setAmbits, setCentreCfg, getCentreCfg, getDefaultCurs,
} from './state.js';
import { buildGrid } from './grid.js';
import { render } from './render.js';
import {
  openKeyEditor,
  setPendingAfterKey, getPendingAfterKey,
  setAfterKeyEditorFn,
} from './key-editor.js';
import { openModal } from './student-modal.js';

export const startupSel = { comp: null, key: null };

let _pendingAfterWarning = null;

export function updateCentreFromWizard() {
  const centre = (document.getElementById('sw-centre').value.trim()) || 'Institut';
  const curs   = (document.getElementById('sw-curs').value.trim())   || getDefaultCurs();
  setCentreCfg({ centre, curs });
}

export function selectOpt(btn) {
  const col = btn.dataset.col;
  document.querySelectorAll(`.sopt[data-col="${col}"]`).forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  startupSel[col] = btn.dataset.val;
  if (col === 'comp') fillEditions(btn.dataset.val);
  const allDone = startupSel.comp && startupSel.key;
  document.getElementById('startup-go').disabled = !allDone;
}

/**
 * Lists the test editions in the wizard. Those without complete data for the
 * chosen competency stay visible but disabled.
 */
function fillEditions(compId) {
  const sel = document.getElementById('sw-edition');
  const def = defaultEdition(compId);
  sel.replaceChildren(...EDITIONS.map(e => {
    const status = compId
      ? e.checks[compId].status
      : Object.values(e.checks).some(c => c.status === 'ok') ? 'ok' : 'pending';
    const note = status === 'ok' ? '' : status === 'error'
      ? ' · dades amb errors'
      : ` · pendent${e.when ? ` (${e.when})` : ''}`;
    const opt = new Option(e.id + note, e.id, false, e.id === def);
    opt.disabled = status !== 'ok';
    return opt;
  }));
}

export function applyCompetency(id, editionId = defaultEdition(id)) {
  setEdition(isAvailable(editionId, id) ? editionId : defaultEdition(id));
  setCurrentCompetencyId(id);
  const comp = COMPETENCIES[id];
  if (comp && comp.kind === 'ambits-based' && comp.defaultAmbits) {
    setAmbits(comp.defaultAmbits.map(a => ({ ...a })));
  }
  document.getElementById('hdr-comp').textContent = `${comp.label} · prova ${getEdition()}`;
  buildGrid();
  render();
}

export function startApp() {
  const { comp, key } = startupSel;
  applyCompetency(comp, document.getElementById('sw-edition').value);
  document.getElementById('comp-overlay').classList.add('off');
  _pendingAfterWarning = key;
  // Skip warning if user previously opted out
  if (localStorage.getItem('cb4-hide-warning') === '1') {
    acceptWarning();
  } else {
    document.getElementById('warning-overlay').classList.remove('off');
  }
}

export function acceptWarning() {
  // Persist "don't show again" preference
  const chk = document.getElementById('warning-no-show-chk');
  if (chk && chk.checked) {
    localStorage.setItem('cb4-hide-warning', '1');
  }
  document.getElementById('warning-overlay').classList.add('off');
  const key = _pendingAfterWarning;
  _pendingAfterWarning = null;
  if (key === 'now') {
    setPendingAfterKey('student');
    openKeyEditor();
  } else {
    openModal();
  }
}

export function afterKeyEditor() {
  const pending = getPendingAfterKey();
  if (pending === 'student') {
    setPendingAfterKey(null);
    openModal();
  }
}

// Wire the after-key callback used by closeKeyEditor()
setAfterKeyEditorFn(afterKeyEditor);

export function initStartupPrefill() {
  const cfg = getCentreCfg();
  // Always pre-fill with the stored value; default is 'Institut ' (with trailing
  // space) so the user can append their specific institute name directly.
  document.getElementById('sw-centre').value = cfg.centre;
  document.getElementById('sw-curs').value = cfg.curs;
  document.getElementById('sw-curs').placeholder = getDefaultCurs();
  document.getElementById('curs-inp').placeholder = getDefaultCurs();
  fillEditions(null);
}
