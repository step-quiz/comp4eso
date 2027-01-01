# Corrector de 4t d'ESO (comp4eso)

Static web app (vanilla ES modules, no build, no server) that corrects the closed questions of the **avaluació de final d'etapa de 4t d'ESO**
(Catalan language, mathematics, science and technology) for a school. Deployed at <https://comp4eso.step-quiz.net/> by Cloudflare Pages on
every commit to `main`.

Audience of this file: a Claude instance with no prior context. UI strings, identifiers and comments are in Catalan; docs in English.

Read next: `comu/README.md` (shared core, more than half of the code), `NEW_EDITION.md` (add a test) and, for the optical reader, `js/omr/README.md`.

## What it does

1. **Sheets.** Drop PDF/JPG/PNG scans anywhere. The reader (C → WebAssembly, in a worker) deduces the layout from the scans, **tells which test they
   belong to** and reads the answers. It asks about ~1 % of them. Nobody chooses a test first; sheets of another test than the open one go to a new
   work, and the open one is not touched. The sheets carry no machine-readable identity: names are typed next to a crop of each header, helped by a
   pasted class list. Or everything is typed by hand.
2. **Answers.** Student list, sheet with the current row highlighted, answer grid. Fixed keys, the same as in `step-quiz/cangur`: `A S D F H` or
   `1`–`5` are the boxes from left to right whatever is printed on them (`V`/`F` also work in true/false items), `U`/`0` blank, `L` not valid,
   `X` erase, `Tab` next doubt, `Enter` accept / next student.
3. **Key.** The official one ships with the app and is set with one button; or paste, open an `.xlsx`/`.txt`, type. Remembered in the browser, one per exam.
4. **Results.** Live score while correcting; tables per student and per question; documents: results, statistics, family reports (Word, PDF), answers,
   key and the whole work (Excel). No CSV, by decision of the owner.
5. **`resum.html`.** Joins the results files of every group of the school and says what share of the students reached each level in each competence.
   Repeated files are not counted twice; students present in two files are listed.

Nothing leaves the browser: no CDN, no analytics, no AI. `_headers` enforces it with a CSP.

## Scoring (`js/puntuacio.js`)

One point per right answer; wrong, blank and not valid (more than one cross) score 0. Levels, from the percentage **rounded to an integer**: < 50 Baix,
< 66.67 Mitjà-baix, < 83.34 Mitjà-alt, else Alt. The same function serves the grid, the reports, the skill tables and `resum.html`.
Missing answers count as blank, with a warning. No scores are given until the key is complete.

## Vocabulary

- **Competència** (`cat`, `mat`, `ct`), **edició** (`2025-26`: which paper) and **examen** (`'mat 2025-26'`: one competence of one edition). `js/prova.js`
  exports `EXAMENS`, the ones with data. The *curs* of the reports is the academic year of the students and may differ from the edition;
  only then do the reports name the edition.
- **Feina**: one group and one exam. It has a single section whose id is the exam (`f.activa`); `f.nom` is the group.
- **Ítem**: a row of boxes of the sheet, `{ etiqueta: '14.1', tipus, opcions: ['V','F'], llargues }`. Answers are always stored as the letter of the box:
  `'A'` first, `'B'` second… `'_'` blank, `'?'` not valid, `null` not entered.

## Map

| File | Role | DOM |
| --- | --- | --- |
| `data/{cat,mat,ct}-YYYY-YY.js` | blocks, items, skills and key of a test, transcribed from the official PDF; empty = not published yet | no |
| `data/peces.js` | item types (`abcd`, `abcde`, `vf`, `bin`) and `respostesDe()`, which parses a written key | no |
| `data/edicions.js` | registry of competences and editions, consistency check. The only file that names a year | no |
| `js/main.js` | entry point: hands to `munta()` of the shared core what only these exams know | yes |
| `js/corrector.js` | the `prova` object of the shared core | no |
| `js/prova.js`, `js/columnes.js` | exams; how a printed answer is shown; layout of the grid in columns without cutting blocks | no |
| `js/puntuacio.js` | score, levels, skills, statistics per question | no |
| `js/clau.js`, `js/finestra-clau.js` | understanding a key; its window, where it is kept, what to do when a file brings a different one | no / yes |
| `js/lectura.js`, `js/noms.js`, `js/noms-feina.js` | what the reading window has to know: which test, which work, names | yes |
| `js/llista.js` | pasted class list, completion of names, filling in order | no |
| `js/fitxer.js` | work ↔ workbook, including files of the previous version | no |
| `js/documents.js` | downloadable documents, columns of the results | little |
| `js/informe.js` | what a family report says, as data. `informe-word.js` (with `zip.js`) and `informe-pdf.js` draw it | no |
| `js/centre.js` | school name and academic year, kept in the browser | no |
| `js/finestra-resultats.js`, `js/ajuda.js` | results window; help texts | yes |
| `js/resum.js`, `js/resum-notes.js` | the school summary: page and logic | yes / no |
| `js/omr/` | optical reader of these sheets | no |
| `estil/` | the few styles that are not in `comu/estil/` | |

## Data kept or exchanged

- `feina.clau`: `{ examen, respostes: [letter or null] }`.
- localStorage: `comp4eso-claus` (`{ [examen]: respostes }`), `comp4eso-centre` (`{ centre, curs, any }`; a typed `curs` expires with the academic year;
  `cb4-centre` of the previous version is read once), `comp4eso-desar`, `comp4eso-pantalla`, `comp4eso-tecles-vistes`. IndexedDB `step-quiz`: saved works.
- Work file (`feina_mat-2025-26_4t-A_*.xlsx`): sheet `Respostes` (`Núm., Nom`, one column per item, written as printed: `C`, `V`, `Av`; `—` blank, `?` not valid;
  amber = to look at), `Clau`, and a very hidden `_meta` (exam, group, school, doubts and sheet number by student number). **What is visible wins**, so
  it can be edited in Excel and its rows sorted.
- Results file (`resultats_*.xlsx`): what `resum.html` reads. `_meta` says exam, group and academic year.
- Files of the previous version (until December 2026) can still be opened: `*_respostes_cb4eso.xlsx`, `*_clau_cb4eso.txt` and, in the summary,
  `*_resultats_cb4eso.xlsx`. Real samples with invented names are in `proves/antics/`.
- `resum.html` also accepts any table with the columns `Nom` and `%`: that is how Spanish and English, not corrected here, get into the summary.

## Reports

Wording agreed with the owner in December 2026; do not change it without asking. The Agency states that these results have no direct effect on the final marks, so
the report must not suggest it, and it must say that the school computed the levels. One page per student, one competence per report: joining the
three competences or choosing students was proposed and refused.

## Browser support

Chrome/Edge 110, Firefox 115, Safari 16.4 or later. ≥ 768 px wide: computers and tablets, not phones.

## Run and test

ES modules need HTTP: `python3 -m http.server 8000`, then <http://localhost:8000/>.

```bash
node tools/check-data.mjs                                                                    # after touching data/
node --test "comu/proves/*.test.mjs" "proves/unitat/*.test.mjs" proves/omr/logica.test.mjs   # logic, 1 s, no dependencies
node --test "proves/pantalla/*.test.mjs"                                                    # real browser, 3 min
cd proves/omr && python3 avalua.py                                                          # reader accuracy with simulated sheets, 2 min
```

- Browser tests need Playwright (`npm i --no-save playwright && npx playwright install chromium`, or `PLAYWRIGHT=/path/to/playwright` and `NAVEGADOR=/path/to/chrome`).
  They serve the site with the headers of `_headers` and fail on any external request or console error.
- `avalua.py` needs `numpy`, `opencv-python`, `pillow` and the Liberation Sans font. *Errors* (wrong answers nobody is asked about) must stay under 5 in 10,000.
- Format: `npx prettier --write .` (`.prettierrc`). `js/omr/lector.js` and `formulari.js` are excluded on purpose.
- After touching anything in `comu/`: `node comu/eines/empremta.mjs --fes`, and see *Changing something here* in `comu/README.md`.
- After touching `js/omr/lector.c` or `pesos.h`: `sh js/omr/build.sh`, and commit `lector.wasm`.

<!-- atribucio-centre:inici -->

---

Material desenvolupat per **David Arso Civil** per al Departament de Matemàtiques de l'INS Miquel Tarradell.
Contingut sota CC BY-NC-SA 4.0, codi sota llicència MIT. Vegeu [`LLICENCIA.md`](LLICENCIA.md).

<!-- atribucio-centre:final -->
