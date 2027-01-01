// ═══════════════════════════════════════════════════════════════════════
// js/lectura.js — El que la lectura òptica ha de saber dels fulls de 4t: de
// quina prova són i de qui és cada un. La finestra i el procés són a
// comu/pantalla/lectura.js.
//
// El lector coneix totes les proves i diu de quina són els fulls: ningú no ha
// de triar res abans. Si no són de la feina oberta, en fan una de nova. El
// motor és a js/omr/ (vegeu-ne el README).
// ═══════════════════════════════════════════════════════════════════════

import { el, enumera } from '../comu/base.js';
import { alumnes, situacio } from '../comu/feina.js';
import { dibuixa } from '../comu/omr/pagines.js';
import { compta, dubtes, perALaGraella } from '../comu/omr/registre.js';
import { tria } from '../comu/pantalla/dialeg.js';
import { clauDe } from './finestra-clau.js';
import { obreNoms } from './noms.js';
import * as mostres from './omr/sessio.js';
import { creaFull, repetits, trobaPerduts } from './omr/revisio.js';
import { MENES, fesFulls, nomSimulat } from './omr/simulador.js';
import { EXAMENS, examen, examenDe } from './prova.js';

/** Quantes caselles té cada fila del full, per a cada prova: així el lector les distingeix. */
const FILES = EXAMENS.map((e) => e.items.map((it) => it.opcions.length));

/** Un tros de dalt del full, on hi ha l'etiqueta o el nom escrit. forma: la del lector, si l'ha pogut llegir. */
export function zonaCapcalera({ W, files, caselles }) {
  const [x, y] = caselles[files[0].ini];
  return [x + 77, Math.max(0, y - 243), Math.min(W, x + 447), y - 148];
}
/** El mateix d'una pàgina que no s'ha llegit: la quarta part de dalt. */
export async function dibuixaCapcalera(llenc, pagina) {
  const m = await dibuixa(pagina, 1100);
  llenc.width = m.width;
  llenc.height = Math.round(m.width * 0.26);
  llenc.getContext('2d').drawImage(m, 0, 0);
}

/** Els noms de la feina oberta que encara no tenen cap resposta. */
export const nomsLliures = (f) =>
  alumnes(f)
    .filter((a) => a.nom && situacio(a).buit)
    .map((a) => a.nom);

/** L'objecte R de comu/pantalla/lectura.js. nova(id, canvis): una feina nova d'un examen, buida. */
export function lecturaDe4t(app, { nova }) {
  /** L'examen que hi ha obert, si no és inventat. */
  const obert = () => (app.feina.ara && !app.feina.ara.simulada ? examenDe(app.feina.ara) : null);

  /**
   * callada: sense preguntar res; només es vol saber on són les caselles.
   * vol: l'id de l'examen que es vol llegir, si se n'ha demanat un de concret.
   */
  function comenca({ callada = false, vol = null }) {
    const esperat = vol ? examen(vol) : obert();
    const S = {
      dades: { proves: FILES, vol: esperat ? EXAMENS.indexOf(esperat) : null },
      examen: null,
      llista: [],
      grup: '',
      apart: false, // són d'un altre grup que la feina oberta, encara que siguin de la mateixa prova
      async apresa({ prova }) {
        S.examen = EXAMENS[prova];
        if (!esperat || S.examen === esperat) return true;
        if (callada) throw new Error(`Són de ${S.examen.nom}.`);
        if (vol) throw new Error(`En aquest document no hi ha fulls de ${esperat.nom}.`);
        return (
          (await tria({
            titol: `Són fulls de ${S.examen.nom}`,
            text: `Ara tens oberta una feina de ${esperat.nom}. Aquests fulls han d’anar en una feina a part, i la que tens oberta no canviarà.`,
            opcions: [
              { text: 'No llegir-los', valor: false },
              { text: 'Llegir-los en una feina nova', valor: true, principal: true },
            ],
          })) === true
        );
      },
      creaFull: (pag, nom, r) => creaFull(pag, nom, r, S.examen.items.length),
      diferent: (r) => r.estat === 'altre',
      acabada: trobaPerduts,
    };
    return S;
  }

  const actius = (L) => L.fulls.filter(compta);
  const mateixaProva = (L, f) => !!f && !f.simulada && f.activa === L.sessio.examen.id;
  const hiVan = (L, f) => mateixaProva(L, f) && !L.sessio.apart;

  // ─── El resum ───
  async function posaNoms(L, pinta) {
    const F = actius(L).filter((f) => !f.passat);
    const S = L.sessio;
    const f = app.feina.ara;
    const { noms, llista } = await obreNoms({
      files: F.map((full) => ({
        full: full.nom,
        nom: full.alumne,
        dibuixa: async (llenc) =>
          full.forma === null
            ? dibuixaCapcalera(llenc, await L.doc.getPage(full.pag))
            : L.imatges.retall(llenc, full, zonaCapcalera(L.formes[full.forma])),
      })),
      llista: S.llista.length || !hiVan(L, f) ? S.llista : nomsLliures(f),
    });
    F.forEach((full, i) => (full.alumne = noms[i]));
    S.llista = llista;
    pinta();
  }
  const fila = (titol, ...dins) =>
    el('div', { className: 'nivell' }, el('b', null, titol), ...dins);

  /** A quina feina aniran: a l'oberta, si són de la mateixa prova, o a una de nova. */
  function filaGrup(L, pinta) {
    const S = L.sessio;
    const f = app.feina.ara;
    const canvia = (apart, text) =>
      el(
        'button',
        { type: 'button', className: 'boto', onclick: () => ((S.apart = apart), pinta()) },
        text,
      );
    if (hiVan(L, f)) {
      const on = f.nom ? `${f.nom}, la feina que tens oberta` : 'La feina que tens oberta';
      return fila('Grup', el('span', null, on), canvia(true, 'Són d’un altre grup'));
    }
    const camp = el('input', {
      type: 'text',
      className: 'camp-grup',
      value: S.grup,
      maxLength: 20,
      placeholder: 'per exemple, 4t A',
      'aria-label': 'Grup',
      onchange() {
        S.grup = this.value.trim();
      },
    });
    return fila(
      'Grup',
      el('span', null, camp, ' en una feina nova'),
      mateixaProva(L, f) && canvia(false, 'Posar-los a la feina oberta'),
    );
  }

  function resum(L, { pinta }) {
    const S = L.sessio;
    const F = actius(L);
    const amb = F.filter((f) => f.alumne).length;
    return [
      el(
        'div',
        { className: 'nivells' },
        fila('Prova', el('span', null, S.examen.nom)),
        !L.simulacio &&
          F.length > 0 &&
          fila(
            'Noms',
            el(
              'span',
              null,
              amb === F.length ? 'Tots els fulls en tenen.' : `${amb} de ${F.length}`,
            ),
            el(
              'button',
              { type: 'button', className: 'boto', onclick: () => posaNoms(L, pinta) },
              amb ? 'Canviar-los' : 'Posar els noms',
            ),
          ),
        !L.simulacio && !L.feina && filaGrup(L, pinta),
      ),
    ];
  }

  function avisos(L, posa, { rellegeix }) {
    const F = actius(L);
    posa(
      F.filter((f) => f.noCreus),
      'Marquen amb tics o ratlles',
      (n) => `${n}. Els he llegit igualment, però les instruccions del full demanen una X.`,
    );
    const f = app.feina.ara;
    const R = repetits(L.fulls, !L.feina && hiVan(L, f) ? alumnes(f) : []);
    for (const [a, b] of R.entreElls)
      posa(
        [a, b],
        'Tenen les mateixes respostes',
        (n) => `${n}. Mira que no sigui el mateix full escanejat dues vegades.`,
      );
    posa(
      R.jaHiSon,
      'Potser ja els tens a la graella',
      (n) => `${n}. Hi ha algun alumne amb exactament les mateixes respostes.`,
    );
    const altres = L.fulls.filter((g) => g.estat === 'altra');
    for (const k of new Set(altres.map((g) => g.prova))) {
      const e = EXAMENS[k];
      posa(
        altres.filter((g) => g.prova === k),
        e
          ? `Són de ${e.nom}, i no els he llegit`
          : 'Són d’un full que no conec, i no els he llegit',
        (n) => `${n}.${e ? ' ' : ''}`,
        e &&
          el(
            'button',
            { type: 'button', className: 'enllac', onclick: () => rellegeix(e.id) },
            'Llegir-los en una feina a part',
          ),
      );
    }
  }

  // ─── El simulador ───
  /** Amb una feina oberta, els fulls inventats són de la mateixa prova; si no, es tria. */
  function opcions() {
    const camp = el(
      'select',
      { id: 'sim-prova' },
      ...EXAMENS.map((e) =>
        el('option', { value: e.id, selected: e.id === app.feina.ara?.activa }, e.nom),
      ),
    );
    return {
      node: el('p', null, el('label', { for: 'sim-prova' }, 'De quina prova? '), camp),
      valor: () => camp.value,
    };
  }
  async function fes({ n, menes, vol, progres }) {
    const e = examen(vol);
    const clau = e.clau || e.items.map((it, q) => 'ABCDE'[(7 * q) % it.opcions.length]);
    const fets = await fesFulls({
      examen: e,
      clau,
      n,
      menes,
      progres,
      quants: 1,
      correccions: true,
    });
    return { ...fets, clau: { examen: e.id, respostes: clau } };
  }

  return {
    carpeta: new URL('./omr/', import.meta.url),
    mostres,
    quins: `els fulls de respostes oficials de ${enumera([...new Set(EXAMENS.map((e) => e.competencia.nom.toLowerCase()))])}`,
    comenca,
    potPassar: () => () => true, // un full sense nom hi passa igualment: el nom es pot posar després
    dubtes: (L) => dubtes(L.fulls),
    nomFull: (f) => [f.nom, f.alumne].filter(Boolean).join(' · '),
    resum,
    avisos,
    revisio: (L) => ({ feina: { activa: L.sessio.examen.id } }),
    hiVan,
    nova: (L) =>
      nova(
        L.sessio.examen.id,
        L.simulacio
          ? { simulada: true, clau: L.veritat.clau }
          : { nom: L.sessio.grup, clau: clauDe(app, L.sessio.examen.id) },
      ),
    seccions: (L, F) => [
      {
        seccio: L.sessio.examen.id,
        alumnes: F.map((f) => ({
          nom: f.alumne || (L.simulacio ? nomSimulat(L.fulls.indexOf(f)) : ''),
          ...perALaGraella(f),
        })),
      },
    ],
    quiEs: (a) => a.nom,
    simulador: { menes: MENES, opcions, fes },
  };
}
