// node --test proves/unitat/*.test.mjs     Les proves que hi ha a data/, i com se n'escriu la clau.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROVES, comprova } from '../../data/edicions.js';
import { abcd, abcde, bin, respostesDe, vf } from '../../data/peces.js';
import { reparteix } from '../../js/columnes.js';
import { EXAMENS, columnesDe, examen } from '../../js/prova.js';

test('totes les proves amb dades quadren, i les altres són pendents', () => {
  for (const p of PROVES)
    assert.deepEqual([p.id, p.estat === 'mal', p.problemes], [p.id, false, []]);
  for (const p of PROVES.filter((x) => x.edicio === '2025-26')) assert.equal(p.estat, 'be', p.id);
});

test('les claus oficials del 2025-26, comprovades dues vegades amb els PDF de l’Agència', () => {
  const clau = (id) => examen(id).clau.join('');
  assert.equal(clau('mat 2025-26'), 'CCDCADABADBCDACACBAADCBBBADCDABB');
  assert.equal(clau('cat 2025-26'), 'BCDDADCCABACCABABCCBAABABDABBABBBBDCDDADCBCC');
  assert.equal(clau('ct 2025-26'), 'AABBACBAABBDAAAADADDDCDDACBCCBBABBAABABB');
});

test('els trams d’ítems surten numerats com al full', () => {
  const E = (I) => I.map((it) => it.etiqueta).join(' ');
  assert.equal(E(abcd(9, 11)), '9 10 11');
  assert.equal(E(abcd(3)), '3');
  assert.equal(E(vf('14.1', '14.4')), '14.1 14.2 14.3 14.4');
  assert.deepEqual(bin('2.1', '2.1', 'Avantatge', 'Inconvenient')[0], {
    etiqueta: '2.1',
    tipus: 'bin',
    opcions: ['Av', 'In'],
    llargues: ['Avantatge', 'Inconvenient'],
  });
});

test('una clau es pot escriure amb el que hi ha imprès o amb la lletra de la casella, i no barrejat', () => {
  const I = [...abcd(1), ...bin('2.1', '2.2', 'Actiu', 'Passiu'), ...vf('3.1', '3.2'), ...abcde(4)];
  const R = [...'CABABE'];
  for (const text of [
    'C Ac Pa V F E',
    'c, Actiu, Passiu, v, f, e',
    'CABABE',
    'C AB AB E',
    'CAcPaVFE',
  ])
    assert.deepEqual(respostesDe(text, I), R, text);
  for (const text of ['', 'CABAB', 'CABABEE', 'EABABE', 'C Ac Pa A B', 'CABCBE'])
    assert.equal(respostesDe(text, I), null, text);
  const [si] = bin('1.1', '1.1', 'Sí', 'No');
  assert.deepEqual(respostesDe('Si', [si]), ['A']); // sense accent també
});

test('les dades que no quadren es diuen una per una', () => {
  const bo = {
    nom: 'Bloc',
    curt: 'B',
    color: '#112233',
    items: abcd(1, 2),
    habilitats: 'NUM ALG',
    clau: 'AB',
  };
  const P = (canvis) => comprova([{ ...bo, ...canvis }], 'mat').join(' | ');
  assert.equal(P({}), '');
  assert.match(P({ habilitats: 'NUM' }), /té 2 ítems i 1 habilitats/);
  assert.match(P({ habilitats: 'NUM XXX' }), /«XXX» no existeix/);
  assert.match(P({ clau: 'AE' }), /la clau «AE» no quadra/);
  assert.match(P({ color: 'verd' }), /color/);
  assert.match(comprova([bo, { ...bo, clau: '' }], 'mat').join(), /repetida.*blocs amb la clau/s);
  assert.deepEqual(comprova([{ ...bo, clau: undefined }], 'mat'), []); // la clau pot arribar més tard
});

test('les columnes no trenquen cap bloc si no cal, i mai un grup de preguntes', () => {
  for (const e of EXAMENS) {
    const C = columnesDe(e);
    assert.equal(C, columnesDe(e), 'ha de ser sempre el mateix objecte');
    const Q = C.flatMap((c) => c.blocs.flatMap((b) => b.preguntes));
    assert.deepEqual(
      Q,
      e.items.map((_, q) => q),
    );
    assert.equal(C.flatMap((c) => c.blocs).length, e.blocs.length, `${e.id}: cap bloc partit`);
  }
  // un sol bloc llarg s'ha de partir, però no entre la 2.2 i la 2.3
  const items = [...abcd(1), ...vf('2.1', '2.30'), ...abcd(3)];
  const [a, b, c] = reparteix([{ des: 0, fins: 32 }], items);
  assert.deepEqual([a[0].des, c?.[0].fins ?? b[0].fins], [0, 32]);
});
