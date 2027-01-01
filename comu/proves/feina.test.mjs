// La feina: alumnes, respostes, cursor, dubtes i fulls.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../feina.js';
import { creaEstat } from '../estat.js';

const N = 6;
const COL = [[0, 1, 2], [3, 4], [5]];
const perCodi = (a, b) => a.codi - b.codi;
const A = (codi, x = {}) => F.nouAlumne(N, { codi, ...x });
/** Una feina amb alumnes a la secció «s». */
function feina(...alumnes) {
  const f = F.obreSeccio(F.novaFeina('prova'), 's');
  return F.afegeix(f, 's', alumnes, perCodi);
}
const escriuTot = (f, text) => [...text].reduce(F.escriu, f);
const text = (a) => a.respostes.map((v) => v ?? '·').join('');
const lloc = (f) => {
  const { a, q } = F.onEs(f);
  return [a?.codi, q];
};

test('escriure omple caselles, avança i s’atura al final', () => {
  let f = feina(A(101));
  f = escriuTot(f, 'ABC');
  assert.deepEqual([text(F.onEs(f).a), ...lloc(f)], ['ABC···', '101', 3]);
  f = escriuTot(f, 'D_?');
  assert.deepEqual([text(F.onEs(f).a), ...lloc(f)], ['ABCD_?', '101', 6]);
  assert.equal(F.escriu(f, 'E'), f, 'la resposta 7 no existeix');
});

test('cap funció no modifica la feina que rep', () => {
  const congela = (o) => {
    Object.values(o).forEach((v) => v && typeof v === 'object' && congela(v));
    return Object.freeze(o);
  };
  const f = congela(escriuTot(feina(A(101), A(102, { motius: [4, 0, 0, 0, 0, 0] })), 'AB'));
  const [a, b] = F.alumnes(f);
  for (const g of [
    F.escriu(f, 'C'),
    F.esborra(f),
    F.dubteDelCostat(f),
    F.mouCasella(f, 'avall', COL),
    F.alumneDelCostat(f, 1),
    F.canviaAlumne(f, a.id, { codi: '150' }, perCodi),
    F.treuAlumne(f, a.id),
    F.intercanvia(f, a.id, b.id),
    F.posaFull(f, a.id, 3),
    F.mescla(f, 's', [A(101, { respostes: [...'ABCDEA'] })]).feina,
    F.afegeixDocument(f, { fitxers: ['x.pdf'], pagines: 4 }).feina,
  ])
    assert.notEqual(g, f);
});

test('esborrar treu l’última escrita, o la de la casella on ets', () => {
  let f = escriuTot(feina(A(101)), 'ABCDEA');
  f = F.esborra(f);
  assert.deepEqual([text(F.onEs(f).a), F.onEs(f).q], ['ABCDE·', 5]);
  f = F.esborra(F.vesAPregunta(f, 1));
  assert.deepEqual([text(F.onEs(f).a), F.onEs(f).q], ['A·CDE·', 1]);
});

test('a la primera casella, esborrar només porta a l’alumne anterior; el segon cop, esborra', () => {
  const ple = { respostes: [...'ABCDEA'] };
  let f = feina(A(101, ple), A(102));
  f = F.vesA(f, F.alumnes(f)[1].id);
  f = F.esborra(f);
  assert.deepEqual(lloc(f), ['101', 5]);
  assert.equal(text(F.onEs(f).a), 'ABCDEA');
  f = F.esborra(f);
  assert.equal(text(F.onEs(f).a), 'ABCDE·');
  const g = feina(A(101));
  assert.equal(F.esborra(g), g, 'no hi ha ningú abans');
});

test('les fletxes van per columnes encara que no tinguin les mateixes files', () => {
  const f = feina(A(101));
  const mou = (q, d) => F.onEs(F.mouCasella(F.vesAPregunta(f, q), d, COL)).q;
  assert.equal(mou(0, 'avall'), 1);
  assert.equal(mou(0, 'amunt'), 0);
  assert.equal(mou(2, 'dreta'), 4);
  assert.equal(mou(4, 'esquerra'), 2);
  assert.equal(mou(5, 'dreta'), 5);
  assert.equal(mou(4, 'dreta'), 5);
  assert.equal(mou(6, 'amunt'), 5, 'acabat l’alumne, torna a l’última');
});

test('el dubte següent passa d’un alumne a l’altre i dona la volta', () => {
  const r = [...'ABCDEA'];
  const f = feina(
    A(101, { respostes: r, motius: [0, 0, 4, 0, 0, 0] }),
    A(102, { respostes: r }),
    A(103, { respostes: r, motius: [0, 0, 0, 0, 0, 1] }),
    A(104),
  );
  let g = F.dubteDelCostat(f);
  assert.deepEqual(lloc(g), ['101', 2]);
  g = F.dubteDelCostat(g);
  assert.deepEqual(lloc(g), ['103', 5]);
  g = F.dubteDelCostat(g);
  assert.deepEqual(lloc(g), ['101', 2], 'el 104 no ha començat, i no se’n demana res');
  assert.deepEqual(lloc(F.dubteDelCostat(g, -1)), ['103', 5]);
});

test('confirmar un dubte el treu i va al següent; un de buit no es pot confirmar', () => {
  const r = [...'ABCDEA'];
  const f = feina(
    A(101, { respostes: r, motius: [0, 0, 4, 0, 0, 0] }),
    A(102, { respostes: ['A', null, ...'CDEA'], motius: [0, 4, 0, 0, 0, 0] }),
  );
  let g = F.confirma(F.dubteDelCostat(f));
  assert.deepEqual(lloc(g), ['102', 1]);
  assert.equal(F.resum(F.alumnes(g)).mirar, 1);
  assert.equal(F.confirma(g), g);
  g = F.escriu(g, 'B');
  assert.deepEqual(F.resum(F.alumnes(g)), {
    alumnes: 2,
    comencats: 2,
    complets: 2,
    mirar: 0,
    ambDubtes: 0,
  });
});

test('donar per bo tot un full deixa buit el que és buit', () => {
  const f = feina(
    A(101, { respostes: ['A', null, ...'CDEA'], motius: [128, 128, 128, 128, 128, 128] }),
  );
  const g = F.confirmaTot(f);
  assert.deepEqual(F.onEs(g).a.motius, [0, 128, 0, 0, 0, 0]);
  assert.deepEqual(lloc(g), ['101', 1]);
});

test('els alumnes queden ordenats i el cursor segueix el mateix alumne', () => {
  let f = feina(A(105), A(101));
  assert.deepEqual(
    F.alumnes(f).map((a) => a.codi),
    ['101', '105'],
  );
  f = F.vesA(f, F.alumnes(f)[1].id);
  f = F.afegeix(f, 's', [A(103)], perCodi);
  assert.deepEqual(
    [
      F.alumnes(f)
        .map((a) => a.codi)
        .join(),
      lloc(f)[0],
    ],
    ['101,103,105', '105'],
  );
  f = F.canviaAlumne(f, F.onEs(f).a.id, { codi: '100' }, perCodi);
  assert.deepEqual(
    [
      F.alumnes(f)
        .map((a) => a.codi)
        .join(),
      lloc(f)[0],
    ],
    ['100,101,103', '100'],
  );
  assert.equal(new Set(F.alumnes(f).map((a) => a.id)).size, 3);
});

test('en treure un alumne, el cursor passa al que ocupa el seu lloc', () => {
  let f = feina(A(101), A(102), A(103));
  f = F.vesA(f, F.alumnes(f)[1].id);
  f = F.treuAlumne(f, F.alumnes(f)[1].id);
  assert.equal(lloc(f)[0], '103');
  f = F.treuAlumne(f, F.alumnes(f)[1].id);
  assert.equal(lloc(f)[0], '101');
  f = F.treuAlumne(f, F.alumnes(f)[0].id);
  assert.deepEqual([lloc(f), F.alumnes(f)], [[undefined, 0], []]);
});

test('mesclar omple els de la llista i respecta el nom que hi havia', () => {
  const llista = feina(
    A(101, { nom: 'Aina Puig' }),
    A(102, { nom: 'Biel Soler' }),
    A(103, { nom: 'Carla Mas' }),
  );
  const ple = [...'ABCDEA'];
  const llegits = [
    A(101, { nom: '', model: 'A', respostes: ple, full: 2 }),
    A(103, { nom: 'C. Mas', model: 'B', respostes: ple, full: 1 }),
    A(109, { model: 'A', respostes: ple, full: 3 }),
  ];
  const r = F.mescla(llista, 's', llegits, { compara: perCodi });
  assert.deepEqual([r.nous, r.omplerts, r.iguals], [1, 2, 0]);
  const B = F.alumnes(r.feina);
  assert.deepEqual(
    B.map((a) => [a.codi, a.nom, a.full]),
    [
      ['101', 'Aina Puig', 2],
      ['102', 'Biel Soler', null],
      ['103', 'Carla Mas', 1],
      ['109', '', 3],
    ],
  );
  const altres = [A(101, { model: 'B', respostes: [...'EEEEEE'], full: 9 })];
  const queda = (quins) =>
    F.alumnes(F.mescla(r.feina, 's', altres, { quins, compara: perCodi }).feina)[0];
  assert.deepEqual([text(queda('vells')), queda('vells').full], ['ABCDEA', 2]);
  assert.deepEqual([text(queda('nous')), queda('nous').full], ['EEEEEE', 9]);
});

test('intercanviar mou full, model i respostes, però no el codi ni el nom', () => {
  const f = feina(
    A(101, { nom: 'Aina', model: 'A', respostes: [...'AAAAAA'], full: 1 }),
    A(102, { nom: 'Biel' }),
  );
  const [a, b] = F.alumnes(f);
  const [x, y] = F.alumnes(F.intercanvia(f, a.id, b.id));
  assert.deepEqual([x.nom, x.model, text(x), x.full], ['Aina', '', '······', null]);
  assert.deepEqual([y.nom, y.model, text(y), y.full], ['Biel', 'A', 'AAAAAA', 1]);
});

test('cada full és d’un sol alumne', () => {
  let f = feina(A(101, { full: 1 }), A(102, { full: 2 }), A(103));
  f = F.afegeixDocument(f, { fitxers: ['a.pdf'], pagines: 4 }).feina;
  assert.equal(F.deQuiEs(f, 2).a.codi, '102');
  assert.equal(F.fullLliure(f), 3);
  f = F.posaFull(f, F.alumnes(f)[2].id, 1);
  assert.deepEqual(
    F.alumnes(f).map((a) => a.full),
    [null, 2, 1],
  );
  assert.equal(F.fullLliure(f, 4), 4);
  assert.equal(F.fullLliure(F.posaFull(f, F.alumnes(f)[0].id, 4), 4), 3, 'dona la volta');
  const { inici } = F.afegeixDocument(f, { fitxers: ['b.pdf'], pagines: 2 });
  assert.equal(inici, 4);
});

test('les seccions es creen en ordre i cada una recorda on era', () => {
  const ordre = ['s1', 's2', 's3'];
  let f = F.novaFeina('prova');
  f = F.obreSeccio(f, 's3', ordre);
  f = F.afegeix(f, 's3', [A(301), A(302)], perCodi);
  f = F.vesA(f, F.alumnes(f)[1].id, 4);
  f = F.obreSeccio(f, 's1', ordre);
  assert.deepEqual([f.seccions.map((s) => s.id), f.activa], [['s1', 's3'], 's1']);
  assert.deepEqual(lloc(F.obreSeccio(f, 's3', ordre)), ['302', 4]);
  const idAltra = F.alumnes(f, 's3')[0].id;
  assert.equal(F.vesA(f, idAltra).activa, 's3');
});

test('desfer i refer', () => {
  const e = creaEstat(feina(A(101)));
  const quantes = [];
  e.escolta((f) => quantes.push(text(F.alumnes(f)[0])));
  e.canvia((f) => F.escriu(f, 'A'));
  e.canvia((f) => F.escriu(f, 'B'));
  e.canvia((f) => F.vesAPregunta(f, 0), { desfer: false });
  e.canvia((f) => f);
  assert.equal(quantes.length, 3, 'un canvi que no canvia res no avisa');
  assert.ok(e.desfes());
  assert.equal(text(F.alumnes(e.ara)[0]), 'A·····');
  assert.ok(e.refes());
  assert.equal(text(F.alumnes(e.ara)[0]), 'AB····');
  e.desfes();
  e.canvia((f) => F.escriu(f, 'C'));
  assert.ok(!e.potRefer, 'després d’un canvi nou ja no es pot refer');
  e.substitueix(feina(A(200)));
  assert.ok(!e.desfes());
});

test('desfer no treu el que s’ha dit que es conservi', () => {
  const e = creaEstat(
    { respostes: 'A', clau: null },
    { enTornar: (passat, { clau }) => ({ ...passat, clau }) },
  );
  e.canvia((f) => ({ ...f, respostes: 'AB' }));
  e.canvia((f) => ({ ...f, clau: 'nova' }), { desfer: false });
  e.desfes();
  assert.deepEqual(e.ara, { respostes: 'A', clau: 'nova' });
  e.refes();
  assert.deepEqual(e.ara, { respostes: 'AB', clau: 'nova' });
});
