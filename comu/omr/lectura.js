// ═══════════════════════════════════════════════════════════════════════
// comu/omr/lectura.js — Llegir un document sencer, de la primera pàgina a
// l'última, sense res escrit de com és el full.
//
//   1. mira una mostra de pàgines i en dedueix on són les caselles;
//   2. les llegeix totes;
//   3. si n'ha sortit cap que no era com les de la mostra, n'aprèn el full i
//      les torna a llegir.
//
// Una pàgina que falla no atura les altres.
// ═══════════════════════════════════════════════════════════════════════

import { el } from '../base.js';
import { pixels } from './pagines.js';

/** Ja no interessa el que s'estava fent: l'usuari ho ha anul·lat o ha començat una altra cosa. */
export class Anullada extends Error {}

/**
 * lector       comu/omr/client.js
 * doc          comu/omr/pagines.js
 * mostres      { MOSTRA, mostra, miraMostra } de js/omr/sessio.js
 * creaFull     (pàgina, nom, resposta del lector) → registre d'aquella pàgina (js/omr/revisio.js)
 * diferent     (resposta) → si la pàgina no és com les de la mostra
 * progres      (text, fet, total)
 * viu          llança Anullada si no s'ha de continuar
 * apresa       (el que ha deduït el lector) → llança un error si no s'han de llegir
 * Torna { formes, fulls }, amb un registre per pàgina. Els llegits porten la imatge redreçada a `img`.
 */
export async function llegeixDocument({
  lector,
  doc,
  mostres,
  creaFull,
  diferent,
  progres,
  viu,
  apresa = () => {},
}) {
  const { MOSTRA, mostra, miraMostra } = mostres;
  const n = doc.numPages;
  const fulls = [];
  const obre = (i) =>
    doc
      .getPage(i + 1)
      .then(pixels)
      .catch((e) => ({ err: e.message }));
  const encallat = (e) => {
    console.warn('[omr]', e);
    return { estat: 'fitxer', err: 'El lector s’ha encallat en aquesta pàgina.' };
  };

  let perQue = '';
  const mirades = new Set(); // pàgines que el lector ja té: no cal tornar-les a obrir
  const mira = async (i) => {
    const p = await obre(i);
    viu(); // abans de tocar el lector: potser ja està amb una altra lectura
    if (p.err) {
      perQue ||= p.err;
      return 0;
    }
    const quadrats = await lector.crida('mira', { i, ...p }, [p.d.buffer]).catch(encallat);
    viu();
    if (quadrats.err) return 0;
    mirades.add(i);
    return quadrats;
  };

  // 1 · la mostra
  const quantes = Math.min(n, MOSTRA);
  const total = 2 * quantes + n;
  let k = 0;
  await miraMostra(n, (i) => {
    k++;
    progres(`Mirant com és el full: ${k} de ${Math.max(k, quantes)}`, k - 1, total);
    return mira(i);
  });
  if (!mirades.size) throw new Error(`No he pogut obrir cap pàgina. ${perQue}`);
  progres('Deduint on són les caselles…', quantes, total);
  const apres = await lector.crida('apren');
  viu();
  if (apres.error) throw new Error(apres.error);
  await apresa(apres);
  let { formes } = apres;

  // 2 · totes. Mentre el lector en llegeix una, ja s'obre la següent
  const llegeix = async (quines, text) => {
    const inici = performance.now();
    const base = quines.length === n ? 2 * quantes : 0;
    let seguent = null;
    for (const [j, i] of quines.entries()) {
      const queda = j > 4 ? ((performance.now() - inici) / j) * (quines.length - j) : 0;
      const temps = queda > 8e3 ? ` · ${durada(queda)}` : '';
      progres(`${text} ${j + 1} de ${quines.length}${temps}`, base + j, base + quines.length);
      const p = mirades.has(i) ? {} : await (seguent || obre(i));
      viu();
      const h = quines[j + 1];
      seguent = h === undefined || mirades.has(h) ? null : obre(h);
      const r = p.err
        ? { estat: 'fitxer', err: p.err }
        : await lector.crida('llegeix', { i, ...p }, p.d ? [p.d.buffer] : []).catch(encallat);
      viu();
      mirades.delete(i);
      fulls[i] = creaFull(i + 1, doc.nomPagina(i + 1), r);
      fulls[i].diferent = diferent(r);
      if (r.im) fulls[i].img = await aJpeg(r.im);
    }
  };
  await llegeix([...Array(n).keys()], 'Llegint el full');

  // 3 · les que no eren com les de la mostra
  const altres = [...fulls.keys()].filter((i) => fulls[i].diferent);
  if (altres.some((i) => fulls[i].estat === 'llegit') || altres.length > 2) {
    try {
      for (const j of mostra(altres.length)) {
        progres('Mirant uns fulls que són diferents…', j, altres.length);
        await mira(altres[j]);
      }
      const mes = await lector.crida('mes');
      viu();
      if (mes.nous) {
        formes = mes.formes;
        await llegeix(altres, 'Tornant a llegir els fulls diferents:');
      }
    } catch (e) {
      if (e instanceof Anullada) throw e;
      console.warn('[omr] La segona ronda ha fallat; valen les lectures de la primera.', e);
    }
  }
  return { formes, fulls };
}

function durada(ms) {
  const s = Math.round(ms / 1000);
  return s < 90 ? `queden uns ${Math.ceil(s / 5) * 5} s` : `queden uns ${Math.round(s / 60)} min`;
}

/** Grisos → JPEG. Un centenar de fulls ocupen uns 20 MB. */
function aJpeg({ w, h, d }) {
  const c = el('canvas', { width: w, height: h });
  const x = c.getContext('2d');
  const im = x.createImageData(w, h);
  const p = new Uint32Array(im.data.buffer);
  for (let i = 0; i < p.length; i++) p[i] = 0xff000000 | (d[i] * 0x010101);
  x.putImageData(im, 0, 0);
  return new Promise((ok) =>
    c.toBlob(
      (b) => {
        c.width = 0; // allibera la memòria ara
        ok(b);
      },
      'image/jpeg',
      0.8,
    ),
  );
}
