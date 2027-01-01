// Que ningú hagi tocat comu/ en un sol repositori: vegeu comu/eines/empremta.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REPOSITORIS, calcula, delRepositori, desada, diferents } from '../eines/empremta.mjs';

test('els fitxers de comu/ són els que diu empremta.json', () => {
  const canviats = diferents(calcula(), desada().fitxers);
  const que = `Han canviat ${canviats.join(', ')}. Si és volgut: node comu/eines/empremta.mjs --fes, i copia comu/ a l’altre repositori.`;
  assert.deepEqual(canviats, [], que);
});

for (const nom of REPOSITORIS) {
  test(`la mateixa versió de comu/ és igual a step-quiz/${nom}`, async (t) => {
    const altra = await delRepositori(nom);
    if (!altra) return t.skip('sense connexió, o encara no té comu/');
    const aqui = desada();
    if (altra.versio !== aqui.versio) {
      return t.diagnostic(`allà hi ha la versió ${altra.versio} i aquí la ${aqui.versio}`);
    }
    assert.deepEqual(diferents(aqui.fitxers, altra.fitxers), []);
  });
}
