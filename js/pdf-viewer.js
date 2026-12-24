// ═══════════════════════════════════════════════════════════════════════
// js/pdf-viewer.js — Viewer of the scanned sheets, on top of pdf.js (loaded
// as a global from CDN). Runtime state (current page, zoom, render task) is
// stored in state.js so it can be accessed from navigation/student-modal.
//
// The document is whatever obreFitxers() (js/omr/pagines.js) returns: one or
// more PDFs or images behind the subset of the pdf.js API used here.
//
// Which page belongs to a student: the one in stuPages if the optical reader
// (or a saved .xlsx) filled it in; otherwise, the page with the same position
// as the student in stuOrder. A student without a page gets an empty pane,
// never the sheet of somebody else.
// ═══════════════════════════════════════════════════════════════════════

import {
  getPdfDoc, setPdfDoc,
  getPdfTotalPages, setPdfTotalPages,
  getPdfCurrentPage, setPdfCurrentPage,
  getPdfRenderTask, setPdfRenderTask,
  getPdfResizeTimer, setPdfResizeTimer,
  getPdfZoom, setPdfZoom,
  getCurIdx, getStuOrder, getStuPages, setStuPages,
} from './state.js';
import { obreFitxers } from './omr/pagines.js';

const pdfjsLib = window.pdfjsLib;

// ── PDF layout mode ('compact' | 'split') ──
// Persisted in localStorage so the user's choice is remembered across sessions.
const PDF_LAYOUT_KEY     = 'cb4-pdf-layout';
const PDF_LAYOUT_DEFAULT = 'compact';

function _loadPdfLayout() {
  try {
    const v = localStorage.getItem(PDF_LAYOUT_KEY);
    if (v === 'compact' || v === 'split') return v;
  } catch (_) {}
  return PDF_LAYOUT_DEFAULT;
}

let _pdfLayout = _loadPdfLayout();

function _applyPdfLayoutClass() {
  // Mutually exclusive body classes; only effective when has-pdf is also set.
  document.body.classList.toggle('pdf-layout-compact', _pdfLayout === 'compact');
  document.body.classList.toggle('pdf-layout-split',   _pdfLayout === 'split');
  // Reflect active state on dropdown items.
  const optC = document.getElementById('btn-pdf-layout-compact');
  const optS = document.getElementById('btn-pdf-layout-split');
  if (optC) optC.classList.toggle('active', _pdfLayout === 'compact');
  if (optS) optS.classList.toggle('active', _pdfLayout === 'split');
  // Show/hide the layout sub-options depending on whether the PDF pane is on.
  const onPdf = document.body.classList.contains('has-pdf');
  if (optC) optC.style.display = onPdf ? '' : 'none';
  if (optS) optS.style.display = onPdf ? '' : 'none';
}

export function getPdfLayout() { return _pdfLayout; }

export function setPdfLayout(mode) {
  if (mode !== 'compact' && mode !== 'split') return;
  _pdfLayout = mode;
  try { localStorage.setItem(PDF_LAYOUT_KEY, mode); } catch (_) {}
  _applyPdfLayoutClass();
  // The available PDF width changes between modes — re-render so the canvas
  // resizes to fill its new container width crisply.
  if (getPdfDoc() && getPdfCurrentPage() >= 1) {
    // Defer one frame so the layout re-flow has settled before measuring.
    requestAnimationFrame(() => renderPdfPage(getPdfCurrentPage()));
  }
}

export function initPdfWorker() {
  if (pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
}

export function updatePdfToggleBtn() {
  const btn = document.getElementById('btn-pdf-toggle');
  const hasPane = document.body.classList.contains('has-pdf');
  btn.textContent = hasPane
    ? '🔍  Desactivar el visualitzador PDF'
    : '🔍  Activar el visualitzador PDF';
  // Layout sub-options are only meaningful when the PDF pane is on.
  _applyPdfLayoutClass();
}

// Forward-declared by setter: openModal lives in student-modal.js.
let _openModal = () => {};
export function setOpenModalFn(fn) { _openModal = fn; }

export function togglePdfPane() {
  if (!getPdfDoc()) {
    document.getElementById('pdf-file').click();
  } else {
    document.body.classList.toggle('has-pdf');
    updatePdfToggleBtn();
  }
}

export async function loadPdfFile(input) {
  const files = [...input.files];
  if (!files.length) return;
  input.value = '';
  try {
    const doc = await obreFitxers(files);
    // Page numbers that come from another scan (or from a saved .xlsx) only suit the same one.
    if (Math.max(0, ...Object.values(getStuPages())) > doc.numPages) setStuPages({});
    await openDocument(doc, doc.nom);
    const stuOpen = !document.getElementById('stu-overlay').classList.contains('off');
    if (!stuOpen && getCurIdx() < 0) _openModal();
  } catch (err) {
    alert('Error carregant els fulls: ' + err.message);
  }
}

/** Shows a document next to the grid, at the page of the active student. */
export async function openDocument(doc, name) {
  setPdfDoc(doc);
  setPdfTotalPages(doc.numPages);
  setPdfCurrentPage(0);
  document.body.classList.add('has-pdf');
  document.getElementById('pdf-bar-name').textContent = name;
  updatePdfToggleBtn();
  await renderPdfPage(getCurIdx() >= 0 ? pageOf(getCurIdx()) : nextFreePage());
}

/** Page of the student in position idx, or 0 if the open document does not have it. */
export function pageOf(idx) {
  const page = getStuPages()[getStuOrder()[idx]] ?? idx + 1;
  return page <= getPdfTotalPages() ? page : 0;
}

/** Page of the *next* (about-to-be-created) student, or 0 if none is left. */
function nextFreePage() {
  const total = getPdfTotalPages();
  const used  = new Set(Object.values(getStuPages()));
  let page = used.size ? 1 : getStuOrder().length + 1;
  while (used.has(page)) page++;
  return page <= total ? page : 0;
}

export function changePdfZoom(delta) {
  setPdfZoom(Math.min(3.0, Math.max(0.4, getPdfZoom() + delta)));
  document.getElementById('pdf-zoom-lbl').textContent =
    Math.round(getPdfZoom() * 100) + '%';
  renderPdfPage(getPdfCurrentPage());
}

let _request = 0;   // the last page asked for wins, however long each one takes

/** Draws a page of the document. Page 0 (the student has no sheet) leaves the pane empty. */
export async function renderPdfPage(pageNum) {
  const pdfDoc = getPdfDoc();
  const total  = getPdfTotalPages();
  if (!pdfDoc || pageNum < 0 || pageNum > total) return;
  const prev = getPdfRenderTask();
  if (prev) { try { prev.cancel(); } catch (_) {} setPdfRenderTask(null); }
  const request = ++_request;
  setPdfCurrentPage(pageNum);
  const canvas = document.getElementById('pdf-canvas');
  const label  = document.getElementById('pdf-bar-page');
  canvas.style.visibility = pageNum ? '' : 'hidden';
  label.textContent = pageNum ? `Pàg. ${pageNum} / ${total}` : 'Sense full en aquest document';
  if (!pageNum) return;
  try {
    const page = await pdfDoc.getPage(pageNum);
    if (request !== _request) return;
    const ctx = canvas.getContext('2d');
    const pane = document.getElementById('pdf-pane');
    const availW = Math.max(100, pane.clientWidth - 16);
    const v1 = page.getViewport({ scale: 1 });
    const dpr = window.devicePixelRatio || 1;
    const fitScale = availW / v1.width;
    const pdfZoom = getPdfZoom();
    const displayW = availW * pdfZoom;
    const viewport = page.getViewport({ scale: fitScale * pdfZoom * Math.min(2, dpr + 1) });
    canvas.width  = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    canvas.style.width  = displayW + 'px';
    canvas.style.height = Math.round(displayW * v1.height / v1.width) + 'px';
    const task = page.render({ canvasContext: ctx, viewport });
    setPdfRenderTask(task);
    await task.promise;
    setPdfRenderTask(null);
    if (pdfZoom <= 1.0) pane.scrollTop = 0;
  } catch (err) {
    if (err && err.name === 'RenderingCancelledException') return;
    if (request === _request) canvas.style.visibility = 'hidden';
    console.error('PDF render error:', err);
  }
}

/** Keeps the pane on the sheet of the active student. */
export function syncPdfToCurrent() {
  if (!getPdfDoc() || getCurIdx() < 0) return;
  const target = pageOf(getCurIdx());
  if (target !== getPdfCurrentPage()) renderPdfPage(target);
}

/** Moves the pane to the sheet of the student that is about to be created. */
export function syncPdfToNextSlot() {
  if (!getPdfDoc()) return;
  const target = nextFreePage();
  if (target !== getPdfCurrentPage()) renderPdfPage(target);
}

export function initPdfResizeListener() {
  window.addEventListener('resize', () => {
    if (!getPdfDoc() || getPdfCurrentPage() < 1) return;
    clearTimeout(getPdfResizeTimer());
    setPdfResizeTimer(setTimeout(() => renderPdfPage(getPdfCurrentPage()), 150));
  });
}
