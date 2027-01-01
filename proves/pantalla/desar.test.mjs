// Que no es perdi res: el fitxer de la feina i els de la versió anterior.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAT, MAT, VETERA, corrector, oficial } from './ajudes.mjs';

const antic = (nom) => ({ nom, dades: readFileSync(new URL(`../antics/${nom}`, import.meta.url)) });

test('tota la feina en un fitxer, i tornar-la a obrir en un altre ordinador', async (t) => {
  const c = await corrector(t);
  await c.aMa('Llengua catalana 2025-26', '4t A');
  await c.alumne('Șerban Łukasz', oficial(CAT));
  await c.p.keyboard.press('Enter');
  await c.alumne('', 'AB_?');
  await c.clauOficial();
  await c.boto('Baixar').click();
  await c.p.locator('#baixar-centre').fill('Institut de Prova');
  const d = await c.baixa(
    c.p.locator('dialog .files li', { hasText: 'Tota la feina' }).getByRole('button'),
  );
  assert.match(d.nom, /^feina_cat-2025-26_4t-A_\d{4}-\d\d-\d\d\.xlsx$/);

  const altre = await corrector(t);
  await altre.deixa(d);
  await altre.p.locator('.casella.ara').waitFor();
  assert.equal(await altre.text('.subtitol'), 'Llengua catalana 2025-26 · 4t A');
  assert.deepEqual(await altre.alumnes(), ['1 Șerban Łukasz', '2 sense nom 4/44']);
  assert.match(await altre.pas('Clau').innerText(), /oficial/);
  await altre.boto('Baixar').click();
  assert.equal(await altre.p.locator('#baixar-centre').inputValue(), 'Institut de Prova');
});

test('un fitxer d’una altra prova no toca la feina oberta fins que s’accepta', async (t) => {
  const c = await corrector(t, {
    memoria: { 'comp4eso-desar': false, 'comp4eso-tecles-vistes': true },
  });
  await c.aMa('Matemàtiques 2025-26', '4t A');
  await c.alumne('Ona', 'ABC');
  await c.deixa(antic('cat_2025-26_respostes_cb4eso.xlsx'));
  assert.match(await c.text('.pregunta'), /Aquesta feina no està desada/);
  await c.boto('Continuar amb ella').click();
  await c.respira();
  assert.equal(await c.text('.subtitol'), 'Matemàtiques 2025-26 · 4t A');
  assert.deepEqual(await c.alumnes(), ['1 Ona 3/32']);
  await c.boto('Baixar').click();
  assert.equal(await c.p.locator('#baixar-centre').inputValue(), '', 'ni el centre');
});

test('s’obren les respostes desades amb la versió anterior, amb dubtes i sense', async (t) => {
  const c = await corrector(t);
  await c.deixa(antic('mat_2025-26_respostes_cb4eso.xlsx'));
  await c.p.locator('.casella.ara').waitFor();
  assert.equal(await c.text('.subtitol'), 'Matemàtiques 2025-26');
  assert.deepEqual(await c.alumnes(), [
    '1 Abad Puig, Carla 2',
    '2 sense nom 31/32',
    '3 Costa Mir, Pau',
  ]);
  assert.equal((await c.caselles()).join(''), oficial(MAT));
  await c.p.locator('.alumnes li button').nth(1).click();
  assert.equal((await c.caselles()).join(''), 'CCDCADABADBCDACACBAADCBBB_D_DAB·');

  await c.deixa(antic('ct_2025-26_respostes_cb4eso.xlsx'));
  await c.p.locator('.subtitol', { hasText: 'Cientificotecnològica' }).waitFor();
  assert.deepEqual((await c.caselles()).slice(0, 6), ['A', 'Av', 'In', 'In', 'Av', 'C']);
  await c.deixa(antic('cat_2025-26_respostes_cb4eso.xlsx'));
  await c.p.locator('.subtitol', { hasText: 'Llengua catalana' }).waitFor();
  assert.deepEqual((await c.caselles()).slice(12, 18), ['C', 'V', 'F', 'V', 'F', 'C']);
});

test('els fitxers que no toquen es rebutgen dient on van', async (t) => {
  const c = await corrector(t);
  await c.deixa(antic('mat_2025-26_resultats_cb4eso.xlsx'));
  assert.match(await c.text('.avisos.fixos'), /és un fitxer de resultats.*Resum del centre/s);
  await c.deixa(
    await c.excel('compra.xlsx', [{ nom: 'Full 1', columnes: [{ titol: 'Pa' }], files: [['2']] }]),
  );
  await c.p.locator('.avis', { hasText: 'compra.xlsx' }).waitFor();
  assert.match(await c.text('.avisos.fixos'), /no hi trobo ni respostes ni cap clau/);
  assert.equal(await c.p.locator('.casella').count(), 0);
});

test('si el fitxer porta una altra clau, pregunta quina val', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('Ona', oficial(MAT));
  await c.clauOficial();
  await c.boto('Baixar').click();
  const d = await c.baixa(
    c.p.locator('dialog .files li', { hasText: 'Tota la feina' }).getByRole('button'),
  );
  const seva = oficial(MAT).replace(/^C/, 'B');
  const altre = await corrector(t, {
    memoria: { ...VETERA, 'comp4eso-claus': { [MAT]: [...seva] } },
  });
  await altre.deixa(d);
  assert.match(await altre.text('.pregunta'), /Matemàtiques 2025-26 \(pregunta 1\)/);
  await altre.boto('Quedar-me la que tinc').click();
  assert.match(await altre.text('.respostes .nota'), /31 encerts/);
});
