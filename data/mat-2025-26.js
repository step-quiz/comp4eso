// ═══════════════════════════════════════════════════════════════════════
// data/mat-2025-26.js — Matemàtiques, prova del curs 2025-26.
//
// Font: el PDF de l'Agència d'Avaluació i Prospectiva de l'Educació, «Descripció
// general de la prova, especificacions dels ítems i clau de respostes».
// Cada bloc porta, per ordre, el sentit matemàtic i la resposta correcta de
// cada ítem. Què vol dir cada camp: NEW_EDITION.md.
// ═══════════════════════════════════════════════════════════════════════

import { abcd } from './peces.js';

export default [
  {
    nom: 'Act. 1 · L’Ascensor',
    curt: 'Act. 1',
    color: '#b03020',
    items: abcd(1, 8),
    habilitats: 'NUM NUM EiM EiM ALG ALG EiM EiM',
    clau: 'CCDCADAB',
  },
  {
    nom: 'Act. 2 · Els Paquets Llaunes',
    curt: 'Act. 2',
    color: '#1a4f8a',
    items: abcd(9, 13),
    habilitats: 'EiM EiM ALG ALG ALG',
    clau: 'ADBCD',
  },
  {
    nom: 'Act. 3 · L’Hotel',
    curt: 'Act. 3',
    color: '#8a5600',
    items: abcd(14, 21),
    habilitats: 'EST EST EST EST ALG ALG ALG ALG',
    clau: 'ACACBAAD',
  },
  {
    nom: 'Act. 4 · Botons',
    curt: 'Act. 4',
    color: '#2a7a3a',
    items: abcd(22, 32),
    habilitats: 'NUM EST EiM NUM EiM NUM NUM NUM EST EST EST',
    clau: 'CBBBADCDABB',
  },
];
