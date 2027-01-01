// node --test proves/unitat/*.test.mjs     Desar tota la feina i tornar-la a obrir, i el que en treu el resum del centre.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afegeix, alumnes, nouAlumne, novaFeina, obreSeccio } from '../../comu/feina.js';
import { feinaDeLlibre, fullsDeFeina } from '../../js/fitxer.js';
import { examen } from '../../js/prova.js';
import { comparaAmb, notesDeLlibre, pctText, repartiment } from '../../js/resum-notes.js';

const CENTRE = { centre: 'Institut de Prova', curs: '2026-27' };
/** El que en llegeix l'Excel: tot és text. */
const llegit = (fulls) =>
  fulls.map(({ nom, columnes, files, ocult = false }) => ({
    nom,
    ocult,
    files: [...(ocult ? [] : [columnes.map((c) => c.titol)]), ...files].map((f) => f.map(String)),
  }));

function feina(id, clau = examen(id).clau) {
  const e = examen(id);
  const n = e.items.length;
  const R = [...e.clau];
  R[1] = '_';
  R[2] = '?';
  R[3] = null;
  const f = novaFeina('comp4eso', {
    nom: '4t A',
    clau: clau && { examen: id, respostes: clau },
    documents: [{ fitxers: ['4t A.pdf'], pagines: 3 }],
  });
  return afegeix(obreSeccio(f, id), id, [
    nouAlumne(n, {
      nom: 'Abad Puig, Carla',
      respostes: R,
      motius: R.map((_, q) => (q === 2 ? 4 : 0)),
      full: 2,
    }),
    nouAlumne(n, { nom: '', respostes: e.clau, full: 1 }),
    nouAlumne(n, { nom: 'Costa Mir, Pau' }),
  ]);
}

for (const id of ['mat 2025-26', 'cat 2025-26', 'ct 2025-26']) {
  test(`desar i tornar a obrir no perd res: ${id}`, () => {
    const f = feina(id);
    const { feina: g, avisos, centre } = feinaDeLlibre(llegit(fullsDeFeina(f, CENTRE)), 'f.xlsx');
    assert.deepEqual([avisos, centre], [[], 'Institut de Prova']);
    assert.deepEqual([g.activa, g.nom, g.creada], [id, '4t A', f.creada]);
    assert.deepEqual(g.clau, f.clau);
    assert.deepEqual(g.documents, f.documents);
    assert.deepEqual(alumnes(g), alumnes(f));
  });
}

test('si algú ordena les files a mà, els dubtes i el full van amb cada alumne', () => {
  const F = llegit(fullsDeFeina(feina('mat 2025-26'), CENTRE));
  const full = F.find((x) => x.nom === 'Respostes');
  full.files = [full.files[0], ...full.files.slice(1).reverse()];
  const [pau, sense, carla] = alumnes(feinaDeLlibre(F, 'f.xlsx').feina);
  assert.deepEqual(
    [pau.nom, pau.full, sense.full, carla.nom, carla.full],
    ['Costa Mir, Pau', null, 1, 'Abad Puig, Carla', 2],
  );
  assert.equal(carla.motius[2], 4);
});

test('el que no s’entén no s’inventa, i els fitxers d’una altra cosa es rebutgen dient per què', () => {
  const F = llegit(fullsDeFeina(feina('mat 2025-26'), CENTRE));
  F[0].files[1][2] = 'K';
  const r = feinaDeLlibre(F, 'f.xlsx');
  assert.equal(alumnes(r.feina)[0].respostes[0], null);
  assert.match(r.avisos[0], /una casella de f\.xlsx/);
  const meta = (nom, valor) => {
    const G = structuredClone(F);
    G.find((x) => x.nom === '_meta').files.find((m) => m[0] === nom)[1] = valor;
    return () => feinaDeLlibre(G, 'f.xlsx');
  };
  assert.throws(
    meta('EXAMEN', 'mat 2030-31'),
    /Matemàtiques 2030-31, i aquesta prova encara no la tinc/,
  );
  assert.throws(meta('EXAMEN', 'ct 2025-26'), /les preguntes no són les de Cientificotecnològica/);
  assert.throws(meta('PROVA', 'cangur'), /corrector del Cangur/);
  assert.equal(
    feinaDeLlibre(
      [
        {
          nom: 'Full 1',
          files: [
            ['Nom', '%'],
            ['Ona', '50'],
          ],
        },
      ],
      'f.xlsx',
    ),
    null,
  );
});

test('sense el full amagat, la prova es dedueix de les preguntes', () => {
  const F = llegit(fullsDeFeina(feina('cat 2025-26'), CENTRE)).filter((x) => x.nom !== '_meta');
  assert.equal(feinaDeLlibre(F, 'f.xlsx').feina.activa, 'cat 2025-26');
});

// ─── El resum del centre ─────────────────────────────────────────────
const taula = (...files) => [{ nom: 'Full 1', ocult: false, files: [['Nom', '%'], ...files] }];

test('el resum entén una feina sencera, i si no porta clau fa servir l’oficial', () => {
  const amb = notesDeLlibre(llegit(fullsDeFeina(feina('mat 2025-26'), CENTRE)), 'f.xlsx');
  assert.deepEqual(
    [amb.comp, amb.edicio, amb.grup, amb.curs, amb.avis],
    ['mat', '2025-26', '4t A', '2026-27', ''],
  );
  assert.deepEqual(
    amb.notes.map((n) => n.pct),
    [91, 100],
  );
  const sense = notesDeLlibre(llegit(fullsDeFeina(feina('mat 2025-26', null), CENTRE)), 'f.xlsx');
  assert.match(sense.avis, /oficial/);
  assert.deepEqual(sense.notes, amb.notes);
});

test('una taula feta a mà serveix, amb percentatges escrits de qualsevol manera', () => {
  const r = notesDeLlibre(
    taula(['Pere', '55,5 %'], ['Joan', '90'], ['% encerts', '70']),
    'eng_2026-27.xlsx',
  );
  assert.deepEqual([r.comp, r.edicio], ['eng', '2026-27']);
  assert.deepEqual(r.notes, [
    { nom: 'Pere', pct: 55.5 },
    { nom: 'Joan', pct: 90 },
  ]);
  const u = notesDeLlibre(taula(['Pere', '0.55'], ['Joan', '1']), 'x.xlsx');
  assert.deepEqual([u.comp, ...u.notes.map((n) => Math.round(n.pct))], [null, 55, 100]);
  assert.throws(() => notesDeLlibre([{ nom: 'a', files: [['Hola']] }], 'x.xlsx'), /«Nom» i «%»/);
});

test('un fitxer repetit es reconeix encara que tingui un altre nom o un altre ordre', () => {
  const f = (nom, comp, ...notes) => ({
    nom,
    comp,
    notes: notes.map(([n, pct]) => ({ nom: n, pct })),
  });
  const a = f('a', 'mat', ['Ona', 50], ['Pau', 60]);
  assert.equal(comparaAmb(f('b', 'mat', ['Pau', 60], ['ona', 50]), [a]).igualQue, a);
  assert.equal(comparaAmb(f('b', 'cat', ['Pau', 60], ['Ona', 50]), [a]).igualQue, null);
  const r = comparaAmb(f('b', 'mat', ['Pau', 61], ['Nil', 50]), [a]);
  assert.deepEqual([r.igualQue, r.comuns, r.amb], [null, ['Pau'], a]);
});

test('el repartiment per nivells, amb un decimal si cal', () => {
  const r = repartiment([49, 50, 66, 67, 83, 84, 99, 100].map((pct) => ({ pct })));
  assert.deepEqual(
    r.nivells.map((n) => [n.nivell.id, n.quants, pctText(n.pct)]),
    [
      ['NA', 1, '12,5 %'],
      ['AS', 2, '25 %'],
      ['AN', 2, '25 %'],
      ['AE', 3, '37,5 %'],
    ],
  );
});
