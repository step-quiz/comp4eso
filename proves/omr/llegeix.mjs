// node llegeix.mjs carpeta n proves [mostra] → JSON amb la lectura de les pàgines 0.pgm … (n-1).pgm
// proves: JSON amb les opcions de cada ítem de cada prova, la que hi ha oberta primer: [[4,4,2],[4,5]]
// Fa el mateix que comu/omr/lectura.js: una mostra, l'aprenentatge, totes les pàgines i, si cal, la segona ronda.
// Amb FEATS=1 hi afegeix les 12 mesures de cada casella, per entrenar el classificador (entrena.py).
import fs from 'node:fs';
import { Sessio, miraMostra, mostra } from '../../js/omr/sessio.js';

const [dir, n, proves] = [process.argv[2], +process.argv[3], JSON.parse(process.argv[4])];
const quantes = +process.argv[5] || undefined;
const wasm = fs.readFileSync(new URL('../../js/omr/lector.wasm', import.meta.url));
const S = await Sessio.crea(wasm, proves);
const inici = performance.now();

function pgm(i) {
  const b = fs.readFileSync(`${dir}/${i}.pgm`);
  const m = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(b.subarray(0, 60).toString('latin1'));
  return [new Uint8Array(b.buffer, b.byteOffset + m[0].length, m[1] * m[2]), +m[1], +m[2]];
}
function llegeix(i) {
  const r = S.vistes.has(i) ? S.llegeix(i, null, 0, 0, false) : S.llegeix(i, ...pgm(i), false);
  if (process.env.FEATS && r.respostes) {
    const { L, F } = S.formes[r.forma];
    r.feats = Array.from(L.f32(L.E.lec_feats(), 12 * F.caselles.length), (v) => +v.toFixed(5));
  }
  return r;
}

await miraMostra(n, (i) => S.mira(i, ...pgm(i)), quantes);
const { error, prova } = await S.apren(0);
if (error) {
  console.log(JSON.stringify({ error, files: S.formes.map((f) => f.files) }));
  process.exit();
}
const pagines = Array.from({ length: n }, (_, i) => llegeix(i));

const altres = [...pagines.keys()].filter((i) => pagines[i].estat === 'altre');
let nous = 0;
if (altres.length > 2) {
  for (const k of mostra(altres.length)) S.mira(altres[k], ...pgm(altres[k]));
  nous = await S.aprenMes();
  if (nous) for (const i of altres) pagines[i] = llegeix(i);
}

const formes = S.descriu().map((f) => ({ prova: f.prova, files: f.files.map((x) => x.n) }));
console.log(JSON.stringify({ prova, formes, nous, ms: (performance.now() - inici) / n, pagines }));
