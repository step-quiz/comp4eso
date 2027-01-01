// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/icones.js — Dibuixos petits, de línia, del color del text.
// ═══════════════════════════════════════════════════════════════════════

const TRACOS = {
  fet: 'M4 12.5 9.5 18 20 6.5',
  bandera: 'M6 21V4m0 1h12l-3 4 3 4H6',
  creu: 'M6 6l12 12M18 6 6 18',
  esquerra: 'M15 5l-7 7 7 7',
  dreta: 'M9 5l7 7-7 7',
  mes: 'M12 5v14M5 12h14',
  menys: 'M5 12h14',
  baixa: 'M12 4v11m-5-5 5 5 5-5M5 20h14',
  puja: 'M12 20V9m-5 5 5-5 5 5M5 4h14',
  plega: 'M4 4h16v16H4zM10 4v16M17 9l-3 3 3 3',
  desplega: 'M4 4h16v16H4zM10 4v16M14 9l3 3-3 3',
  ull: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  ullTancat:
    'M3 4l18 17M10 5.3A9.6 9.6 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3.2 3.9M6.2 7.2A17.6 17.6 0 0 0 2 12s4 7 10 7a9.7 9.7 0 0 0 4-.9',
  retorn: 'M20 5v6a3 3 0 0 1-3 3H5m5-5-5 5 5 5',
  esborra: 'M9 6h11v12H9l-6-6zM12 9.5l5 5m0-5-5 5',
  avis: 'M12 4 2.5 20h19zM12 10v5m0 2.5v.1',
};

/** icona('fet') → SVG. Sense text: el que vol dir s'ha de dir al costat, o amb `etiqueta`. */
export function icona(nom, etiqueta = null) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', `ico ico-${nom}`);
  if (etiqueta) {
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', etiqueta);
  } else {
    s.setAttribute('aria-hidden', 'true');
  }
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', TRACOS[nom]);
  s.append(p);
  return s;
}
