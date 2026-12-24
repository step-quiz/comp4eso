# CompBàsiques 4t ESO — refactored

End state of Phase 2 of the refactoring described in `REFACTOR_GUIDE.md`.

## What this is

The original single-file app (`informe-cb.html`, 3 675 lines, 165 KB; no longer in the repo) split into a clean module tree. No build step needed — the browser loads ES modules directly.

```
project-root/
├── index.html              ← shell (≈500 lines)
├── resum.html              ← standalone page: upload the exported .xlsx of each competency and get a course summary of levels
├── REFACTOR_GUIDE.md       ← historical: how the original single file was split (May 2026)
├── NEW_EDITION.md          ← how to add a test edition (procedure, sources, checks)
├── README.md               ← this file
├── tools/
│   └── check-data.mjs      ← checks the data of every edition (node tools/check-data.mjs)
├── proves/omr/             ← tests of the optical reader: logic (node --test) and accuracy on simulated sheets (Python). Not used by the site
├── styles/                 ← 5 stylesheets
│   ├── tokens.css          (variables + reset)
│   ├── animations.css      (@keyframes)
│   ├── layout.css          (header, grid, panes)
│   ├── components.css      (buttons, modals, tables, ...)
│   └── omr.css             (optical reader dialog)
├── data/                   ← one file per competency and test edition
│   ├── {cat,mat,ct}-2025-26.js  (items, blocks and skill map of the 2025-26 test)
│   ├── {cat,mat,ct}-2026-27.js  (pending: empty until the Agency publishes the test)
│   └── competencies.js     (registry of editions — the only data/ file imported outside data/)
└── js/                     ← 19 modules (entry point: init.js) + the optical reader in js/omr/
    ├── state.js            ← single source of truth for mutable state
    ├── render.js           ← DOM sync from state via competencies registry
    ├── grid.js             ← cell + column construction
    ├── keyboard.js         ← key config + settings modal
    ├── main-keyboard.js    ← top-level answer-entry handler
    ├── navigation.js       ← prev/next student, arrow-key cell movement
    ├── student-modal.js    ← new-student / rename / completion prompt
    ├── pdf-viewer.js       ← viewer of the scanned sheets (PDF or images) next to the grid
    ├── key-editor.js       ← answer-key editor + load/save .txt
    ├── scoring.js          ← scoring + results table + getGrade
    ├── export.js           ← XLSX export/import + results download
    ├── omr-ui.js           ← dialog of the optical reader: files → reading → summary → doubts / names → grid
    ├── omr/                ← the optical reader itself (ES modules + WebAssembly) and its simulator. Documentation: js/omr/README.md
    ├── reports.js          ← DOCX report generator (one per student)
    ├── ui.js               ← toast, FAQ, dropdowns, ESC, beforeunload
    ├── centre.js           ← centre/curs modal + autocomplete
    ├── ai-recognizer.js    ← alternative to the optical reader: recognition of the scanned PDF via Gemini or Claude, called from the browser with the user's API key
    ├── utils.js            ← small shared helpers (esc, …)
    ├── startup.js          ← startup wizard + applyCompetency
    └── init.js             ← entry point — bootstraps and wires DOM events
```

## Deploy

Drop the directory at the root of your repo. **Important**: ES modules require a real HTTP server — `file://` will not work.

Simplest local dev:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000/>.

For GitHub Pages, Netlify, Vercel, or any static host: just push the directory.

## How answers get into the grid

1. **Optical reader** (Accions → «Lectura òptica dels fulls escanejats»; also in the first «Nou alumne» dialog). Reads the official answer
   sheets inside the browser: no AI, no key, nothing is sent anywhere. It deduces the layout from the scan and tells which of the known
   tests it is, so it needs no configuration for a new edition. The important doubts, about 1 % of the answers, are shown one by one, and
   about 1 % more only if the teacher asks for them; names are typed next to the header of each sheet. Accuracy, design and limits:
   [`js/omr/README.md`](js/omr/README.md). Its **simulator** (Accions → «🧪 Simulador (fulls inventats)») reads invented sheets of the
   open test, with the doubtful places the teacher chooses, to see how the reader asks about them.
2. **AI recognition**: sends every page to Google or Anthropic with the teacher's own API key.
3. **By hand**, with the scan next to the grid if it is opened.

State shared by the three (`js/state.js`): `stuMap` (answers), `stuFlags` (1 tricky, 2 doubtful: ⚑ in the grid, `Tab` jumps to the next),
`stuPages` (page of the scan of each student; empty = position in the list; 0 = no page) and `aiLog` (sheet «Log OMR» of the export).

The export (`_meta`, `Respostes`, `Log OMR`, `_flags`) identifies every student by the last column, «Codi»: flags and pages follow the code,
so the rows can be sorted by hand. Files saved before that column existed are matched by position.

## Test editions

The app keeps every test edition and the teacher picks one in the wizard. The *edition* (which paper is
being corrected) is independent of the *academic year* (when the students sat it).

- 2025-26: complete for the three competencies.
- 2026-27: prepared, pending the official test (15 and 16 April 2027). Its data files are empty and the wizard
  shows it as disabled. Filling one in is enough to make that competency available and preselected.

Any number of activities and items is supported without touching render, scoring or export logic. Saved
`.xlsx` and key `.txt` files carry their edition; files without it are treated as 2025-26.

Full procedure: [`NEW_EDITION.md`](NEW_EDITION.md). Consistency check: `node tools/check-data.mjs`.

## Tests

```bash
node tools/check-data.mjs                 # after touching data/
node --test proves/omr/logica.test.mjs    # logic of the reader: which test it is, sampling, marks, doubts, loading, names, simulator
cd proves/omr && python3 avalua.py        # accuracy on simulated sheets, 2 min (--tot: 25 min; with FULLS=folder, on the official sheets). Needs numpy, opencv-python, pillow
```

The accuracy test must report about 1 % of `importants` in greyscale and fewer than 5 `errors` in 10,000 (wrong answers that nobody is asked to check). There are no automatic tests for the rest of the
interface: check changes in a browser, with the library versions that `index.html` loads. Stand-ins hide errors: the item labels of the
exported `.xlsx` went to the wrong row until the real ExcelJS was used. If the CDN is blocked, the same files are in the repository
`github.com/cdnjs/cdnjs`, at `ajax/libs/<library>/<version>/` (clone it with `--depth 1 --filter=tree:0 --no-checkout`, then `git show HEAD:<path>`).

## Verification performed

Phase 2 was validated by:

- Counting top-level CSS rules: 216 in original = 216 across the four stylesheets (no rule lost).
- All `import { X } from './foo.js'` statements resolved against actual `export` declarations (zero errors).
- Zero ES-module import cycles (cycles broken via setter-injection in `init.js`).
- Every JS file passes `node --check`.
- Every `getElementById('...')` and every `init.js` `on('...', ...)` resolves to an `id="..."` actually present in `index.html`.
- All 28 inline `on*=` HTML attributes from the original have been removed and re-wired via `addEventListener`.
- All 4 self-validation `console.assert` checks in the data modules pass at load time.

(These checks were done once, at the end of Phase 2. `ai-recognizer.js`, `resum.html` and the optical reader were added later.)

<!-- atribucio-centre:inici -->

---

Material desenvolupat per **David Arso Civil** per al Departament de Matemàtiques de l'INS Miquel Tarradell.
Contingut sota CC BY-NC-SA 4.0, codi sota llicència MIT. Vegeu [`LLICENCIA.md`](LLICENCIA.md).

<!-- atribucio-centre:final -->
