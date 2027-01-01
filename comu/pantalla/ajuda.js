// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/ajuda.js — La finestra d'ajuda.
// ═══════════════════════════════════════════════════════════════════════

import { el } from '../base.js';
import { DIES } from '../magatzem.js';
import { obreFinestra } from './dialeg.js';
import { taulaDeTecles } from './tecles.js';

/** Un apartat que s'obre i es tanca. */
const apartat = ({ titol, cos, obert = false }) =>
  el('details', { open: obert }, el('summary', null, titol), el('div', null, ...cos));

const llista = (nom, ...coses) => el(nom, null, ...coses.map((c) => el('li', null, ...[c].flat())));
export const passes = (...coses) => llista('ol', ...coses);
export const punts = (...coses) => llista('ul', ...coses);

function apartatDesar(desat) {
  const casella = el('input', {
    type: 'checkbox',
    checked: desat.permis === true,
    onchange: () => desat.posaPermis(casella.checked),
  });
  return {
    titol: 'Què es desa, i on',
    cos: [
      el('p', null, el('label', null, casella, ' Desar la feina sola en aquest navegador')),
      punts(
        `Es desen els noms, les respostes i la clau. S’esborren al cap de ${DIES} dies de no tocar-los.`,
        'Els fulls escanejats no es desen ni s’envien enlloc. Quan continuïs una feina, els hauràs de tornar a obrir.',
        'Per passar la feina a un altre ordinador, baixa’n el fitxer: «Baixar» i «Tota la feina».',
      ),
    ],
  };
}

/** passos i preguntes: el que hi diu cada prova, llistes d'elements. obre: 'tecles', per obrir-la per aquest apartat. */
export function obreAjuda({ passos, preguntes, desat, simula, opcions = 5, obre = null }) {
  const w = obreFinestra({
    titol: 'Ajuda',
    classe: 'ajuda',
    cos: [
      apartat({ titol: 'Com es fa, pas a pas', cos: passos, obert: obre === null }),
      apartat({
        titol: 'Totes les tecles',
        cos: [taulaDeTecles(opcions)],
        obert: obre === 'tecles',
      }),
      apartat(apartatDesar(desat)),
      apartat({ titol: 'Preguntes freqüents', cos: preguntes }),
    ],
    peu: [
      el(
        'button',
        { type: 'button', className: 'boto', onclick: () => (w.tanca(), simula()) },
        'Provar-ho amb fulls inventats',
      ),
      el(
        'button',
        { type: 'button', className: 'boto principal', onclick: () => w.tanca() },
        'Tancar',
      ),
    ],
  });
  return w.resultat;
}
