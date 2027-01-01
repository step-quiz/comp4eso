// ═══════════════════════════════════════════════════════════════════════
// comu/app.js — El que comparteixen totes les parts d'un corrector.
//
//   feina      la feina oberta (comu/feina.js), o null a la pantalla d'inici
//   pantalla   com es mira: no es desa ni es desfà
//   fulls      els documents oberts (comu/fulls.js)
//   prova      què es corregeix: el contracte és a comu/README.md
//
// Les peces de comu/pantalla/ reben aquest objecte, escolten els canvis i
// criden les accions d'aquí. No es coneixen entre elles.
// ═══════════════════════════════════════════════════════════════════════

import { preferencies } from './base.js';
import { creaEstat } from './estat.js';
import * as F from './feina.js';
import { Fulls } from './fulls.js';
import { avisa, treuAvisos } from './pantalla/avis.js';

export function creaApp(prova) {
  // Desfer torna les respostes i els alumnes com eren, però no treu la clau ni tanca els fulls
  const feina = creaEstat(null, {
    enTornar: (f, { clau, documents, nom }) => ({ ...f, clau, documents, nom }),
  });
  const recordat = `${prova.id}-pantalla`;
  const pantalla = creaEstat({
    fitxa: null, //         null, { nova: true } o { id } mentre s'escriuen les dades d'un alumne
    nomesPendents: false, // la llista, només amb els que tenen res per mirar
    fullSolt: null, //      un full que es mira i no és el de l'alumne
    plegada: innerWidth < 900, // la columna d'alumnes
    ambNotes: true, //      els punts i els errors a la vista
    senseVisor: false,
    ...preferencies.llegeix(recordat, {}),
  });
  const fulls = new Fulls();

  const mira = (canvis) => pantalla.canvia((p) => ({ ...p, ...canvis }), { desfer: false });
  const recorda = (canvis) => {
    mira(canvis);
    const { plegada, ambNotes } = pantalla.ara;
    preferencies.desa(recordat, { plegada, ambNotes });
  };

  /** Una acció sobre la feina. Moure el cursor no es pot desfer; escriure, sí. */
  const fes = (fn, opcions) => {
    const abans = F.onEs(feina.ara).a?.id;
    feina.canvia(fn, opcions);
    if (F.onEs(feina.ara).a?.id !== abans) mira({ fullSolt: null });
  };
  const mou = (fn) => fes(fn, { desfer: false });

  const app = {
    prova,
    feina,
    pantalla,
    fulls,
    mira,
    recorda,
    /** Ha canviat alguna cosa que no és ni a la feina ni a la pantalla: la clau recordada, els fulls oberts… */
    repinta: () => mira({}),
    fes,
    mou,

    /** Posa una altra feina a la pantalla, o l'inici si és null. */
    obre(f) {
      treuAvisos();
      fulls.buida();
      mira({ fitxa: null, nomesPendents: false, fullSolt: null, senseVisor: false });
      feina.substitueix(f);
    },
    tanca() {
      app.obre(null);
    },

    escriu: (valor) => fes((f) => F.escriu(f, valor)),
    /** Quantes opcions té la pregunta que en té més. */
    maxOpcions() {
      const f = feina.ara;
      const preguntes = prova.columnes(f).flatMap((c) => c.blocs.flatMap((b) => b.preguntes));
      return Math.max(...preguntes.map((q) => prova.opcions(q, f).length));
    },
    /** Els textos de les opcions de la pregunta on és el cursor. */
    opcionsAra() {
      const { a, q } = feina.ara ? F.onEs(feina.ara) : {};
      return a && q < a.respostes.length ? prova.opcions(q, feina.ara) : [];
    },
    /** Escriu l'opció i (des del 0) de la pregunta on és el cursor, si en té tantes. */
    escriuOpcio(i) {
      const quantes = app.opcionsAra().length;
      if (!quantes) return;
      if (i < quantes) app.escriu('ABCDE'[i]);
      else avisa(`Aquesta pregunta només té ${quantes} opcions.`, { clau: 'opcions' });
    },
    esborra: () => fes(F.esborra),
    confirma: () => fes(F.confirma),
    confirmaTot: () => fes(F.confirmaTot),
    vesA: (id, q) => mou((f) => F.vesA(f, id, q)),
    vesAPregunta: (q) => mou((f) => F.vesAPregunta(f, q)),
    obreSeccio: (id) => {
      mira({ fitxa: null, nomesPendents: false });
      fes((f) => F.obreSeccio(f, id, prova.seccions?.ids), { desfer: false });
    },
    desfes() {
      if (!feina.desfes()) avisa('No hi ha res per desfer.', { clau: 'desfer' });
    },
    refes() {
      if (!feina.refes()) avisa('No hi ha res per refer.', { clau: 'desfer' });
    },

    /** Torna el número que li ha tocat. */
    afegeixAlumne(alumne) {
      fes((f) => F.afegeix(f, f.activa, [alumne], prova.compara));
      return feina.ara.seguent - 1;
    },
    treuAlumne: (id) => fes((f) => F.treuAlumne(f, id)),
    canviaAlumne: (id, canvis) => fes((f) => F.canviaAlumne(f, id, canvis, prova.compara)),
    posaFull(id, full) {
      fes((f) => F.posaFull(f, id, full));
      mira({ fullSolt: null });
    },

    /** Com es diu un alumne a la pantalla: «107 · Guillem Serra», o «l’alumne 7» si no en sabem res més. */
    nomDe(a) {
      const lloc = () =>
        `l’alumne ${F.alumnesDe(feina.ara, a).findIndex((x) => x.id === a.id) + 1}`;
      return [prova.codi && a.codi, a.nom].filter(Boolean).join(' · ') || lloc();
    },
    /** El full que s'ha de veure: el que s'està mirant a part, o el de l'alumne. */
    fullALaVista: () => pantalla.ara.fullSolt ?? F.onEs(feina.ara).a?.full ?? null,
    /** Hi ha visor quan la feina té fulls i no s'ha dit que no es volen veure. */
    ambVisor: () => !!feina.ara?.documents.length && !pantalla.ara.senseVisor,

    /**
     * Afegeix un document obert. Si la feina ja el tenia apuntat, el torna al seu lloc.
     * Torna el número anterior al del seu primer full.
     */
    posaDocument(doc) {
      const { documents } = feina.ara;
      let lloc = fulls.quin(documents, doc);
      if (lloc < 0) {
        lloc = documents.length;
        const document = { fitxers: doc.fitxers, pagines: doc.numPages };
        feina.canvia((f) => F.afegeixDocument(f, document).feina, { desfer: false });
      }
      fulls.posa(lloc, doc);
      mira({ senseVisor: false });
      return feina.ara.documents.slice(0, lloc).reduce((t, d) => t + d.pagines, 0);
    },
  };
  return app;
}
