// ═══════════════════════════════════════════════════════════════════════
// js/finestra-clau.js — La clau d'una prova de 4t dita a la finestra comuna
// (comu/pantalla/clau.js). Una part és la clau sencera d'un examen.
//
// El navegador en recorda una per examen. Si l'Agència ja l'ha publicada, la
// porta l'aplicació i es posa amb un botó.
// ═══════════════════════════════════════════════════════════════════════

import { el, plural, preferencies } from '../comu/base.js';
import { llegeixLlibre } from '../comu/excel.js';
import {
  diuPreguntes,
  faltenA,
  obreFinestraClau,
  queHiFalta,
  triaClau,
  xoquenA,
} from '../comu/pantalla/clau.js';
import { confirma } from '../comu/pantalla/dialeg.js';
import { icona } from '../comu/pantalla/icones.js';
import { deFiles, deText, deTxt, esLaOficial } from './clau.js';
import { EXAMENS, examen } from './prova.js';

const RECORDADES = 'comp4eso-claus'; // { 'mat 2025-26': [respostes] }

const recordades = () => preferencies.llegeix(RECORDADES, {});

/** Les respostes de la clau d'un examen: les de la feina oberta, si és d'aquell, o les que recorda el navegador. */
export function respostesPosades(app, id) {
  const f = app.feina.ara;
  return (f?.activa === id ? f.clau?.respostes : recordades()[id]) ?? null;
}
/** El mateix, com la vol una feina: { examen, respostes } o null. */
export function clauDe(app, id) {
  const respostes = respostesPosades(app, id);
  return respostes && { examen: id, respostes };
}

/** Posa la clau d'un examen; amb respostes null, la treu. */
function posaRespostes(app, id, respostes) {
  const f = app.feina.ara;
  if (!f?.simulada) {
    // la dels fulls inventats no val per a res més
    const { [id]: _, ...altres } = recordades();
    preferencies.desa(RECORDADES, respostes ? { ...altres, [id]: respostes } : altres);
  }
  if (f?.activa === id) {
    const clau = respostes && { examen: id, respostes };
    app.feina.canvia((g) => ({ ...g, clau }), { desfer: false });
  }
  app.repinta(); // la capçalera de la pantalla d'inici també la diu
}
export const posaClau = (app, clau) => clau && posaRespostes(app, clau.examen, clau.respostes);

/**
 * La clau que ha de quedar quan se n'obre una altra, o null si no n'hi ha cap. Si contradiu la que hi ha posada, es
 * pregunta quina val. f: la feina que la porta, si no ve sola.
 */
export async function reconcilia(app, delFitxer, f = null) {
  if (!delFitxer) return f && clauDe(app, f.activa);
  const { examen: id, respostes: noves } = delFitxer;
  const posades = respostesPosades(app, id);
  const combina = (mana, altres) => mana.map((v, q) => v ?? altres?.[q] ?? null);
  if (!posades) return delFitxer;
  const D = xoquenA(posades, noves);
  if (!D.length) return { examen: id, respostes: combina(noves, posades) };
  const e = examen(id);
  const frase = diuPreguntes(
    e.nom,
    D.map((q) => e.items[q].etiqueta),
  );
  const quina = await triaClau(frase);
  return {
    examen: id,
    respostes: quina === 'posada' ? combina(posades, noves) : combina(noves, posades),
  };
}

/** «oficial 2025-26», «no és completa», «és la teva», per a la capçalera. */
export function estatDe(app, id) {
  const e = examen(id);
  const respostes = respostesPosades(app, id);
  if (!respostes) return { detall: e.clau ? 'posa l’oficial' : 'encara no hi és', com: 'falta' };
  if (faltenA(respostes).length) return { detall: 'no és completa', com: 'falta' };
  return { detall: esLaOficial(e, respostes) ? `oficial ${e.edicio}` : 'completa', com: 'fet' };
}

export function obreClau(app, { on = null } = {}) {
  const f = app.feina.ara;
  const parts = f ? [examen(f.activa)] : EXAMENS;
  const respostes = (id) => respostesPosades(app, id);

  /** Una fila per prova: què hi ha i on es pot anar. */
  function posat(ara, vesA) {
    const fila = (e) => {
      const R = respostes(e.id);
      const falten = R ? faltenA(R).map((q) => e.items[q].etiqueta) : [];
      const com = !R ? 'cap' : falten.length ? 'mig' : 'fet';
      const diu = {
        cap: 'Encara no hi ha res.',
        mig: `${R?.length - falten.length} de ${R?.length}: ${queHiFalta(falten)}.`,
        fet: esLaOficial(e, R) ? 'L’oficial.' : 'Completa.',
      }[com];
      return el(
        'li',
        { className: com },
        el(
          'button',
          {
            type: 'button',
            className: e.id === ara ? 'ara' : '',
            title: 'Veure-la o canviar-la',
            onclick: () => vesA(e.id),
          },
          el('b', null, e.nom),
          el('span', null, com === 'fet' && icona('fet'), ` ${diu}`),
        ),
      );
    };
    return [el('ul', { className: 'clau-llista' }, ...parts.map(fila))];
  }

  const K = {
    titol: 'Clau de respostes',
    nom: (id) => examen(id).nom,
    feina: (id) => ({ activa: id }),
    respostes,
    posa: (P) => P.forEach((p) => posaRespostes(app, p.id, p.respostes)),
    tria: parts.map((e) => ({ id: e.id, text: e.nom })),
    germanes: () => [],
    seguent: () => null,
    oficial(id) {
      const e = examen(id);
      return (
        e.clau && {
          text: `L’aplicació ja porta la clau que ha publicat l’Agència per a la prova de ${e.nom}, amb ${plural(e.items.length, 'resposta', 'respostes')}.`,
          respostes: e.clau,
        }
      );
    },
    entenText: (text, id) => entesa(id && deText(text, examen(id)), id),
    async entenFitxer(fitxer, id) {
      if (/\.txt$/i.test(fitxer.name)) {
        const clau = deTxt(await fitxer.text(), examen(id)?.comp);
        return entesa(clau?.respostes, clau?.examen);
      }
      const fulls = (await llegeixLlibre(fitxer)).filter((x) => !x.ocult);
      const bo = fulls.map((x) => deFiles(x.files, examen(id))).find(Boolean);
      return entesa(bo, id);
    },
    calTriar: true,
    textos: {
      deQuina: 'De quina prova és?',
      enganxa:
        'Copia-la del PDF de l’Agència o d’un Excel, o escriu-la seguida: una resposta per pregunta, en ordre.',
      exemple: '1. C  2. C  3. D  4. C…\no bé: CCDCADAB ADBCD…',
      res: 'No quadra amb les preguntes d’aquesta prova. Hi ha d’haver una resposta per a cada pregunta, en ordre.',
      fitxer:
        'Un Excel amb una fila (o una columna) de números de pregunta i una altra de respostes, o la clau en .txt que desava la versió anterior.',
      boto: 'Triar el fitxer',
      accepta: '.xlsx,.xls,.txt',
    },
    posat,
    hiHaRes: () => parts.some((e) => respostes(e.id)),
    async buida() {
      const si = await confirma({
        titol: 'Vols esborrar la clau?',
        text: parts
          .filter((e) => respostes(e.id))
          .map((e) => e.nom)
          .join(', '),
        si: 'Esborrar-la',
        no: 'No',
        perill: true,
      });
      if (si) for (const e of parts) if (respostes(e.id)) posaRespostes(app, e.id, null);
      return si;
    },
  };
  const entesa = (R, id) => ({ parts: R ? [{ id, respostes: R }] : [], avisos: [] });
  return obreFinestraClau(app, K, { on: on ?? (parts.length === 1 ? parts[0].id : null) });
}
