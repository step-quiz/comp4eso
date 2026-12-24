// ═══════════════════════════════════════════════════════════════════════
// js/omr/pagines.js — Un o més fitxers (PDF, JPG, PNG…) com un sol document.
//
// El document que torna obreFitxers() té la part de la interfície de pdf.js
// que fa servir el visor (numPages, getPage, getViewport, render): així tant
// el lector òptic com js/pdf-viewer.js obren un PDF o una carpeta d'imatges
// de la mateixa manera. Les pàgines es descodifiquen quan toca, d'una en una.
// ═══════════════════════════════════════════════════════════════════════

/** Costat llarg de la imatge que es llegeix, en píxels: uns 200 ppp en un A4. */
export const LLARG = 2340;
/** Costat llarg d'un A4 en punts: la mida que diuen que fan les imatges. */
const PUNTS = 842;

export const ACCEPTA = '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp';

const esPdf = (f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);
const senseExtensio = (nom) => nom.replace(/\.[^.]+$/, '');

export async function obreFitxers(fitxers) {
  const llista = [...fitxers].sort((a, b) => a.name.localeCompare(b.name, 'ca', { numeric: true }));
  const pagines = [];
  for (const f of llista) {
    const base = llista.length > 1 ? senseExtensio(f.name) + ' · ' : '';
    if (!esPdf(f)) {
      pagines.push({ nom: base ? senseExtensio(f.name) : 'pàg. 1', obre: () => paginaImatge(f) });
      continue;
    }
    let pdf;
    try {
      const data = await f.arrayBuffer();
      pdf = await window.pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
    } catch (e) {
      const clau = e.name === 'PasswordException';
      throw new Error(
        `No puc obrir ${f.name}: ${clau ? 'té contrasenya' : 'no és un PDF o està malmès'}.`,
      );
    }
    for (let p = 1; p <= pdf.numPages; p++) {
      pagines.push({ nom: `${base}pàg. ${p}`, obre: () => pdf.getPage(p) });
    }
  }
  return {
    numPages: pagines.length,
    nom: llista.length === 1 ? llista[0].name : `${llista.length} fitxers`,
    /** Nom d'una pàgina (des de l'1) per ensenyar-lo: «pàg. 7» o «grup B · pàg. 7». */
    nomPagina: (n) => pagines[n - 1].nom,
    getPage: (n) => pagines[n - 1].obre(),
  };
}

/** Una imatge amb la interfície d'una pàgina de pdf.js. Serveix per a un sol dibuix. */
async function paginaImatge(fitxer) {
  let mapa;
  try {
    mapa = await createImageBitmap(fitxer);
  } catch {
    throw new Error(`El navegador no sap obrir ${fitxer.name}.`);
  }
  const llarg = Math.max(mapa.width, mapa.height);
  const k = PUNTS / llarg;
  return {
    natural: llarg,
    getViewport: ({ scale }) => ({
      scale,
      width: mapa.width * k * scale,
      height: mapa.height * k * scale,
    }),
    render({ canvasContext: x, viewport: v }) {
      x.imageSmoothingQuality = 'high';
      x.drawImage(mapa, 0, 0, v.width, v.height);
      mapa.close();
      return { promise: Promise.resolve(), cancel() {} };
    },
  };
}

/** Dibuixa una pàgina en un canvas nou, amb el costat llarg que es demani (mai més gran que la imatge original). */
export async function dibuixa(pagina, llarg = LLARG) {
  const a = pagina.getViewport({ scale: 1 });
  const mida = Math.min(llarg, pagina.natural || llarg);
  const v = pagina.getViewport({ scale: mida / Math.max(a.width, a.height) });
  const c = document.createElement('canvas');
  c.width = Math.round(v.width);
  c.height = Math.round(v.height);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  // Amb intent 'print', pdf.js no espera que el navegador pinti: així continua amb la pestanya amagada
  await pagina.render({ canvasContext: x, viewport: v, intent: 'print' }).promise;
  pagina.cleanup?.();
  return c;
}

/** Píxels RGBA d'una pàgina: el que necessita el lector. */
export async function pixels(pagina) {
  const c = await dibuixa(pagina);
  const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  const r = { w: c.width, h: c.height, d: data };
  c.width = 0; // allibera la memòria del canvas ara, i no quan passi el recollidor
  return r;
}
