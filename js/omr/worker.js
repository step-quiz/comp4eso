// ═══════════════════════════════════════════════════════════════════════
// js/omr/worker.js — El lector òptic en un fil a part, perquè la pàgina
// no es quedi bloquejada mentre llegeix.
//
// Rep { id, t, ...dades } i respon { id, r } o { id, err }:
//   nova    { wasm, proves, vol }  comença una lectura (wasm només cal el primer cop); vol: vegeu Sessio.apren()
//   mira    { i, d, w, h }    primer cop d'ull a la pàgina i de la mostra (RGBA)
//   apren                     dedueix el full a partir de la mostra i diu de quina prova és
//   mes                       segona ronda, amb pàgines d'un full que no era a la mostra
//   llegeix { i, d, w, h }    llegeix la pàgina i (sense d si era de la mostra)
//
// Si el navegador no sap fer workers amb mòduls, client.js importa aquest
// fitxer i crida aten() des de la mateixa pàgina.
// ═══════════════════════════════════════════════════════════════════════

import { Sessio } from './sessio.js';

let bytes = null;
let sessio = null;
let quina = null;

const FEINES = {
  async nova({ wasm, proves, vol = null }) {
    bytes = wasm || bytes;
    quina = vol;
    sessio = proves ? await Sessio.crea(bytes, proves) : null;
  },
  mira: ({ i, d, w, h }) => sessio.mira(i, d, w, h),
  apren: () => sessio.apren(quina),
  async mes() {
    const nous = await sessio.aprenMes();
    if (!nous) sessio.vistes.clear();
    return { nous, formes: sessio.descriu() };
  },
  llegeix: ({ i, d, w, h }) => sessio.llegeix(i, d, w, h),
};

export async function aten({ id, t, ...dades }) {
  try {
    return { id, r: await FEINES[t](dades) };
  } catch (e) {
    return { id, err: e.message || String(e) };
  }
}

if (typeof document === 'undefined') {
  self.onmessage = async (e) => {
    const resposta = await aten(e.data);
    self.postMessage(resposta, resposta.r?.im ? [resposta.r.im.d.buffer] : []);
  };
}
