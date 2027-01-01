// ═══════════════════════════════════════════════════════════════════════
// data/cat-2025-26.js — Llengua catalana, prova del curs 2025-26.
//
// Font: el PDF de l'Agència d'Avaluació i Prospectiva de l'Educació, «Descripció
// de les proves, especificacions i claus de respostes». Cada bloc porta, per
// ordre, el procés cognitiu i la resposta correcta de cada ítem. L'expressió
// escrita no hi és: es corregeix a part. Què vol dir cada camp: NEW_EDITION.md.
// ═══════════════════════════════════════════════════════════════════════

import { abcd, vf } from './peces.js';

export default [
  {
    nom: 'Comprensió oral',
    curt: 'Oral',
    color: '#b03020',
    items: abcd(1, 10),
    habilitats: 'LOI RID III LOI III RID RID III RVC RVC',
    clau: 'BCDDADCCAB',
  },
  {
    nom: 'Comprensió escrita (1)',
    curt: 'Escrita 1',
    color: '#1a4f8a',
    items: [...abcd(11, 13), ...vf('14.1', '14.4'), ...abcd(15, 22)],
    habilitats: 'RID III LOI RID RID RID RID III RID III III LOI RID RVC RVC',
    clau: 'ACC VFVF CCBAABAB',
  },
  {
    nom: 'Comprensió escrita (2)',
    curt: 'Escrita 2',
    color: '#2a7a3a',
    items: [...abcd(23, 26), ...vf('27.1', '27.4'), ...abcd(28, 38)],
    habilitats: 'RID III RID LOI RID RID RID RID III III LOI LOI III RID RID RVC RVC RVC III',
    clau: 'DABB VFFF BDCDDADCBCC',
  },
];
