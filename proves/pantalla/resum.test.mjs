// El resum del centre: ajuntar els resultats de tots els grups sense comptar ningú dues vegades.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APARELLS, defectes } from '../../comu/proves/ajudes.mjs';
import { corrector } from './ajudes.mjs';

const antic = (nom) => ({ nom, dades: readFileSync(new URL(`../antics/${nom}`, import.meta.url)) });
const taula = (c, nom, ...files) =>
  c.excel(nom, [{ nom: 'Full 1', columnes: [{ titol: 'Nom' }, { titol: '%' }], files }]);
const files = (c) =>
  c.p
    .locator('.taula-resum tr')
    .evaluateAll((v) => v.map((f) => [...f.cells].map((x) => x.innerText).join(' | ')));

test('s’hi arriba des de l’inici, i ajunta fitxers nous i vells de totes les competències', async (t) => {
  const c = await corrector(t);
  await c.p.getByText('Resum del centre').click();
  await c.p.waitForURL(/resum\.html$/);
  await c.deixa(
    antic('mat_2025-26_resultats_cb4eso.xlsx'),
    antic('cat_2025-26_respostes_cb4eso.xlsx'),
  );
  await c.p.locator('.files li').nth(1).waitFor();
  assert.match(
    await c.p.locator('.files li').first().innerText(),
    /Competència matemàtica · Prova del 2025-26 · 3 alumnes/,
  );
  assert.match(
    await c.p.locator('.files li').nth(1).innerText(),
    /No portava la clau sencera: he fet servir l’oficial/,
  );
  const [cap, cat, mat] = await files(c);
  assert.match(cap, /^20\d\d-\d\d \| Alumnes \| BAIXA \| MITJANA-BAIXA \| MITJANA-ALTA \| ALTA$/);
  assert.equal(cat, 'Llengua catalana | 2 | 0 % | 0 % | 0 % | 100 %');
  assert.equal(mat, 'Competència matemàtica | 3 | 0 % | 0 % | 0 % | 100 %');
  await c.p.locator('.capcalera .titol').click();
  await c.p.locator('.inici', { hasText: 'Deixa aquí els fulls' }).waitFor();
});

test('un fitxer repetit no compta dues vegades, i els alumnes que surten a dos llocs es diuen', async (t) => {
  const c = await corrector(t, { ruta: '/resum.html' });
  const vell = antic('mat_2025-26_resultats_cb4eso.xlsx');
  await c.deixa(vell, { ...vell, nom: 'mat (1).xlsx' });
  const segon = c.p.locator('.files li').nth(1);
  assert.match(
    await segon.innerText(),
    /És igual que mat_2025-26_resultats_cb4eso\.xlsx: no el compto/,
  );
  assert.match((await files(c))[1], /\| 3 \|/);
  await segon.getByRole('button', { name: 'Comptar-lo igualment' }).click();
  assert.match((await files(c))[1], /\| 6 \|/);
  await segon.getByRole('button', { name: /^Treure/ }).click();
  await c.deixa(await taula(c, 'mat_2025-26_B.xlsx', ['Costa Mir, Pau', 30], ['Nou, Alumne', 90]));
  await c.p.locator('.files li').nth(1).waitFor();
  assert.match(
    await c.p.locator('.files li').nth(1).innerText(),
    /1 alumne també surt a mat_2025-26_resultats_cb4eso\.xlsx: Costa Mir, Pau/,
  );
});

test('d’un fitxer que no diu què és, es tria; i un que no serveix, es diu', async (t) => {
  const c = await corrector(t, { ruta: '/resum.html' });
  await c.deixa(await taula(c, 'llista.xlsx', ['Ona', 45], ['Pau', 70]), {
    nom: 'foto.png',
    dades: 'x',
  });
  await c.p.locator('.files li').nth(1).waitFor();
  assert.match(await c.text('.files'), /No sé de quina competència és/);
  assert.match(await c.text('.files'), /foto\.png\s+No és cap Excel/);
  assert.equal(await c.p.locator('.taula-resum').count(), 0);
  await c.p.locator('.files select').selectOption('eng');
  assert.equal((await files(c))[1], 'Llengua anglesa | 2 | 50 % | 0 % | 50 % | 0 %');
  await c.p.locator('#curs').fill('Curs 26-27');
  assert.match((await files(c))[0], /^Curs 26-27/);
  const d = await c.baixa(c.boto('Baixar la imatge'));
  assert.match(d.nom, /^resum-de-nivells_Curs-26-27_.*\.png$/);
  assert.equal(d.dades.subarray(1, 4).toString(), 'PNG');
  await c.boto('Treure’ls tots').click();
  await c.boto('Treure’ls').click();
  assert.equal(await c.p.locator('.files li').count(), 0);
});

test('proves de dues edicions no es barregen sense dir-ho', async (t) => {
  const c = await corrector(t, { ruta: '/resum.html' });
  await c.deixa(
    await taula(c, 'mat_2025-26.xlsx', ['Ona', 45]),
    await taula(c, 'mat_2026-27.xlsx', ['Pau', 70]),
  );
  await c.p.locator('.files li').nth(1).waitFor();
  assert.match(await c.text('.avisos-resultats'), /barrejades proves del 2025-26 i 2026-27/);
});

for (const [aparell, opcions] of Object.entries(APARELLS)) {
  test(`tot hi cap i es llegeix al resum: ${aparell}`, async (t) => {
    const c = await corrector(t, { ruta: '/resum.html', ...opcions });
    assert.deepEqual(await defectes(c.p), []);
    await c.deixa(
      antic('mat_2025-26_resultats_cb4eso.xlsx'),
      await taula(c, 'x.xlsx', ['Ona', 45]),
    );
    await c.p.locator('.files li').nth(1).waitFor();
    assert.deepEqual(await defectes(c.p), []);
  });
}
