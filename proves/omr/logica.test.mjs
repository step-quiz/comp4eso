// node --test proves/omr/logica.test.mjs
// La lògica que no depèn de cap imatge: quina prova és, la mostra de pàgines, els dubtes, la càrrega a la graella i la
// llista de noms.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EDITIONS, optionCounts } from '../../data/competencies.js';
import { reconeix } from '../../js/omr/formulari.js';
import { llegeixLlista, perOrdre, salta, suggereix } from '../../js/omr/llista.js';
import {
  creaFull,
  dubtes,
  perCarregar,
  registre,
  repetits,
  textMotiu,
  trobaPerduts,
} from '../../js/omr/revisio.js';
import { miraMostra, mostra } from '../../js/omr/sessio.js';

const full = (pag, text, motius = {}, mes = {}) =>
  creaFull(
    pag,
    `pàg. ${pag}`,
    {
      estat: 'ok',
      forma: 0,
      respostes: [...text],
      motius: [...text].map((_, q) => motius[q] || 0),
      ...mes,
    },
    text.length,
  );
const pagina = (pag, estat, mes = {}) => creaFull(pag, `pàg. ${pag}`, { estat, ...mes }, 5);

test('cada prova diu quantes caselles té cada fila del full', () => {
  const e = EDITIONS.find((x) => x.id === '2025-26').competencies;
  assert.deepEqual(optionCounts(e.mat), Array(32).fill(4));
  assert.equal(optionCounts(e.cat).length, 44);
  assert.deepEqual(optionCounts(e.cat).slice(12, 18), [4, 2, 2, 2, 2, 4]);
  assert.deepEqual(optionCounts(e.ct).slice(22, 28), [4, 5, 5, 5, 5, 4]);
});

/** Un full inventat, d'una sola columna. files: [y, 'xxxx']: x casella que s'ha vist buida · o casella amb una marca a sobre,
    que gairebé no ensenya el marc · t lletra impresa · «·» només paper. */
const MARC = { x: 1, o: 0.4, t: 0.15, '·': 0 };
function forma(files, np = 25) {
  const lletres = files.flatMap(([, text]) => [...text]);
  const caselles = files.flatMap(([y, text]) =>
    [...text].map((c, i) => ({ x: 100 + 45 * i, y, linia: y, bloc: 0, vist: c === 'x' ? np : 0 })),
  );
  const paper = lletres.map((c) => c === '·');
  return (proves) => reconeix({ caselles, np }, [lletres.map((c) => MARC[c])], proves, paper);
}
const taula = (...textos) => textos.map((t, i) => [100 + 19 * i, t]);

test('es reconeix la prova per les caselles de cada fila, i les optatives no hi compten', () => {
  const proves = [
    [4, 4, 4, 4],
    [4, 2, 2, 4],
  ];
  const T = taula('xxxx', '·x·x', '·x·x', 'xxxx');
  const amb = (...mes) => forma([...T, ...mes])(proves);
  assert.equal(amb().prova, 1);
  assert.deepEqual([...amb().tria], [0, 1, 2, 3, 5, 7, 9, 11, 12, 13, 14, 15]);
  assert.equal(amb([250, '·x·x'], [269, '·x·x']).prova, 1);
});

test('un full que no és ben bé cap de les proves conegudes no es llegeix', () => {
  const proves = [[4, 4, 4, 4]];
  const quina = (T) => forma(T)(proves).prova;
  assert.equal(quina(taula('xxxx', 'xxxx', 'xxxx', 'xxxx')), 0);
  assert.equal(quina(taula('xxxx', 'xxxx', 'xxxx')), undefined);
  assert.equal(quina(taula('xxxx', 'xxxx', '·x·x', 'xxxx')), undefined);
  assert.equal(quina(taula('xxxx', 'xxxx', 'xxxx', 'xxxx', 'xxxx')), undefined);
  assert.equal(quina(taula('xxxx', 'xxxx', 'xxxx', 'xxxx', '·x·x')), undefined); // toca la taula: és un ítem
});

test('en un sol full, les caselles tapades es dedueixen de les columnes i de les files del costat', () => {
  const proves = [[4, 2, 2, 4, 2, 4]];
  const T = taula('xxox', 'txtx', 'txto', 'oxxx', 'xo··', 'xxxx');
  const { tria } = forma(T, 1)(proves);
  const files = T.map((_, i) => [0, 1, 2, 3].filter((o) => tria.has(4 * i + o)).join(''));
  assert.deepEqual(files, ['0123', '13', '13', '0123', '01', '0123']);
});

test('la mostra no agafa sempre la mateixa cara d’un escaneig a doble cara', () => {
  for (const n of [40, 60, 120, 200, 333]) {
    const parells = mostra(n).filter((i) => i % 2 === 0).length;
    assert.ok(parells >= 8 && parells <= 22, `${n} pàgines: ${parells} parells`);
  }
  assert.deepEqual(mostra(3), [0, 1, 2]);
});

test('per cada dors que surt a la mostra es mira una altra pàgina', async () => {
  const mirades = [];
  await miraMostra(80, async (i) => {
    mirades.push(i);
    return i % 2 ? 0 : 128;
  });
  assert.ok(mirades.filter((i) => i % 2 === 0).length >= 28);
  assert.equal(new Set(mirades).size, mirades.length);
});

test('una pàgina que no s’ha llegit s’ha de resoldre; un dors o una altra prova, no', () => {
  const F = [
    full(1, 'ABCDA'),
    pagina(2, 'blanc'),
    pagina(3, 'altra', { prova: 1 }),
    pagina(4, 'altre'),
    pagina(5, 'fitxer', { err: 'malmès' }),
  ];
  assert.deepEqual(
    dubtes(F).map((d) => [d.f.pag, d.tipus]),
    [
      [4, 'pagina'],
      [5, 'pagina'],
    ],
  );
  assert.equal(F[4].error, 'malmès');
  assert.equal(F[2].prova, 1);
});

test('a doble cara, un full sense caselles entre dos dorsos no es perd en silenci', () => {
  const F = Array.from({ length: 12 }, (_, i) =>
    i % 2 || i === 6 ? pagina(i + 1, 'blanc') : full(i + 1, 'ABCDA'),
  );
  trobaPerduts(F);
  assert.deepEqual(
    F.filter((f) => f.estat === 'perdut').map((f) => f.pag),
    [7],
  );
  // A una sola cara no se sap: la pàgina surt als avisos i prou
  const G = Array.from({ length: 12 }, (_, i) =>
    i === 6 ? pagina(7, 'blanc') : full(i + 1, 'ABCDA'),
  );
  trobaPerduts(G);
  assert.equal(G[6].estat, 'blanc');
});

test('els dubtes d’un full, i el que passa quan algú els mira', () => {
  const f = full(1, 'AB!_C', { 2: 4, 4: 9 });
  assert.deepEqual(
    dubtes([f]).map((d) => d.q),
    [2, 4],
  );
  f.vist.add(2);
  assert.deepEqual(
    dubtes([f]).map((d) => d.q),
    [4],
  );
  assert.equal(textMotiu(4), 'Hi ha més d’una resposta marcada.');
  assert.equal(textMotiu(9), 'La marca és molt fluixa.');
  assert.equal(textMotiu(1), 'El lector no n’està prou segur.');
});

test('un escaneig que ha perdut traços es compara sencer amb el paper', () => {
  const f = full(1, 'ABCDA', { 0: 128, 1: 128, 2: 128, 3: 129, 4: 128 }, { bit1: true });
  assert.deepEqual(
    dubtes([f]).map((d) => d.tipus),
    ['paper'],
  );
  assert.deepEqual(perCarregar([f]).flags[1], [2, 2, 2, 2, 2]);
  f.vist.add('paper');
  f.respostes.forEach((_, q) => f.vist.add(q));
  assert.equal(dubtes([f]).length, 0);
  assert.deepEqual(perCarregar([f]).flags[1], [null, null, null, null, null]);
});

test('la càrrega: el que és dubtós hi va marcat, i el que es fa a mà, pendent', () => {
  const a = full(1, 'AB!_C', { 2: 4 });
  const b = pagina(3, 'altre');
  b.estat = 'manual';
  b.alumne = 'Roca, Ona';
  const d = perCarregar([a, pagina(2, 'blanc'), b], 12, 30);
  assert.deepEqual(d.order, ['13', '14']);
  assert.deepEqual(d.map[13], ['A', 'B', '_', '_', 'C']);
  assert.deepEqual(d.flags[13], [null, null, 2, null, null]);
  assert.deepEqual(d.map[14], [null, null, null, null, null]);
  assert.deepEqual(d.names, { 13: 'alum_13', 14: 'Roca, Ona' });
  assert.deepEqual(d.pages, { 13: 31, 14: 33 });
  assert.equal(d.marcades, 1);
});

test('el registre diu què ha confirmat una persona', () => {
  const f = full(1, 'AB!_C', { 2: 4, 4: 1 });
  f.vist.add(2);
  const [fila] = registre([f], perCarregar([f]), (q) => `14.${q}`);
  assert.equal(fila.comment, 'Confirmades per una persona: 14.2.');
  assert.deepEqual([fila.valid, fila.total, fila.doubt, fila.failed], [5, 5, 1, false]);
});

test('dos fulls iguals fan sospitar; dos de buits, no', () => {
  const F = [full(1, 'ABCDA'), full(2, 'ABCDA'), full(3, '_____'), full(4, '_____')];
  assert.deepEqual(
    repetits(F).map((p) => p.map((f) => f.pag)),
    [[1, 2]],
  );
});

test('la llista enganxada: columnes, números, capçalera i línies buides', () => {
  assert.deepEqual(llegeixLlista('Abad Puig, Carla\n\nBosch Vila, Pau\n'), [
    'Abad Puig, Carla',
    'Bosch Vila, Pau',
  ]);
  assert.deepEqual(
    llegeixLlista('Núm.\tCognoms\tNom\tGrup\n1\tAbad Puig\tCarla\t4A\n2\tBosch\tPau\t4A'),
    ['Abad Puig Carla', 'Bosch Pau'],
  );
  assert.deepEqual(llegeixLlista('1. Abad, Carla\n12) Bosch, Pau'), ['Abad, Carla', 'Bosch, Pau']);
  assert.deepEqual(llegeixLlista('Abad\tCarla\tc.abad@centre.cat\tS'), ['Abad Carla']);
});

test('escriure’n el començament ja troba el nom, sense accents i saltant els que ja hi són', () => {
  const L = ['Abad Puig, Carla', 'Bosch Vila, Àngels', 'Vila Roca, Martí', 'Vila Soler, Ona'];
  assert.equal(suggereix('vil', L, new Set()), 'Vila Roca, Martí');
  assert.equal(suggereix('vil', L, new Set(['Vila Roca, Martí'])), 'Vila Soler, Ona');
  assert.equal(suggereix('angels', L, new Set()), 'Bosch Vila, Àngels');
  assert.equal(suggereix('vila o', L, new Set()), 'Vila Soler, Ona');
  assert.equal(suggereix('zzz', L, new Set()), '');
  assert.equal(suggereix('  ', L, new Set()), '');
});

test('omplir per ordre, i saltar qui no ha entregat el full', () => {
  const L = ['a', 'b', 'c', 'd', 'e'];
  const noms = perOrdre(L, 4);
  assert.deepEqual(noms, ['a', 'b', 'c', 'd']);
  assert.deepEqual(salta(noms, 1, L), ['a', 'c', 'd', 'e']);
  assert.deepEqual(salta(salta(noms, 1, L), 3, L), ['a', 'c', 'd', '']);
  assert.deepEqual(perOrdre(L, 7).slice(4), ['e', '', '']);
});
