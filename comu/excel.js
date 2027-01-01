// ═══════════════════════════════════════════════════════════════════════
// comu/excel.js — Llegir i escriure fitxers d'Excel (.xlsx).
//
// Els de fora només es llegeixen com a text: tant és si una casella és un
// número, una fórmula o porta format. Els que s'escriuen surten tots amb el
// mateix aspecte: capçalera en negreta, que no es mou, i files alternes.
// ═══════════════════════════════════════════════════════════════════════

import { exceljs } from './llibreries.js';

const TIPUS = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const COLOR = { blanc: 'FFFFFFFF', gris: 'FFF2F2F2', ambre: 'FFFFF3CF' };
const [MAX_FILES, MAX_COLUMNES] = [5000, 120];

function text(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v !== 'object') return String(v).trim();
  if (v.richText)
    return v.richText
      .map((r) => r.text)
      .join('')
      .trim();
  if ('result' in v || 'formula' in v || 'sharedFormula' in v) return text(v.result);
  return text(v.text ?? '');
}

/** Tots els fulls d'un llibre: [{ nom, ocult, files: [[text]] }]. */
export async function llegeixLlibre(fitxer) {
  if (/\.xls$/i.test(fitxer.name)) {
    throw new Error(
      `${fitxer.name} és d’un format antic. Obre’l amb l’Excel o el Google Sheets i torna’l a desar com a .xlsx, o copia les caselles i enganxa-les a l’aplicació.`,
    );
  }
  const ExcelJS = await exceljs();
  const llibre = new ExcelJS.Workbook();
  try {
    await llibre.xlsx.load(await fitxer.arrayBuffer());
  } catch (e) {
    console.warn('[excel]', e);
    throw new Error(
      `No puc llegir ${fitxer.name}. Si s’obre bé amb l’Excel, copia les caselles i enganxa-les a l’aplicació.`,
    );
  }
  return llibre.worksheets.map((full) => ({
    nom: full.name,
    ocult: full.state !== 'visible',
    files: Array.from({ length: Math.min(full.rowCount, MAX_FILES) }, (_, r) => {
      const fila = full.getRow(r + 1);
      const n = Math.min(fila.cellCount, MAX_COLUMNES);
      return Array.from({ length: n }, (_, c) => text(fila.getCell(c + 1).value));
    }),
  }));
}

/**
 * Fa un llibre. fulls: [{ nom, columnes: [{ titol, ample, format, dreta }], files: [[valors]], ocult, peu: [[valors]], marca(f, c) }]
 *   marca    diu quines caselles es pinten d'ambre, perquè s'han de mirar
 * Torna un Blob.
 */
export async function fesLlibre(fulls) {
  const ExcelJS = await exceljs();
  const llibre = new ExcelJS.Workbook();
  for (const { nom, columnes, files, ocult = false, peu = [], marca = () => false } of fulls) {
    const full = llibre.addWorksheet(nom);
    if (ocult) full.state = 'veryHidden';
    const amb = columnes.some((c) => c.titol);
    full.columns = columnes.map(({ ample = 12 }) => ({ width: ample }));
    if (amb) {
      full.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];
      pinta(columnes, full.addRow(columnes.map((c) => c.titol)), () => COLOR.blanc, true);
    }
    files.forEach((valors, f) => {
      const fila = full.addRow(valors);
      const fons = f % 2 ? COLOR.gris : COLOR.blanc;
      if (!ocult) pinta(columnes, fila, (c) => (marca(f, c) ? COLOR.ambre : fons));
      columnes.forEach(({ format }, c) => {
        if (format) fila.getCell(c + 1).numFmt = format;
      });
    });
    for (const valors of peu) pinta(columnes, full.addRow(valors), () => COLOR.blanc, true);
  }
  return new Blob([await llibre.xlsx.writeBuffer()], { type: TIPUS });
}

function pinta(columnes, fila, color, negreta = false) {
  if (negreta) fila.font = { bold: true };
  fila.eachCell({ includeEmpty: true }, (casella, c) => {
    casella.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color(c - 1) } };
    casella.alignment = { horizontal: columnes[c - 1]?.dreta ? 'right' : 'left' };
  });
}
