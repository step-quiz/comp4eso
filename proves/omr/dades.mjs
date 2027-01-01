// node dades.mjs → JSON amb els ítems i els blocs de totes les proves que tenen dades: el que han de dibuixar els simuladors
import { EXAMENS } from '../../js/prova.js';

const proves = EXAMENS.map((e) => ({
  nom: e.comp,
  edicio: e.edicio,
  titol: e.competencia.nom,
  blocs: e.blocs.map((b) => ({ nom: b.nom, n: b.fins - b.des })),
  items: e.items.map(({ etiqueta, tipus, opcions }) => ({
    label: etiqueta,
    type: tipus,
    n: opcions.length,
    ...(tipus === 'bin' ? { binLabels: opcions } : {}),
  })),
}));
console.log(JSON.stringify(proves));
