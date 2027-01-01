// ═══════════════════════════════════════════════════════════════════════
// js/finestra-resultats.js — Els resultats del grup: per alumne i per pregunta.
// ═══════════════════════════════════════════════════════════════════════

import { alumnes } from '../comu/feina.js';
import { avisa } from '../comu/pantalla/avis.js';
import { obreResultats } from '../comu/pantalla/resultats.js';
import { faltenA } from '../comu/pantalla/clau.js';
import {
  avisosDe,
  columnesDAlumnes,
  columnesDePreguntesFallades,
  filesDAlumnes,
  notesDe,
  preguntesFallades,
  resumDe,
} from './documents.js';
import { examenDe } from './prova.js';

const ordre = {}; // com s'ha ordenat cada pestanya, mentre dura la visita

export async function mostraResultats(app, { baixa, clau }) {
  const f = app.feina.ara;
  const e = examenDe(f);
  const respostes = f.clau?.respostes;
  if (!respostes || faltenA(respostes).length) {
    avisa(respostes ? 'La clau encara no és completa.' : 'Per veure els resultats cal la clau.', {
      to: 'compte',
      accio: { text: 'Posar-la', fes: clau },
      clau: 'resultats',
    });
    return clau();
  }
  const R = filesDAlumnes(f, notesDe(f));
  const P = R.length ? preguntesFallades(f) : [];
  const triada = await obreResultats({
    titol: `Resultats · ${[e.nom, f.nom].filter(Boolean).join(' · ')}`,
    vistes: [
      {
        id: 'alumnes',
        nom: `Alumnes · ${R.length}`,
        files: R,
        columnes: columnesDAlumnes(e),
        avisos: avisosDe(R),
        resum: resumDe(R),
      },
      {
        id: 'preguntes',
        nom: `Preguntes · ${P.length}`,
        files: P,
        columnes: columnesDePreguntesFallades(e, respostes),
        avisos: [],
        resum:
          'De la més fallada a la que menys. Toca una columna per ordenar-les d’una altra manera.',
        quieta: true,
      },
    ],
    activa: 'alumnes',
    ordre,
    peu: [
      { text: 'Clau', fes: (w) => (w.tanca(), clau()) },
      { text: 'Baixar', fes: baixa },
    ],
  });
  if (triada && alumnes(f).includes(triada.alumne)) app.vesA(triada.alumne.id);
}
