// Entrar les respostes a mà: triar la prova, les tecles de cada tipus de pregunta, els noms i la llista de classe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAT, corrector, oficial } from './ajudes.mjs';

test('el primer dia: tria la prova i el grup, pregunta si es desa i ensenya les tecles, un sol cop', async (t) => {
  const c = await corrector(t, { memoria: {} });
  assert.match(await c.text('.inici'), /La prova del 2026-27 hi serà quan l’Agència la publiqui/);
  await c.aMa('Matemàtiques 2025-26', '4t B');
  await c.p.locator('#fitxa-nom').fill('Ona Vila');
  await c.p.keyboard.press('Enter');
  await c.boto('Sí, desa-la sola').click();
  assert.match(await c.text('dialog'), /Amb quines tecles s’escriu/);
  assert.doesNotMatch(
    await c.p.locator('.tecles-grans').first().innerText(),
    /E/,
    'aquí no hi ha cap pregunta amb la E',
  );
  await c.boto('Som-hi').click();
  await c.p.keyboard.type('asdfu');
  assert.deepEqual((await c.caselles()).slice(0, 6), ['A', 'B', 'C', 'D', '_', '·']);
  assert.equal(await c.text('.subtitol'), 'Matemàtiques 2025-26 · 4t B');
  await c.boto('Alumne').click();
  await c.alumne('Pau Roca', 'A');
  assert.equal(await c.p.locator('dialog').count(), 0);
});

test('a les preguntes de dues caselles es veu quina tecla és cada una, i la V i la F també valen', async (t) => {
  const c = await corrector(t);
  await c.aMa('Llengua catalana 2025-26');
  await c.alumne('Ona Vila', 'A'.repeat(13));
  assert.match(await c.text('.context'), /Pregunta 14\.1\s+A\s+V\s+S\s+F/);
  await c.p.keyboard.type('asvf'); // 14.1–14.4
  assert.deepEqual((await c.caselles()).slice(13, 18), ['V', 'F', 'V', 'F', '·']);
  assert.match(await c.text('.context'), /Pregunta 15/);
  await c.p.keyboard.type('v'); // aquí ja no és cap tecla
  await c.p.keyboard.type('f');
  assert.deepEqual((await c.caselles()).slice(17, 19), ['D', '·']);
  await c.p.locator('.casella').nth(13).click();
  await c.p.keyboard.type('d'); // la tercera opció no existeix
  assert.equal((await c.caselles())[13], 'V');
  assert.match(await c.text('.avisos.breus'), /només té 2 opcions/);
});

test('a la científica surt el que diu cada casella, i en una tauleta els botons canvien amb la pregunta', async (t) => {
  const c = await corrector(t, {
    pantalla: { width: 1024, height: 700 },
    opcions: { hasTouch: true, isMobile: true },
  });
  await c.aMa('Cientificotecnològica 2025-26');
  await c.p.locator('#fitxa-nom').fill('Ona');
  await c.boto('Començar ↵').tap();
  const botons = () =>
    c.p
      .locator('.teclat-dits button:not(:disabled)')
      .allInnerTexts()
      .then((v) => v.slice(0, -1).join(' '));
  assert.equal(await botons(), 'A B C D — ?');
  await c.boto('C').tap();
  assert.equal(await botons(), 'Av In — ?');
  await c.boto('In').tap();
  await c.boto('Av').tap();
  assert.deepEqual((await c.caselles()).slice(0, 4), ['C', 'In', 'Av', '·']);
});

test('amb la llista de classe, el nom es proposa sol i no es repeteix ningú', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.boto('Cancel·lar').click();
  await c.boto('Llista…').click();
  await c.p
    .locator('dialog textarea')
    .fill('Núm.\tCognoms\tNom\n1\tAbad Puig\tCarla\n2\tBosch\tÀngels\n3\tCosta\tPau');
  assert.match(await c.text('.resum-llista'), /3 alumnes/);
  await c.boto('Posar-los').click();
  assert.deepEqual(await c.alumnes(), ['1 Abad Puig Carla —', '2 Bosch Àngels —', '3 Costa Pau —']);

  await c.boto('Alumne').click();
  assert.equal(await c.p.locator('#fitxa-nom').inputValue(), 'Abad Puig Carla');
  await c.p.keyboard.press('Enter');
  await c.p.keyboard.type('a');
  await c.boto('Alumne').click();
  assert.equal(await c.p.locator('#fitxa-nom').inputValue(), 'Bosch Àngels');
  await c.p.locator('#fitxa-nom').fill('costa, pau'); // escrit d'una altra manera, però és el mateix
  assert.match(await c.text('.fitxa'), /És a la llista/);
  await c.p.keyboard.press('Enter');
  await c.p.keyboard.type('s');
  assert.equal((await c.alumnes()).length, 3);

  await c.boto('Alumne').click();
  await c.p.locator('#fitxa-nom').fill('Costa Pau');
  assert.match(await c.text('.fitxa'), /ja hi és, amb 1 resposta/);
  await c.p.keyboard.press('Enter');
  assert.equal((await c.alumnes()).length, 3, 'no el repeteix');
});

test('els alumnes sense nom es diuen pel lloc que ocupen, i el nom es pot posar després', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('', oficial(MAT));
  await c.p.keyboard.press('Enter');
  await c.alumne('', 'ABC');
  assert.deepEqual(await c.alumnes(), ['1 sense nom', '2 sense nom 3/32']);
  await c.boto('Posar 2 noms').click();
  const camps = c.p.locator('.fila-nom input');
  await camps.first().fill('Ona Vila');
  await camps.first().press('Enter');
  await c.p.keyboard.type('ona vila');
  assert.match(await c.text('.finestra-noms'), /Aquest nom surt en més d’un full/);
  await camps.nth(1).fill('Pau Roca');
  await c.boto('Fet').click();
  assert.deepEqual(await c.alumnes(), ['1 Ona Vila', '2 Pau Roca 3/32']);
  assert.equal(await c.boto(/Posar \d+ nom/).count(), 0);
  await c.p.keyboard.press('Control+z');
  assert.equal((await c.alumnes())[0], '1 sense nom', 'es desfan tots alhora');
});
