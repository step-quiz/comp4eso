// node --test proves/unitat/*.test.mjs     Entendre la clau: enganxada, d'un Excel o del .txt antic.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { deFiles, deText, deTxt, esLaOficial, serveixPer } from '../../js/clau.js';
import { examen, textDe } from '../../js/prova.js';

const [mat, cat, ct] = ['mat', 'cat', 'ct'].map((c) => examen(`${c} 2025-26`));
const escrita = (e) => e.clau.map((v, q) => textDe(e, v, q));

test('la clau seguida, amb espais o sense', () => {
  for (const e of [mat, cat, ct]) {
    assert.deepEqual(deText(e.clau.join(''), e), e.clau);
    assert.deepEqual(deText(escrita(e).join(' '), e), e.clau);
    assert.deepEqual(deText(escrita(e).join('\n'), e), e.clau);
  }
  assert.equal(deText('CCDC', mat), null);
  assert.equal(deText('hola què tal', mat), null);
});

test('la clau amb els números davant, i les que hi falten queden per entrar', () => {
  const amb = (sep) =>
    cat.items.map((it, q) => `${it.etiqueta}${sep}${escrita(cat)[q]}`).join('  ');
  assert.deepEqual(deText(amb('. '), cat), cat.clau);
  assert.deepEqual(deText(amb(') '), cat), cat.clau);
  const meitat = deText(
    mat.items
      .slice(0, 20)
      .map((it, q) => `${it.etiqueta}. ${mat.clau[q]}`)
      .join('\n'),
    mat,
  );
  assert.deepEqual(meitat.slice(0, 20), mat.clau.slice(0, 20));
  assert.ok(meitat.slice(20).every((v) => v === null));
});

test('una taula d’Excel, en files o en columnes, i copiada amb tabuladors', () => {
  const [numeros, valors] = [ct.items.map((it) => it.etiqueta), escrita(ct)];
  const files = [
    ['', ...numeros],
    ['Clau', ...valors],
  ];
  assert.deepEqual(deFiles(files, ct), ct.clau);
  assert.deepEqual(deFiles([['Títol'], ...numeros.map((n, q) => [n, valors[q]])], ct), ct.clau);
  assert.deepEqual(deText(files.map((f) => f.join('\t')).join('\n'), ct), ct.clau);
  assert.equal(
    deFiles(
      [
        ['Nom', 'Total'],
        ['Pere', '12'],
      ],
      ct,
    ),
    null,
  );
});

test('una clau sense nom només serveix per a la prova que té aquelles preguntes', () => {
  const files = (e) => [e.items.map((it) => it.etiqueta), escrita(e)];
  for (const e of [cat, ct]) assert.deepEqual(serveixPer(files(e)), [e]);
});

test('el .txt de la versió anterior', () => {
  const text = readFileSync(
    new URL('../antics/mat_2025-26_clau_cb4eso.txt', import.meta.url),
    'utf8',
  );
  const clau = deTxt(text);
  assert.equal(clau.examen, 'mat 2025-26');
  assert.ok(esLaOficial(mat, clau.respostes));
  assert.deepEqual(deTxt(text.replace(/EDICIO.*\n/, '')), clau); // els primers no deien l'edició
  assert.equal(deTxt('hola'), null);
  assert.throws(() => deTxt(text.replace('2025-26', '2031-32')), /2031-32/);
  assert.throws(() => deTxt(text.replace(',B,B', ',B')), /31 respostes.*32/);
  assert.equal(deTxt(text.replace('=C,', '=,')).respostes[0], null);
});
