// Que tot hi càpiga i es pugui llegir, a l'ordinador i a la tauleta, a les tres proves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { APARELLS, defectes } from '../../comu/proves/ajudes.mjs';
import { examen } from '../../js/prova.js';
import { CAT, CT, MAT, VETERA, corrector, oficial } from './ajudes.mjs';

const NOM = 'Maria dels Àngels Fernández de la Vega i Puigdollers';
const CLAUS = Object.fromEntries([MAT, CAT, CT].map((id) => [id, [...oficial(id)]]));

for (const [aparell, opcions] of Object.entries(APARELLS)) {
  for (const id of [CAT, CT, MAT]) {
    test(`tot hi cap i es llegeix: ${aparell}, ${id}`, async (t) => {
      const memoria = { ...VETERA, 'comp4eso-claus': CLAUS };
      const c = await corrector(t, { memoria, ...opcions });
      const mira = async (on) => assert.deepEqual(await defectes(c.p), [], on);
      await mira('inici');
      await c.p.getByText('Entrar les respostes a mà').click();
      await mira('tria de la prova');
      await c.p.locator('#grup-nou').fill('4t A');
      await c.p
        .locator('dialog')
        .getByRole('button', { name: examen(id).nom })
        .click();
      await mira('fitxa');
      await c.alumne(NOM, oficial(id).slice(0, -1));
      await mira('a mig entrar');
      await c.p.keyboard.type(oficial(id).at(-1) === 'B' ? 'a' : 's');
      await mira('complet');
      assert.match(await c.text('.respostes h2'), new RegExp(NOM), 'el nom es veu sencer');
      // totes les caselles es veuen sense desplaçar res
      const cap = await c.p
        .locator('.graella')
        .evaluate((g) => g.scrollHeight <= g.clientHeight + 1);
      assert.ok(cap, 'la graella hi cap sencera');
      for (const [nom, obre] of [
        ['ajuda', () => c.boto(/Ajuda/).click()],
        ['baixar', () => c.boto('Baixar').click()],
        ['clau', () => c.pas('Clau').click()],
        ['resultats', () => c.pas('Resultats').click()],
      ]) {
        await obre();
        await c.respira(60);
        await mira(nom);
        if (nom === 'clau') {
          await c.p.getByRole('tab', { name: 'Teclejar' }).click();
          await mira('clau teclejada');
        }
        if (nom === 'resultats') {
          await c.p.getByRole('tab', { name: /Preguntes/ }).click();
          await mira('preguntes');
        }
        await c.p.keyboard.press('Escape');
      }
    });
  }
}

test('amb els fulls al costat també hi cap tot, i el nom de la prova no es talla', async (t) => {
  const c = await corrector(t, { pantalla: { width: 1366, height: 640 } });
  const { fitxer } = await c.pdf('grup.pdf', [{ id: CAT, n: 5, llavor: 4 }]);
  await c.deixa(fitxer);
  await c.llegit();
  assert.deepEqual(await defectes(c.p), []);
  await c.boto('Posar els noms').click();
  assert.deepEqual(await defectes(c.p), []);
  await c.boto('Fet').click();
  await c.p.locator('.camp-grup').fill('4t A');
  await c.boto(/Passar 5 alumnes/).click();
  await c.p.locator('.visor[data-dibuixat="1"]').waitFor();
  assert.deepEqual(await defectes(c.p), []);
  assert.ok(await c.p.locator('.graella').evaluate((g) => g.scrollHeight <= g.clientHeight + 1));
  assert.ok(await c.p.locator('.subtitol').evaluate((s) => s.scrollWidth <= s.clientWidth + 1));
});
