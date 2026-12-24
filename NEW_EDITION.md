# NEW_EDITION.md — Adding a test edition

Audience: an AI agent with no previous context. Goal: make a newly published 4t d'ESO
final-stage test (`avaluació de final d'etapa`) available in the corrector by editing data files only.

## Terms

| Term | Meaning | Where it lives |
|---|---|---|
| Edition | The paper being corrected, e.g. `2026-27` | `data/competencies.js` (`SOURCES`, `getEdition()`) |
| Academic year | The year the students sat it, e.g. `2026-2027` | `state.centreCfg.curs`, typed by the teacher |

They differ when a school uses a released test in a later year. Reports name the edition only in that case.

## State of the 2026-27 edition

- Official dates for 4t d'ESO: 15 and 16 April 2027 (Resolució EDF/4033/2026). The test is sample-based
  and marked externally; other schools can only use the materials once the Agency (APE) releases them.
- `data/{cat,mat,ct}-2026-27.js` exist, are imported by the registry and hold **empty arrays**: status `pending`.
  The wizard lists the edition as disabled. Never fill them with guesses or with last year's values.
- Each competency becomes available on its own as soon as its file is filled in and consistent.

## Sources

Released materials: <https://ape.gencat.cat/ca/avaluacions/final-etapa/secundaria> → «Proves alliberades».
For each competency you need two PDFs:

1. *Descripció general de la prova, especificacions dels ítems i clau de respostes* — item table, skills and key.
2. *Full de respostes* (`FR-A4S-YY-*.pdf`) — the row labels (`14.1`, `18.3`…) and number of options per row.

The key is printed as a **picture**: text extraction returns nothing for it. Render the page and read it.

## Procedure

1. Get both PDFs for the competency. Do not work from memory or from secondary sources.
2. Fill in the data file. Array order = row order of the answer sheet.

   | File | Arrays | Skill codes |
   |---|---|---|
   | `data/mat-YYYY-YY.js` | `MAT_DEFAULT_AMBITS`, `MAT_SENTIT_MAP` | `NUM` `EiM` `ALG` `EST` |
   | `data/cat-YYYY-YY.js` | `CAT_ITEMS`, `CAT_RANGES`, `CAT_PROCESS_MAP` | `LOI` `RID` `III` `RVC` |
   | `data/ct-YYYY-YY.js`  | `CIEN_ITEMS`, `CIEN_RANGES`, `CIEN_DC_MAP` | `DC1` `DC2` `DC3` `DC4` |

   Labels, colours and order (`*_INFO`, `*_ORDER`) are re-exported from the previous edition. If the
   evaluation framework (*marc d'avaluació*) changed them, define them in the new file instead.
3. Run `node tools/check-data.mjs`. Compare its block and skill totals with the tables in the PDF.
   The check proves internal consistency, not that the values are right: also compare every row with the PDF.
4. Serve the folder (`python3 -m http.server 8000`) and test in a browser: wizard → competency → the new
   edition is preselected; enter the official key; enter one student with the same answers → full marks;
   generate the report and check the skill table.
5. Optical reader: nothing to configure. Check it by reading the official blank *Full de respostes* PDF from
   Accions → «Lectura òptica dels fulls escanejats». Expected: the right test, one sheet, every answer blank, no doubts. If it says that the
   sheet belongs to no known test, compare the rows it found with the item types: the number of boxes per row (4, 5 or 2) must match.
   Then run Accions → «Simulador» with the new edition open: it draws the sheet from the data files, so labels, blocks and boxes can be checked at a glance.
6. Commit, for example `Dades de la prova 2026-27: matemàtiques`. No `[skip ci]`-like tag.

## Adding a further edition (e.g. 2027-28)

1. Copy the three `*-2026-27.js` files, empty their arrays and update their headers.
2. In `data/competencies.js`: add the three imports and one entry **at the top** of `SOURCES` (newest first).
3. Continue with the procedure above. `data/competencies.js` is the only file that names a year.

## Behaviour that depends on the edition

- `COMPETENCIES` is a live binding to the active edition. Read it at call time; do not destructure it at module load.
- `.xlsx` (`_meta` → `EDICIO`) and key `.txt` (`EDICIO=`) files carry their edition. Files without it are
  from `LEGACY_EDITION` (`2025-26`). Loading a file from another edition asks before switching; a file whose item
  labels do not match the edition is rejected.
- The grid lays out any number of blocks (`splitColumns` in `js/grid.js`); the report shows the skill table for
  any number of items.
- The optical reader tells the tests apart by the number of boxes of every row (`optionCounts()`). Two editions with the same
  structure cannot be told apart: the one that is open wins.
- `resum.html` is independent of the edition: it only reads the percentages of the results files.

## Not covered by the data files

- A new item type needs changes in `js/render.js` (`valDisplay`), `js/main-keyboard.js`, `js/key-editor.js`,
  `js/export.js` (`toInternal`), `js/ai-recognizer.js`, `opcions()` in `js/omr-ui.js` and `OPTIONS` (boxes per item) in `data/competencies.js`.
- A new competency (Spanish, English) also needs an entry in `build()`, a wizard button, and a report page in `js/reports.js`.
- AI model ids expire. Review `MODEL_CHOICES` and `PRICING` in `js/ai-recognizer.js` before each campaign.
