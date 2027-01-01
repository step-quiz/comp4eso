#!/usr/bin/env node
// node tools/check-data.mjs     Comprova les dades de totes les proves (data/). Sense dependències.
//
// Diu una línia per prova i, a sota, els blocs, quants ítems hi ha de cada habilitat i la clau, per comparar-los a ull
// amb les taules del PDF oficial. Acaba amb error si n'hi ha cap que no quadri; una de pendent no és cap error.

import { COMPETENCIES, PROVES } from '../data/edicions.js';

const ESTAT = { be: 'BÉ', pendent: 'PENDENT', mal: 'MAL' };

for (const p of PROVES) {
  console.log(`${p.id.padEnd(12)} ${ESTAT[p.estat].padEnd(8)} ${p.items.length} ítems`);
  for (const problema of p.problemes) console.log(`             ✗ ${problema}`);
  if (p.estat !== 'be') continue;
  const quants = (h) => p.habilitats.filter((x) => x === h).length;
  const habilitats = Object.keys(COMPETENCIES[p.comp].habilitats.noms);
  console.log(
    `             blocs: ${p.blocs.map((b) => `${b.curt} ${b.fins - b.des}`).join(' · ')}`,
  );
  console.log(`             habilitats: ${habilitats.map((h) => `${h} ${quants(h)}`).join(' · ')}`);
  const lletra = (v, q) => p.items[q].opcions['ABCDE'.indexOf(v)];
  const clau = p.blocs.map((b) => p.clau?.slice(b.des, b.fins).map((v, i) => lletra(v, b.des + i)));
  console.log(
    `             clau: ${p.clau ? clau.map((c) => c.join(' ')).join(' | ') : 'encara no'}`,
  );
}
process.exit(PROVES.some((p) => p.estat === 'mal') ? 1 : 0);
