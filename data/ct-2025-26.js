// ═══════════════════════════════════════════════════════════════════════
// data/ct-2025-26.js — Competència cientificotecnològica, prova del curs 2025-26.
//
// Font: el PDF de l'Agència d'Avaluació i Prospectiva de l'Educació, «Descripció
// general de la prova, especificacions dels ítems i clau de respostes».
// Cada bloc porta, per ordre, el descriptor competencial i la resposta
// correcta de cada ítem. Què vol dir cada camp: NEW_EDITION.md.
// ═══════════════════════════════════════════════════════════════════════

import { abcd, abcde, bin } from './peces.js';

export default [
  {
    nom: 'Act. 1 · L’Hidrogen Verd',
    curt: 'Act. 1',
    color: '#7a3090',
    items: [
      ...abcd(1),
      ...bin('2.1', '2.4', 'Avantatge', 'Inconvenient'),
      ...abcd(3),
      ...bin('4.1', '4.4', 'Actiu', 'Passiu'),
      ...abcd(5, 7),
    ],
    habilitats: 'DC1 DC2 DC2 DC2 DC2 DC3 DC2 DC2 DC2 DC2 DC2 DC1 DC4',
    clau: 'A Av In In Av C Pa Ac Ac Pa BDA',
  },
  {
    nom: 'Act. 2 · Donar Sang és Donar Vida',
    curt: 'Act. 2',
    color: '#a84a16',
    items: [...abcd(8, 17), ...abcde('18.1', '18.4')],
    habilitats: 'DC1 DC4 DC1 DC1 DC4 DC3 DC4 DC3 DC3 DC1 DC3 DC3 DC3 DC3',
    clau: 'AAADADDDCD DACB',
  },
  {
    nom: 'Act. 3 · Observació de la Fauna Salvatge',
    curt: 'Act. 3',
    color: '#1a7040',
    items: [
      ...abcd(19, 22),
      ...bin('23.1', '23.4', 'Positiu', 'Negatiu'),
      ...bin('24.1', '24.4', 'Sí', 'No'),
      ...abcd(25),
    ],
    habilitats: 'DC2 DC2 DC2 DC1 DC4 DC4 DC4 DC4 DC3 DC3 DC3 DC3 DC4',
    clau: 'CCBB Po Ne Ne Po Sí No Sí No B',
  },
];
