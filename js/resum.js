// ═══════════════════════════════════════════════════════════════════════
// js/resum.js — El resum del centre: quants alumnes de 4t hi ha de cada nivell
// a cada competència, a partir dels Excel de resultats de tots els grups.
// ═══════════════════════════════════════════════════════════════════════

import { el, enumera, omple, plural } from '../comu/base.js';
import { llegeixLlibre } from '../comu/excel.js';
import { baixa, escoltaFitxers, nomFitxer, triaFitxers } from '../comu/fitxers.js';
import { avisa } from '../comu/pantalla/avis.js';
import { confirma } from '../comu/pantalla/dialeg.js';
import { icona } from '../comu/pantalla/icones.js';
import { cursActual } from './centre.js';
import { COMPETENCIES, comparaAmb, notesDeLlibre, pctText, repartiment } from './resum-notes.js';

/** Els títols de la taula, com els documents del Departament. */
const TITOLS = {
  NA: 'BAIXA',
  AS: 'MITJANA-BAIXA',
  AN: 'MITJANA-ALTA',
  AE: 'ALTA',
};
const FONS = { AN: ['#f6e3eb', '#fbf2f6'], AE: ['#f4d8b8', '#fbefe0'] }; // capçalera i cos

let fitxers = []; //     [{ id, nom, comp, edicio, grup, curs, notes, avis, error, comptar }]
let ultim = 0;
let cursEscrit = null; // el que s'ha escrit a mà; si no, el que diuen els fitxers

// ─── Els fitxers ─────────────────────────────────────────────────────
let cua = Promise.resolve();
/** Els que arriben mentre se'n llegeixen d'altres van al darrere. */
const rep = (arriben) => (cua = cua.then(() => llegeix(arriben)));

async function llegeix(arriben) {
  for (const f of arriben) {
    const id = ++ultim;
    const nou = { id, nom: f.name, comp: null, notes: [], comptar: null };
    try {
      if (!/\.xlsx?$/i.test(f.name)) throw new Error('No és cap Excel.');
      Object.assign(nou, notesDeLlibre(await llegeixLlibre(f), f.name));
    } catch (e) {
      nou.error = e.message;
    }
    nou.reconegut = !!nou.comp;
    fitxers.push(nou);
  }
  pinta();
}

/** Què se'n diu, de cada fitxer, i si compta. El que està repetit no compta si no es demana. */
function estat(f, i) {
  if (f.error) return { compta: false, com: 'mal', avis: f.error };
  if (!f.comp) return { compta: false, com: 'compte', avis: 'No sé de quina competència és.' };
  const { igualQue, comuns, amb } = comparaAmb(f, fitxers.slice(0, i));
  if (igualQue)
    return {
      compta: f.comptar === true,
      com: 'compte',
      repetit: true,
      avis: `És igual que ${igualQue.nom}${f.comptar ? '.' : ': no el compto.'}`,
    };
  if (comuns.length)
    return {
      compta: true,
      com: 'compte',
      avis: `${plural(comuns.length, 'alumne', 'alumnes')} també ${comuns.length === 1 ? 'surt' : 'surten'} a ${amb.nom}: ${enumera(comuns, 3)}. Mira que no siguin del mateix grup.`,
    };
  return { compta: true, com: f.avis ? 'compte' : '', avis: f.avis };
}

function filaDeFitxer(f, i) {
  const e = estat(f, i);
  const comp = COMPETENCIES.find((c) => c.id === f.comp);
  const tria = el(
    'select',
    {
      'aria-label': `Competència de ${f.nom}`,
      onchange() {
        f.comp = this.value || null;
        pinta();
      },
    },
    el('option', { value: '' }, 'Tria la competència'),
    ...COMPETENCIES.map((c) => el('option', { value: c.id, selected: c === comp }, c.nom)),
  );
  return el(
    'li',
    null,
    el(
      'div',
      null,
      el(
        'span',
        null,
        el('b', null, f.nom),
        !f.error &&
          el(
            'small',
            null,
            [
              f.reconegut && comp.nom,
              f.edicio && `Prova del ${f.edicio}`,
              f.grup,
              plural(f.notes.length, 'alumne', 'alumnes'),
            ]
              .filter(Boolean)
              .join(' · '),
          ),
        e.avis && el('small', { className: e.com }, e.avis),
      ),
      e.repetit &&
        el(
          'button',
          {
            type: 'button',
            className: 'boto petit',
            onclick: () => ((f.comptar = !f.comptar), pinta()),
          },
          f.comptar ? 'No comptar-lo' : 'Comptar-lo igualment',
        ),
      !f.error && !f.reconegut && tria,
      el(
        'button',
        {
          type: 'button',
          className: 'boto petit',
          title: `Treure ${f.nom}`,
          onclick: () => ((fitxers = fitxers.filter((x) => x !== f)), pinta()),
        },
        icona('creu', `Treure ${f.nom}`),
      ),
    ),
  );
}

// ─── La taula ────────────────────────────────────────────────────────
/** Una fila per competència amb dades: { competencia, edicions, total, nivells }. */
function dades() {
  const bons = fitxers.filter((f, i) => estat(f, i).compta);
  return COMPETENCIES.flatMap((competencia) => {
    const F = bons.filter((f) => f.comp === competencia.id);
    if (!F.length) return [];
    const edicions = [...new Set(F.map((f) => f.edicio).filter(Boolean))];
    return [{ competencia, edicions, ...repartiment(F.flatMap((f) => f.notes)) }];
  });
}
const curs = () => {
  if (cursEscrit) return cursEscrit;
  const seus = [...new Set(fitxers.map((f) => f.curs).filter(Boolean))];
  return seus.length === 1 ? seus[0] : cursActual();
};

function pintaTaula(D) {
  const cap = (id) => el('th', { scope: 'col', className: id }, TITOLS[id]);
  return el(
    'table',
    { className: 'taula-resum' },
    el(
      'thead',
      null,
      el(
        'tr',
        null,
        el('th', { scope: 'col', className: 'curs' }, curs()),
        el('th', { scope: 'col', className: 'n' }, 'Alumnes'),
        ...Object.keys(TITOLS).map(cap),
      ),
    ),
    el(
      'tbody',
      null,
      ...D.map(({ competencia, total, nivells }) =>
        el(
          'tr',
          null,
          el('th', { scope: 'row', className: competencia.id }, competencia.nom),
          el('td', { className: 'n' }, String(total)),
          ...nivells.map(({ nivell, quants, pct }) =>
            el(
              'td',
              { className: nivell.id, title: plural(quants, 'alumne', 'alumnes') },
              pctText(pct),
            ),
          ),
        ),
      ),
    ),
  );
}

/** La mateixa taula en una imatge, sense la columna del nombre d'alumnes, per enganxar-la a un document. */
async function imatge(D) {
  await Promise.all(
    ['400', '600', '700'].map((g) => document.fonts.load(`${g} 14px "IBM Plex Mono"`)),
  );
  const [K, MARGE, FILA] = [2, 28, 42];
  const amples = [330, 120, 160, 160, 120];
  const W = 2 * MARGE + amples.reduce((a, b) => a + b);
  const H = 2 * MARGE + FILA * (D.length + 1);
  const llenc = el('canvas', { width: K * W, height: K * H });
  const x = llenc.getContext('2d');
  x.scale(K, K);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, W, H);
  x.textBaseline = 'middle';
  x.strokeStyle = '#999';
  const casella = (r, c, text, { fons = '#fff', gruix = 400, mida = 14 }) => {
    const x0 = MARGE + amples.slice(0, c).reduce((a, b) => a + b, 0);
    const y0 = MARGE + r * FILA;
    x.fillStyle = fons;
    x.fillRect(x0, y0, amples[c], FILA);
    x.strokeRect(x0 + 0.5, y0 + 0.5, amples[c], FILA);
    x.fillStyle = '#111';
    x.font = `${gruix} ${mida}px "IBM Plex Mono", monospace`;
    x.textAlign = c ? 'center' : 'left';
    x.fillText(text, c ? x0 + amples[c] / 2 : x0 + 14, y0 + FILA / 2 + 1, amples[c] - 16);
  };
  casella(0, 0, curs(), { gruix: 600 });
  Object.entries(TITOLS).forEach(([id, titol], k) =>
    casella(0, k + 1, titol, { gruix: 700, mida: 13, fons: FONS[id]?.[0] }),
  );
  D.forEach(({ competencia, nivells }, r) => {
    casella(r + 1, 0, competencia.nom, { fons: competencia.color, gruix: 600 });
    nivells.forEach(({ nivell, pct }, k) =>
      casella(r + 1, k + 1, pctText(pct), { gruix: 600, fons: FONS[nivell.id]?.[1] }),
    );
  });
  return new Promise((ok) => llenc.toBlob(ok, 'image/png'));
}
async function copia(D) {
  const files = [
    [curs(), 'Alumnes', ...Object.values(TITOLS)],
    ...D.map((d) => [d.competencia.nom, d.total, ...d.nivells.map((n) => pctText(n.pct))]),
  ];
  try {
    await navigator.clipboard.writeText(files.map((f) => f.join('\t')).join('\n'));
    avisa('Taula copiada. Ja la pots enganxar a un full de càlcul.');
  } catch {
    avisa('El navegador no deixa copiar. Baixa la imatge.', { to: 'compte' });
  }
}

// ─── La pàgina ───────────────────────────────────────────────────────
const llista = el('ul', { className: 'files' });
const zonaFitxers = el('section', { hidden: true }, el('h2', null, 'Fitxers'), llista);
const zonaTaula = el('section', { hidden: true });
const campCurs = el('input', {
  type: 'text',
  id: 'curs',
  maxLength: 10,
  oninput() {
    cursEscrit = this.value.trim();
    pintaResum();
  },
});
const boto = (text, onclick, classe = '') =>
  el('button', { type: 'button', className: `boto ${classe}`, onclick }, text);
const taula = el('div', { className: 'marc-resum' });
const avisos = el('ul', { className: 'avisos-resultats' });

function pinta() {
  omple(llista, ...fitxers.map(filaDeFitxer));
  zonaFitxers.hidden = !fitxers.length;
  if (!cursEscrit) campCurs.value = curs();
  pintaResum();
}
function pintaResum() {
  const D = dades();
  zonaTaula.hidden = !D.length;
  const A = D.filter((d) => d.edicions.length > 1).map(
    (d) =>
      `A ${d.competencia.nom} hi ha barrejades proves del ${enumera(d.edicions)}: els resultats no es poden comparar.`,
  );
  omple(avisos, ...A.map((a) => el('li', null, a)));
  avisos.hidden = !A.length;
  omple(taula, D.length > 0 && pintaTaula(D));
}
async function comencaDeNou() {
  const si = await confirma({
    titol: 'Vols treure tots els fitxers?',
    text: `N’hi ha ${fitxers.length}. Als fitxers no els passa res: només es treuen d’aquesta pàgina.`,
    si: 'Treure’ls',
    no: 'No',
  });
  if (!si) return;
  fitxers = [];
  cursEscrit = null;
  pinta();
}

zonaFitxers.append(
  el('p', { className: 'eines-resum' }, boto('Treure’ls tots', comencaDeNou, 'petit')),
);
zonaTaula.append(
  el('h2', null, 'Resum'),
  avisos,
  el(
    'div',
    { className: 'eines-resum' },
    el('label', { for: 'curs' }, 'Curs'),
    campCurs,
    boto('Copiar la taula', () => copia(dades())),
    boto(
      'Baixar la imatge',
      async () => baixa(await imatge(dades()), nomFitxer(['resum-de-nivells', curs()], 'png')),
      'principal',
    ),
  ),
  taula,
  el(
    'p',
    { className: 'mut' },
    'Segons el percentatge d’encerts, arrodonit: baixa, menys del 50 %; mitjana-baixa, del 50 al 66 %; mitjana-alta, del 67 al 83 %; alta, a partir del 84 %. La imatge no porta la columna «Alumnes».',
  ),
);

document.body.append(
  el(
    'header',
    { className: 'capcalera' },
    el(
      'a',
      { className: 'titol', href: './', title: 'Tornar al corrector' },
      el('b', null, 'Competències bàsiques'),
      el('span', { className: 'subtitol' }, 'Resum del centre'),
    ),
    el('nav'),
    el(
      'div',
      { className: 'eines' },
      el('a', { className: 'boto', href: './' }, 'Tornar al corrector'),
    ),
  ),
  el(
    'main',
    { className: 'inici resum-centre' },
    el(
      'section',
      { className: 'zona-fitxers' },
      icona('puja'),
      el('h1', null, 'Deixa aquí els Excel de resultats de tots els grups'),
      el(
        'button',
        {
          type: 'button',
          className: 'boto principal',
          onclick: async () => rep(await triaFitxers({ accepta: '.xlsx,.xls' })),
        },
        'Triar fitxers',
      ),
      el('p', { className: 'fort' }, 'Els fitxers no surten d’aquest ordinador.'),
      el(
        'p',
        null,
        'Són els que es baixen amb «Baixar» i «Resultats», de totes les competències alhora. T’avisaré si n’hi ha cap de repetit.',
      ),
    ),
    zonaFitxers,
    zonaTaula,
  ),
);
escoltaFitxers(rep);
