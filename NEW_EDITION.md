# NEW_EDITION.md — Adding a test edition

Audience: a Claude instance with no prior context. Goal: make a newly published test of the *avaluació de final d'etapa* of 4t d'ESO available in the
corrector by editing files in `data/` only.

## State

- 2025-26: `cat`, `mat` and `ct` complete, key included (transcribed twice from the official PDFs in December 2026).
- 2026-27: the three files exist and are empty (`export default []`): status *pendent*. The start screen says that the test will arrive. The test is
  sat on 15 and 16 April 2027 and is sample-based; the other schools can only use it once the Agency releases it. **Never fill a file from memory,
  from secondary sources or from last year's values.**
- The owner also wants Spanish and English, from 2026-27 on: see *A new competence*.

## Sources

<https://ape.gencat.cat/ca/avaluacions/final-etapa/secundaria> → «Proves alliberades», or its page per year (`…/per-anys/proves-2025-2026`). Two PDFs per competence:

1. *Descripció general de la prova, especificacions dels ítems i clau de respostes* (one PDF for all the languages): item table, skills, key.
2. *Full de respostes* (`FR-A4S-YY-*.pdf`): the row labels (`14.1`, `18.3`…) and what is printed next to each box.

The key is printed as a **picture**: text extraction returns nothing for it. Render the page and read it twice, independently.

## Data format

```js
import { abcd, abcde, bin, vf } from './peces.js';

export default [
  {
    nom: 'Act. 1 · L’Hidrogen Verd',        // as printed on the sheet
    curt: 'Act. 1',                         // for the narrow grid and the results table
    color: '#7a3090',                       // background of its title, with white text: contrast ≥ 4.5
    items: [...abcd(1), ...bin('2.1', '2.4', 'Avantatge', 'Inconvenient'), ...abcd(3)],   // in the order of the sheet, top to bottom, left to right
    habilitats: 'DC1 DC2 DC2 DC2 DC2 DC3',  // one code per item, in the same order
    clau: 'A Av In In Av C',                // one answer per item, as printed; or all of them as box letters. Omit it in every block until published
  },
];
```

| Item | Boxes | Written in the key as |
| --- | --- | --- |
| `abcd(11, 13)` | a b c d | `A`–`D` |
| `abcde('18.1', '18.4')` | A–E | `A`–`E` |
| `vf('14.1', '14.4')` | V F | `V` `F` |
| `bin('2.1', '2.4', 'Avantatge', 'Inconvenient')` | two words | first two letters or the whole word: `Av` `In` |

Skill codes: `mat` `NUM EiM ALG EST` · `cat` `LOI RID III RVC` · `ct` `DC1`–`DC4`. Names and column titles are in `COMPETENCIES`, in `data/edicions.js`. If the evaluation
framework changes them, they have to become part of each edition.

## Procedure

1. Get both PDFs of the competence.
2. Fill in `data/{comp}-YYYY-YY.js` and update its header comment.
3. `node tools/check-data.mjs`. It proves that items, skills and key agree with each other, not that they are right: compare its blocks, skill totals and key with the PDF.
4. `node --test "proves/unitat/*.test.mjs" proves/omr/logica.test.mjs`. Add the new key to the test of the official keys in `proves/unitat/dades.test.mjs`.
5. In a browser: «Provar-ho amb fulls inventats» with the new test draws the sheet from the data, so labels, blocks and boxes can be compared with the PDF at a glance.
   Then drop the official blank *Full de respostes* PDF: it must say the right test, one sheet, every answer blank, no doubts.
6. Run every test, update *State* above and deliver.

Adding a further edition: copy an empty file per competence, import them in `data/edicions.js` and add one entry **at the top** of `EDICIONS` (newest first).

## What depends on the edition

- The optical reader tells the exams apart by the number of boxes of every row. Two exams with the same structure cannot be told apart: the one of the open
  work wins and, with nothing open, the first of `EXAMENS`. If that ever happens, `js/lectura.js` has to ask.
- The grid lays out any number of blocks (`js/columnes.js`); the skill table takes any number of skills.
- Files carry their exam (`_meta` → `EXAMEN`; before December 2026, `COMPETENCIA` and `EDICIO`, and none at all in the oldest: `EDICIO_ANTIGA`).

## A new competence (Spanish, English)

One entry in `COMPETENCIES` (`data/edicions.js`): names, the phrase of the report (`que`), colour and skills; its data files; and nothing else in the corrector. `js/resum-notes.js` already
has `cast` and `eng`: use those ids. In the languages, the written expression is corrected apart and is not in the data.
