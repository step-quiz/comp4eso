// La clau: l'oficial, una d'enganxada, el fitxer .txt antic i el que passa quan n'hi ha dues que es contradiuen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAT, MAT, VETERA, corrector, oficial } from './ajudes.mjs';

const antic = (nom) => ({ nom, dades: readFileSync(new URL(`../antics/${nom}`, import.meta.url)) });
const recordades = (c) => c.p.evaluate(() => JSON.parse(localStorage.getItem('comp4eso-claus')));

test('l’oficial es posa amb un botó, i les notes surten a l’instant', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('Ona', oficial(MAT).replace(/^C/, 'A'));
  assert.match(await c.pas('Clau').innerText(), /posa l’oficial/);
  assert.equal(await c.text('.respostes .nota'), '');
  await c.pas('Clau').click();
  await c.boto('Fer servir la clau oficial').click();
  assert.match(await c.text('dialog'), /És la que hi ha posada/);
  await c.boto('Fet').click();
  assert.match(await c.pas('Clau').innerText(), /oficial 2025-26/);
  assert.match(await c.text('.respostes .nota'), /31 encerts · 97 %/);
  assert.match(await c.text('.casella.error'), /1\s+A\s+C/);
  assert.equal((await recordades(c))[MAT].join(''), oficial(MAT));
});

test('des de la pantalla d’inici es tria primer de quina prova és', async (t) => {
  const c = await corrector(t);
  await c.p.getByText('Posar la clau de respostes').click();
  assert.match(await c.text('dialog'), /De quina prova és\?/);
  await c.p.locator('.tria-nivell button', { hasText: 'Llengua catalana' }).click();
  await c.p.getByRole('tab', { name: 'Enganxar' }).click();
  const text = c.p.locator('dialog textarea');
  await text.fill('B C D D A D C C A B');
  assert.match(await c.text('.clau-entesa'), /No quadra amb les preguntes d’aquesta prova/);
  await text.fill(oficial(CAT).replace(/^B/, 'A'));
  assert.match(await c.text('.clau-entesa'), /He entès Llengua catalana 2025-26/);
  await c.boto('Posar aquesta clau').click();
  assert.match(await c.text('.clau-llista'), /Llengua catalana 2025-26\s+Completa/);
  assert.match(await c.text('.clau-llista'), /Matemàtiques 2025-26\s+Encara no hi ha res/);
  await c.boto('Fet').click();
  await c.aMa('Llengua catalana 2025-26');
  assert.match(await c.pas('Clau').innerText(), /completa/, 'la feina nova la pren');
});

test('teclejada, amb les tecles de cada pregunta', async (t) => {
  const c = await corrector(t);
  await c.aMa('Cientificotecnològica 2025-26');
  await c.pas('Clau').click();
  await c.p.getByRole('tab', { name: 'Teclejar' }).click();
  await c.p.keyboard.type('das');
  assert.deepEqual((await c.p.locator('.clau-zona .casella b').allInnerTexts()).slice(0, 4), [
    'C',
    'Av',
    'In',
    '·',
  ]);
  assert.match(await c.text('.clau-lletres'), /^Av\s+In/);
  await c.boto('Fet').click();
  assert.match(await c.pas('Clau').innerText(), /no és completa/);
});

test('el .txt de la versió anterior, deixat anar a l’inici, i una altra clau que el contradiu', async (t) => {
  const c = await corrector(t);
  await c.deixa(antic('mat_2025-26_clau_cb4eso.txt'));
  assert.match(await c.text('.avisos.breus'), /Clau posada: Matemàtiques 2025-26/);
  const text = antic('mat_2025-26_clau_cb4eso.txt').dades.toString();
  await c.deixa({ nom: 'nova.txt', dades: text.replace('=C,C', '=D,C') });
  assert.match(
    await c.text('dialog'),
    /No diu el mateix que la que tens posada: Matemàtiques 2025-26 \(pregunta 1\)/,
  );
  await c.boto('Quedar-me la que tinc').click();
  assert.equal((await recordades(c))[MAT][0], 'C');
  await c.deixa({ nom: 'nova.txt', dades: text.replace('=C,C', '=D,C') });
  await c.boto('Fer servir la del fitxer').click();
  assert.equal((await recordades(c))[MAT][0], 'D');
  await c.deixa({ nom: 'nova.txt', dades: text.replace('2025-26', '2031-32') });
  assert.match(await c.text('.avisos.fixos'), /2031-32, i aquesta prova encara no la tinc/);
});

test('la clau en Excel, la de l’aplicació i una de feta a mà', async (t) => {
  const c = await corrector(t, {
    memoria: { ...VETERA, 'comp4eso-claus': { [CAT]: [...oficial(CAT)] } },
  });
  await c.aMa('Llengua catalana 2025-26');
  await c.boto('Baixar').click();
  const d = await c.baixa(
    c.p.locator('dialog .files li', { hasText: /^Clau/ }).getByRole('button', { name: 'Excel' }),
  );
  assert.match(d.nom, /^clau_cat-2025-26_\d{4}-\d\d-\d\d\.xlsx$/);
  await c.p.keyboard.press('Escape');
  await c.p.evaluate(() => localStorage.setItem('comp4eso-claus', '{}'));
  await c.p.reload();
  await c.deixa(d);
  await c.p.locator('.avis', { hasText: 'Clau posada: Llengua catalana 2025-26' }).waitFor();
  assert.equal((await recordades(c))[CAT].join(''), oficial(CAT));

  const files = Array.from({ length: 32 }, (_, i) => [i + 1, oficial(MAT)[i]]);
  await c.deixa(await c.excel('mates.xlsx', [{ nom: 'Full 1', columnes: [{}, {}], files }]));
  await c.p.locator('.avis', { hasText: 'Clau posada: Matemàtiques 2025-26' }).waitFor();
  assert.equal((await recordades(c))[MAT].join(''), oficial(MAT));
});
