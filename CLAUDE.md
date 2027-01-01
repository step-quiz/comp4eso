# CLAUDE.md — comp4eso

<!-- regles-comunes:inici -->
## Regles comunes de Step Quiz

*Aquest bloc és igual a tots els repositoris de `step-quiz`. Les regles específiques d'aquest
repositori, si n'hi ha més avall, manen sobre aquestes quan diuen una altra cosa.*

- **Llengua.** Parla amb l'usuari en català. Tot el que veu l'alumnat, també en català.
- **L'usuari.** David, llicenciat en Matemàtiques i professor d'ESO i Batxillerat a Catalunya.
  Programa en C i dissenya algorismes; d'HTML, CSS, JS, Git, GitHub, Codespaces i LaTeX en sap
  el que cal per fer-los servir, no més. Quan hagi de fer alguna cosa (pull, push, commit, pujar
  un ZIP, compilar…), dona-li els passos numerats, amb les ordres o els textos per copiar i
  enganxar, i explica què fa cada pas.
- **ZIP.** Els ZIP que lliuris, l'usuari els puja a `_uploads/` (GitHub → `_uploads/` →
  *Add file* → *Upload files*), i el workflow `unzip-upload.yml` els descomprimeix a l'arrel i en
  fa commit. Per tant, les rutes de dins del ZIP comencen a l'arrel del repositori (`js/app.js`,
  no `projecte/js/app.js`): cap carpeta que ho contingui tot. El que hi hagi a `.github/` s'ignora;
  els workflows es canvien des del web de GitHub.
- **Publicació.** Els webs es publiquen amb Cloudflare Pages a cada commit de `main`. Cap missatge
  de commit pot portar `[skip ci]`, `[ci skip]` ni `[cf-pages-skip]`, tampoc els dels workflows
  que desen fitxers generats: Cloudflare no publicaria aquell commit.
- **Webs estàtiques.** HTML, CSS i JavaScript sense compilació ni servidor, si aquest repositori
  no diu el contrari. Cap dada personal de l'alumnat en un repositori públic.
- **Documentació.** Si canvies el comportament, posa al dia el README i els documents que el
  descriuen en el mateix commit. Si el codi i un document no coincideixen, el que s'ha
  d'arreglar és el document.
- **Proves.** Abans de lliurar res, passa les proves del repositori i digues-ne el resultat.
<!-- regles-comunes:fi -->

## Aquest repositori

**Corrector de 4t d'ESO.** Read first (docs are in English and written for Claude):

- [`README.md`](README.md): what the app does, map of the code, data formats, how to run and test it.
- [`NEW_EDITION.md`](NEW_EDITION.md), to add the data of a new test.
- [`comu/README.md`](comu/README.md): the core shared with `step-quiz/cangur`, and what to do after changing it.
- [`js/omr/README.md`](js/omr/README.md), only to touch the optical reading of the sheets.

Tests to run before delivering anything:

```bash
node tools/check-data.mjs                     # if data/ changed
node --test "comu/proves/*.test.mjs" "proves/unitat/*.test.mjs" proves/omr/logica.test.mjs
node --test "proves/pantalla/*.test.mjs"      # needs Playwright: see README.md
cd proves/omr && python3 avalua.py            # only if js/omr or comu/omr changed
```

- `comu/` is byte-identical in `step-quiz/cangur`. After changing anything in it: `node comu/eines/empremta.mjs --fes`, run the tests of both repositories and deliver both ZIPs together.
- After changing `js/omr/lector.c` or `js/omr/pesos.h`: `sh js/omr/build.sh`, and put `js/omr/lector.wasm` in the same commit. The site has no build step.
- Cap full escanejat d'un alumne al repositori.
- Decisions of the owner that must not be undone: no AI recognition, no CSV, fixed keys, a work file per group with a copy of the key, the wording of the family reports,
  one report per competence, no choice of students. Annulled questions are not supported yet.
