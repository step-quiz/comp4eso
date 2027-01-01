// ═══════════════════════════════════════════════════════════════════════
// comu/llibreries.js — Les llibreries de fora, que es carreguen quan calen.
//
// Són a comu/llibreries/, amb la versió fixada: el web no baixa res d'enlloc
// més. Cada funció torna la promesa de la llibreria ja a punt.
// ═══════════════════════════════════════════════════════════════════════

const ruta = (fitxer) => new URL(`./llibreries/${fitxer}`, import.meta.url).href;
const demanades = new Map();

function script(fitxer) {
  if (!demanades.has(fitxer)) {
    const promesa = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = ruta(fitxer);
      s.onload = ok;
      s.onerror = () => {
        demanades.delete(fitxer); // que es pugui tornar a provar
        s.remove();
        no(
          new Error(
            'No s’ha pogut carregar una part de l’aplicació. Comprova la connexió i torna-ho a provar.',
          ),
        );
      };
      document.head.append(s);
    });
    demanades.set(fitxer, promesa);
  }
  return demanades.get(fitxer);
}

/** Llegeix i dibuixa PDF. */
export async function pdfjs() {
  await script('pdfjs/pdf.min.js');
  const lib = window.pdfjsLib;
  lib.GlobalWorkerOptions.workerSrc = ruta('pdfjs/pdf.worker.min.js');
  return lib;
}

/** Llegeix i escriu fitxers d'Excel. */
export async function exceljs() {
  // Si aquesta variable no existeix, l'ExcelJS la crea amb un eval, i les capçaleres del web no el permeten
  globalThis.regeneratorRuntime ??= null;
  await script('exceljs/exceljs.min.js');
  return window.ExcelJS;
}

/** Fa PDF, amb taules. */
export async function jspdf() {
  await script('jspdf/jspdf.umd.min.js');
  await script('jspdf/jspdf.plugin.autotable.min.js');
  return window.jspdf.jsPDF;
}
