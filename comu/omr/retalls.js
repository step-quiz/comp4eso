// ═══════════════════════════════════════════════════════════════════════
// comu/omr/retalls.js — Trossos ampliats dels fulls llegits, i el full sencer
// amb la fila que es mira marcada. És el que s'ensenya en revisar un dubte.
// ═══════════════════════════════════════════════════════════════════════

import { dibuixa } from './pagines.js';

const A_LA_MEMORIA = 6;

/** formes: les del document. f: el registre d'un full, amb `img` i `forma` si s'ha llegit. */
export function creaRetalls({ doc, formes }) {
  const mapes = new Map(); // full → promesa de l'ImageBitmap de la pàgina redreçada
  function mapa(f) {
    if (!f.img) return Promise.resolve(null);
    if (!mapes.has(f)) {
      mapes.set(f, createImageBitmap(f.img));
      if (mapes.size > A_LA_MEMORIA) {
        const [vell, m] = mapes.entries().next().value;
        mapes.delete(vell);
        m.then((b) => b.close());
      }
    }
    return mapes.get(f);
  }

  return {
    forma: (f) => formes[f.forma],

    /** Pinta una zona del full, ampliada, en un canvas. */
    async retall(c, f, [x0, y0, x1, y1]) {
      const k = Math.min(4, 560 / (x1 - x0));
      c.width = Math.round((x1 - x0) * k);
      c.height = Math.round((y1 - y0) * k);
      const m = await mapa(f);
      if (!m) return;
      const e = m.width / formes[f.forma].W;
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      x.imageSmoothingQuality = 'high';
      x.drawImage(m, x0 * e, y0 * e, (x1 - x0) * e, (y1 - y0) * e, 0, 0, c.width, c.height);
    },

    /**
     * El full sencer en un canvas. marcades: [[x, y, mitja cara]], les caselles que s'hi ha llegit; zones: les que es
     * ressalten. Torna l'alçada, de 0 a 1, on hi ha el que s'ha de mirar, o null.
     */
    async plana(c, f, { marcades = [], zones = [] }) {
      const m = f.img
        ? await mapa(f)
        : await dibuixa(await doc.getPage(f.pag), 1400).catch(() => null);
      const x = c.getContext('2d');
      c.width = m ? m.width : 10;
      c.height = m ? m.height : 10;
      if (!m) return null;
      x.drawImage(m, 0, 0);
      if (f.forma === null) return null;
      const e = c.width / formes[f.forma].W;
      x.strokeStyle = 'rgba(26,79,138,.75)';
      x.lineWidth = 1.6 * e;
      for (const [u, w, h] of marcades)
        x.strokeRect((u - h - 3) * e, (w - h - 3) * e, (2 * h + 6) * e, (2 * h + 6) * e);
      x.fillStyle = 'rgba(255,190,0,.30)';
      for (const z of zones) x.fillRect(z[0] * e, z[1] * e, (z[2] - z[0]) * e, (z[3] - z[1]) * e);
      return zones.length ? ((zones[0][1] + zones.at(-1)[3]) / 2) * (e / c.height) : null;
    },

    buida() {
      for (const m of mapes.values()) m.then((b) => b.close());
      mapes.clear();
    },
  };
}
