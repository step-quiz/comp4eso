// Els resultats per alumne i per pregunta, i els documents que es baixen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CT, MAT, VETERA, corrector, oficial } from './ajudes.mjs';

const canvia = (text, canvis) => [...text].map((v, q) => canvis[q] ?? v).join('');
/** Tres alumnes de matemàtiques: 32, 24 i 15 encerts, i un que només és a la llista. */
async function grup(t, memoria = {}) {
  const c = await corrector(t, {
    memoria: { ...VETERA, 'comp4eso-claus': { [MAT]: [...oficial(MAT)] }, ...memoria },
  });
  await c.aMa('Matemàtiques 2025-26', '4t A');
  const entra = async (nom, text) => {
    await c.alumne(nom, text);
    await c.boto('Alumne').click();
  };
  await entra('Abad, Carla', oficial(MAT));
  await entra(
    'Bosch, Pau',
    canvia(oficial(MAT), Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map((q) => [q, '_']))),
  );
  await c.alumne(
    'Costa, Ona',
    canvia(
      oficial(MAT),
      Object.fromEntries(Array.from({ length: 17 }, (_, q) => [q, q ? '?' : 'A'])),
    ),
  );
  return c;
}
const document = (c, nom, format) =>
  c.baixa(c.p.locator('dialog .files li', { hasText: nom }).getByRole('button', { name: format }));

test('la taula d’alumnes i la de preguntes', async (t) => {
  const c = await grup(t);
  await c.pas('Resultats').click();
  const files = () =>
    c.p
      .locator('.resultats tbody tr')
      .evaluateAll((v) => v.map((f) => [...f.cells].map((x) => x.innerText.trim()).join(' | ')));
  assert.deepEqual(await files(), [
    '1 | Abad, Carla | 8 | 5 | 8 | 11 | 32 | 100 % | Alt | 0 | 0 | 0',
    '2 | Bosch, Pau | 0 | 5 | 8 | 11 | 24 | 75 % | Mitjà-alt | 0 | 8 | 0',
    '3 | Costa, Ona | 0 | 0 | 4 | 11 | 15 | 47 % | Baix | 1 | 0 | 16',
  ]);
  assert.match(
    await c.text('.finestra-resultats .resum'),
    /3 alumnes · mitjana 74 % · nivell baix 1, mitjà-baix 0, mitjà-alt 1, alt 1/,
  );
  await c.p.getByRole('tab', { name: /Preguntes/ }).click();
  const P = await files();
  assert.equal(P.length, 32);
  assert.equal(P[0], '1 | Act. 1 | Sentit numèric | C | 33 % | A: 1 (33 %) | 1 (33 %) | —');
  assert.equal(P.at(-1), '32 | Act. 4 | Sentit estocàstic | B | 100 % | — | — | —');
  await c.p.getByRole('button', { name: /^% encerts/ }).click();
  assert.match((await files())[0], /100 %/);
  await c.p.locator('.resultats tbody tr').first().click();
  assert.equal(await c.p.locator('dialog[open]').count(), 1, 'una pregunta no porta enlloc');
  await c.p.getByRole('tab', { name: /Alumnes/ }).click();
  await c.p.getByRole('button', { name: '2', exact: true }).click();
  assert.match(await c.text('.respostes h2'), /Bosch, Pau/);
});

test('sense clau, el pas dels resultats porta a posar-la', async (t) => {
  const c = await corrector(t);
  await c.aMa();
  await c.alumne('Ona', oficial(MAT));
  await c.pas('Resultats').click();
  assert.match(await c.text('dialog'), /Clau de respostes/);
});

test('els informes demanen el nom del centre, i surten en Word i en PDF', async (t) => {
  const c = await grup(t);
  await c.boto('Baixar').click();
  const informes = c.p.locator('dialog .files li', { hasText: 'Informes per a les famílies' });
  assert.match(await informes.innerText(), /Escriu a dalt el nom del centre/);
  assert.equal(await informes.getByRole('button').count(), 0);
  await c.p.locator('#baixar-centre').fill('Institut «Prova» & Cia');
  assert.match(await informes.innerText(), /Un full per alumne: 3/);

  const word = await document(c, 'Informes', 'Word');
  assert.match(word.nom, /^informes_mat-2025-26_4t-A_\d{4}-\d\d-\d\d\.docx$/);
  const { fitxers, text, pagines } = await c.p.evaluate(async (b64) => {
    // un .docx és un ZIP: es descomprimeix cada fitxer i es comprova que l'XML és correcte
    const B = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0));
    const v = new DataView(B.buffer);
    const { crc32 } = await import('/js/zip.js');
    const F = {};
    for (let i = 0; v.getUint32(i, true) === 0x04034b50;) {
      const [mida, n] = [v.getUint32(i + 18, true), v.getUint16(i + 26, true)];
      const nom = new TextDecoder().decode(B.subarray(i + 30, i + 30 + n));
      const cos = B.subarray(i + 30 + n, i + 30 + n + mida);
      const flux = new Blob([cos]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const dades = new Uint8Array(await new Response(flux).arrayBuffer());
      if (crc32(dades) !== v.getUint32(i + 14, true)) throw new Error(`CRC de ${nom}`);
      F[nom] = new TextDecoder().decode(dades);
      i += 30 + n + mida;
    }
    const D = new DOMParser();
    for (const [nom, xml] of Object.entries(F))
      if (D.parseFromString(xml, 'text/xml').querySelector('parsererror')) throw new Error(nom);
    const doc = D.parseFromString(F['word/document.xml'], 'text/xml');
    const P = [...doc.getElementsByTagName('w:p')].map((p) => p.textContent).filter(Boolean);
    return {
      fitxers: Object.keys(F),
      text: P.join('\n'),
      pagines: doc.getElementsByTagName('w:pageBreakBefore').length + 1,
    };
  }, word.dades.toString('base64'));
  assert.ok(fitxers.includes('word/styles.xml'));
  assert.equal(pagines, 3);
  assert.match(text, /4t d’ESO · Institut «Prova» & Cia/);
  assert.match(text, /Alumne\/a: Costa, Ona/);
  assert.match(text, /L’alumne\/a no assoleix la competència matemàtica\./);
  assert.match(
    text,
    /\* Convé reforçar aquest sentit\.\nEls nivells d’assoliment els calcula el centre educatiu\./,
  );

  const pdf = await document(c, 'Informes', 'PDF');
  assert.equal(pdf.dades.subarray(0, 5).toString(), '%PDF-');
  assert.equal(pdf.dades.toString('latin1').match(/\/Type \/Page\b/g).length, 3);
});

test('els Excel de resultats i d’estadística porten el que diuen', async (t) => {
  const c = await grup(t);
  await c.boto('Baixar').click();
  const L = await c.llibre(await document(c, /^Resultats/, 'Excel'));
  assert.deepEqual(
    L.map((x) => [x.nom, x.ocult]),
    [
      ['Resultats', false],
      ['Detall', false],
      ['_meta', true],
    ],
  );
  assert.deepEqual(L[0].files[0].slice(0, 9), [
    'Núm.',
    'Nom',
    'Act. 1 /8',
    'Act. 2 /5',
    'Act. 3 /8',
    'Act. 4 /11',
    'Encerts /32',
    '%',
    'Nivell',
  ]);
  const pau = ['Bosch, Pau', '0', '5', '8', '11', '24', '75', 'Mitjà-alt'];
  assert.deepEqual(L[0].files[2].slice(1, 9), pau);
  assert.deepEqual(L[1].files[3].slice(0, 4), ['Costa, Ona', 'A', '?', '?']);
  assert.deepEqual(L[1].files[4].slice(0, 3), ['Clau', 'C', 'C']);
  assert.ok(L[2].files.some(([k, v]) => k === 'EXAMEN' && v === MAT));
  const pdf = await document(c, /^Resultats/, 'PDF');
  assert.match(pdf.nom, /^resultats_mat-2025-26_4t-A_/);

  const E = await c.llibre(await document(c, 'Estadística', 'Excel'));
  assert.deepEqual(E[0].files[1].slice(0, 6), [
    '1',
    'Act. 1',
    'Sentit numèric',
    'C',
    '33',
    'A: 1 (33 %)',
  ]);
  assert.equal(E[0].files.length, 33);
  assert.match((await document(c, 'Estadística', 'PDF')).nom, /^estadistica_mat-2025-26_4t-A_/);
});

test('el grup es pot canviar en baixar, i el curs escrit es recorda aquell any', async (t) => {
  const c = await grup(t);
  await c.boto('Baixar').click();
  await c.p.locator('#baixar-grup').fill('4t Z');
  await c.p.locator('#baixar-curs').fill('2025-26');
  assert.equal(await c.text('.subtitol'), 'Matemàtiques 2025-26 · 4t Z');
  await c.p.keyboard.press('Escape');
  await c.boto('Baixar').click();
  assert.equal(await c.p.locator('#baixar-curs').inputValue(), '2025-26');
});

test('a les preguntes d’una paraula, l’error més triat es diu amb la paraula', async (t) => {
  const c = await corrector(t, {
    memoria: { ...VETERA, 'comp4eso-claus': { [CT]: [...oficial(CT)] } },
  });
  await c.aMa('Cientificotecnològica 2025-26');
  await c.alumne('Ona', canvia(oficial(CT), { 1: 'B' }));
  await c.pas('Resultats').click();
  await c.p.getByRole('tab', { name: /Preguntes/ }).click();
  const primera = await c.p.locator('.resultats tbody tr').first().innerText();
  assert.match(
    primera.replace(/\s+/g, ' '),
    /2\.1 Act\. 1 Plantejar i desenvolupar projectes tecnològics Av 0 % In: 1 \(100 %\)/,
  );
});
