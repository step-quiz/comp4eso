// ═══════════════════════════════════════════════════════════════════════
// js/export.js — XLSX export of student answers, import from XLSX,
// and download of corrected results.
//
// Depends on the global `ExcelJS` loaded from CDN before this module.
// ═══════════════════════════════════════════════════════════════════════

import {
  COMPETENCIES, LEGACY_EDITION, getEdition, isAvailable,
} from '../data/competencies.js';
import {
  getCurrentCompetencyId,
  getStuMap, setStuMap, getStuFlags, setStuFlags, getStuNames, setStuNames, getStuOrder, setStuOrder,
  getStuPages, setStuPages,
  getCentreCfg, setCentreCfg,
  setCurIdx, setQIdx,
  getAnswerKey,
  getLastResults,
  getAiLog,
  markSaved,
} from './state.js';
import { getQ, getAmbitRanges, getItemLabel, getItemType, getAmbitForQ, valDisplay, render } from './render.js';
import { hideCompletePrompt, resetStudents } from './student-modal.js';
import { forgetKey } from './key-editor.js';
import { syncPdfToCurrent } from './pdf-viewer.js';

// applyCompetency lives in startup.js — set via setter to avoid cycle
let _applyCompetency = () => {};
export function setApplyCompetencyFn(fn) { _applyCompetency = fn; }

const ExcelJS = window.ExcelJS;

/** Item labels in row 2, from the second column. Not with addRow(): merging A1:A2 has already created
    row 2, so ExcelJS would leave it empty and write them in row 3. */
function writeLabels(ws, labels) {
  labels.forEach((label, i) => { ws.getCell(2, 2 + i).value = label; });
}

export async function exportRespostes() {
  const Q = getQ();
  const stuOrder = getStuOrder();
  if (!stuOrder.length) { alert('No hi ha cap alumne introduït.'); return; }
  const stuMap = getStuMap();
  const stuNames = getStuNames();
  const centreCfg = getCentreCfg();
  const currentCompetencyId = getCurrentCompetencyId();
  const wb = new ExcelJS.Workbook();
  const ranges = getAmbitRanges();

  const wsMeta = wb.addWorksheet('_meta');
  wsMeta.state = 'veryHidden';
  wsMeta.addRow(['COMPETENCIA', currentCompetencyId]);
  wsMeta.addRow(['EDICIO', getEdition()]);
  wsMeta.addRow(['Q', Q]);
  wsMeta.addRow(['LABELS', Array.from({ length: Q }, (_, i) => getItemLabel(i)).join(',')]);
  wsMeta.addRow(['TYPES',  Array.from({ length: Q }, (_, i) => getItemType(i)).join(',')]);
  wsMeta.addRow(['CENTRE', centreCfg.centre]);
  wsMeta.addRow(['CURS',   centreCfg.curs]);
  // code=page of the scan, for the students whose sheet is known. Every row carries its code in the
  // last column, so that sorting the rows by hand does not mix up pages or doubts.
  const pages = Object.entries(getStuPages());
  if (pages.length) wsMeta.addRow(['PAGES', pages.map(p => p.join('=')).join(',')]);

  const ws = wb.addWorksheet('Respostes');
  ws.columns = [
    { width: 24 },
    ...Array.from({ length: Q }, (_, i) => ({ width: getItemLabel(i).length > 2 ? 6.5 : 5 })),
    { width: 6 },
  ];
  ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 2 }];

  ws.addRow(Array(Q + 1).fill(''));
  ws.mergeCells(1, 1, 2, 1);
  const nomCell = ws.getCell(1, 1);
  nomCell.value     = 'Nom';
  nomCell.font      = { bold: true, size: 9 };
  nomCell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF5' } };
  nomCell.alignment = { horizontal: 'center', vertical: 'middle' };
  nomCell.border    = { bottom: { style: 'medium', color: { argb: 'FF90B4D8' } } };

  ranges.forEach(a => {
    const colS = 2 + a.start;
    const colE = 1 + a.end;
    if (colE >= colS) ws.mergeCells(1, colS, 1, colE);
    const cell = ws.getCell(1, colS);
    const argb = 'FF' + a.color.replace('#', '');
    cell.value     = a.name;
    cell.font      = { bold: true, size: 8, color: { argb } };
    cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F7FA' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border    = {
      left:   { style: 'thin',   color: { argb } },
      bottom: { style: 'medium', color: { argb } },
    };
  });
  ws.getRow(1).height = 20;

  writeLabels(ws, [...Array.from({ length: Q }, (_, i) => getItemLabel(i)), 'Codi']);
  ws.getCell(2, Q + 2).font      = { size: 8, color: { argb: 'FF999999' } };
  ws.getCell(2, Q + 2).alignment = { horizontal: 'center' };
  ranges.forEach(a => {
    const argb = 'FF' + a.color.replace('#', '');
    for (let i = a.start; i < a.end; i++) {
      const cell = ws.getCell(2, 2 + i);
      cell.font     = { bold: true, size: 8, color: { argb } };
      cell.fill     = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F2F5' } };
      cell.alignment= { horizontal: 'center' };
      cell.border   = { bottom: { style: 'thin', color: { argb } } };
    }
  });
  ws.getRow(2).height = 14;

  const WHITE = 'FFFFFFFF', GREY = 'FFF4F4F4';
  stuOrder.forEach((key, i) => {
    const dispAnswers = stuMap[key].map((v, qi) => {
      if (v === null) return '';
      if (v === '_')  return '—';
      const type = getItemType(qi);
      if (type === 'bin') return v;
      return valDisplay(v, qi);
    });
    const row = ws.addRow([stuNames[key] || key, ...dispAnswers, Number(key)]);
    const bg = i % 2 === 0 ? WHITE : GREY;
    row.getCell(1).alignment = { horizontal: 'left' };
    row.getCell(1).font      = { size: 9 };
    row.getCell(Q + 2).font  = { size: 8, color: { argb: 'FF999999' } };
    row.eachCell({ includeEmpty: true }, (cell, colNum) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      if (colNum > 1) cell.alignment = { horizontal: 'center' };
    });
  });

  const buf  = await wb.xlsx.writeBuffer();
  _maybeAddOmrLogSheet(wb);
  _maybeAddFlagsSheet(wb);
  const buf2 = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf2], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = `${currentCompetencyId}_${getEdition()}_respostes_cb4eso.xlsx`; a.click();
  URL.revokeObjectURL(url);
  markSaved();
}

// ─── Full addicional "Log OMR" ────────────────────────────────────────
//
// Si les respostes vénen d'una lectura òptica o d'un reconeixement amb IA (aiLog
// != null), s'afegeix un full "Log OMR" al workbook amb el resum de cada pàgina:
// mètode, data/hora, nom, respostes vàlides i comentaris.

function _maybeAddOmrLogSheet(wb) {
  const aiLog = getAiLog();
  if (!aiLog) return;

  const ws = wb.addWorksheet('Log OMR');
  ws.columns = [
    { width: 8  },   // Pàgina
    { width: 24 },   // Nom
    { width: 14 },   // Respostes
    { width: 8  },   // Polèmiques (tricky, d=1)
    { width: 8  },   // Dubtes (doubt, d=2)
    { width: 52 },   // Comentari
    { width: 10 },   // Estat
  ];

  // ── Capçalera del full ──
  const runDate = new Date(aiLog.runAt);
  const dateStr = runDate.toLocaleDateString('ca-ES', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

  ws.mergeCells('A1:G1');
  const titleCell = ws.getCell('A1');
  titleCell.value     = 'Log de reconeixement automàtic OMR';
  titleCell.font      = { bold: true, size: 11, color: { argb: 'FF1A4F8A' } };
  titleCell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF5' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 20;

  ws.mergeCells('A2:G2');
  const metaCell = ws.getCell('A2');
  metaCell.value     = `Model: ${aiLog.model}   ·   Data: ${dateStr}   ·   ${aiLog.entries.length} full(s) processats`;
  metaCell.font      = { italic: true, size: 9, color: { argb: 'FF555555' } };
  metaCell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F7FA' } };
  metaCell.alignment = { horizontal: 'center' };
  ws.getRow(2).height = 14;

  // ── Fila de capçaleres de columna ──
  const HDR_ARGB = 'FF1A4F8A';
  const hdrRow = ws.addRow(['Pàgina', 'Nom', 'Respostes vàl.', '⚑ Polèm.', '⚑ Dubt.', 'Comentari', 'Estat']);
  hdrRow.height = 15;
  hdrRow.eachCell(cell => {
    cell.font      = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: HDR_ARGB } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  hdrRow.getCell(2).alignment = { horizontal: 'left' };
  hdrRow.getCell(6).alignment = { horizontal: 'left' };

  // ── Files de dades ──
  const WHITE = 'FFFFFFFF', GREY = 'FFF4F4F4';
  aiLog.entries.forEach((e, i) => {
    const bg      = i % 2 === 0 ? WHITE : GREY;
    const estat   = e.failed ? '⚠ Error' : (e.valid === e.total ? '✓ OK' : `✓ ${e.valid}/${e.total}`);
    const tricky  = e.tricky | 0;
    const doubt   = e.doubt  | 0;
    const row     = ws.addRow([
      e.page,
      e.failed ? '(error d\'API)' : (e.name || '(sense nom)'),
      e.failed ? '—' : `${e.valid} / ${e.total}`,
      e.failed ? '—' : (tricky || ''),
      e.failed ? '—' : (doubt  || ''),
      e.failed ? e.error : (e.comment || ''),
      estat,
    ]);
    row.height = 13;
    row.eachCell({ includeEmpty: true }, (cell, colNum) => {
      cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.font      = { size: 9 };
      cell.alignment = { horizontal: (colNum === 1 || colNum === 3 || colNum === 4 || colNum === 5 || colNum === 7)
        ? 'center' : 'left', vertical: 'middle' };
    });
    // Color suau a les columnes de flags si hi ha valor
    if (!e.failed) {
      if (tricky > 0) {
        row.getCell(4).font = { size: 9, bold: true, color: { argb: 'FF8A6A00' } };
        row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7D6' } };
      }
      if (doubt > 0) {
        row.getCell(5).font = { size: 9, bold: true, color: { argb: 'FFB02020' } };
        row.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE6E6' } };
      }
    }
    // Color de la columna Estat
    const estatCell = row.getCell(7);
    if (e.failed) {
      estatCell.font = { bold: true, size: 9, color: { argb: 'FFCC4444' } };
    } else {
      estatCell.font = { size: 9, color: { argb: 'FF27AE60' } };
    }
  });
}

// ─── Full tècnic "_flags" ─────────────────────────────────────────────
//
// Persisteix les flags d'incertesa de la lectura per cel·la (0/1/2) en una matriu
// alumne × pregunta. Es crea només si hi ha flags actives a `_stuFlags` (i.e.,
// l'usuari ha fet un reconeixement automàtic en aquesta sessió i encara no ha
// editat totes les cel·les flagejades). El nom comença amb "_" per indicar
// que és un full tècnic, paral·lel a "_meta": el podràs veure si l'obres,
// però no entorpeix la lectura humana del workbook.
//
// Format: primera fila = capçalera ("Alumne", "Q01", "Q02", ...).
// Cada fila següent = un alumne, en el mateix ordre que a "Respostes".
// Cel·les: 0 (cap flag), 1 (tricky), 2 (doubt). Buit també vol dir 0 (cap flag).
//
// La importació, a la inversa, llegeix aquest full si existeix i repobla
// _stuFlags. Si no existeix, _stuFlags queda buit (comportament de fitxers
// importats que provenen d'una sessió sense reconeixement automàtic).

function _maybeAddFlagsSheet(wb) {
  const stuFlags = getStuFlags();
  const stuOrder = getStuOrder();
  if (!stuOrder.length) return;

  // Comptem si hi ha alguna flag activa. Si tot és null/0, no escrivim el full.
  let any = false;
  for (const k of stuOrder) {
    const arr = stuFlags[k];
    if (!arr) continue;
    if (arr.some(v => v === 1 || v === 2)) { any = true; break; }
  }
  if (!any) return;

  // Mida del full = longitud de l'array de flags del primer alumne (= Q).
  // Tots els alumnes tenen la mateixa Q per construcció (vegeu state.js).
  const Q = (stuFlags[stuOrder[0]] || []).length;
  if (!Q) return;

  const ws = wb.addWorksheet('_flags');
  ws.getColumn(1).width = 6;
  for (let q = 1; q <= Q; q++) ws.getColumn(q + 1).width = 5;

  // Capçalera
  const hdr = ['Alumne'];
  for (let q = 1; q <= Q; q++) hdr.push('Q' + String(q).padStart(2, '0'));
  const hdrRow = ws.addRow(hdr);
  hdrRow.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
  hdrRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1A4F8A' } };
  hdrRow.alignment = { horizontal: 'center', vertical: 'middle' };
  hdrRow.height = 14;

  // Files de dades
  stuOrder.forEach((k, i) => {
    const arr = stuFlags[k] || [];
    const row = [k];
    for (let q = 0; q < Q; q++) {
      const v = arr[q];
      row.push(v === 1 || v === 2 ? v : 0);
    }
    const r = ws.addRow(row);
    r.font = { size: 9 };
    r.alignment = { horizontal: 'center', vertical: 'middle' };
    r.height = 13;
    // Tint suau a les cel·les amb flag perquè es vegi a ull si obres el full
    for (let q = 0; q < Q; q++) {
      const v = arr[q];
      if (v === 1) {
        r.getCell(q + 2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7D6' } };
        r.getCell(q + 2).font = { size: 9, bold: true, color: { argb: 'FF8A6A00' } };
      } else if (v === 2) {
        r.getCell(q + 2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE6E6' } };
        r.getCell(q + 2).font = { size: 9, bold: true, color: { argb: 'FFB02020' } };
      }
    }
  });
}

// ─── Importació de respostes ──────────────────────────────────────────

export async function importRespostes(input) {
  const file = input.files[0];
  if (!file) return;
  input.value = '';
  try {
    const buf = await file.arrayBuffer();
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(buf);

    const wsMeta = wb2.getWorksheet('_meta');
    let importCompId = null, importLabels = null, importTypes = null;
    let importEdition = LEGACY_EDITION;   // files saved before 2026-27 carry no edition
    let importCentre = null, importCurs = null, importPages = '';
    if (wsMeta) {
      wsMeta.eachRow(row => {
        const k = String(row.getCell(1).value || '');
        const v = String(row.getCell(2).value || '');
        if (k === 'COMPETENCIA') importCompId = v;
        if (k === 'EDICIO')      importEdition = v;
        if (k === 'LABELS')      importLabels = v.split(',');
        if (k === 'TYPES')       importTypes  = v.split(',');
        if (k === 'CENTRE')      importCentre = v;
        if (k === 'CURS')        importCurs   = v;
        if (k === 'PAGES')       importPages  = v;
      });
    }
    if (importCentre || importCurs) {
      const centreCfg = getCentreCfg();
      setCentreCfg({
        centre: importCentre || centreCfg.centre,
        curs:   importCurs   || centreCfg.curs,
      });
    }

    let currentCompetencyId = getCurrentCompetencyId();
    if (importCompId && (importCompId !== currentCompetencyId || importEdition !== getEdition())) {
      if (!COMPETENCIES[importCompId]) {
        alert(`⚠ La competència "${importCompId}" del fitxer no és coneguda.\nNo es carregaran les dades.`);
        return;
      }
      if (!isAvailable(importEdition, importCompId)) {
        alert(`⚠ El fitxer és de la prova ${importEdition}, que aquesta eina encara no té.\nNo es carregaran les dades.`);
        return;
      }
      const targetLabel = `${COMPETENCIES[importCompId].label} · prova ${importEdition}`;
      const currentLabel = `${COMPETENCIES[currentCompetencyId]?.label || currentCompetencyId} · prova ${getEdition()}`;
      if (!confirm(
        `⚠ Atenció — l'arxiu de càlcul no correspon a la prova que estàs avaluant.\n\n` +
        `Aquest fitxer és per a «${targetLabel}», però ara teniu «${currentLabel}» activa.\n\n` +
        `Voleu canviar a «${targetLabel}» i carregar les dades?`
      )) return;
      _applyCompetency(importCompId, importEdition);
      currentCompetencyId = getCurrentCompetencyId();
      if (getAnswerKey()) forgetKey();
    }

    const Q = getQ();
    const labelsNow = Array.from({ length: Q }, (_, i) => getItemLabel(i)).join(',');
    if (importLabels && importLabels.map(l => l.trim()).join(',') !== labelsNow) {
      alert(
        `⚠ Els ítems del fitxer (${importLabels.length}) no coincideixen amb els de la prova ` +
        `${getEdition()} (${Q}).\nNo es carregaran les dades.`
      );
      return;
    }
    const ws2 = wb2.getWorksheet('Respostes');
    if (!ws2) { alert('No s\'ha trobat el full "Respostes" al fitxer.'); return; }

    const labelToIdx = {};
    if (importLabels) {
      importLabels.forEach((lbl, qi) => { labelToIdx[lbl.trim()] = qi; });
    } else {
      for (let qi = 0; qi < Q; qi++) labelToIdx[getItemLabel(qi)] = qi;
    }

    // The labels are in row 2. In files saved before the optical reader they are in row 3 (see
    // writeLabels), without the column «Codi»; in the oldest ones, in row 1.
    let colToQi = {}, codeCol = 0, labelRowNum = 0;
    for (const n of [1, 2, 3]) {
      const cols = {};
      let code = 0;
      ws2.getRow(n).eachCell((cell, colNum) => {
        if (colNum === 1) return;
        const lbl = String(cell.value || '').trim();
        if (lbl in labelToIdx) cols[colNum] = labelToIdx[lbl];
        else if (lbl === 'Codi') code = colNum;
      });
      if (Object.keys(cols).length > Object.keys(colToQi).length) {
        [colToQi, codeCol, labelRowNum] = [cols, code, n];
      }
    }
    if (!labelRowNum) {
      for (let qi = 0; qi < Q; qi++) colToQi[2 + qi] = qi;
    }
    const hasNom = importLabels || String(ws2.getRow(1).getCell(1).value || '').trim() === 'Nom';
    const dataStartRow = labelRowNum ? labelRowNum + 1 : hasNom ? 3 : 2;

    function toInternal(raw, qi) {
      if (!raw || raw === '') return null;
      const r = raw.trim().toUpperCase();
      const type = importTypes ? importTypes[qi] : getItemType(qi);
      if (type === 'vf' || type === 'bin') {
        if (r === 'V') return 'A';
        if (r === 'F') return 'B';
        if (r === '—' || r === '-') return '_';
        if (r === 'A' || r === 'B' || r === '_') return r;
        return null;
      } else if (type === 'abcde') {
        if (r === '—' || r === '-') return '_';
        if (['A','B','C','D','E','_'].includes(r)) return r;
        return null;
      } else {
        if (r === '—' || r === '-') return '_';
        if (['A','B','C','D','_'].includes(r)) return r;
        return null;
      }
    }

    // Students are renumbered in the order of the rows. codeToIdx: the code of the row when the file
    // was saved → the new ones (more than one if somebody pasted rows of another file).
    const newStuMap = {}, newStuNames = {}, newStuOrder = [], codeToIdx = {};
    ws2.eachRow((row, rowNum) => {
      if (rowNum < dataStartRow) return;
      const answers = Array(Q).fill(null);
      Object.entries(colToQi).forEach(([colNum, qi]) => {
        if (qi >= Q) return;
        const rawVal = row.getCell(parseInt(colNum)).value;
        answers[qi] = toInternal(String(rawVal ?? ''), qi);
      });
      const name = String(row.getCell(1).value || '').trim();
      if (!name && answers.every(v => v === null)) return;
      const idx = String(newStuOrder.length + 1);
      newStuOrder.push(idx);
      newStuNames[idx] = name || `alum_${idx}`;
      newStuMap[idx] = answers;
      const code = codeCol ? row.getCell(codeCol).value : idx;
      if (code) (codeToIdx[code] ??= []).push(idx);
    });

    if (!newStuOrder.length) { alert('No s\'ha trobat cap alumne al fitxer.'); return; }

    if (getStuOrder().length > 0) {
      const stuOrder = getStuOrder();
      if (!confirm(
        `Les dades actuals (${stuOrder.length} alumne${stuOrder.length !== 1 ? 's' : ''}) seran substituïdes ` +
        `per les del fitxer (${newStuOrder.length} alumne${newStuOrder.length !== 1 ? 's' : ''}).\nContinuar?`
      )) return;
    }

    resetStudents();
    setStuMap(newStuMap);
    setStuNames(newStuNames);
    setStuOrder(newStuOrder);
    if (importPages) {
      // Known pages of the scan. A student whose page is not certain gets none.
      const newStuPages = Object.fromEntries(newStuOrder.map(k => [k, 0]));
      importPages.split(',').forEach(p => {
        const [code, page] = p.split('=');
        if (codeToIdx[code]?.length === 1) newStuPages[codeToIdx[code][0]] = Number(page);
      });
      setStuPages(newStuPages);
    }

    // Llegir el full "_flags" si existeix al workbook. Si hi és, s'estan
    // re-important les flags de la IA d'una sessió anterior — útil per a
    // continuar la revisió on s'havia deixat. Si no hi és (cas habitual:
    // dades ja validades per humans), inicialitzem tot a null.
    const newStuFlags = {};
    newStuOrder.forEach(k => { newStuFlags[k] = Array(Q).fill(null); });

    const wsFlags = wb2.getWorksheet('_flags');
    if (wsFlags) {
      // Capçalera a la fila 1: ['Alumne', 'Q01', 'Q02', ...].
      // Files 2..N: codi de l'alumne + valors 0/1/2 per pregunta.
      // El codi porta a la fila que en té el mateix a «Respostes», encara
      // que s'hagin ordenat a mà.
      wsFlags.eachRow({ includeEmpty: false }, (row, rowNum) => {
        if (rowNum === 1) return;
        (codeToIdx[row.getCell(1).value] || []).forEach(k => {
          for (let q = 0; q < Q; q++) {
            const v = Number(row.getCell(q + 2).value);
            if (v === 1 || v === 2) newStuFlags[k][q] = v;
          }
        });
      });
    }

    setStuFlags(newStuFlags);
    setCurIdx(0);
    let qIdx = newStuMap[newStuOrder[0]].findIndex(v => v === null);
    if (qIdx === -1) qIdx = Q;
    setQIdx(qIdx);
    hideCompletePrompt();
    render();
    syncPdfToCurrent();

    if (getAnswerKey()) document.getElementById('btn-correct').disabled = false;

    markSaved();
    alert(`✓ ${newStuOrder.length} alumne${newStuOrder.length !== 1 ? 's' : ''} carregats correctament.`);

  } catch (err) {
    console.error(err);
    alert('Error llegint el fitxer: ' + err.message);
  }
}

export async function dlResultsXLSX() {
  const lastResults = getLastResults();
  if (!lastResults) return;
  const Q = getQ();
  const ranges = getAmbitRanges();
  const { rows, key: ansKey } = lastResults;
  const n = rows.length;
  const currentCompetencyId = getCurrentCompetencyId();

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Resultats CB4');

  ws.columns = [
    { width: 22 },
    ...Array.from({ length: Q }, (_, i) => ({ width: getItemLabel(i).length > 2 ? 6.5 : 5 })),
    { width: 10 },
    { width: 8 },
  ];
  ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 2 }];

  ws.addRow(Array(Q + 3).fill(''));
  ws.mergeCells(1, 1, 2, 1);
  const nomCell = ws.getCell(1, 1);
  nomCell.value     = 'Nom';
  nomCell.font      = { bold: true, size: 9 };
  nomCell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF5' } };
  nomCell.alignment = { horizontal: 'center', vertical: 'middle' };
  nomCell.border    = { bottom: { style: 'medium', color: { argb: 'FF90B4D8' } } };

  [Q + 2, Q + 3].forEach((col, ci) => {
    ws.mergeCells(1, col, 2, col);
    const cell = ws.getCell(1, col);
    cell.value    = ci === 0 ? 'Total' : '%';
    cell.font     = { bold: true, size: 9 };
    cell.fill     = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF5' } };
    cell.alignment= { horizontal: 'center', vertical: 'middle' };
    cell.border   = { bottom: { style: 'medium', color: { argb: 'FF90B4D8' } } };
  });

  ranges.forEach(a => {
    const colS = 2 + a.start;
    const colE = 1 + a.end;
    if (colE >= colS) ws.mergeCells(1, colS, 1, colE);
    const cell = ws.getCell(1, colS);
    const argb = 'FF' + a.color.replace('#', '');
    cell.value     = a.name;
    cell.font      = { bold: true, size: 8, color: { argb } };
    cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F7FA' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border    = {
      left:   { style: 'thin',   color: { argb } },
      bottom: { style: 'medium', color: { argb } },
    };
  });
  ws.getRow(1).height = 20;

  writeLabels(ws, Array.from({ length: Q }, (_, i) => getItemLabel(i)));
  ranges.forEach(a => {
    const argb = 'FF' + a.color.replace('#', '');
    for (let i = a.start; i < a.end; i++) {
      const cell = ws.getCell(2, 2 + i);
      cell.font     = { bold: true, size: 8, color: { argb } };
      cell.fill     = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F2F5' } };
      cell.alignment= { horizontal: 'center' };
      cell.border   = { bottom: { style: 'thin', color: { argb } } };
    }
  });
  ws.getRow(2).height = 14;

  const WHITE = 'FFFFFFFF', GREY = 'FFF4F4F4';
  rows.forEach((r, i) => {
    const bg = i % 2 === 0 ? WHITE : GREY;
    const qCells = Array.from({ length: Q }, (_, qi) => {
      const ans = r.answers[qi];
      if (ans === null || ans === undefined) return '';
      if (ans === '_') return '—';
      return (ansKey[qi] && ans === ansKey[qi]) ? '✓' : '✗';
    });
    const pct = Math.round(r.total / Q * 100);
    const row = ws.addRow([r.name, ...qCells, `${r.total}/${Q}`, `${pct}%`]);
    row.eachCell({ includeEmpty: true }, (cell, colNum) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      if (colNum === 1) {
        cell.alignment = { horizontal: 'left' };
        cell.font = { size: 9 };
      } else if (colNum <= Q + 1) {
        cell.alignment = { horizontal: 'center' };
        if      (cell.value === '✓') cell.font = { bold: true, size: 9, color: { argb: 'FF27AE60' } };
        else if (cell.value === '✗') cell.font = { size: 9, color: { argb: 'FFCC4444' } };
        else                          cell.font = { size: 9, color: { argb: 'FF888888' } };
      } else {
        cell.alignment = { horizontal: 'center' };
        cell.font = { bold: true, size: 9, color: { argb: 'FF1A4F8A' } };
      }
    });
  });

  const pctPerQ = Array.from({ length: Q }, (_, qi) => {
    if (!n) return '';
    const hits = rows.filter(r => {
      const ans = r.answers[qi];
      return ans && ans !== '_' && ansKey[qi] && ans === ansKey[qi];
    }).length;
    return `${Math.round(hits / n * 100)}%`;
  });
  const sumRow = ws.addRow(['% encerts', ...pctPerQ, '', '']);
  sumRow.height = 15;
  sumRow.getCell(1).font      = { bold: true, italic: true, size: 9 };
  sumRow.getCell(1).fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF4FB' } };
  sumRow.getCell(1).alignment = { horizontal: 'left' };
  sumRow.getCell(1).border    = { top: { style: 'medium', color: { argb: 'FF90B4D8' } } };
  for (let qi = 0; qi < Q; qi++) {
    const cell  = sumRow.getCell(2 + qi);
    const argb  = 'FF' + getAmbitForQ(qi).color.replace('#', '');
    cell.font     = { bold: true, size: 9, color: { argb } };
    cell.fill     = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF4FB' } };
    cell.alignment= { horizontal: 'center' };
    cell.border   = { top: { style: 'medium', color: { argb: 'FF90B4D8' } } };
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${currentCompetencyId}_${getEdition()}_resultats_cb4eso.xlsx`; a.click();
  URL.revokeObjectURL(url);
}
