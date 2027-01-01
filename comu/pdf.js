// ═══════════════════════════════════════════════════════════════════════
// comu/pdf.js — Fer documents PDF amb taules.
//
// Porten la lletra a dins (IBM Plex Sans, a comu/lletra/pdf/): les que ja té
// un PDF per defecte no saben escriure noms com Șerban, Łukasz o Oğuz.
// ═══════════════════════════════════════════════════════════════════════

import { jspdf } from './llibreries.js';

const GRUIXOS = { normal: 'IBMPlexSans-Regular.ttf', bold: 'IBMPlexSans-SemiBold.ttf' };
const BLAU = [26, 79, 138];
const TINTA = [17, 17, 17];
const GRIS = [90, 90, 90];
export const MARGE = 14; // mm

let lletres = null;
/** Les dues lletres en base 64, que és com les vol jsPDF. Només es baixen un cop. */
function baixaLletres() {
  lletres ??= Promise.all(
    Object.entries(GRUIXOS).map(async ([gruix, fitxer]) => {
      const r = await fetch(new URL(`./lletra/pdf/${fitxer}`, import.meta.url));
      if (!r.ok)
        throw new Error(
          'No s’ha pogut carregar la lletra del PDF. Comprova la connexió i torna-ho a provar.',
        );
      const b = new Uint8Array(await r.arrayBuffer());
      let s = '';
      for (let i = 0; i < b.length; i += 0x8000)
        s += String.fromCharCode(...b.subarray(i, i + 0x8000));
      return [gruix, fitxer, btoa(s)];
    }),
  ).catch((e) => {
    lletres = null;
    throw e;
  });
  return lletres;
}

/** Un PDF de fulls A4, en mil·límetres i amb la lletra «Plex» (normal i bold) a punt. */
export async function nouDocument(titol) {
  const [JsPDF, L] = await Promise.all([jspdf(), baixaLletres()]);
  const doc = new JsPDF({ unit: 'mm', format: 'a4', compress: true });
  for (const [gruix, fitxer, dades] of L) {
    doc.addFileToVFS(fitxer, dades);
    doc.addFont(fitxer, 'Plex', gruix);
  }
  doc.setProperties({ title: titol });
  doc.setFont('Plex', 'normal');
  return doc;
}

/**
 * Un document amb una o més taules, cada una començant en un full nou.
 * taules: [{ titol, subtitol, columnes: [{ titol, dreta, ample }], files: [[text]], peu }]
 */
export async function pdfDeTaules(titol, taules) {
  const doc = await nouDocument(titol);
  for (const [i, t] of taules.entries()) {
    if (i) doc.addPage();
    doc
      .setFont('Plex', 'bold')
      .setFontSize(15)
      .setTextColor(...BLAU);
    doc.text(t.titol, MARGE, 18);
    doc
      .setFont('Plex', 'normal')
      .setFontSize(10)
      .setTextColor(...GRIS);
    doc.text(t.subtitol, MARGE, 24);
    doc.autoTable({
      startY: 28,
      margin: { left: MARGE, right: MARGE, top: 16, bottom: 16 },
      head: [t.columnes.map((c) => c.titol)],
      body: t.files,
      theme: 'grid',
      styles: {
        font: 'Plex',
        fontSize: 9.5,
        cellPadding: 1.5,
        textColor: TINTA,
        lineColor: 210,
        lineWidth: 0.15,
      },
      headStyles: { fontStyle: 'bold', fillColor: 240, textColor: TINTA },
      columnStyles: Object.fromEntries(
        t.columnes.map((c, k) => [
          k,
          { halign: c.dreta ? 'right' : 'left', cellWidth: c.ample || 'auto' },
        ]),
      ),
      didParseCell: ({ section, cell, column }) => {
        if (section === 'head')
          cell.styles.halign = t.columnes[column.index].dreta ? 'right' : 'left';
      },
    });
    if (t.peu) {
      doc.setFontSize(9).setTextColor(...GRIS);
      doc.text(doc.splitTextToSize(t.peu, 210 - 2 * MARGE), MARGE, doc.lastAutoTable.finalY + 6);
    }
  }
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc
      .setPage(p)
      .setFont('Plex', 'normal')
      .setFontSize(8.5)
      .setTextColor(...GRIS);
    doc.text(`${titol} · ${p} de ${total}`, 210 - MARGE, 290, { align: 'right' });
  }
  return doc.output('blob');
}
