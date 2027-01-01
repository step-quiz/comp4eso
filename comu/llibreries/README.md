# comu/llibreries — third-party code, vendored unmodified

Loaded on demand by `comu/llibreries.js`, never from a CDN: the CSP in `_headers` forbids it. Do not edit
these files. To upgrade one, replace the file, update this table and run every test.

| File | Version | Used for | Licence | Source |
| --- | --- | --- | --- | --- |
| `pdfjs/pdf.min.js`, `pdfjs/pdf.worker.min.js` | pdf.js 3.11.174 | opening scanned PDFs | Apache-2.0 (header of the file) | cdnjs `pdf.js/3.11.174` |
| `exceljs/exceljs.min.js` | ExcelJS 4.3.0 | reading and writing `.xlsx` | MIT (`exceljs/LICENSE`) | cdnjs `exceljs/4.3.0` |
| `jspdf/jspdf.umd.min.js` | jsPDF 3.0.3 | writing PDF | MIT (header of the file) | cdnjs `jspdf/3.0.3` |
| `jspdf/jspdf.plugin.autotable.min.js` | jsPDF-AutoTable 5.0.2 | tables in those PDFs | MIT (header of the file) | cdnjs `jspdf-autotable/5.0.2` |

Fonts are in `comu/lletra/`: IBM Plex Mono (screen, WOFF2 subsets) and IBM Plex Sans (`pdf/`, full TTF, embedded
in generated PDFs). Both are SIL OFL 1.1: `comu/lletra/LICENSE.txt`.

Known quirks:

- ExcelJS 4.3.0 evaluates a string if the global `regeneratorRuntime` does not exist, and the CSP blocks `eval`.
  `exceljs()` in `comu/llibreries.js` defines that global first. Keep it.
- pdf.js must be called with `isEvalSupported: false` (see `comu/omr/pagines.js`), also because of CVE-2024-4367.
- jsPDF has only the 14 standard PDF fonts, without letters such as ș, ł or ğ: `comu/pdf.js` embeds Plex Sans.
