// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/resultats.js — La taula de resultats: ordenar-la, copiar-la i
// anar a l'alumne amb un clic.
//
// columnes: [{ id, titol, titolLlarg, valor(fila), text(fila), dibuix(fila), dreta, creixent }]. valor() és el que s'ordena i text(),
// el que es veu i es copia; dibuix(), si hi és, un element per veure en lloc del text. Una fila sense valor queda sempre al
// final.
// ═══════════════════════════════════════════════════════════════════════

import { el, omple } from '../base.js';
import { obreFinestra } from './dialeg.js';

const compara = (a, b) =>
  typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), 'ca', { numeric: true });
const buit = (v) => v === null || v === undefined || v === '';

/** Files ordenades per una columna. Les iguals conserven l'ordre que portaven. */
export function ordena(files, columna, cap) {
  return files.toSorted((x, y) => {
    const [a, b] = [columna.valor(x), columna.valor(y)];
    if (buit(a) || buit(b)) return buit(a) - buit(b);
    return cap * compara(a, b);
  });
}

/** La taula com a text amb tabuladors, per enganxar-la a un full de càlcul. */
const perCopiar = (columnes, files) =>
  [columnes.map((c) => c.titol), ...files.map((f) => columnes.map((c) => c.text(f)))]
    .map((f) => f.join('\t'))
    .join('\n');

/**
 * vistes: [{ id, nom, files, columnes, avisos: [text], resum, quieta }], una per pestanya. Les files d'una de quieta no es
 * poden clicar. ordre: { [id de vista]: { col, cap } }, que es conserva entre una vegada i l'altra. Torna la promesa de la
 * fila que s'ha clicat, o null.
 */
export function obreResultats({ titol, vistes, activa, ordre, peu = [] }) {
  let vista = vistes.find((v) => v.id === activa) || vistes[0];
  const pestanyes = el('div', {
    className: 'pestanyes-text',
    role: 'tablist',
    'aria-label': 'Taules',
  });
  const avisos = el('ul', { className: 'avisos-resultats' });
  const resum = el('p', { className: 'resum' });
  const taula = el('table', { className: 'resultats' });
  const copia = el(
    'button',
    { type: 'button', className: 'boto', onclick: copiaTaula },
    'Copiar la taula',
  );
  const w = obreFinestra({
    titol,
    mida: 'gran',
    classe: 'finestra-resultats',
    cos: [
      vistes.length > 1 && pestanyes,
      avisos,
      resum,
      el('div', { className: 'marc-taula' }, taula),
    ],
    peu: [
      copia,
      ...peu.map((p) =>
        el('button', { type: 'button', className: 'boto', onclick: () => p.fes(w) }, p.text),
      ),
      el(
        'button',
        { type: 'button', className: 'boto principal', onclick: () => w.tanca() },
        'Tancar',
      ),
    ],
  });

  const enOrdre = () => {
    const o = ordre[vista.id];
    const c = o && vista.columnes.find((x) => x.id === o.col);
    return c ? ordena(vista.files, c, o.cap) : vista.files;
  };
  function tria(col) {
    const o = ordre[vista.id];
    const c = vista.columnes.find((x) => x.id === col);
    // els números, de més a menys el primer cop: és el que se sol buscar, si no són un ordre
    ordre[vista.id] = { col, cap: o?.col === col ? -o.cap : c.dreta && !c.creixent ? -1 : 1 };
    pinta();
  }
  async function copiaTaula() {
    try {
      await navigator.clipboard.writeText(perCopiar(vista.columnes, enOrdre()));
      copia.textContent = 'Copiada ✓';
    } catch {
      copia.textContent = 'El navegador no deixa copiar';
    }
    setTimeout(() => (copia.textContent = 'Copiar la taula'), 2500);
  }

  function pinta() {
    omple(
      pestanyes,
      ...vistes.map((v) =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': String(v === vista),
            onclick: () => {
              vista = v;
              pinta();
            },
          },
          v.nom,
        ),
      ),
    );
    omple(avisos, ...vista.avisos.map((a) => el('li', null, a)));
    avisos.hidden = !vista.avisos.length;
    omple(resum, vista.resum);
    const o = ordre[vista.id];
    const cap = vista.columnes.map((c) => {
      const ara = o?.col === c.id ? o.cap : 0;
      return el(
        'th',
        {
          scope: 'col',
          className: c.dreta ? 'dreta' : '',
          'aria-sort': ara ? (ara > 0 ? 'ascending' : 'descending') : 'none',
        },
        el(
          'button',
          {
            type: 'button',
            title: `Ordenar per ${c.titolLlarg || c.titol}`,
            onclick: () => tria(c.id),
          },
          c.titol,
          el('span', { 'aria-hidden': 'true' }, ara ? (ara > 0 ? ' ↑' : ' ↓') : ''),
        ),
      );
    });
    omple(
      taula,
      el('thead', null, el('tr', null, ...cap)),
      el(
        'tbody',
        null,
        ...enOrdre().map((f) =>
          el(
            'tr',
            {
              className: `${f.classe || ''} ${vista.quieta ? 'quieta' : ''}`,
              onclick: vista.quieta ? null : () => w.tanca(f),
              title: vista.quieta ? null : 'Veure el full i les respostes',
            },
            ...vista.columnes.map((c, i) => {
              const t = c.dibuix?.(f) ?? c.text(f);
              const dins =
                i === 0 && !vista.quieta
                  ? el('button', { type: 'button', className: 'enllac' }, t)
                  : t;
              return el(
                'td',
                { className: [c.dreta && 'dreta', c.classe].filter(Boolean).join(' ') },
                dins,
              );
            }),
          ),
        ),
      ),
    );
  }
  pinta();
  return w.resultat;
}
