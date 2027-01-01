// ═══════════════════════════════════════════════════════════════════════
// js/documents.js — Els documents de 4t que es poden baixar.
// ═══════════════════════════════════════════════════════════════════════

import { decimal, el, enumera, plural } from '../comu/base.js';
import { fesLlibre } from '../comu/excel.js';
import { BLANC, NO_VALIDA, alumnes, situacio } from '../comu/feina.js';
import { nomFitxer } from '../comu/fitxers.js';
import { pdfDeTaules } from '../comu/pdf.js';
import { cursActual, dadesDelCentre, posaCentre } from './centre.js';
import {
  FORMAT_RESULTATS,
  columnesDePreguntes,
  fullDeClau,
  fullDeMeta,
  fullDeRespostes,
  fullsDeFeina,
} from './fitxer.js';
import { informe } from './informe.js';
import { pdfDInformes } from './informe-pdf.js';
import { wordDInformes } from './informe-word.js';
import { esCompleta } from './clau.js';
import { examenDe, textDe } from './prova.js';
import { NIVELLS, perPregunta, resultats } from './puntuacio.js';

/** «resultats-mat-2025-26-4t-A.xlsx» */
const nomDe = (que, f, extensio) => nomFitxer([que, f.activa.replace(' ', '-'), f.nom], extensio);

export const nomDeLaFeina = (f) => nomDe('feina', f, 'xlsx');
export const llibreDeLaFeina = (f) => fesLlibre(fullsDeFeina(f, dadesDelCentre()));

/** Les notes de la feina, o [] si no hi ha una clau sencera. */
export const notesDe = (f) =>
  esCompleta(f.clau?.respostes) ? resultats(alumnes(f), f.clau.respostes, examenDe(f)) : [];

// ─── La taula d'alumnes ──────────────────────────────────────────────

/** Les columnes de la finestra i dels documents. */
export function columnesDAlumnes(e) {
  const numero = (id, titol, valor, titolLlarg, mes = {}) => ({
    id,
    titol,
    titolLlarg,
    valor,
    text: (r) => String(valor(r)),
    format: '0',
    dreta: true,
    ...mes,
  });
  return [
    {
      id: 'num',
      titol: 'Núm.',
      titolLlarg: 'l’ordre de la llista',
      valor: (r) => r.num,
      text: (r) => String(r.num),
      dreta: true,
      creixent: true,
    },
    {
      id: 'nom',
      titol: 'Nom',
      valor: (r) => r.alumne.nom,
      text: (r) => r.alumne.nom || 'sense nom',
      classe: 'nom',
    },
    ...e.blocs.map((b, i) =>
      numero(`b${i}`, `${b.curt} /${b.fins - b.des}`, (r) => r.nota.blocs[i].fets, b.nom),
    ),
    numero('encerts', `Encerts /${e.items.length}`, (r) => r.nota.fets, 'els encerts'),
    numero('pct', '%', (r) => r.nota.pct, 'el percentatge d’encerts', {
      text: (r) => `${r.nota.pct} %`,
      format: '0 "%"',
      classe: 'total',
      ample: 13,
    }),
    {
      id: 'nivell',
      titol: 'Nivell',
      valor: (r) => NIVELLS.indexOf(r.nota.nivell),
      text: (r) => r.nota.nivell.nom,
      dibuix: (r) =>
        el('b', { className: `nivell-assolit ${r.nota.nivell.id}` }, r.nota.nivell.nom),
    },
    numero('errors', 'Errors', (r) => r.nota.errors),
    numero('blancs', 'Blanc', (r) => r.nota.blancs, 'les respostes en blanc'),
    numero('noValides', 'No vàl.', (r) => r.nota.noValides, 'les respostes no vàlides'),
  ];
}
/** Les notes amb el número de cada alumne, que és el lloc que ocupa. */
export const filesDAlumnes = (f, R) =>
  R.map((r) => ({ ...r, num: alumnes(f).indexOf(r.alumne) + 1 }));

/** El que convé saber abans de fer servir els resultats. */
export function avisosDe(R) {
  const qui = (r) => r.alumne.nom || `l’alumne ${r.num}`;
  const falten = R.filter((r) => r.falten);
  const mirar = R.filter((r) => situacio(r.alumne).mirar);
  return [
    falten.length &&
      `Hi ha respostes per entrar, i compten com si fossin en blanc: ${enumera(
        falten.map((r) => `${qui(r)} (${r.falten})`),
        6,
      )}.`,
    mirar.length && `Queden dubtes per mirar: ${enumera(mirar.map(qui), 6)}.`,
  ].filter(Boolean);
}

/** La mitjana i quants n'hi ha de cada nivell, en una frase. */
export function resumDe(R) {
  if (!R.length) return '';
  const mitjana = R.reduce((t, r) => t + r.nota.pct, 0) / R.length;
  const quants = NIVELLS.map((n) => {
    const q = R.filter((r) => r.nota.nivell === n).length;
    return `${n.nom.toLowerCase()} ${q}`;
  });
  return `${plural(R.length, 'alumne', 'alumnes')} · mitjana ${decimal(mitjana, 1)} % · nivell ${quants.join(', ')}`;
}

// ─── La taula de preguntes ───────────────────────────────────────────

const deN = (quants, n) => `${quants} (${Math.round((100 * quants) / n)} %)`;

/** Quines preguntes han fallat: de la que més a la que menys. */
export function columnesDePreguntesFallades(e, clau) {
  const mesTriada = (p) => p.errades[0];
  return [
    {
      id: 'q',
      titol: 'Pregunta',
      valor: (p) => p.q,
      text: (p) => e.items[p.q].etiqueta,
      dreta: true,
      creixent: true,
    },
    {
      id: 'bloc',
      titol: 'Part',
      valor: (p) => e.blocs.findIndex((b) => p.q < b.fins),
      text: (p) => e.blocs.find((b) => p.q < b.fins).curt,
    },
    {
      id: 'habilitat',
      titol: e.competencia.habilitats.columna,
      valor: (p) => e.competencia.habilitats.noms[e.habilitats[p.q]],
      text: (p) => e.competencia.habilitats.noms[e.habilitats[p.q]],
      classe: 'habilitat',
      ample: 52,
    },
    { id: 'clau', titol: 'Clau', valor: (p) => clau[p.q], text: (p) => textDe(e, clau[p.q], p.q) },
    {
      id: 'pct',
      titol: '% encerts',
      titolLlarg: 'el percentatge d’encerts',
      valor: (p) => p.pct,
      text: (p) => `${p.pct} %`,
      format: '0 "%"',
      dreta: true,
      dibuix: (p) => el('span', { className: 'proporcio' }, barra(p.pct), `${p.pct} %`),
    },
    {
      id: 'errada',
      titol: 'Error més triat',
      titolLlarg: 'quants han triat l’error més repetit',
      valor: (p) => mesTriada(p)?.quants ?? 0,
      text: (p) =>
        mesTriada(p) ? `${textDe(e, mesTriada(p).v, p.q)}: ${deN(mesTriada(p).quants, p.n)}` : '—',
    },
    {
      id: 'blancs',
      titol: 'En blanc',
      valor: (p) => p.blancs,
      text: (p) => (p.blancs ? deN(p.blancs, p.n) : '—'),
      dreta: true,
    },
    {
      id: 'noValides',
      titol: 'No vàl.',
      titolLlarg: 'les respostes no vàlides',
      valor: (p) => p.noValides,
      text: (p) => String(p.noValides || '—'),
      dreta: true,
    },
  ];
}
function barra(pct) {
  const dins = el('i');
  dins.style.width = `${pct}%`;
  return el('span', { 'aria-hidden': 'true' }, dins);
}
/** Les preguntes de la més fallada a la menys. */
export const preguntesFallades = (f) =>
  perPregunta(alumnes(f), f.clau.respostes, examenDe(f)).sort((a, b) => a.pct - b.pct || a.q - b.q);

// ─── Resultats i estadística, en Excel i en PDF ──────────────────────

/** Una columna de la taula, com la vol fesLlibre(). amples: { [id]: amplada } per a les que no fan 11. */
const perAExcel = (amples) => (c) => ({
  titol: c.titol,
  ample: amples[c.id] ?? 11,
  dreta: c.dreta,
  format: c.format,
});
const perAPdf = (c) => ({ titol: c.titol, dreta: c.dreta, ample: c.ample });
const nomSencer = (f) => [examenDe(f).nom, f.nom].filter(Boolean).join(' · ');

function excelDeResultats(f, R) {
  const e = examenDe(f);
  const clau = f.clau.respostes;
  const { centre, curs } = dadesDelCentre();
  const C = columnesDAlumnes(e);
  const marca = (v, q) => {
    if (v === null) return '';
    if (v === clau[q]) return '✓';
    return { [BLANC]: '—', [NO_VALIDA]: '?' }[v] || textDe(e, v, q);
  };
  return fesLlibre([
    {
      nom: 'Resultats',
      columnes: C.map(perAExcel({ num: 6, nom: 28, nivell: 13 })),
      files: R.map((r) => C.map((c) => (c.id === 'nivell' ? c.text(r) : c.valor(r)))),
    },
    {
      nom: 'Detall',
      columnes: [{ titol: 'Nom', ample: 28 }, ...columnesDePreguntes(e)],
      files: R.map((r) => [r.alumne.nom, ...r.alumne.respostes.map(marca)]),
      peu: [['Clau', ...clau.map((v, q) => textDe(e, v, q))]],
    },
    fullDeMeta([
      ['FORMAT', FORMAT_RESULTATS],
      ['EXAMEN', e.id],
      ['GRUP', f.nom],
      ['CENTRE', centre],
      ['CURS', curs],
    ]),
  ]);
}
function pdfDeResultats(f, R) {
  const C = columnesDAlumnes(examenDe(f));
  return pdfDeTaules(`Resultats · ${nomSencer(f)}`, [
    {
      titol: nomSencer(f),
      subtitol: resumDe(R),
      columnes: C.map(perAPdf),
      files: R.map((r) => C.map((c) => c.text(r))),
      peu: avisosDe(R).join(' '),
    },
  ]);
}

function excelDEstadistica(f) {
  const e = examenDe(f);
  const C = columnesDePreguntesFallades(e, f.clau.respostes);
  const mesLlarga = Math.max(...Object.values(e.competencia.habilitats.noms).map((n) => n.length));
  return fesLlibre([
    {
      nom: 'Preguntes',
      columnes: C.map(perAExcel({ habilitat: Math.max(24, mesLlarga), errada: 16 })),
      // el número de la pregunta ha de ser un text, perquè «14.1» no es torni una data
      files: preguntesFallades(f).map((p) =>
        C.map((c) => (c.id === 'pct' ? c.valor(p) : c.text(p))),
      ),
    },
  ]);
}
function pdfDEstadistica(f, R) {
  const C = columnesDePreguntesFallades(examenDe(f), f.clau.respostes);
  return pdfDeTaules(`Estadística · ${nomSencer(f)}`, [
    {
      titol: `${nomSencer(f)} · Quines preguntes han fallat`,
      subtitol: `De la més fallada a la que menys, de ${plural(R.length, 'alumne', 'alumnes')}.`,
      columnes: C.map(perAPdf),
      files: preguntesFallades(f).map((p) => C.map((c) => c.text(p))),
    },
  ]);
}

// ─── La finestra «Baixar» ────────────────────────────────────────────

/** Els camps de dalt: el grup, que és de la feina, i el centre i el curs, que recorda el navegador. */
export function campsPerBaixar(app) {
  return (repinta) => {
    const camp = (nom, id, valor, exemple, posa) =>
      el(
        'div',
        { className: 'camp' },
        el('label', { className: 'etiqueta', for: id }, nom),
        el('input', {
          type: 'text',
          id,
          value: valor,
          placeholder: exemple,
          maxLength: 80,
          oninput() {
            posa(this.value.trim());
            repinta();
          },
        }),
      );
    const { centre, curs } = dadesDelCentre();
    const posaGrup = (nom) => app.feina.canvia((f) => ({ ...f, nom }), { desfer: false });
    return el(
      'div',
      { className: 'camps-baixar' },
      camp('Centre', 'baixar-centre', centre, 'Institut…', (v) => posaCentre({ centre: v })),
      camp('Grup', 'baixar-grup', app.feina.ara.nom, '4t A', posaGrup),
      camp('Curs', 'baixar-curs', curs, cursActual(), (v) =>
        posaCentre({ curs: v || cursActual() }),
      ),
    );
  };
}

/** Documents per a obreBaixar(). haBaixat(): la feina ja és en un fitxer. */
export function documents(f, { haBaixat }) {
  const e = examenDe(f);
  const R = filesDAlumnes(f, notesDe(f));
  const { centre, curs } = dadesDelCentre();
  const buida = !alumnes(f).length && 'Encara no hi ha cap alumne.';
  const senseNota = buida || (!R.length && 'Encara no hi ha cap nota: mira la clau.');
  const senseNom = R.filter((r) => !r.alumne.nom);
  const ambNom = R.filter((r) => r.alumne.nom);
  const informes = () => ambNom.map((r) => informe(r, e, { centre, curs }));
  const titolInformes = `Informes · ${nomSencer(f)}`;
  const format = (nom, que, extensio, fes) => ({ nom, fitxer: nomDe(que, f, extensio), fes });
  return [
    {
      nom: 'Resultats',
      detall: 'Els encerts i el nivell de cada alumne. L’Excel serveix per al resum del centre.',
      principal: true,
      perQueNo: senseNota,
      formats: [
        format('Excel', 'resultats', 'xlsx', () => excelDeResultats(f, R)),
        format('PDF', 'resultats', 'pdf', () => pdfDeResultats(f, R)),
      ],
    },
    {
      nom: 'Estadística',
      detall: 'Quines preguntes han fallat i quin error s’ha triat més.',
      perQueNo: senseNota,
      formats: [
        format('Excel', 'estadistica', 'xlsx', () => excelDEstadistica(f)),
        format('PDF', 'estadistica', 'pdf', () => pdfDEstadistica(f, R)),
      ],
    },
    {
      nom: 'Informes per a les famílies',
      detall: [
        `Un full per alumne${ambNom.length ? `: ${ambNom.length}` : ''}.`,
        senseNom.length &&
          `${senseNom.length === 1 ? 'Un alumne sense nom no hi surt' : `${senseNom.length} alumnes sense nom no hi surten`}.`,
      ]
        .filter(Boolean)
        .join(' '),
      perQueNo:
        senseNota ||
        (!ambNom.length && 'Cap alumne no té nom.') ||
        (!centre && 'Escriu a dalt el nom del centre, que surt a cada informe.'),
      formats: [
        format('Word', 'informes', 'docx', () => wordDInformes(informes(), titolInformes)),
        format('PDF', 'informes', 'pdf', () => pdfDInformes(informes(), titolInformes)),
      ],
    },
    {
      nom: 'Respostes',
      detall: 'El que ha contestat cada alumne.',
      perQueNo: buida,
      formats: [format('Excel', 'respostes', 'xlsx', () => fesLlibre([fullDeRespostes(f)]))],
    },
    {
      nom: 'Clau',
      detall: 'Per passar-la a un altre professor.',
      perQueNo: !f.clau && 'Encara no hi ha cap clau.',
      formats: [
        format('Excel', 'clau', 'xlsx', () =>
          fesLlibre([fullDeClau(f.clau), fullDeMeta([['EXAMEN', f.activa]])]),
        ),
      ],
    },
    {
      nom: 'Tota la feina',
      detall:
        'Alumnes, respostes, dubtes i clau, per continuar un altre dia o en un altre ordinador.',
      perQueNo: buida,
      formats: [
        {
          nom: 'Excel',
          fitxer: nomDeLaFeina(f),
          async fes() {
            const blob = await llibreDeLaFeina(f);
            haBaixat();
            return blob;
          },
        },
      ],
    },
  ];
}
