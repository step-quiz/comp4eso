// node --test proves/unitat/*.test.mjs     Els encerts, els nivells, les preguntes i què diu l'informe.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nouAlumne } from '../../comu/feina.js';
import { informe } from '../../js/informe.js';
import { examen } from '../../js/prova.js';
import { nivellDe, perPregunta, puntua, resultats } from '../../js/puntuacio.js';

const e = examen('mat 2025-26');
const amb = (canvis = {}) => e.clau.map((v, q) => (q in canvis ? canvis[q] : v));

test('els nivells canvien al 50, al 67 i al 84 %', () => {
  const N = [0, 49, 50, 66, 67, 83, 84, 100].map((p) => nivellDe(p).id);
  assert.deepEqual(N, ['NA', 'NA', 'AS', 'AS', 'AN', 'AN', 'AE', 'AE']);
});

test('un encert val un punt; un error, un blanc i una de no vàlida, zero', () => {
  const n = puntua(amb({ 0: 'A', 1: '_', 2: '?', 3: null }), e.clau, e);
  assert.deepEqual([n.fets, n.total, n.pct, n.nivell.nom], [28, 32, 88, 'Alt']);
  assert.deepEqual([n.errors, n.blancs, n.noValides], [1, 2, 1]);
  assert.deepEqual(
    n.blocs.map((b) => `${b.fets}/${b.total}`),
    ['4/8', '5/5', '8/8', '11/11'],
  );
  assert.deepEqual(
    n.habilitats.map((h) => `${h.id} ${h.fets}/${h.total}`),
    ['NUM 5/7', 'EiM 6/8', 'ALG 9/9', 'EST 8/8'],
  );
});

test('els alumnes que només són a la llista no surten als resultats', () => {
  const A = [nouAlumne(32, { nom: 'Ona' }), nouAlumne(32, { nom: 'Pau', respostes: amb() })];
  assert.deepEqual(
    resultats(A, e.clau, e).map((r) => [r.alumne.nom, r.nota.pct]),
    [['Pau', 100]],
  );
});

test('de cada pregunta se sap qui l’encerta i quin error es repeteix més', () => {
  const R = [
    amb(),
    amb({ 0: 'A' }),
    amb({ 0: 'A' }),
    amb({ 0: 'B' }),
    amb({ 0: '_' }),
    amb({ 0: '?' }),
  ];
  const A = R.map((respostes) => nouAlumne(32, { respostes }));
  const [p] = perPregunta([...A, nouAlumne(32, {})], e.clau, e);
  assert.deepEqual([p.n, p.encerts, p.pct, p.blancs, p.noValides], [6, 1, 17, 1, 1]);
  assert.deepEqual(p.errades, [
    { v: 'A', quants: 2 },
    { v: 'B', quants: 1 },
  ]);
});

test('l’informe diu les frases acordades, i l’edició només si no és la del curs', () => {
  const fallades = Object.fromEntries([0, 1, 21, 24, 26].map((q) => [q, '_']));
  const [r] = resultats(
    [nouAlumne(32, { nom: 'Abad Puig, Carla', respostes: amb(fallades) })],
    e.clau,
    e,
  );
  const I = informe(r, e, { centre: 'Institut de Prova', curs: '2026-27' });
  assert.equal(I.titol, 'Avaluació de final d’etapa · 2026-27');
  assert.equal(I.subtitol, '4t d’ESO · Institut de Prova · Prova de l’edició 2025-26');
  assert.equal(I.sintesi, 'L’alumne/a assoleix amb molt bon domini la competència matemàtica.');
  assert.match(
    I.presentacio,
    /avaluació de final d’etapa de 4t d’ESO, que ha corregit el centre\./,
  );
  assert.match(I.presentacio, /una informació orientativa important sobre el seu aprenentatge\.$/);
  assert.deepEqual(I.taula.files[0], {
    nom: 'Sentit numèric',
    puntuacio: '2/7 (29 %)',
    nivell: 'Baix*',
    baix: true,
  });
  assert.equal(I.nota, '* Convé reforçar aquest sentit.');
  assert.equal(I.peu, 'Els nivells d’assoliment els calcula el centre educatiu.');
  assert.deepEqual(
    I.franges.map((f) => [f.nom, f.seva]),
    [
      ['Nivell alt', true],
      ['Nivell mitjà-alt', false],
      ['Nivell mitjà-baix', false],
      ['Nivell baix', false],
    ],
  );
  const alSeuCurs = informe(r, e, { centre: 'Institut de Prova', curs: '2025-26' });
  assert.equal(alSeuCurs.subtitol, '4t d’ESO · Institut de Prova');
});
