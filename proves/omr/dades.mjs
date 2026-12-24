// node dades.mjs → JSON amb els ítems i els blocs de totes les proves que tenen dades: el que han de dibuixar els simuladors
import { EDITIONS } from '../../data/competencies.js';

const OPCIONS = { abcd: 4, abcde: 5, vf: 2, bin: 2 };
const proves = [];
for (const e of EDITIONS) {
  for (const [comp, c] of Object.entries(e.competencies)) {
    if (e.checks[comp].status !== 'ok') continue;
    const blocs = c.getRanges() ?? c.defaultAmbits;
    const total = blocs.reduce((s, b) => s + b.questions, 0);
    const abcd = (_, i) => ({ label: String(i + 1), type: 'abcd' });
    const items = c.getItems() ?? Array.from({ length: total }, abcd);
    proves.push({
      nom: comp,
      edicio: e.id,
      titol: c.label,
      blocs: blocs.map((b) => ({ nom: b.name, n: b.questions })),
      items: items.map((i) => ({ ...i, n: OPCIONS[i.type] })),
    });
  }
}
console.log(JSON.stringify(proves));
