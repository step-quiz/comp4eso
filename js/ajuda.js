// ═══════════════════════════════════════════════════════════════════════
// js/ajuda.js — El que diu l'ajuda sobre les proves de 4t.
// ═══════════════════════════════════════════════════════════════════════

import { el } from '../comu/base.js';
import { passes } from '../comu/pantalla/ajuda.js';

const b = (text) => el('b', null, text);

const passos = () => [
  passes(
    [
      b('Escaneja els fulls de respostes'),
      ' en escala de grisos, no en blanc i negre pur, i a 200 ppp o més. Tant és si van a doble cara. Fes una feina per grup.',
    ],
    [
      b('Deixa’ls anar a la pantalla d’inici.'),
      ' L’aplicació veu de quina prova són, llegeix les respostes i et pregunta només el que no veu clar.',
    ],
    [
      b('Posa els noms.'),
      ' Els fulls de 4t no porten cap codi: surt la capçalera de cadascun i hi escrius qui és. Amb la llista de la classe enganxada, n’hi ha prou amb les primeres lletres.',
    ],
    [
      b('Repassa les respostes.'),
      ' Amb Tab vas de dubte en dubte: el full es mou sol fins a la pregunta. Retorn accepta el que s’ha llegit; si no és això, prem la tecla bona.',
    ],
    [b('Posa la clau.'), ' L’oficial ja hi és i es posa amb un botó.'],
    [
      b('Mira els resultats'),
      ', per alumne i per pregunta, i baixa’ls. Els informes per a les famílies surten en Word o en PDF.',
    ],
  ),
  el('p', null, 'Sense escàner, tria «Entrar les respostes a mà» i tecleja-les mirant el paper.'),
];

const pregunta = (que, ...resposta) => [el('dt', null, que), el('dd', null, ...resposta)];
const preguntes = () => [
  el(
    'dl',
    null,
    ...pregunta(
      'Com es calcula el nivell?',
      'Amb el percentatge d’encerts, arrodonit: menys del 50 %, baix; fins al 66 %, mitjà-baix; fins al 83 %, mitjà-alt; a partir del 84 %, alt. Els errors no resten.',
    ),
    ...pregunta(
      'Quines tecles van a les preguntes de vertader o fals?',
      'La primera casella és la A i la segona, la S, com a totes les altres. També valen la V i la F.',
    ),
    ...pregunta(
      'I si hi ha dues creus?',
      'La resposta no és vàlida i no suma. Si l’alumne ha omplert una casella sencera, l’ha anul·lada, i val la creu nova; si després l’ha encerclada, la torna a donar per bona. Són les instruccions del full.',
    ),
    ...pregunta(
      'Un full no és de l’alumne que diu.',
      'A sobre del full, prem «No és seu…» i tria de qui és. Les respostes hi van amb ell.',
    ),
    ...pregunta(
      'Com ho ajuntem tot el centre?',
      'Cada professor baixa els resultats del seu grup en Excel. A la pantalla d’inici, «Resum del centre» els ajunta i diu quants alumnes hi ha de cada nivell.',
    ),
    ...pregunta(
      'Els fulls s’envien enlloc?',
      'No. Es llegeixen dins del navegador i, quan tanques la pestanya, desapareixen.',
    ),
  ),
];

/** Els apartats de l'ajuda que són d'aquestes proves. */
export const ajuda = () => ({ passos: passos(), preguntes: preguntes() });
