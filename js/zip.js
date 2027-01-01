// ═══════════════════════════════════════════════════════════════════════
// js/zip.js — Fer un fitxer ZIP, que és el que és per dins un .docx.
// ═══════════════════════════════════════════════════════════════════════

const TAULA = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
export function crc32(dades) {
  let c = 0xffffffff;
  for (const b of dades) c = TAULA[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Les dades comprimides, o null si el navegador encara no en sap: llavors es desen tal com són. */
async function comprimeix(dades) {
  try {
    const flux = new Blob([dades]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(flux).arrayBuffer());
  } catch {
    return null;
  }
}

/** Números de 2 o 4 bytes, començant pel més petit: camps([4, 0x04034b50], [2, 20], …) */
function camps(...valors) {
  const b = new Uint8Array(valors.reduce((t, [mida]) => t + mida, 0));
  let i = 0;
  for (const [mida, valor] of valors)
    for (let k = 0; k < mida; k++) b[i++] = Math.floor(valor / 256 ** k) & 0xff;
  return b;
}

/** fitxers: [[nom, text]]. Torna un Blob. */
export async function fesZip(fitxers, tipus) {
  const lletres = new TextEncoder();
  const trossos = [];
  const index = [];
  let lloc = 0;
  const posa = (...T) => {
    for (const t of T) {
      trossos.push(t);
      lloc += t.length;
    }
  };
  for (const [nom, text] of fitxers) {
    const dades = lletres.encode(text);
    const comprimides = await comprimeix(dades);
    const cos = comprimides ?? dades;
    const nomB = lletres.encode(nom);
    // versió, noms en UTF-8, mètode, hora i dia (1 de gener de 1980), CRC i mides
    const comuns = [
      [2, 20],
      [2, 0x0800],
      [2, comprimides ? 8 : 0],
      [2, 0],
      [2, 0x0021],
      [4, crc32(dades)],
      [4, cos.length],
      [4, dades.length],
      [2, nomB.length],
      [2, 0],
    ];
    index.push(
      camps([4, 0x02014b50], [2, 20], ...comuns, [2, 0], [2, 0], [2, 0], [4, 0], [4, lloc]),
      nomB,
    );
    posa(camps([4, 0x04034b50], ...comuns), nomB, cos);
  }
  const inici = lloc;
  posa(...index);
  const n = fitxers.length;
  posa(
    camps([4, 0x06054b50], [2, 0], [2, 0], [2, n], [2, n], [4, lloc - inici], [4, inici], [2, 0]),
  );
  return new Blob(trossos, { type: tipus });
}
