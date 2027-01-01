// ═══════════════════════════════════════════════════════════════════════
// data/edicions.js — Quines proves hi ha: les competències i les edicions.
//
// És l'únic fitxer que diu quins anys coneix l'aplicació. Una EDICIÓ és la
// prova que es va fer un curs; es pot corregir en un curs posterior, i per
// això no s'ha de confondre amb el curs que surt als informes.
//
// Una edició es pot publicar competència per competència: la que encara és
// buida surt com a pendent. Per afegir-ne: NEW_EDITION.md.
// ═══════════════════════════════════════════════════════════════════════

import CAT_2627 from './cat-2026-27.js';
import CT_2627 from './ct-2026-27.js';
import MAT_2627 from './mat-2026-27.js';
import CAT_2526 from './cat-2025-26.js';
import CT_2526 from './ct-2025-26.js';
import MAT_2526 from './mat-2025-26.js';
import { respostesDe } from './peces.js';

/** L'edició dels fitxers antics que no en deien cap. */
export const EDICIO_ANTIGA = '2025-26';

/**
 * Les competències, en l'ordre en què surten. nom: a tot arreu; curt: on no hi cap; sencer: a l'informe.
 * habilitats: { columna, nom de cadascuna, nota dels informes }, en l'ordre de les taules oficials. Són les mateixes a totes
 * les edicions: si l'Agència les canvia, s'hauran de passar a cada edició.
 */
export const COMPETENCIES = {
  cat: {
    nom: 'Llengua catalana',
    curt: 'Català',
    sencer: 'Competència en llengua catalana',
    que: 'la competència en comunicació lingüística en llengua catalana',
    color: '#b03020',
    habilitats: {
      columna: 'Procés cognitiu',
      nota: 'Convé reforçar aquest procés.',
      noms: {
        LOI: 'Localitzar i obtenir informació',
        RID: 'Realitzar inferències directes',
        III: 'Integrar i interpretar idees i informacions',
        RVC: 'Reflexionar i valorar continguts i informacions',
      },
    },
  },
  mat: {
    nom: 'Matemàtiques',
    curt: 'Mates',
    sencer: 'Competència matemàtica',
    que: 'la competència matemàtica',
    color: '#1a4f8a',
    habilitats: {
      columna: 'Sentit matemàtic',
      nota: 'Convé reforçar aquest sentit.',
      noms: {
        NUM: 'Sentit numèric',
        EiM: 'Sentit espacial i de la mesura',
        ALG: 'Sentit algebraic',
        EST: 'Sentit estocàstic',
      },
    },
  },
  ct: {
    nom: 'Cientificotecnològica',
    curt: 'Científica',
    sencer: 'Competència cientificotecnològica',
    que: 'la competència cientificotecnològica',
    color: '#7a3090',
    habilitats: {
      columna: 'Descriptor competencial',
      nota: 'Convé reforçar aquest descriptor.',
      noms: {
        DC1: 'Investigar i explicar fenòmens naturals',
        DC2: 'Plantejar i desenvolupar projectes tecnològics',
        DC3: 'Interpretar i comunicar informació de caràcter cientificotecnològic',
        DC4: 'Proposar accions fonamentades científicament per preservar la salut i el medi ambient',
      },
    },
  },
};

/** La més nova primer. quan: el dia de la prova, si encara no s'ha publicat. */
const EDICIONS = [
  {
    id: '2026-27',
    quan: '15 i 16 d’abril de 2027',
    cat: CAT_2627,
    mat: MAT_2627,
    ct: CT_2627,
  },
  { id: '2025-26', quan: '', cat: CAT_2526, mat: MAT_2526, ct: CT_2526 },
];

const paraules = (text) => (text || '').split(/\s+/).filter(Boolean);

/** Els problemes d'una prova: el que no quadra entre els ítems, les habilitats i la clau. */
export function comprova(blocs, comp) {
  const P = [];
  const vistes = new Set();
  for (const b of blocs) {
    const n = b.items?.length ?? 0;
    const H = paraules(b.habilitats);
    if (!b.nom || !b.curt || !/^#[0-9a-f]{6}$/i.test(b.color ?? ''))
      P.push(`${b.nom || 'un bloc'}: hi ha d’haver nom, curt i color (#rrggbb)`);
    if (!n) P.push(`${b.nom}: no té cap ítem`);
    if (H.length !== n) P.push(`${b.nom}: té ${n} ítems i ${H.length} habilitats`);
    for (const h of H)
      if (!COMPETENCIES[comp].habilitats.noms[h])
        P.push(`${b.nom}: l’habilitat «${h}» no existeix`);
    if (b.clau && !respostesDe(b.clau, b.items))
      P.push(`${b.nom}: la clau «${b.clau}» no quadra amb els ítems`);
    for (const { etiqueta } of b.items ?? []) {
      if (vistes.has(etiqueta)) P.push(`la pregunta ${etiqueta} està repetida`);
      vistes.add(etiqueta);
    }
  }
  const ambClau = blocs.filter((b) => b.clau).length;
  if (ambClau && ambClau < blocs.length) P.push('hi ha blocs amb la clau i blocs sense');
  return P;
}

/**
 * Totes les proves, per edició i competència:
 *   { id, comp, edicio, quan, estat, problemes, blocs, items, habilitats, clau }
 *     id           'mat 2025-26'
 *     estat        'be', 'pendent' si encara no hi ha dades o 'mal' si no quadren
 *     blocs        [{ nom, curt, color, des, fins }], amb els ítems de des a fins, sense incloure'l
 *     items        els de tots els blocs seguits (peces.js)
 *     habilitats   el codi de la de cada ítem
 *     clau         la lletra correcta de cada ítem, o null si l'Agència encara no l'ha publicada
 */
export const PROVES = EDICIONS.flatMap((e) =>
  Object.keys(COMPETENCIES).map((comp) => {
    const dades = e[comp];
    const problemes = comprova(dades, comp);
    let fins = 0;
    const blocs = dades.map(({ nom, curt, color, items }) => {
      const des = fins;
      fins += items?.length ?? 0;
      return { nom, curt, color, des, fins };
    });
    return {
      id: `${comp} ${e.id}`,
      comp,
      edicio: e.id,
      quan: e.quan,
      estat: !dades.length ? 'pendent' : problemes.length ? 'mal' : 'be',
      problemes,
      blocs,
      items: dades.flatMap((b) => b.items ?? []),
      habilitats: dades.flatMap((b) => paraules(b.habilitats)),
      clau:
        dades.length && dades.every((b) => b.clau) && !problemes.length
          ? dades.flatMap((b) => respostesDe(b.clau, b.items))
          : null,
    };
  }),
);
