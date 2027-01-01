// ═══════════════════════════════════════════════════════════════════════
// js/informe-pdf.js — Els informes en PDF, un per full, a punt per imprimir.
// ═══════════════════════════════════════════════════════════════════════

import { MARGE, nouDocument } from '../comu/pdf.js';
import { TARONJA } from './informe.js';

const AMPLE = 210 - 2 * MARGE;

/** informes: els que torna informe(). Torna la promesa d'un Blob. */
export async function pdfDInformes(informes, titol) {
  const doc = await nouDocument(titol);
  informes.forEach((I, i) => {
    if (i) doc.addPage();
    pagina(doc, I);
  });
  return doc.output('blob');
}

function pagina(doc, I) {
  /** Escriu un text que comença a l'alçada y, partit en les línies que calgui. Torna on acaba. */
  const text = (t, y, { mida = 11, gruix = 'normal', color = '#222222', x = MARGE } = {}) => {
    doc.setFont('Plex', gruix).setFontSize(mida).setTextColor(color);
    const linies = doc.splitTextToSize(t, 210 - MARGE - x);
    const pas = mida * 0.3528 * 1.35;
    linies.forEach((l, k) => doc.text(l, x, y + pas * (k + 0.75)));
    return y + pas * linies.length;
  };
  const banda = (y, alt, color) => doc.setFillColor(color).rect(MARGE, y, AMPLE, alt, 'F');

  banda(14, 27, TARONJA);
  const blanc = { color: '#ffffff', x: MARGE + 5 };
  text(I.titol, 17, { ...blanc, mida: 18, gruix: 'bold' });
  text(I.subtitol, 27, { ...blanc, mida: 10.5 });
  text(I.per, 32.5, { ...blanc, mida: 10.5 });

  let y = text(I.salutacio, 48, { gruix: 'bold' });
  y = text(I.presentacio, y + 1.5);
  y = text(I.alumne, y + 6, { mida: 15, gruix: 'bold', color: '#111111' });

  y += 7;
  banda(y, 9, I.color);
  text(I.competencia, y + 1.9, { ...blanc, mida: 11, gruix: 'bold' });
  y = text(I.sintesi, y + 14, { mida: 13 });
  y = grafic(doc, I, y + 6);

  const { columnes, files } = I.taula;
  doc.autoTable({
    startY: y + 9,
    margin: { left: MARGE, right: MARGE },
    head: [columnes],
    body: files.map((f) => [f.nom, f.puntuacio, f.nivell]),
    theme: 'grid',
    styles: {
      font: 'Plex',
      fontSize: 10.5,
      cellPadding: 2.2,
      textColor: '#222222',
      lineColor: 205,
    },
    headStyles: { fontStyle: 'bold', fillColor: I.color, textColor: '#ffffff' },
    alternateRowStyles: { fillColor: '#f4f4f6' },
    columnStyles: {
      1: { halign: 'center', cellWidth: 34 },
      2: { halign: 'center', cellWidth: 38 },
    },
    didParseCell({ section, cell, column, row }) {
      if (section === 'head' && column.index) cell.styles.halign = 'center';
      if (section !== 'body' || column.index !== 2) return;
      cell.styles.fontStyle = 'bold';
      if (files[row.index].baix) cell.styles.textColor = '#b32c1f';
    },
  });
  y = doc.lastAutoTable.finalY + 3;
  if (I.nota) y = text(I.nota, y, { mida: 9.5, color: '#b32c1f' });
  text(I.peu, y + 1, { mida: 9.5, color: '#555555' });
}

/** Les quatre franges, amb el punt a l'alçada que li toca dins de la seva. Torna on acaba. */
function grafic(doc, { franges, alt }, y) {
  const [x, ample, franja] = [MARGE + 14, 18, 14];
  franges.forEach(({ nom, seva }, i) => {
    const dalt = y + i * franja;
    if (i) {
      doc.setDrawColor(120).setLineWidth(0.25).setLineDashPattern([1.2, 1.2], 0);
      doc.line(x, dalt, x + ample, dalt);
    }
    if (seva) {
      const r = 2.3;
      doc.setFillColor(TARONJA);
      doc.circle(x + ample / 2, dalt + franja - r - 0.8 - alt * (franja - 2 * r - 1.6), r, 'F');
    }
    doc
      .setFont('Plex', seva ? 'bold' : 'normal')
      .setFontSize(11.5)
      .setTextColor('#222222');
    doc.text(nom, x + ample + 6, dalt + franja / 2 + 1.4);
  });
  doc.setDrawColor(0).setLineWidth(0.45).setLineDashPattern([], 0);
  doc.rect(x, y, ample, franja * franges.length);
  return y + franja * franges.length;
}
