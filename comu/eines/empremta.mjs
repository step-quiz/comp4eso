// ═══════════════════════════════════════════════════════════════════════
// comu/eines/empremta.mjs — Que la carpeta comu/ sigui igual a tots els
// repositoris que la porten.
//
//   node comu/eines/empremta.mjs             comprova els fitxers d'aquí
//   node comu/eines/empremta.mjs --fes       refà comu/empremta.json: després de tocar res de comu/
//   node comu/eines/empremta.mjs --compara   mira també la dels altres repositoris, a GitHub
//
// L'empremta és la llista de fitxers amb el seu sha256 i un número de versió,
// que puja cada cop que es refà. La mateixa versió amb fitxers diferents vol
// dir que s'ha tocat a dos llocs alhora.
// ═══════════════════════════════════════════════════════════════════════

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const COMU = fileURLToPath(new URL('../', import.meta.url));
const FITXER = join(COMU, 'empremta.json');
export const REPOSITORIS = ['cangur', 'comp4eso'];

/** { 'base.js': sha256, … } de tot el que hi ha a comu/. */
export function calcula() {
  const noms = readdirSync(COMU, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => relative(COMU, join(e.parentPath, e.name)).split(sep).join('/'))
    .filter((nom) => nom !== 'empremta.json')
    .sort();
  const sha = (nom) =>
    createHash('sha256')
      .update(readFileSync(join(COMU, nom)))
      .digest('hex');
  return Object.fromEntries(noms.map((nom) => [nom, sha(nom)]));
}

export function desada() {
  try {
    return JSON.parse(readFileSync(FITXER, 'utf8'));
  } catch {
    return { versio: 0, fitxers: {} };
  }
}

/** Els noms dels fitxers que no són iguals, o que són només en una de les dues. */
export const diferents = (a, b) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((nom) => a[nom] !== b[nom]).sort();

/** L'empremta d'un altre repositori, o null si no se'n pot saber res. */
export async function delRepositori(nom) {
  try {
    const r = await fetch(
      `https://raw.githubusercontent.com/step-quiz/${nom}/main/comu/empremta.json`,
    );
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

async function principal([ordre]) {
  const [ara, abans] = [calcula(), desada()];
  const D = diferents(ara, abans.fitxers);
  if (ordre === '--fes') {
    if (!D.length) return console.log(`No ha canviat res: versió ${abans.versio}.`);
    const nova = { versio: abans.versio + 1, fitxers: ara };
    writeFileSync(FITXER, `${JSON.stringify(nova, null, 2)}\n`);
    return console.log(`Versió ${nova.versio}. Han canviat: ${D.join(', ')}`);
  }
  if (D.length) {
    console.error(`No coincideixen amb comu/empremta.json: ${D.join(', ')}`);
    process.exitCode = 1;
  } else {
    console.log(`Tot coincideix: versió ${abans.versio}, ${Object.keys(ara).length} fitxers.`);
  }
  if (ordre !== '--compara') return;
  for (const nom of REPOSITORIS) {
    const altra = await delRepositori(nom);
    if (!altra) {
      console.log(`${nom}: no en puc saber res (sense connexió, o encara no té comu/).`);
      continue;
    }
    const E = diferents(ara, altra.fitxers);
    const que = E.length ? `diferents: ${E.join(', ')}` : 'igual que aquí';
    console.log(`${nom}: versió ${altra.versio}, ${que}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await principal(process.argv.slice(2));
