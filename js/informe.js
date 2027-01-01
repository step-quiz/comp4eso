// ═══════════════════════════════════════════════════════════════════════
// js/informe.js — Què diu l'informe d'un alumne per a la família.
//
// Totes les frases són aquí i a data/edicions.js. Aquest fitxer no sap com es
// dibuixen: ho fan informe-word.js i informe-pdf.js, que diuen el mateix.
// ═══════════════════════════════════════════════════════════════════════

import { NIVELLS } from './puntuacio.js';

export const TARONJA = '#e87722';

const COM = {
  NA: 'no assoleix',
  AS: 'assoleix amb domini suficient',
  AN: 'assoleix amb bon domini',
  AE: 'assoleix amb molt bon domini',
};

/**
 * r: una fila de resultats() de js/puntuacio.js. examen: js/prova.js. centre: { centre, curs }.
 * El gràfic té quatre franges, de la més alta a la més baixa; el punt va a la seva, a `alt` del terra (de 0 a 1).
 */
export function informe({ alumne, nota }, examen, { centre, curs }) {
  const { competencia, edicio } = examen;
  const { columna, noms, nota: peu } = competencia.habilitats;
  const franja = NIVELLS.indexOf(nota.nivell);
  const [des, fins] = [NIVELLS[franja - 1]?.fins ?? 0, Math.min(100, nota.nivell.fins)];
  const files = nota.habilitats.map(({ id, fets, total, pct, nivell }) => ({
    nom: noms[id],
    puntuacio: `${fets}/${total} (${pct} %)`,
    nivell: nivell.nom + (nivell.id === 'NA' ? '*' : ''),
    baix: nivell.id === 'NA',
  }));
  return {
    titol: `Avaluació de final d’etapa · ${curs}`,
    subtitol: [
      '4t d’ESO',
      centre,
      curs !== edicio && `Prova de l’edició ${edicio}`, // només es diu si no és la d'aquell curs
    ]
      .filter(Boolean)
      .join(' · '),
    per: 'Informe per a la família',
    salutacio: 'Benvolguda família,',
    presentacio:
      'Els presentem els resultats del seu fill/a en l’avaluació de final d’etapa de 4t d’ESO, que ha corregit el centre. Són una informació orientativa important sobre el seu aprenentatge.',
    alumne: `Alumne/a: ${alumne.nom}`,
    competencia: competencia.sencer.toUpperCase(),
    color: competencia.color,
    sintesi: `L’alumne/a ${COM[nota.nivell.id]} ${competencia.que}.`,
    franges: NIVELLS.toReversed().map((n) => ({
      nom: `Nivell ${n.nom.toLowerCase()}`,
      seva: n === nota.nivell,
    })),
    alt: Math.min(1, Math.max(0, (nota.pct - des) / (fins - des))),
    taula: { columnes: [columna, 'Puntuació', 'Nivell'], files },
    nota: files.some((f) => f.baix) ? `* ${peu}` : '',
    peu: 'Els nivells d’assoliment els calcula el centre educatiu.',
  };
}
