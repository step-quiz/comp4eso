// node --test proves/omr/logica.test.mjs
// La lògica que no depèn de cap imatge: quina prova és, la mostra de pàgines, els dubtes, la càrrega a la graella i la
// llista de noms.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EDITIONS, optionCounts } from '../../data/competencies.js';
import { reconeix, resultat } from '../../js/omr/formulari.js';
import { llegeixLlista, perOrdre, salta, suggereix } from '../../js/omr/llista.js';
import {
  creaFull,
  dubtes,
  dubtesLleus,
  perCarregar,
  registre,
  repetits,
  textMotiu,
  trobaPerduts,
} from '../../js/omr/revisio.js';
import { LLEU, coberta, forma as formaDe, repassa, taca } from '../../js/omr/marques.js';
import { atzar, compara, contesta, reparteix } from '../../js/omr/paper.js';
import { miraMostra, mostra } from '../../js/omr/sessio.js';
import { MENES } from '../../js/omr/simulador.js';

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

// ─── La forma de les marques i el simulador ──────────────────────────
/** La imatge d'una casella (80 × 80) amb uns quants traços rectes. Les coordenades van de −1 a 1, de marc a marc. */
function casella(traços, gruix = 1.5) {
  const t = new Uint8Array(6400);
  for (const [x0, y0, x1, y1] of traços)
    for (let k = 0; k <= 80; k++) {
      const [x, y] = [x0 + ((x1 - x0) * k) / 80, y0 + ((y1 - y0) * k) / 80].map(
        (v) => 40 + 12.9 * v,
      );
      for (let j = 0; j < 80; j++)
        for (let i = 0; i < 80; i++) if (Math.hypot(i - x, j - y) < gruix) t[j * 80 + i] = 200;
    }
  return t;
}
const X = [
  [-1.1, -1.1, 1.1, 1.1],
  [-1.1, 1.1, 1.1, -1.1],
];
const TIC = [
  [-0.8, -0.1, -0.2, 0.75],
  [-0.2, 0.75, 1.2, -1.1],
];
const RATLLA = [X[1]];
const GARGOT = [-0.8, -0.4, 0, 0.4, 0.8].flatMap((x) => [
  [x - 0.3, 1, x + 0.3, -1],
  [x + 0.3, -1, x + 0.1, 1],
]);

test('una X, un tic i una ratlla es distingeixen per com s’escampen', () => {
  const mida = (traços) => formaDe(casella(traços), 0, 80).amplada;
  assert.ok(mida(X) > 0.9);
  assert.ok(mida(TIC) > 0.28 && mida(TIC) < 0.62, `tic ${mida(TIC)}`);
  assert.ok(mida(RATLLA) < 0.28, `ratlla ${mida(RATLLA)}`);
  assert.equal(mida([]), 0);
  const petita = X.map((t) => t.map((v) => 0.5 * v + 0.2)); // una X petita i descentrada també és una X
  assert.ok(mida(petita) > 0.9);
  assert.equal(taca(casella(X), 0, 80), false);
  assert.equal(taca(casella([[-0.5, -1, -0.5, 1]], 7), 0, 80), true); // mitja casella plena
});

/** La lectura d'una fila. caselles: [traços, estat, probabilitat que ho sigui]. */
function fila(
  v,
  motiu,
  caselles,
  { p = 1, recupera = false, rodones = true, gruix = 1.5, k = 1 } = {},
) {
  const tinta = new Uint8Array(6400 * caselles.length);
  const probs = new Float32Array(4 * caselles.length);
  caselles.forEach(([traços, estat, prob = 1], b) => {
    tinta.set(casella(traços, traços === PLENA ? 4 : gruix), 6400 * b);
    probs[4 * b + estat] = prob;
    probs[4 * b + ((estat + 1) % 4)] = 1 - prob;
  });
  const l = { estats: caselles.map(([, e]) => e), tinta, probs, boli: 1, bit1: false };
  const r = repassa(l, { ini: 0, n: caselles.length, v, p, motiu }, { recupera, rodones, k });
  const { [r.v]: lletra = r.v === -1 ? '_' : '!' } = [...'ABCDE'];
  return [lletra, r.motiu & ~LLEU, !r.motiu ? 'segura' : r.motiu & LLEU ? 'lleu' : 'important'];
}
const PLENA = [-0.8, -0.4, 0, 0.4, 0.8].map((x) => [x, -1, x, 1]);
const buida = [[], 0];

test('la correcció que manen les instruccions no es consulta, encara que la casella plena estigui mal feta', () => {
  assert.ok(coberta(casella(X), 0, 80) < 0.42 && coberta(casella(PLENA, 4), 0, 80) > 0.9);
  assert.deepEqual(fila(1, 33, [[PLENA, 2, 0.8], [X, 1], buida]), ['B', 0, 'segura']);
  assert.deepEqual(fila(0, 1, [[X, 1], buida]), ['A', 0, 'segura']);
  assert.deepEqual(fila(0, 0, [[TIC, 1], buida]), ['A', 0, 'segura']); // un tic s'entén
});

test('dues creus són un dubte important; un gargot i una creu, un de lleu, i es proposa la creu', () => {
  assert.deepEqual(fila(-2, 4, [buida, [X, 1], buida, [X, 1]]), ['!', 4, 'important']);
  assert.deepEqual(fila(-2, 4, [[GARGOT, 1], [X, 1], buida]), ['B', 4, 'lleu']);
});

test('una casella plena i cap creu nova: al Cangur és en blanc i prou; a 4t, un dubte lleu, per si hi ha una rodona', () => {
  assert.deepEqual(fila(-1, 3, [[PLENA, 2], buida]), ['_', 0, 'segura']);
  assert.deepEqual(fila(-1, 2, [[PLENA, 2], buida], { recupera: true }), ['_', 2, 'lleu']);
  assert.deepEqual(fila(-1, 2, [[PLENA, 2], buida], { recupera: true, rodones: false }), [
    '_',
    2,
    'important',
  ]);
  assert.deepEqual(
    fila(-1, 2, [
      [PLENA, 3],
      [PLENA, 2],
    ]),
    ['_', 0, 'segura'],
  ); // encerclada: al Cangur no val
});

test('una sola casella molt carregada es consulta; si és gairebé plena, es proposa que està anul·lada', () => {
  assert.deepEqual(fila(0, 33, [[PLENA, 1, 0.8], buida]), ['_', 35, 'important']);
  const gruixuda = coberta(casella(X, 3.2), 0, 80);
  assert.ok(gruixuda > 0.6 && gruixuda < 0.75, `coberta ${gruixuda}`);
  assert.deepEqual(fila(0, 32, [[X, 1], buida], { gruix: 3.2 }), ['A', 32, 'lleu']);
  assert.deepEqual(fila(0, 33, [[X, 1, 0.9], buida], { gruix: 3.2 }), ['A', 33, 'important']);
});

test('a les caselles petites dels fulls antics, el mateix bolígraf ocupa més lloc', () => {
  assert.deepEqual(fila(0, 32, [[X, 1], buida], { gruix: 3.2, k: 1.2 }), ['A', 0, 'segura']);
  const molta = coberta(casella(X, 5.7), 0, 80);
  assert.ok(molta > 0.9 && molta < 0.97, `coberta ${molta}`);
  assert.deepEqual(fila(-1, 2, [[X, 2], buida], { gruix: 5.7 }), ['_', 0, 'segura']);
  assert.deepEqual(fila(-1, 2, [[X, 2], buida], { gruix: 5.7, k: 1.2 }), ['_', 2, 'important']); // pot ser una creu
  assert.deepEqual(fila(-1, 2, [[PLENA, 2], buida], { k: 1.2 }), ['_', 0, 'segura']);
});

test('un tros de rodona de la fila del costat no passa per una resposta sense dir res', () => {
  const arc = [-0.6, -0.3, 0, 0.3].map((x) => [x, -0.75 + x * x, x + 0.3, -0.75 + (x + 0.3) ** 2]);
  assert.deepEqual(fila(0, 0, [[arc, 1], buida]), ['A', 64, 'lleu']);
});

test('un puntet no és cap marca, i poca certesa o una marca fluixa sí que són un dubte important', () => {
  assert.deepEqual(fila(-1, 1, [[[[0, 0, 0, 0]], 0, 0.93], buida]), ['_', 0, 'segura']);
  assert.deepEqual(fila(0, 1, [[TIC, 1, 0.9], buida], { p: 0.9 }), ['A', 1, 'important']);
  assert.deepEqual(fila(0, 9, [[X, 1, 0.95], buida]), ['A', 9, 'important']);
});

test('una ratlla entre moltes creus es consulta com a dubte lleu; si l’alumne ho fa sempre, no', () => {
  const lectura = (T) => {
    const tinta = new Uint8Array(6400 * T.length);
    const probs = new Float32Array(4 * T.length);
    T.forEach((t, b) => {
      tinta.set(casella(t), 6400 * b);
      probs[4 * b + 1] = 1;
    });
    const files = T.map(() => ({ v: 0, p: 1, motiu: 0 }));
    const F = { files: T.map((_, ini) => ({ ini, n: 1 })), caselles: T.map(() => ({})) };
    const l = { files, estats: T.map(() => 1), tinta, probs, marcs: [], boli: 1, bit1: false };
    return resultat(F, l);
  };
  assert.deepEqual(lectura([X, RATLLA, X, X, X, X]).motius, [0, 64 | LLEU, 0, 0, 0, 0]);
  const r = lectura([RATLLA, TIC, RATLLA, RATLLA, X, X]);
  assert.deepEqual([r.noCreus, r.motius], [4, [0, 0, 0, 0, 0, 0]]);
});

test('els dubtes lleus no es demanen ni queden marcats, i es poden mirar a part', () => {
  const f = full(1, 'ABCD_', { 1: 4, 2: 64 | LLEU, 3: 33 | LLEU });
  assert.deepEqual(
    dubtes([f]).map((d) => d.q),
    [1],
  );
  assert.deepEqual(
    dubtesLleus([f]).map((d) => d.q),
    [2, 3],
  );
  assert.deepEqual(perCarregar([f]).flags[1], [null, 2, null, null, null]);
  f.vist.add(2);
  assert.deepEqual(
    dubtesLleus([f]).map((d) => d.q),
    [3],
  );
  assert.equal(textMotiu(64 | LLEU), 'Només s’hi veu una ratlla, no una creu.');
  assert.equal(textMotiu(1 | LLEU), 'El lector no n’està prou segur.');
});

/** Un full de mentida que només apunta les marques que s'hi fan. */
function paper(llavor) {
  const marques = [];
  return { r: atzar(llavor), marques, marca: (clau, tipus = 'x') => marques.push([clau, tipus]) };
}

test('el simulador: el mateix atzar dona els mateixos fulls, i cada mena surt els cops que toca', () => {
  const menes = MENES.map(({ id, lloc }) => ({ id, lloc }));
  const plans = () => reparteix(atzar(7), 25, 30, menes, 3);
  assert.deepEqual(plans(), plans());
  const P = plans();
  const cops = (id) =>
    P.reduce(
      (s, f) =>
        s +
        (f.pagina === id) +
        (f.id === id) +
        [...f.respostes.values()].filter((m) => m === id).length,
      0,
    );
  for (const { id } of menes) assert.equal(cops(id), 3, id);
  for (const f of P) if (f.pagina) assert.equal(f.respostes.size + (f.id ? 1 : 0), 0); // un full tapat no porta res més
  assert.equal(reparteix(atzar(1), 5, 30, menes, 3).filter((f) => f.pagina).length, 1);
});

test('el simulador diu la resposta de debò, i null quan ni una persona la sabria', () => {
  const fa = (mena) => {
    const p = paper(3);
    const v = contesta(p, 0, 4, 1, mena);
    return [v, p.marques.map(([clau, tipus]) => `${clau === '0|1' ? 'bona' : 'altra'} ${tipus}`)];
  };
  assert.deepEqual(fa('x'), ['B', ['bona x']]);
  assert.deepEqual(fa('tic'), ['B', ['bona tic']]);
  assert.deepEqual(fa('ratlla'), ['B', ['bona ratlla']]);
  assert.deepEqual(fa('dues'), [null, ['bona x', 'altra x']]);
  assert.deepEqual(fa('anullada'), ['_', ['bona x', 'bona plena']]);
  assert.deepEqual(fa('corregida'), ['B', ['altra x', 'altra plena', 'bona x']]);
  assert.deepEqual(fa('guixada'), ['B', ['altra x', 'altra gargot', 'bona x']]);
  assert.deepEqual(fa('recuperada'), ['B', ['altra x', 'altra plena', 'bona encerclada']]);
  assert.deepEqual(fa('encerclada'), ['_', ['bona encerclada']]);
});

test('la llista de comprovació compta el que s’ha demanat, el que no calia i el que s’ha llegit malament', () => {
  const V = [
    {
      nom: 'a',
      respostes: ['A', null, 'C', 'D'],
      dubtes: [{ lloc: 'resposta', q: 1, mena: 'dues' }],
    },
    { nom: 'b', respostes: ['A', 'B', 'C', 'D'], dubtes: [{ lloc: 'pagina', mena: 'tapat' }] },
  ];
  const lectura = [
    ['A', 0],
    ['!', 2],
    ['C', 2],
    ['B', 1],
  ];
  const llegit = (v, q) => (v.nom === 'b' ? null : { valor: lectura[q][0], dubte: lectura[q][1] });
  const r = compara(V, (v) => (v.nom === 'a' ? 2 : 0), llegit);
  assert.deepEqual([r.respostes, r.errors, r.demes], [4, 1, 1]);
  assert.deepEqual(
    r.dubtes.map((d) => [d.nom, d.vist]),
    [
      ['a', 2],
      ['b', 0],
    ],
  );
});
