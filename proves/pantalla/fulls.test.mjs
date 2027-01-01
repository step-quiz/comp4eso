// Els fulls escanejats: el lector veu de quina prova són, es posen els noms i passen a la graella.
// Els fulls els dibuixa el simulador (js/omr/simulador.js), i la llavor fa que siguin sempre els mateixos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { examen, textDe } from '../../js/prova.js';
import { CAT, CT, MAT, VETERA, corrector, oficial } from './ajudes.mjs';

const LLISTA = [
  'Abad Puig, Carla',
  'Bosch Vila, Àngels',
  'Costa Mir, Pau',
  'Dalmau Serra, Ona',
  'Esteve Roca, Nil',
  'Ferrer Pla, Laia',
];
const TOTES = ['dues', 'fluixa', 'anullada', 'guixada', 'ratlla', 'mitja', 'tapat'];
const dibuixat = (c, n) => c.p.locator(`.visor[data-dibuixat="${n}"]`).waitFor();
/** Les respostes d'un full, escrites com a la graella. */
const escrites = (id, R) => R.map((v, q) => (v === '_' ? '_' : textDe(examen(id), v, q)));
async function llegeix(c, ...lots) {
  const r = await c.pdf('escàner.pdf', lots);
  await c.deixa(r.fitxer);
  await c.llegit();
  return r;
}

for (const id of [MAT, CAT, CT]) {
  test(`el lector veu tot sol de quina prova són, i el que llegeix és el que hi ha: ${id}`, async (t) => {
    const c = await corrector(t);
    const { veritat } = await llegeix(c, { id, n: 6, llavor: 4, correccions: true });
    const resum = await c.text('.lectura');
    assert.match(resum, /6 fulls llegits/);
    assert.match(resum, new RegExp(`Prova\\s+${examen(id).nom}`));
    await c.p.locator('.camp-grup').fill('4t C');
    await c.boto('Passar 6 alumnes a la graella').click();
    await dibuixat(c, 1);
    assert.equal(await c.text('.subtitol'), `${examen(id).nom} · 4t C`);
    for (const v of veritat) {
      assert.deepEqual(await c.caselles(), escrites(id, v.respostes), v.nom);
      await c.p.keyboard.press('PageDown');
    }
  });
}

test('els noms: per ordre de llista, saltant qui no hi és, o escrivint-ne el començament', async (t) => {
  const c = await corrector(t);
  await llegeix(c, { id: MAT, n: 5, llavor: 4 });
  assert.match(await c.text('.lectura'), /Noms\s+0 de 5/);
  await c.boto('Posar els noms').click();
  await c.p.locator('.finestra-noms textarea').fill(LLISTA.join('\n'));
  await c.boto('Omplir-los per ordre de llista').click();
  const camps = c.p.locator('.fila-nom input');
  const noms = () => camps.evaluateAll((v) => v.map((x) => x.value));
  assert.deepEqual(await noms(), LLISTA.slice(0, 5));
  assert.match(await c.text('.finestra-noms'), /Sense full: Ferrer Pla, Laia/);
  await c.p
    .locator('.fila-nom')
    .nth(1)
    .getByRole('button', { name: 'No ha entregat el full' })
    .click();
  assert.deepEqual(await noms(), [LLISTA[0], ...LLISTA.slice(2)]);
  // la capçalera de cada full es veu
  const pintat = await c.p
    .locator('.fila-nom canvas')
    .first()
    .evaluate((x) => {
      const { data } = x.getContext('2d').getImageData(0, 0, x.width, x.height);
      return data.some((v, i) => i % 4 === 0 && v < 90);
    });
  assert.ok(pintat);

  await camps.nth(4).fill('ang');
  assert.match(await c.p.locator('.fila-nom').nth(4).innerText(), /Bosch Vila, Àngels/);
  await camps.nth(4).press('Enter');
  assert.equal((await noms())[4], 'Bosch Vila, Àngels');
  await c.boto('Fet').click();
  assert.match(await c.text('.lectura'), /Tots els fulls en tenen/);
  await c.boto(/Passar 5 alumnes/).click();
  assert.equal((await c.alumnes())[4], '5 Bosch Vila, Àngels');
  assert.equal(await c.boto(/Posar \d+ nom/).count(), 0);
});

test('els noms es poden deixar per després, i troben els alumnes de la llista', async (t) => {
  const c = await corrector(t);
  await llegeix(c, { id: MAT, n: 4, llavor: 4 });
  await c.boto(/Passar 4 alumnes/).click();
  assert.deepEqual((await c.alumnes())[3], '4 sense nom');
  await c.boto('Llista…').click();
  await c.p.locator('dialog textarea').fill(LLISTA.join('\n'));
  await c.boto('Posar-los').click();
  assert.equal((await c.alumnes()).length, 10);
  await c.boto('Posar 4 noms').click();
  await c.boto('Omplir-los per ordre de llista').click();
  await c.boto('Fet').click();
  const A = await c.alumnes();
  assert.equal(A.length, 6, 'els fulls han passat als alumnes de la llista');
  assert.deepEqual(A.slice(3), [
    '4 Dalmau Serra, Ona',
    '5 Esteve Roca, Nil sense full',
    '6 Ferrer Pla, Laia sense full',
  ]);
});

test('uns fulls d’una altra prova no toquen la feina oberta', async (t) => {
  const c = await corrector(t);
  await c.aMa('Llengua catalana 2025-26', '4t A');
  await c.alumne('Ona', 'ABC');
  const { fitxer } = await c.pdf('mates.pdf', [{ id: MAT, n: 5, llavor: 4 }]);
  await c.deixa(fitxer);
  await c.p.getByText('Són fulls de Matemàtiques 2025-26').waitFor();
  await c.boto('No llegir-los').click();
  assert.equal(await c.p.locator('dialog').count(), 0);
  assert.deepEqual(await c.alumnes(), ['1 Ona 3/44']);

  await c.deixa(fitxer);
  await c.boto('Llegir-los en una feina nova').click();
  await c.llegit();
  await c.boto(/Passar 5 alumnes/).click();
  await dibuixat(c, 1);
  assert.equal(await c.text('.subtitol'), 'Matemàtiques 2025-26');
  await c.p.locator('.desat', { hasText: 'Desat' }).waitFor();
  await c.p.reload();
  const feines = await c.text('.feines');
  assert.match(feines, /Matemàtiques 2025-26\s+5 alumnes/);
  assert.match(feines, /Llengua catalana 2025-26 · 4t A\s+1 alumne/);
});

test('dues proves barrejades en un PDF: es llegeix la que té més fulls, i l’altra es pot llegir a part', async (t) => {
  const c = await corrector(t);
  await llegeix(c, { id: CT, n: 4, llavor: 4 }, { id: MAT, n: 7, llavor: 5 });
  const resum = await c.text('.lectura');
  assert.match(resum, /7 fulls llegits/);
  assert.match(
    resum,
    /Són de Cientificotecnològica 2025-26, i no els he llegit: pàg\. 1, pàg\. 2, pàg\. 3 i pàg\. 4/,
  );
  await c.boto(/Passar 7 alumnes/).click();
  await c.p.locator('.desat', { hasText: 'Desat' }).waitFor();

  const c2 = await corrector(t);
  await llegeix(c2, { id: CT, n: 4, llavor: 4 }, { id: MAT, n: 7, llavor: 5 });
  await c2.boto('Llegir-los en una feina a part').click();
  await c2.boto('Deixar-la').click(); // la lectura de matemàtiques encara no era a la graella
  await c2.p.locator('.lectura', { hasText: '4 fulls llegits' }).waitFor({ timeout: 60e3 });
  assert.match(await c2.text('.lectura'), /Prova\s+Cientificotecnològica 2025-26/);
});

test('un altre grup de la mateixa prova va a una feina a part, si es demana', async (t) => {
  const c = await corrector(t);
  await c.aMa('Matemàtiques 2025-26', '4t A');
  await c.alumne('Ona', 'ABC');
  await llegeix(c, { id: MAT, n: 5, llavor: 4 });
  assert.match(await c.text('.lectura'), /Grup\s+4t A, la feina que tens oberta/);
  await c.boto('Són d’un altre grup').click();
  await c.p.locator('.camp-grup').fill('4t B');
  await c.boto(/Passar 5 alumnes/).click();
  await dibuixat(c, 1);
  assert.equal(await c.text('.subtitol'), 'Matemàtiques 2025-26 · 4t B');
  assert.equal((await c.alumnes()).length, 5);

  // i si no es diu res, s'afegeixen a la que hi ha oberta
  await llegeix(c, { id: MAT, n: 5, llavor: 9 });
  await c.boto(/Passar 5 alumnes/).click();
  assert.equal((await c.alumnes()).length, 10);
  await c.p.locator('.alumnes li button').nth(5).click();
  await dibuixat(c, 6);
});

test('els mateixos fulls un altre cop: avisa, i amb nom pregunta quines respostes valen', async (t) => {
  const c = await corrector(t);
  const { fitxer } = await llegeix(c, { id: MAT, n: 5, llavor: 4 });
  const posaNoms = async () => {
    await c.boto('Posar els noms').click();
    await c.p.locator('.finestra-noms textarea').fill(LLISTA.join('\n'));
    await c.boto('Omplir-los per ordre de llista').click();
    await c.boto('Fet').click();
  };
  await posaNoms();
  await c.boto(/Passar 5 alumnes/).click();
  await dibuixat(c, 1);
  await c.p.locator('.casella').first().click();
  await c.p.keyboard.type('u'); // una correcció feta a mà
  await c.deixa({ ...fitxer, nom: 'un altre escaneig.pdf' });
  await c.llegit();
  assert.match(await c.text('.lectura'), /Potser ja els tens a la graella: pàg\. 2, pàg\. 3/);
  await posaNoms();
  await c.boto(/Passar 5 alumnes/).click();
  assert.match(await c.text('.pregunta'), /Aquests alumnes ja tenen respostes/);
  await c.boto('Les que ja hi havia').click();
  assert.equal((await c.alumnes()).length, 5);
  assert.equal((await c.caselles())[0], '_');
});

test('els dubtes es revisen amb el que hi ha imprès, i els que es deixen queden marcats', async (t) => {
  const c = await corrector(t);
  await llegeix(c, { id: CT, n: 10, llavor: 5, menes: TOTES });
  await c.boto(/Revisar \d+ dubte/).click();
  const vistos = new Set();
  for (let i = 0; i < 60 && (await c.p.locator('.revisio').isVisible()); i++) {
    const titol = await c.text('.revisio .dubte h3');
    vistos.add(titol.split(' ')[0]);
    if (titol.startsWith('Pàgina')) await c.boto('Entraré jo les respostes').click();
    else await c.p.keyboard.press('ArrowRight');
    await c.respira(30);
  }
  assert.deepEqual([...vistos].sort(), ['Pregunta', 'Pàgina']);
  await c.boto(/Passar 10 alumnes/).click();
  await c.p.locator('.casella.ara.mirar').waitFor();
  assert.match(await c.pas('Respostes').innerText(), /per mirar/);
  const buits = (await c.alumnes()).filter((a) => /—$/.test(a));
  assert.equal(buits.length, 1, 'el full tapat hi és, per entrar-lo a mà');
});

test('en un escaneig a doble cara, els dorsos no molesten', async (t) => {
  const c = await corrector(t);
  const imatges = await c.p.evaluate(async (id) => {
    const { fesFulls } = await import('/js/omr/simulador.js');
    const { examen } = await import('/js/prova.js');
    const { Paper, atzar } = await import('/comu/omr/paper.js');
    const e = examen(id);
    const com = { examen: e, clau: e.clau, n: 6, menes: [], quants: 1, llavor: 3 };
    const { fitxers } = await fesFulls(com);
    const text = async (f) => {
      const B = new Uint8Array(await f.arrayBuffer());
      return btoa(B.reduce((s, x) => s + String.fromCharCode(x), ''));
    };
    const R = [];
    for (const f of fitxers) {
      R.push(await text(f));
      R.push(await text(await new Paper(atzar(R.length)).escaneja('dors')));
    }
    return R;
  }, CAT);
  await c.deixa(await c.pdfDImatges('doble cara.pdf', imatges));
  await c.llegit();
  const resum = await c.text('.lectura');
  assert.match(resum, /6 fulls llegits/);
  assert.match(resum, /Pàgines sense caselles, que no he comptat: pàg\. 2/);
  await c.boto(/Passar 6 alumnes/).click();
  await dibuixat(c, 1);
  await c.p.keyboard.press('PageDown');
  await dibuixat(c, 3);
});

test('fulls inventats: es tria la prova, porten la clau i no es barregen amb els de debò', async (t) => {
  const c = await corrector(t);
  await c.p.getByText('Provar-ho amb fulls inventats').click();
  await c.p.locator('#sim-prova').selectOption(CAT);
  await c.p.locator('#sim-n').selectOption('5');
  await c.boto('Fer els fulls').click();
  await c.llegit();
  const resum = await c.text('.lectura');
  assert.match(resum, /equivocada sense avisar-te|S’ha equivocat sense avisar/);
  assert.match(resum, /Llengua catalana 2025-26/);
  assert.equal(await c.p.locator('.camp-grup').count(), 0);
  await c.boto(/Passar \d alumnes/).click();
  assert.match(await c.pas('Clau').innerText(), /oficial/);
  assert.match((await c.alumnes())[0], /Simulat \d/);
  assert.match(await c.text('.desat'), /inventats/i);
  assert.equal(await c.p.evaluate(() => localStorage.getItem('comp4eso-claus')), null);
  await llegeix(c, { id: MAT, n: 5, llavor: 4 });
  assert.match(
    await c.text('.lectura'),
    /Matemàtiques 2025-26/,
    'els de debò comencen una feina nova',
  );
});

test('en continuar una feina, es demana el PDF i la fila torna a quedar marcada', async (t) => {
  const c = await corrector(t, {
    memoria: { ...VETERA, 'comp4eso-claus': { [CT]: [...oficial(CT)] } },
  });
  const { fitxer } = await llegeix(c, { id: CT, n: 5, llavor: 4 });
  await c.boto(/Passar 5 alumnes/).click();
  await dibuixat(c, 1);
  await c.p.locator('.desat', { hasText: 'Desat' }).waitFor();
  await c.p.reload();
  await c.boto('Continuar').click();
  await c.deixa(fitxer);
  await dibuixat(c, 1);
  await c.p.locator('.marca').waitFor({ timeout: 60e3 });
  assert.match(await c.text('.respostes .nota'), /encerts/);
});

test('uns fulls que no són de cap prova coneguda es diuen, i es poden entrar a mà', async (t) => {
  const c = await corrector(t);
  const imatges = await c.p.evaluate(async () => {
    const { Paper, atzar } = await import('/comu/omr/paper.js');
    const R = [];
    for (let i = 0; i < 3; i++) {
      const p = new Paper(atzar(i));
      p.text(40, 40, 'Autorització de sortida', 6);
      const B = new Uint8Array(await (await p.escaneja('full')).arrayBuffer());
      R.push(btoa(B.reduce((s, x) => s + String.fromCharCode(x), '')));
    }
    return R;
  });
  await c.deixa(await c.pdfDImatges('sortida.pdf', imatges));
  await c.llegit();
  assert.match(await c.text('.lectura'), /No hi he trobat cap full de respostes/);
  await c.boto('Entrar jo les respostes').click();
  await c.p.locator('dialog').getByRole('button', { name: 'Matemàtiques 2025-26' }).click();
  await dibuixat(c, 1);
  await c.alumne('Ona', 'AB');
  assert.deepEqual(await c.alumnes(), ['1 Ona 2/32']);
});
