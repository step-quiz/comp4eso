// ═══════════════════════════════════════════════════════════════════════
// js/columnes.js — Repartir les preguntes en columnes iguals, sense trencar
// els blocs si es pot evitar. Lògica sense pantalla.
// ═══════════════════════════════════════════════════════════════════════

const MAX_PER_COLUMNA = 15; //  amb més files, en una pantalla de portàtil quedarien massa juntes
const TITOL = 1.2; //           el que ocupa el títol d'un bloc, en files
const TALL_BLOC = 3; //         el que costa partir un bloc entre dues columnes, en files
const TALL_GRUP = 10; //        i partir les preguntes 14.1, 14.2… que van juntes

const grup = ({ etiqueta }) => (etiqueta.includes('.') ? etiqueta.split('.')[0] : null);

/**
 * blocs: [{ des, fins }] i items: [{ etiqueta }]. Torna una llista per columna:
 * [{ bloc, des, fins }], els trossos de bloc que hi van, amb les preguntes de des a fins (sense incloure-la).
 */
export function reparteix(blocs, items) {
  const n = items.length;
  const k = Math.ceil(n / MAX_PER_COLUMNA);
  const trossos = (des, fins) =>
    blocs.flatMap((b, bloc) => {
      const t = { bloc, des: Math.max(b.des, des), fins: Math.min(b.fins, fins) };
      return t.des < t.fins ? [t] : [];
    });
  const alt = (des, fins) => fins - des + TITOL * trossos(des, fins).length;
  const costDelTall = (q) => {
    if (grup(items[q]) && grup(items[q]) === grup(items[q - 1])) return TALL_GRUP;
    return blocs.some((b) => b.des === q) ? 0 : TALL_BLOC;
  };
  // millor[c][q]: la millor manera de posar les preguntes d'abans de q en c columnes
  const millor = [[{ alt: 0, talls: 0, des: 0 }]];
  const cost = (m) => m.alt + m.talls;
  for (let c = 1; c <= k; c++) {
    millor.push([]);
    for (let q = c; q <= n; q++) {
      const O = [];
      for (let des = c - 1; des < q; des++) {
        const abans = millor[c - 1][des];
        if (!abans) continue;
        O.push({
          alt: Math.max(abans.alt, alt(des, q)),
          talls: abans.talls + (q < n ? costDelTall(q) : 0),
          des,
        });
      }
      millor[c][q] = O.sort((a, b) => cost(a) - cost(b))[0];
    }
  }
  const columnes = [];
  for (let c = k, fins = n; c > 0; c--) {
    const { des } = millor[c][fins];
    columnes.unshift(trossos(des, fins));
    fins = des;
  }
  return columnes;
}
