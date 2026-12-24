#!/usr/bin/env node
// tools/check-data.mjs — Checks the data of every test edition.
//
//   node tools/check-data.mjs          (Node ≥ 22.7, no dependencies)
//
// Prints one line per edition and competency, plus the blocks and the number of
// items per skill, to compare them by eye with the tables of the official PDF.
// Exit code: 1 if any competency has inconsistent data, 0 otherwise. Pending
// competencies (empty arrays) are not an error.

import { EDITIONS, countItems } from '../data/competencies.js';

let errors = 0;
for (const edition of EDITIONS) {
  for (const [id, comp] of Object.entries(edition.competencies)) {
    const { status, problems } = edition.checks[id];
    const total = countItems(comp);
    console.log(`${edition.id}  ${id.padEnd(3)}  ${status.toUpperCase().padEnd(7)}  ${total} items`);
    if (status === 'error') {
      errors++;
      problems.forEach(p => console.log(`         ✗ ${p}`));
    }
    if (status !== 'ok') continue;

    const blocks = comp.getRanges() ?? comp.defaultAmbits;
    console.log(`         blocks: ${blocks.map(b => `${b.abbrev} ${b.questions}`).join(' · ')}`);
    const { map, order } = comp.skills;
    console.log(`         skills: ${order.map(c => `${c} ${map.filter(x => x === c).length}`).join(' · ')}`);
  }
}
process.exit(errors ? 1 : 0);
