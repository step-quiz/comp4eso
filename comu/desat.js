// ═══════════════════════════════════════════════════════════════════════
// comu/desat.js — Desar la feina sola, si l'usuari ho vol.
//
// Hi ha noms d'alumnes i l'ordinador pot ser compartit: es pregunta el primer
// cop, i es pot canviar després. Qui diu que no, desa amb un fitxer, i se
// l'avisa si tanca la pestanya sense haver-lo baixat.
// ═══════════════════════════════════════════════════════════════════════

import { endarrereix, hora as rellotge, plural, preferencies } from './base.js';
import { totsElsAlumnes } from './feina.js';
import * as Magatzem from './magatzem.js';
import { avisa } from './pantalla/avis.js';
import { confirma, tria } from './pantalla/dialeg.js';

const ESPERA = 700; // ms sense tocar res abans de desar

/** Tot és igual menys, potser, el lloc on hi ha el cursor. */
const igual = (a, b) =>
  a === b ||
  (!!a &&
    !!b &&
    a.clau === b.clau &&
    a.nom === b.nom &&
    a.seccions.length === b.seccions.length &&
    a.seccions.every((s, i) => s.alumnes === b.seccions[i].alumnes));

/** resum(feina) → { titol, detall } per a la llista de feines. baixaTot(): baixa el fitxer de la feina. alCanviar(): repinta. */
export function creaDesat(app, { resum, baixaTot, alCanviar }) {
  const clau = `${app.prova.id}-desar`;
  let permis = preferencies.llegeix(clau); // true, false o null si encara no s'ha preguntat
  let preguntant = null; // la promesa de la resposta, mentre la finestra és oberta
  let hora = null; //      quan ha quedat desada, segons el magatzem
  let feta = null; //      l'última feina desada: en aquest navegador o en un fitxer
  let error = null;

  const hiHaRes = (f) => !!f && !f.simulada && totsElsAlumnes(f).length > 0;
  const pendent = () => hiHaRes(app.feina.ara) && !igual(app.feina.ara, feta);

  const desa = endarrereix(async () => {
    const f = app.feina.ara;
    if (!permis || !hiHaRes(f) || f === feta) return;
    try {
      hora = await Magatzem.desa(
        { id: f.id, prova: app.prova.id, resum: resum(f), feina: f },
        hora,
      );
      if (app.feina.ara?.id === f.id) feta = f;
      error = null;
    } catch (e) {
      const trepitjada = e instanceof Magatzem.Trepitjada;
      if (!error) {
        avisa(
          trepitjada
            ? 'Aquesta feina també és oberta en una altra pestanya, i allà hi ha canvis més nous. Aquí no es desarà: tanca-la, o baixa’n el fitxer.'
            : 'El navegador no deixa desar en aquest ordinador. Baixa el fitxer de la feina abans de tancar la pestanya.',
          { to: 'mal', accio: { text: 'Baixar-la', fes: baixaTot }, clau: 'desat' },
        );
      }
      if (!trepitjada) console.warn('[desat]', e);
      error = trepitjada ? 'trepitjada' : 'error';
    }
    alCanviar();
  }, ESPERA);

  async function pregunta() {
    const r = await tria({
      titol: 'Vols que la feina es desi sola?',
      text: [
        'Si es tanca la pestanya, la podràs continuar. Es desen els noms, les respostes i la clau, només en aquest navegador, i s’esborren al cap de 30 dies. Els fulls no es desen.',
        'Si és un ordinador compartit, val més que no: qui hi entri després podria veure els noms.',
      ],
      opcions: [
        { text: 'No desar res', valor: false },
        { text: 'Sí, desa-la sola', valor: true, principal: true },
      ],
    });
    preguntant = null;
    if (r !== null) posaPermis(r);
  }
  async function posaPermis(si) {
    permis = si;
    preferencies.desa(clau, si);
    if (si) desa();
    else await esborraDesades();
    alCanviar();
  }
  /** Qui deixa de voler que es desi, potser tampoc no vol que hi quedi el que ja hi ha. */
  async function esborraDesades() {
    const L = await Magatzem.llista(app.prova.id).catch(() => []);
    if (!L.length) return;
    const si = await confirma({
      titol: 'Vols esborrar també el que ja hi ha desat?',
      text: `En aquest navegador hi ha ${plural(L.length, 'feina desada', 'feines desades')}.`,
      si: 'Esborrar-ho',
      no: 'Deixar-ho',
      perill: true,
    });
    if (!si) return;
    for (const { id } of L) await Magatzem.esborra(id);
    hora = null;
    feta = null;
  }

  app.feina.escolta((f, vella) => {
    if (f?.id !== vella?.id) {
      hora = null;
      feta = null;
      error = null;
      desa.anulla();
    }
    if (!hiHaRes(f)) return;
    if (permis === null) preguntant ??= pregunta();
    else if (permis) desa();
  });

  addEventListener('beforeunload', (e) => {
    if (!pendent()) return;
    desa.ja(); // si hi ha permís, encara hi és a temps gairebé sempre
    e.preventDefault();
    e.returnValue = '';
  });
  // En un mòbil o una tauleta, la pestanya es pot tancar sense avisar
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') desa.ja();
  });

  return {
    /** Per a la capçalera: { text, com, fes }. */
    estat() {
      const f = app.feina.ara;
      if (f?.simulada) return { text: 'Fulls inventats', com: 'mut' };
      if (!hiHaRes(f)) return null;
      if (error) return { text: 'No s’ha desat', com: 'mal', fes: baixaTot };
      if (!permis) {
        return !pendent()
          ? { text: 'Fitxer baixat', com: 'be' }
          : { text: 'Sense desar', com: 'compte', fes: baixaTot };
      }
      if (pendent()) return { text: 'Desant…', com: 'mut' };
      return { text: `Desat ${rellotge(hora)}`, com: 'be' };
    },
    get permis() {
      return permis;
    },
    posaPermis,
    /** Es resol quan ja s'ha contestat si s'ha de desar, o de seguida si no s'està preguntant. */
    preguntat: () => Promise.resolve(preguntant),
    pendent,
    desaJa: () => desa.ja(),
    /** S'ha obert una feina del magatzem: ja està desada tal com és. */
    jaEsta(quan) {
      hora = quan;
      feta = app.feina.ara;
      alCanviar();
    },
    /** S'ha baixat el fitxer de la feina. */
    haBaixat() {
      if (!permis) feta = app.feina.ara;
      alCanviar();
    },
  };
}
