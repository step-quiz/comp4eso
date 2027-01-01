// ═══════════════════════════════════════════════════════════════════════
// js/main.js — El corrector de 4t: les peces que són només d'aquestes
// proves. La resta la munta comu/pantalla/munta.js.
// ═══════════════════════════════════════════════════════════════════════

import { el, plural } from '../comu/base.js';
import { alumnes, novaFeina, obreSeccio } from '../comu/feina.js';
import { pendents } from '../comu/pantalla/alumnes.js';
import { tria } from '../comu/pantalla/dialeg.js';
import { munta } from '../comu/pantalla/munta.js';
import { ajuda } from './ajuda.js';
import { dadesDelCentre, posaCentre } from './centre.js';
import { deFiles, deTxt, serveixPer } from './clau.js';
import { quart } from './corrector.js';
import { campsPerBaixar, documents, llibreDeLaFeina, nomDeLaFeina, notesDe } from './documents.js';
import {
  clauDe,
  estatDe,
  obreClau,
  posaClau,
  reconcilia,
  respostesPosades,
} from './finestra-clau.js';
import { mostraResultats } from './finestra-resultats.js';
import { FORMAT_RESULTATS, feinaDeLlibre, llegeixMeta } from './fitxer.js';
import { lecturaDe4t } from './lectura.js';
import { nomsDeLaFeina } from './noms-feina.js';
import { EXAMENS, PENDENTS, examen, examenDe } from './prova.js';

const nomSencer = (f) => [examenDe(f).nom, f.nom].filter(Boolean).join(' · ');

/** Quina prova és: un examen o null si es deixa de contestar. mes: el que hi ha d'haver entre el text i els botons. */
const triaExamen = (titol, text, examens = EXAMENS, ...mes) =>
  tria({
    titol,
    text: [text, ...mes],
    opcions: examens.map((e) => ({ text: e.nom, valor: e })),
    mida: 'mitjana',
  });

/** Què hi ha en un Excel: una feina, una clau o res que es conegui. null si es deixa de contestar una pregunta. */
async function entenLlibre(fulls, nom) {
  const M = llegeixMeta(fulls);
  if (M.dada('FORMAT') === FORMAT_RESULTATS || fulls.some((x) => x.nom === 'Resultats CB4'))
    throw new Error(
      `${nom} és un fitxer de resultats. Serveix per al «Resum del centre», que és a la pantalla d’inici.`,
    );
  const r = feinaDeLlibre(fulls, nom);
  if (r) {
    // el centre que porta el fitxer només es fa servir si aquí encara no se n'ha escrit cap
    const oberta = () => r.centre && !dadesDelCentre().centre && posaCentre({ centre: r.centre });
    return { ...r, oberta };
  }
  const dit = examen(M.dada('EXAMEN'));
  const visibles = fulls.filter((x) => !x.ocult);
  const E = dit
    ? [dit]
    : [
        ...new Set(
          visibles.filter((x) => x.files.length <= 60).flatMap((x) => serveixPer(x.files)),
        ),
      ];
  if (!E.length) return {};
  const e =
    E.length === 1 ? E[0] : await triaExamen('De quina prova és aquesta clau?', `La de ${nom}.`, E);
  if (!e) return null;
  const respostes = visibles.map((x) => deFiles(x.files, e)).find(Boolean);
  return respostes ? { clau: { examen: e.id, respostes }, dita: e.nom, avisos: [] } : {};
}

/** Un .txt només pot ser una clau de la versió anterior. */
function entenText(text) {
  const clau = deTxt(text);
  return clau ? { clau, dita: examen(clau.examen).nom, avisos: [] } : {};
}

munta(quart, (app) => {
  const nova = (id, canvis = {}) =>
    obreSeccio(novaFeina(quart.id, { clau: clauDe(app, id), ...canvis }), id);
  return {
    titol: nomSencer,
    subtitol: (f) => (f ? nomSencer(f) : 'Avaluació de 4t d’ESO'),
    resum(f) {
      const p = pendents(f).length;
      return {
        titol: nomSencer(f),
        detall: [plural(alumnes(f).length, 'alumne', 'alumnes'), p && `${p} per mirar`]
          .filter(Boolean)
          .join(' · '),
      };
    },
    inici: {
      presentacio: [
        el('p', { className: 'fort' }, 'Els fulls no surten d’aquest ordinador.'),
        el(
          'p',
          null,
          'PDF, JPG o PNG, millor en escala de grisos i a 200 ppp o més. L’aplicació ja veu de quina prova són.',
        ),
        ...PENDENTS.map(({ edicio, quan }) =>
          el(
            'p',
            { className: 'mut' },
            `La prova del ${edicio} hi serà quan l’Agència la publiqui${quan ? ` (es fa el ${quan})` : ''}.`,
          ),
        ),
      ],
      opcions: [
        {
          text: 'Posar la clau de respostes',
          detall: 'L’oficial ja hi és. També pots enganxar-ne una o teclejar-la',
          fes: () => obreClau(app),
        },
        {
          text: 'Resum del centre',
          detall:
            'Quants alumnes de cada nivell hi ha, amb els Excel de resultats de tots els grups',
          fes: () => location.assign('resum.html'),
        },
      ],
    },
    async comenca(text) {
      const grup = el('input', {
        type: 'text',
        id: 'grup-nou',
        className: 'camp-grup',
        maxLength: 20,
        placeholder: 'per exemple, 4t A',
      });
      const camp = el(
        'p',
        { className: 'grup-nou' },
        el('label', { for: 'grup-nou' }, 'Grup (si vols): '),
        grup,
      );
      const e = await triaExamen('De quina prova són?', text, EXAMENS, camp);
      return e && nova(e.id, { nom: grup.value.trim() });
    },
    clau: {
      estat(f) {
        if (f) return estatDe(app, f.activa);
        const posades = EXAMENS.filter((e) => respostesPosades(app, e.id)).length;
        return posades
          ? { detall: posades === 1 ? 'n’hi ha una' : `n’hi ha ${posades}`, com: 'fet' }
          : { detall: 'l’oficial o la teva', com: 'pendent' };
      },
      obre: () => obreClau(app),
      posa: (clau) => posaClau(app, clau),
      reconcilia: (clau, f) => reconcilia(app, clau, f),
    },
    entenLlibre,
    entenText,
    fitxer: { nom: nomDeLaFeina, llibre: llibreDeLaFeina },
    quantesNotes: (f) => notesDe(f).length,
    documents,
    dadesPerBaixar: campsPerBaixar(app),
    resultats: ({ baixa }) => mostraResultats(app, { baixa, clau: () => obreClau(app) }),
    noms: nomsDeLaFeina(app),
    ajuda,
    lectura: lecturaDe4t(app, { nova }),
  };
});
