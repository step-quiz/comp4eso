# comu — shared core of the Step Quiz answer-sheet correctors

Audience: a Claude instance with no prior context. Identifiers, comments and UI strings are in Catalan; this file maps them.

Everything here is about *a teacher correcting closed answers of a group of students*; nothing knows which exam it is. What depends on
the exam goes in `js/` of each repository and reaches this folder through two contracts, below: `prova` (data) and `munta` (behaviour).

It is **byte-identical** in `step-quiz/cangur` and `step-quiz/comp4eso`. Only styles, strings and rules that serve both belong here.

## Changing something here

1. Change it, run every test of the repository.
2. `node comu/eines/empremta.mjs --fes` (updates `empremta.json`: sha256 of every file + a version number that goes up).
3. Copy the whole folder to the other repository, run its tests too and deliver both ZIPs together.

`comu/proves/empremta.test.mjs` fails if a file does not match `empremta.json`, or if the other repository has the same version with
different files. `node comu/eines/empremta.mjs --compara` says who is ahead.

## Principles

- **No build step, no server, no request to any other origin.** `_headers` sets a CSP that enforces it, and `proves/banc.mjs` serves
  the site with those headers and fails on any external request or console error. Libraries are vendored (`llibreries/README.md`).
- **Personal data stays in the browser.** Scans live only in memory (`fulls.js`) and are never stored. Names and answers go to IndexedDB
  only if the user says yes (`desat.js`), for 30 days since the last change (`magatzem.js`).
- **State is immutable.** `feina.js` has pure functions `feina → feina`; undo is going back to the previous object (`estat.js`).
- **Nothing is destroyed silently**: replacing, deleting or closing unsaved work asks first, with buttons that say what they do.
- **No text under 13 px**, no state shown by colour alone, everything reachable with the keyboard, tablets included.

## Files

| File | Role |
| --- | --- |
| `base.js` | `el()` (DOM builder), `omple()`, `sincronitza()` (keyed lists), Catalan plurals, enumerations and numbers, `preferencies` (localStorage) |
| `estat.js` | observable value with undo/redo; `enTornar(passat, ara)` keeps what must survive an undo |
| `feina.js` | the model and every operation on it. **Read its header first** |
| `app.js` | `creaApp(prova)`: the two states (`feina`, `pantalla`), the open sheets and the actions; passed to every component |
| `fulls.js` | open documents. A sheet number counts all the documents of the work in a row, from 1. Rectified image and box geometry of the sheets that went through the reader |
| `desat.js`, `magatzem.js` | autosave with consent, expiry, and protection against the same work open in two tabs |
| `excel.js`, `pdf.js`, `llibreries.js` | `.xlsx` in and out, PDF tables, on-demand loading of the vendored libraries |
| `fitxers.js` | file picker, drag and drop on the whole window, downloads, file names |
| `omr/` | optical reading, the part that does not depend on the sheet: see `js/omr/README.md` |
| `pantalla/munta.js` | `munta(prova, fesPeces)`: builds the whole screen and holds the flows shared by every exam (start, open, save, next student) |
| `pantalla/` | the rest are UI components, below |
| `estil/`, `lletra/` | CSS and fonts |
| `eines/`, `proves/` | fingerprint tool; tests of the core and the browser bench |

`pantalla/`: `capcalera` (header with four steps), `alumnes` (student column), `visor` (sheet, zoom, highlighted row), `graella`
(answers; `creaCaselles` is reused by the key editor), `clau` (key window: paste, file, type, official one), `lectura` (optical reading
window and simulator), `fitxa` (new or edited student, in place of the grid so that the sheet stays visible), `dequi` («No és seu…»),
`classe` (paste a class list), `peu` and `tecles` (fixed keys and their legend), `teclat` (main keyboard handler), `inici` (start screen),
`resultats` (sortable table), `baixar`, `ajuda`, `revisio` (doubts one by one), `dialeg` (windows on `<dialog>`), `avis` (messages),
`icones`.

Components are `creaX(app, callbacks) → { node, pinta() }` and do not know each other. `munta.js` calls every `pinta()` on any change of
either state: they must be cheap and must not steal focus.

## Contract of `prova`

| Member | Meaning |
| --- | --- |
| `id`, `titol` | storage prefix; page title |
| `seccions` | `null`, or `{ ids, nom(id), curt(id) }`: the tabs (levels in Cangur) |
| `numPreguntes(f)` | how many answers a student has |
| `columnes(f)` | grid layout: `[{ blocs: [{ titol, curt?, color?, preguntes: [q] }] }]` (`curt`: short title for the narrow grid). **Must return the same object while the layout does not change** |
| `etiqueta(q, f)` | printed number of question `q` (0-based) |
| `opcions(q, f)` | texts of its options; the stored value is always `'ABCDE'[i]` |
| `textValor(v, q, f)` | how a stored letter is shown |
| `motiu(bits)` | why an answer has to be looked at |
| `codi` | `null` (the name says who is who), or `{ xifres, patro, error, nota }`: students are identified by a number |
| `models` | `null` or the list of exam models |
| `compara(a, b)` | order of the students, or `null` to keep the order of entry |
| `nota(f, alumne)` | `null` (no key, or unfinished), `{ perQueNo }`, or `{ text, casella(q), correcta(q) }`; `casella` is `'encert'`, `'error'`, `'blanc'` or `null` |
| `llista` | class list: `{ explicacio, clau(a), llegeix(text, f) → { seccions: [{ seccio, alumnes }], problema } }`. Two students are the same if `clau(a)` is equal and not empty: also used when sheets are read |

## Contract of `munta(prova, fesPeces)`

`js/main.js` of each app calls it once. `fesPeces(app)` returns what only that exam knows how to do. `f` is a work (`feina.js`); an open work
always has an active section.

| Member | Meaning |
| --- | --- |
| `titol(f)`, `subtitol(f)` | text for the browser tab; line under the name in the header (`f` is `null` on the start screen) |
| `resum(f)` | `{ titol, detall }` of a saved work, for the list of the start screen |
| `inici` | `{ presentacio: [nodes], opcions: [{ text, detall, fes }] }` of the start screen, besides the options every exam has |
| `comenca(text)` | promise of a new work with an open section, after asking what has to be asked; falsy if the user gives up |
| `clau` | `estat(f) → { detall, com }` for the header (`com`: `'fet'`, `'mirar'`, `'falta'` or `'pendent'`), `obre()` its window, `posa(clau)` puts it, `reconcilia(clau, f)` promise of the key that must remain when a file brings another one (`f`: the work that brings it, not open yet) |
| `entenLlibre(fulls, nom)` | promise of what a workbook has: `{ feina, avisos, oberta? }` (`oberta()` is called once the user has accepted it), `{ clau, dita, avisos }`, `{}` if nothing known, `null` if the user gave up a question |
| `entenText(text)` | optional: the same for a `.txt` file |
| `fitxer` | `{ nom(f), llibre(f) }`: name and content (promise of a `Blob`) of the work file |
| `documents(f, { haBaixat })` | what can be downloaded, for `obreBaixar()` |
| `dadesPerBaixar(repinta)` | optional: fields on top of that window (school, group…) |
| `noms` | optional: `{ quants(f), obre() }`, to name the students that have none |
| `quantesNotes(f)`, `resultats({ baixa })` | how many students have a score; opens the results window |
| `ajuda()` | `{ passos, preguntes }` of the help window |
| `lectura` | the object `R` of the optical reading, below |

## Contract of the reading window (`pantalla/lectura.js`)

`L` is a finished reading: `{ fitxers, doc, formes, fulls, imatges, sessio, veritat, simulacio, feina }`; `fulls` are the records of `omr/registre.js`.

| Member | Meaning |
| --- | --- |
| `carpeta`, `mostres` | URL of `js/omr/`; `{ MOSTRA, mostra, miraMostra }` of its `sessio.js` |
| `quins` | which sheets are expected, for the error message |
| `comenca({ vol, callada })` | starts a reading and returns its session (`L.sessio`, where the exam can keep whatever it needs): `dades` for the worker, `creaFull(pag, nom, r)`, `diferent(r)` and optionally `apresa(apres)` (promise; `false` gives up without a message) and `acabada(fulls)`. `callada`: only the geometry is wanted, ask nothing. `vol`: what `rellegeix(vol)` or the simulator asked for |
| `potPassar(L)` | returns `(full) → boolean`: is it known well enough whose it is? |
| `dubtes(L)` | what has to be looked at, normally `dubtes()` of `omr/registre.js` |
| `nomFull(full)` | «pàg. 7 · codi 107» |
| `resum(L, eines)`, `mes(L, eines)` | nodes of the summary, before and after the warnings. `eines`: `pinta()`, `rellegeix(vol)` |
| `avisos(L, posa, eines)` | adds warnings with `posa(fulls, title, (names) → text, node?)` |
| `revisio(L)` | extra arguments for `creaRevisio()`: `feina`, `mes`, `resolt`, `mesDubtes` |
| `hiVan(L, f)`, `nova(L)` | do the sheets belong in the open work? A new one for them |
| `seccions(L, fulls)` | `[{ seccio, alumnes }]` for `nouAlumne()`; `quiEs(a, seccio)` names one that already has answers |
| `simulador` | `{ menes, opcions?() → { node, valor() }, fes({ n, menes, vol, progres }) → { fitxers, veritat, clau } }` |

## Contract of the key window (`pantalla/clau.js`)

`obreFinestraClau(app, K, { on })`. A *part* is what is entered in one go: a level and model in Cangur, a whole exam in comp4eso. `K` is documented
above the function.

## Tests

```bash
node --test "comu/proves/*.test.mjs"        # model and fingerprint; no dependencies
```

`proves/banc.mjs` is the bench for the browser tests of each app (`proves/pantalla/`), and `proves/ajudes.mjs` what those tests share. The
bench needs Playwright, found as a normal dependency or through the `PLAYWRIGHT` environment variable; `NAVEGADOR` selects an installed
Chrome.
