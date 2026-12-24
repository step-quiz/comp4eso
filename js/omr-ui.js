// ═══════════════════════════════════════════════════════════════════════
// js/omr-ui.js — Lectura òptica dels fulls: la finestra i el procés.
//
// Llegeix les respostes de cada full escanejat dins del navegador, sense
// IA, sense clau i sense enviar res.
//
//   tria     quins fitxers
//   llegint  mira una mostra, en dedueix el full i de quina prova és, i
//            llegeix totes les pàgines
//   resum    què s'ha llegit i què convé saber
//   revisa   els dubtes, d'un en un, amb el retall i el full sencer
//   noms     la capçalera de cada full, i de qui és
//
// En acabar, els alumnes passen a la graella i la lectura s'oblida.
//
// El motor és a js/omr/ (vegeu js/omr/README.md); què cal revisar i com
// queda cada full, a js/omr/revisio.js. Aquí només hi ha pantalla.
// ═══════════════════════════════════════════════════════════════════════

import { COMPETENCIES, EDITIONS, getEdition, optionCounts } from '../data/competencies.js';
import {
  getAiLog,
  getAnswerKey,
  getCurrentCompetencyId,
  getPdfDoc,
  getStuFlags,
  getStuMap,
  getStuNames,
  getStuOrder,
  getStuPages,
  markUnsaved,
  setAiLog,
  setCurIdx,
  setQIdx,
  setStuFlags,
  setStuMap,
  setStuNames,
  setStuOrder,
  setStuPages,
} from './state.js';
import {
  getAmbitRanges,
  getItemBinLabels,
  getItemLabel,
  getItemType,
  getQ,
  render,
  valDisplay,
} from './render.js';
import { getKeyCfg, normalizeKey, displayKey } from './keyboard.js';
import { forgetKey } from './key-editor.js';
import { openDocument, pageOf } from './pdf-viewer.js';
import { closeModal, hideCompletePrompt, resetStudents } from './student-modal.js';
import { applyCompetency } from './startup.js';
import { showToast } from './ui.js';
import { creaLector } from './omr/client.js';
import { obreFitxers, dibuixa, pixels } from './omr/pagines.js';
import { MOSTRA, miraMostra, mostra } from './omr/sessio.js';
import { compara } from './omr/paper.js';
import { MENES, fesFulls } from './omr/simulador.js';
import { LLEU } from './omr/marques.js';
import { llegeixLlista, perOrdre, salta, suggereix } from './omr/llista.js';
import {
  compta,
  creaFull,
  dubtes,
  dubtesLleus,
  perCarregar,
  registre,
  repetits,
  textMotiu,
  trobaPerduts,
} from './omr/revisio.js';

// ─── Estat ───────────────────────────────────────────────────────────
let lector = null; //  el motor (js/omr/client.js)
let doc = null; //     el document obert (js/omr/pagines.js)
let formes = []; //    els fulls que s'han deduït: mides i caselles
let proves = []; //    les proves conegudes, amb la que hi ha oberta al davant
let fulls = []; //     un registre per pàgina (js/omr/revisio.js)
let llista = []; //    noms de la classe, si se n'ha enganxat la llista
let marxa = 0; //      número de la lectura en curs: canvia si s'anul·la
let cua = []; //       dubtes que s'estan revisant
let pos = 0;

let simulacio = null; // si els fulls són del simulador, com n'ha anat la comprovació

const $ = (id) => document.getElementById(id);
/** Crea un element: el('button', { className: 'btn', onclick }, 'Text', altreElement) */
function el(nom, props, ...dins) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.includes('-') || k === 'role') e.setAttribute(k, v);
    else e[k] = v;
  }
  e.append(...dins.filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const plural = (n, un, molts) => `${n.toLocaleString('ca')} ${n === 1 ? un : molts}`;
/** 'pàg. 3, pàg. 4 i pàg. 9', o només les primeres si n'hi ha moltes. */
function enumera(noms, max = 12) {
  const v = noms.length > max ? [...noms.slice(0, max), `${noms.length - max} més`] : noms;
  return v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} i ${v.at(-1)}`;
}

// ─── Obrir, tancar i canviar de pas ──────────────────────────────────
const PASSOS = ['tria', 'simula', 'llegint', 'resum', 'revisa', 'noms'];
const pasActual = () => PASSOS.find((p) => !$(`omr-${p}`).hidden);
function pas(nom) {
  for (const p of PASSOS) $(`omr-${p}`).hidden = p !== nom;
  $('omr-box').dataset.pas = nom; // l'amplada de la finestra depèn del pas
  $('omr-box').scrollTop = 0;
  $('omr-btn-close').disabled = nom === 'llegint';
  if (nom === 'simula') $('omr-titol').textContent = '🧪 Simulador · fulls inventats';
  if (nom === 'tria') $('omr-titol').textContent = '🔎 Lectura òptica dels fulls';
}

export function openOmr() {
  closeModal();
  $('omr-overlay').classList.remove('off');
  if (pasActual() === 'llegint') return;
  if (fulls.length && !simulacio) return pintaResum();
  $('omr-prova').textContent = provesConegudes()[0].nom;
  pas('tria');
  $('omr-btn-tria').focus();
}

/** Tancar o ESC: de la revisió i dels noms es torna al resum; mentre llegeix, no fa res. */
export function closeOmr() {
  const p = pasActual();
  if (p === 'llegint') return;
  if (p === 'revisa' || p === 'noms') pintaResum();
  else $('omr-overlay').classList.add('off');
}

/** La prova oberta i, al darrere, totes les altres: el lector diu de quina són els fulls. */
function provesConegudes() {
  const P = EDITIONS.flatMap((e) =>
    Object.entries(e.competencies)
      .filter(([comp]) => e.checks[comp].status === 'ok')
      .map(([comp, c]) => ({
        comp,
        edicio: e.id,
        nom: `${c.label} · prova ${e.id}`,
        caselles: optionCounts(c),
      })),
  );
  const oberta = (p) => p.comp === getCurrentCompetencyId() && p.edicio === getEdition();
  return [...P.filter(oberta), ...P.filter((p) => !oberta(p))];
}

// ─── Lectura ─────────────────────────────────────────────────────────
class Anullada extends Error {}

function progres(text, fet, total) {
  $('omr-estat').textContent = text;
  $('omr-barra').style.width = `${total ? Math.round((100 * fet) / total) : 0}%`;
}

/** Una lectura de debò que no s'ha carregat es perdria; una simulació, tant hi fa. */
const potComencar = () =>
  !!simulacio ||
  !fulls.some(compta) ||
  confirm('La lectura que has fet no és a la graella, i es perdrà.\n\nVols començar-ne una altra?');

/** veritat: només si els fulls són del simulador, què hi ha a cada un. */
async function llegeix(fitxers, veritat = null) {
  if (!fitxers.length || (!veritat && !potComencar())) return;
  const jo = ++marxa;
  const viu = () => {
    if (jo !== marxa) throw new Anullada();
  };
  $('omr-error').textContent = '';
  progres('Preparant el lector…');
  pas('llegint');
  try {
    lector ??= await creaLector();
    const P = provesConegudes();
    await lector.crida('nova', { proves: P.map((p) => p.caselles) });
    viu();
    const d = await obreFitxers(fitxers);
    viu();
    const r = await llegeixPagines(d, P, viu);
    oblida();
    doc = d;
    proves = P;
    ({ formes, fulls } = r);
    simulacio = veritat && comprova(veritat);
    if (veritat) fulls.forEach((f, i) => (f.alumne = `Simulat ${i + 1}`));
    pintaResum();
  } catch (e) {
    if (e instanceof Anullada) return;
    console.error('[OMR]', e);
    $('omr-error').textContent = e.message;
    pas('tria');
  }
}

/** Els fulls són d'una altra prova que la que hi ha oberta: hi canvia si l'usuari hi està d'acord. */
function canviaDeProva({ comp, edicio, nom }) {
  const n = getStuOrder().length;
  const perd = [
    n &&
      `Es buidarà la graella (${plural(n, 'alumne', 'alumnes')}). Si no l'has desada, cancel·la.`,
    getAnswerKey() && 'Hauràs de tornar a carregar la clau de respostes.',
  ].filter(Boolean);
  const text =
    `Aquests fulls són de «${nom}», i ara tens oberta «${provesConegudes()[0].nom}».\n\n` +
    `Vols canviar de prova i llegir-los?${perd.map((p) => `\n\n${p}`).join('')}`;
  if (!confirm(text)) return false;
  oblida(); // el que quedés d'una lectura anterior era de l'altra prova
  resetStudents();
  forgetKey();
  applyCompetency(comp, edicio);
  return true;
}

async function llegeixPagines(d, P, viu) {
  const n = d.numPages;
  const llegits = [];
  const obre = (i) =>
    d
      .getPage(i + 1)
      .then(pixels)
      .catch((e) => ({ err: e.message }));
  let perQue = '';
  // Si una pàgina fa fallar el lector, les altres s'han de poder llegir igualment
  const encallat = (e) => {
    console.warn('[OMR]', e);
    return { estat: 'fitxer', err: 'El lector s’ha encallat en aquesta pàgina.' };
  };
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

  // 1 · una mostra de pàgines, per deduir com és el full i de quina prova
  const quantes = Math.min(n, MOSTRA);
  let k = 0;
  await miraMostra(n, (i) => {
    k++;
    progres(`Mirant com és el full: ${k} de ${Math.max(k, quantes)}`, k - 1, 2 * quantes + n);
    return mira(i);
  });
  if (!mirades.size) throw new Error(`No he pogut obrir cap pàgina. ${perQue}`);
  progres('Deduint on són les caselles…', quantes, 2 * quantes + n);
  const apres = await lector.crida('apren');
  viu();
  if (apres.error) throw new Error(apres.error);
  if (apres.prova !== 0 && !canviaDeProva(P[apres.prova])) {
    throw new Error(`Aquests fulls són de «${P[apres.prova].nom}»: no els he llegit.`);
  }
  const Q = getQ();
  let { formes } = apres;

  // 2 · totes les pàgines. Mentre el lector en llegeix una, ja s'obre la següent
  const llegeixTotes = async (quines, text) => {
    let seguent = null;
    const inici = performance.now();
    for (const [k, i] of quines.entries()) {
      const queda = k > 4 ? ((performance.now() - inici) / k) * (quines.length - k) : 0;
      const temps = queda > 8e3 ? ` · ${duracio(queda)}` : '';
      const base = quines.length === n ? 2 * quantes : 0;
      progres(`${text} ${k + 1} de ${quines.length}${temps}`, base + k, base + quines.length);
      const p = mirades.has(i) ? {} : await (seguent || obre(i));
      viu();
      const j = quines[k + 1];
      seguent = j === undefined || mirades.has(j) ? null : obre(j);
      const r = p.err
        ? { estat: 'fitxer', err: p.err }
        : await lector.crida('llegeix', { i, ...p }, p.d ? [p.d.buffer] : []).catch(encallat);
      viu();
      mirades.delete(i);
      llegits[i] = creaFull(i + 1, d.nomPagina(i + 1), r, Q);
      llegits[i].desconegut = r.estat === 'altre';
      if (r.im) llegits[i].img = await aJpeg(r.im);
    }
  };
  await llegeixTotes([...Array(n).keys()], 'Llegint la pàgina');

  // 3 · si ha sortit algun full que no era com els de la mostra, se n'aprèn i es torna a llegir
  const altres = [...llegits.keys()].filter((i) => llegits[i].desconegut);
  if (altres.length > 2) {
    try {
      for (const k of mostra(altres.length)) {
        progres('Mirant uns fulls que són diferents…', k, altres.length);
        await mira(altres[k]);
      }
      const mes = await lector.crida('mes');
      viu();
      if (mes.nous) {
        formes = mes.formes;
        await llegeixTotes(altres, 'Tornant a llegir els fulls diferents:');
      }
    } catch (e) {
      if (e instanceof Anullada) throw e;
      console.warn('[OMR] La segona ronda ha fallat; valen les lectures de la primera.', e);
    }
  }
  trobaPerduts(llegits);
  return { formes, fulls: llegits };
}

function duracio(ms) {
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
        c.width = 0;
        ok(b);
      },
      'image/jpeg',
      0.75,
    ),
  );
}

// ─── Simulador ───────────────────────────────────────────────────────
/** Fulls inventats (js/omr/simulador.js) que passen pel mateix lector, per veure com es consulten els dubtes. */
export function openSimulador() {
  openOmr();
  const p = pasActual();
  if (p === 'llegint' || (simulacio && p !== 'tria')) return;
  if (simulacio && fulls.length) return pintaResum();
  pasSimula();
}
function pasSimula() {
  $('omr-sim-error').textContent = '';
  pas('simula');
  $('omr-sim-fes').focus();
}

const casellesSim = () => [...$('omr-sim-menes').querySelectorAll('input')];

/** La prova que hi ha oberta, com la dibuixa el simulador. */
function provaOberta() {
  return {
    titol: provesConegudes()[0].nom,
    blocs: getAmbitRanges().map(({ name, start, end }) => ({ nom: name, start, end })),
    items: optionCounts(COMPETENCIES[getCurrentCompetencyId()]).map((n, q) => ({
      etiqueta: getItemLabel(q),
      tipus: getItemType(q),
      opcions: n,
      bin: getItemBinLabels(q),
    })),
  };
}

async function simula() {
  if (!potComencar()) return;
  const jo = ++marxa;
  const n = +$('omr-sim-n').value;
  $('omr-sim-error').textContent = '';
  pas('llegint');
  try {
    const { fitxers, veritat } = await fesFulls({
      prova: provaOberta(),
      n,
      menes: casellesSim()
        .filter((c) => c.checked)
        .map((c) => c.value),
      quants: +$('omr-sim-quants').value,
      correccions: $('omr-sim-correccions').checked,
      progres: async (i) => {
        progres(`Fent el full simulat ${i + 1} de ${n}`, i, n);
        await new Promise((ok) => setTimeout(ok)); // que es pugui pintar la barra i anul·lar
        if (jo !== marxa) throw new Anullada();
      },
    });
    if (jo !== marxa) return;
    await llegeix(fitxers, veritat);
  } catch (e) {
    if (e instanceof Anullada) return;
    console.error('[OMR]', e);
    $('omr-sim-error').textContent = e.message;
    pas('simula');
  }
}

/** Abans que ningú revisi res: què hi havia als fulls i què n'ha demanat el lector. */
function comprova(veritat) {
  const full = (v) => fulls.find((f) => f.nom === v.nom);
  const nivell = (f, q) => (f.motius[q] ? (f.motius[q] & LLEU ? 1 : 2) : 0);
  const demana = (v, d) => {
    const f = full(v);
    if (f.estat === 'perdut') return 2;
    if (d.lloc === 'resposta') return nivell(f, d.q);
    return 0;
  };
  const llegit = (v, q) => {
    const f = full(v);
    return f.estat === 'llegit' ? { valor: f.respostes[q], dubte: nivell(f, q) } : null;
  };
  return compara(veritat, demana, llegit);
}

/** La llista de comprovació, al resum. */
function pintaSimulacio() {
  const caixa = $('omr-simulacio');
  caixa.hidden = !simulacio;
  $('omr-btn-nova').textContent = simulacio ? 'Fer una altra simulació' : 'Llegir uns altres fulls';
  $('omr-titol').textContent = simulacio
    ? '🧪 Simulador · fulls inventats'
    : '🔎 Lectura òptica dels fulls';
  if (!simulacio) return;
  const { dubtes: D, respostes, errors, demes } = simulacio;
  // De cada lloc dubtós: 3 el consulta sempre, 2 és dels poc importants, 1 l'ha llegit bé tot sol, 0 se li ha escapat
  const com = (d) => (d.vist ? d.vist + 1 : +d.be);
  const [mal, sol, lleus, tots] = [0, 1, 2, 3].map((n) => D.filter((d) => com(d) === n).length);
  const que = ({ mena }) => MENES.find((m) => m.id === mena).exemple;
  const on = (d) => (d.lloc === 'resposta' ? `pregunta ${getItemLabel(d.q)}: ` : '');
  const COM = [
    ['✗', ' — llegit malament, i no t’avisa', 'mal'],
    ['·', ' — l’ha llegit bé sense preguntar', ''],
    ['◦', ' — poc important, només si el demanes', ''],
    ['✓', '', ''],
  ];
  const fila = (d) => {
    const [signe, cua, className] = COM[com(d)];
    return el('li', { className }, `${signe} ${d.nom} · ${on(d)}${que(d)}${cua}`);
  };
  const llocs = plural(D.length, 'lloc dubtós', 'llocs dubtosos');
  const repartits = enumera(
    [
      tots && `te’n consulta ${tots}`,
      lleus && `en deixa ${lleus} com a poc ${lleus === 1 ? 'important' : 'importants'}`,
      sol && `en llegeix bé ${sol} sense preguntar`,
      mal && `se n’hi escapen ${mal}`,
    ].filter(Boolean),
  );
  const frases = [
    !D.length
      ? 'No hi he posat cap lloc dubtós.'
      : tots === D.length
        ? `Hi he posat ${llocs} i el lector te’ls consulta tots.`
        : `Hi he posat ${llocs}: el lector ${repartits}.`,
    demes &&
      `També dubta de ${plural(demes, 'resposta que era clara', 'respostes que eren clares')}.`,
    errors
      ? `S’ha equivocat sense avisar en ${plural(errors, 'resposta', 'respostes')} de ${respostes.toLocaleString('ca')}.`
      : `De les ${respostes.toLocaleString('ca')} respostes llegides, cap no és equivocada sense avisar-te.`,
  ].filter(Boolean);
  caixa.replaceChildren(
    el('p', null, frases.join(' ')),
    D.length > 0 &&
      el(
        'details',
        null,
        el('summary', null, 'Veure què hi havia a cada full'),
        el('ul', null, ...D.map(fila)),
      ),
  );
}

// ─── Resum ───────────────────────────────────────────────────────────
function pintaResum() {
  const actius = fulls.filter(compta);
  const n = actius.length;
  const D = dubtes(fulls);
  const L = dubtesLleus(fulls);
  const quants = (tipus) => D.filter((d) => d.tipus === tipus).length;
  const [nr, nb, np] = ['resposta', 'paper', 'pagina'].map(quants);
  const cal = [
    nr && `${plural(nr, 'resposta', 'respostes')} de ${(getQ() * n).toLocaleString('ca')}`,
    nb && plural(nb, 'full mig esborrat', 'fulls mig esborrats'),
    np && plural(np, 'pàgina que no he pogut llegir', 'pàgines que no he pogut llegir'),
  ].filter(Boolean);
  $('omr-resum-titol').textContent = plural(n, 'full llegit', 'fulls llegits');
  $('omr-resum-sub').textContent = cal.length
    ? `Cal que miris ${enumera(cal)}.`
    : `No queda cap dubte${L.length ? ' important' : ''} per revisar.`;
  pintaLleus(L, D.length);

  const revisar = $('omr-btn-revisa');
  revisar.hidden = !D.length;
  revisar.textContent = `Revisar ${plural(D.length, 'dubte', 'dubtes')} →`;
  const amb = actius.filter((f) => f.alumne).length;
  $('omr-btn-noms').hidden = !n;
  $('omr-btn-noms').textContent = amb ? `Noms dels alumnes: ${amb} de ${n} →` : 'Posar els noms →';

  const ja = getStuOrder().length;
  const boto = (text, afegeix, principal) =>
    el(
      'button',
      { className: `btn omr-gran ${principal ? 'pri' : ''}`, onclick: () => carrega(afegeix) },
      text,
    );
  const ells = plural(n, 'alumne', 'alumnes');
  $('omr-carrega').hidden = !n;
  $('omr-carrega').replaceChildren(
    ...(ja
      ? [
          el('p', null, `A la graella ja hi ha ${plural(ja, 'alumne', 'alumnes')}.`),
          // els alumnes inventats no s'han de barrejar amb els de debò
          ...(simulacio ? [] : [boto(`Afegir-hi ${ells}`, true, !D.length)]),
          boto(`Substituir-los per ${ells}`, false, false),
        ]
      : [boto(`Passar ${ells} a la graella`, false, !D.length)]),
  );
  $('omr-carrega-nota').textContent = [
    nr + nb && 'Els dubtes que no miris ara quedaran marcats a la graella (⚑).',
    np && 'Les pàgines que no he pogut llegir no hi passaran.',
  ]
    .filter((x) => n && x)
    .join(' ');
  const A = avisos();
  $('omr-avisos').replaceChildren(...A.map((a) => el('li', null, ...a)));
  $('omr-avisos').hidden = !A.length;
  pintaSimulacio();
  pas('resum');
}

/** Els dubtes poc importants no es demanen: s'ofereixen. */
function pintaLleus(L, importants) {
  const n = plural(L.length, 'dubte menys important', 'dubtes menys importants');
  const [crec, boto] =
    L.length === 1
      ? ['l’he llegit bé: si no el mires, val com està', 'Mirar-lo']
      : ['els he llegit bé: si no els mires, valen com estan', 'Mirar-los'];
  $('omr-lleus').hidden = !L.length;
  $('omr-lleus-text').textContent =
    `${importants ? 'A part, hi' : 'Hi'} ha ${n}. Crec que ${crec}.`;
  $('omr-btn-lleus').textContent = `${boto} també →`;
}

/** El que convé saber dels fulls encara que no calgui decidir res. Cada avís és una llista de textos i elements. */
function avisos() {
  const A = [];
  const fort = (t) => el('b', null, t);
  const qui = (f) => (f.alumne ? `${f.nom} (${f.alumne})` : f.nom);
  const noms = (F) => enumera(F.map(qui));
  const actius = fulls.filter(compta);
  const que = (cond) => actius.filter(cond);
  const amb = (estat) => fulls.filter((f) => f.estat === estat);

  if (amb('perdut').length) A.push([fort('No els he pogut llegir: '), `${noms(amb('perdut'))}.`]);
  const bits = que((f) => f.bit1);
  if (bits.length) {
    A.push([
      fort('Escanejats en blanc i negre pur: '),
      `${bits.length === actius.length ? 'tots' : noms(bits)}. Així es perden els traços fluixos: on es nota que en falten, et demano que miris el paper. Si pots, torna'ls a escanejar en escala de grisos.`,
    ]);
  }
  const tics = que((f) => f.noCreus);
  if (tics.length) {
    A.push([
      fort('Marquen amb tics o ratlles: '),
      `${noms(tics)}. Els he llegit igualment, però les instruccions del full demanen una X.`,
    ]);
  }
  const buits = que((f) => f.respostes.filter((v) => v === '_').length >= 0.8 * f.respostes.length);
  if (buits.length) A.push([fort('Gairebé tot en blanc: '), `${noms(buits)}.`]);
  for (const [a, b] of repetits(fulls)) {
    A.push([
      fort('Tenen les mateixes respostes: '),
      `${qui(a)} i ${qui(b)}. Mira que no sigui el mateix full escanejat dues vegades.`,
    ]);
  }
  if (amb('altra').length) {
    const G = [...new Set(amb('altra').map((f) => f.prova))].map((k) => {
      const F = amb('altra').filter((f) => f.prova === k);
      const de = k === null ? 'd’un full que no conec' : `de «${proves[k].nom}»`;
      return `${F.length} ${de} (${noms(F)})`;
    });
    A.push([
      fort('No els he llegit, perquè són d’una altra prova: '),
      `${enumera(G)}. Per llegir-los, quan hagis desat aquestes dades recarrega la pàgina, tria aquella competència i torna a obrir el mateix fitxer.`,
    ]);
  }
  if (amb('blanc').length) {
    A.push([
      fort('Pàgines sense caselles, que no he comptat: '),
      `${noms(amb('blanc'))}. Els dorsos i les redaccions són aquí.`,
    ]);
  }
  const fora = amb('descartat');
  if (fora.length) {
    const recupera = () => {
      for (const f of fora) f.estat = 'perdut';
      pintaResum();
    };
    A.push([
      fort('Descartades per tu: '),
      `${noms(fora)}. `,
      el('button', { className: 'btn', onclick: recupera }, 'Recuperar'),
    ]);
  }
  return A;
}

// ─── Passar els alumnes a la graella ─────────────────────────────────
const MODEL = 'Lectura òptica (sense IA)';

/** Dos documents seguits, com si fossin un de sol. */
const enfila = (a, b) => ({
  numPages: a.numPages + b.numPages,
  nom: `${a.nom} + ${b.nom}`,
  getPage: (n) => (n <= a.numPages ? a.getPage(n) : b.getPage(n - a.numPages)),
});

function carrega(afegeix) {
  const vells = afegeix ? [...getStuOrder()] : [];
  const ja = getStuOrder().length;
  if (
    !afegeix &&
    ja &&
    !confirm(
      `Es perdran les dades de la graella (${plural(ja, 'alumne', 'alumnes')}).\n` +
        'Si no les has desat, cancel·la i fes abans «Desar les dades introduïdes».\n\nContinuar?',
    )
  )
    return;

  // Els alumnes que ja hi havia conserven el seu full: el document nou va a continuació del que hi ha al visor
  const visor = getPdfDoc();
  const inici = afegeix && visor ? visor.numPages : 0;
  const d = perCarregar(fulls, vells.length, inici);
  const paginesVelles = Object.fromEntries(vells.map((k, i) => [k, visor ? pageOf(i) : 0]));
  const junts = (abans, ara) => (afegeix ? { ...abans, ...ara } : ara);
  setStuMap(junts(getStuMap(), d.map));
  setStuFlags(junts(getStuFlags(), d.flags));
  setStuNames(junts(getStuNames(), d.names));
  setStuPages({ ...paginesVelles, ...d.pages });
  setStuOrder([...vells, ...d.order]);

  const log = afegeix ? getAiLog() : null;
  setAiLog({
    model: log && log.model !== MODEL ? `${log.model} + ${MODEL}` : MODEL,
    runAt: new Date().toISOString(),
    entries: [...(log?.entries || []), ...registre(fulls, d, getItemLabel)],
  });

  // Comença pel primer alumne nou que tingui res per mirar
  const perMirar = (k) => d.map[k].findIndex((v, q) => v === null || d.flags[k][q]);
  const primer = Math.max(
    0,
    d.order.findIndex((k) => perMirar(k) >= 0),
  );
  const q = perMirar(d.order[primer]);
  setCurIdx(vells.length + primer);
  setQIdx(q < 0 ? getQ() : q);
  hideCompletePrompt();
  markUnsaved();
  render();
  const fullsNous = inici ? enfila(visor, doc) : doc;
  openDocument(fullsNous, fullsNous.nom);

  const manuals = fulls.filter((f) => f.estat === 'manual').length;
  const perduts = fulls.filter((f) => f.estat === 'perdut');
  oblida();
  $('omr-overlay').classList.add('off');
  pas('tria');
  showToast(
    `✓ ${plural(d.order.length, 'alumne', 'alumnes')} a la graella.` +
      (d.marcades ? ` ⚑ ${plural(d.marcades, 'resposta', 'respostes')} per revisar.` : '') +
      (manuals ? ` Falta entrar a mà ${plural(manuals, 'full', 'fulls')}.` : '') +
      (perduts.length ? ` ⚠ No hi són: ${enumera(perduts.map((f) => f.nom))}.` : '') +
      ' Recorda desar les dades.',
    7000,
  );
}

/** Deixa anar la lectura i les imatges. */
function oblida() {
  for (const m of mapes.values()) m.then((b) => b.close());
  mapes.clear();
  doc = null;
  formes = [];
  fulls = [];
  cua = [];
  simulacio = null;
}

// ─── Revisió ─────────────────────────────────────────────────────────
function revisa(lleus = false) {
  cua = lleus ? dubtesLleus(fulls) : dubtes(fulls);
  pos = 0;
  if (!cua.length) return pintaResum();
  pas('revisa');
  pintaDubte();
}

function mou(d) {
  pos = Math.max(0, pos + d);
  if (pos < cua.length) pintaDubte();
  else pintaResum();
}

function pintaDubte() {
  const { f, tipus, q } = cua[pos];
  $('omr-compta').textContent = `${pos + 1} de ${cua.length}`;
  $('omr-quin').textContent = [f.nom, f.alumne].filter(Boolean).join(' · ');
  $('omr-btn-enrere').disabled = pos === 0;
  const caixa = $('omr-dubte');
  if (tipus === 'resposta') caixa.replaceChildren(...dubteResposta(f, q));
  else if (tipus === 'paper') caixa.replaceChildren(...dubtePaper(f));
  else caixa.replaceChildren(...dubtePagina(f));
  caixa.scrollTop = 0;
  pintaPlana(cua[pos]).catch((e) => console.warn('[OMR]', e));
}

// · Una resposta
/** Les opcions de l'ítem q, com surten a la graella, i l'acció de teclat de cadascuna. */
function opcions(q) {
  const tipus = getItemType(q);
  const accions = { abcd: 'ABCD', abcde: 'ABCDE' }[tipus] || 'VF';
  return [...accions].map((accio, i) => ({
    v: 'ABCDE'[i],
    text: valDisplay('ABCDE'[i], q),
    accio,
  }));
}
const RES = { v: '_', text: 'En blanc o no vàlida', accio: 'blank' };
const nomValor = (v, q) => (v === '_' ? 'en blanc' : v === '!' ? 'no vàlida' : valDisplay(v, q));

function dubteResposta(f, q) {
  const tecles = getKeyCfg();
  const retall = el('canvas', { className: 'omr-retall' });
  pintaRetall(retall, f, zonaFila(f, q));
  const llegit = f.respostes[q] === '!' ? '_' : f.respostes[q];
  const boto = ({ v, text, accio }) =>
    el(
      'button',
      {
        className: `omr-valor ${v === llegit ? 'actual' : ''}`,
        onclick: () => decideix(v),
      },
      el('b', null, text),
      el('kbd', null, displayKey(tecles[accio])),
    );
  return [
    el('h3', null, `Pregunta ${getItemLabel(q)}`),
    retall,
    el('p', null, f.vist.has(q) ? 'Ja l’has confirmada.' : textMotiu(f.motius[q])),
    el('div', { className: 'omr-valors' }, ...opcions(q).map(boto)),
    el('div', { className: 'omr-valors' }, boto(RES)),
    el(
      'p',
      { className: 'omr-ajuda' },
      el('kbd', null, '↵'),
      ' accepta la lectura del programa: ',
      el('b', null, nomValor(f.respostes[q], q)),
      '.',
    ),
  ];
}
function decideix(v) {
  const { f, q } = cua[pos];
  f.respostes[q] = v;
  f.vist.add(q);
  mou(1);
}

// · Un full que ha perdut traços a l'escàner: es compara tot amb el paper
// Cap botó no té el focus: qui va acceptant dubtes amb Retorn no l'ha de donar per bo sense mirar-lo
function dubtePaper(f) {
  const lletra = (v, q) => (v === '_' ? '—' : v === '!' ? '✕' : valDisplay(v, q));
  const fila = (v, q) =>
    el(
      'span',
      { className: f.motius[q] & ~128 ? 'mal' : '' },
      getItemLabel(q),
      el('b', null, lletra(v, q)),
    );
  const boto = (text, onclick) => el('button', { className: 'btn', onclick }, text);
  return [
    el('h3', null, 'Compara aquest full amb el paper'),
    el(
      'p',
      null,
      'S’ha escanejat en blanc i negre pur i s’hi han perdut traços: hi pot faltar alguna marca. Això és el que n’he llegit:',
    ),
    el('div', { className: 'omr-totes' }, ...f.respostes.map(fila)),
    el(
      'div',
      { className: 'omr-peu' },
      boto('Tot coincideix', () => resolPaper(f, 'bo')),
      boto('Corregir pregunta per pregunta', () => resolPaper(f, 'files')),
      boto('Entraré jo les respostes', () => resolPaper(f, 'ma')),
    ),
  ];
}
function resolPaper(f, com) {
  f.vist.add('paper');
  if (com === 'files') {
    cua.splice(pos, 1, ...f.respostes.map((_, q) => ({ f, tipus: 'resposta', q })));
    return pintaDubte();
  }
  if (com === 'ma') aMa(f);
  f.respostes.forEach((_, q) => f.vist.add(q));
  mou(1);
}
function aMa(f) {
  f.estat = 'manual';
  f.respostes.fill(null);
  f.motius.fill(0);
}

// · Una pàgina que no s'ha pogut llegir
// Cap botó no té el focus: qui va acceptant dubtes amb Retorn no l'ha de descartar sense voler
function dubtePagina(f) {
  const queden = cua.slice(pos).filter((d) => d.tipus === 'pagina').length;
  const boto = (text, onclick) => el('button', { className: 'btn', onclick }, text);
  return [
    el('h3', null, 'Pàgina no llegida'),
    el(
      'p',
      null,
      f.error || 'No s’assembla prou als altres fulls, o està massa tapada, tallada o moguda.',
    ),
    el(
      'div',
      { className: 'omr-peu' },
      boto('No és cap full: descartar-la', () => resolPagines([f], 'descartat')),
      boto('Entraré jo les respostes', () => resolPagines([f], 'manual')),
      // Pàgines d'un altre formulari: una per una serien molts clics. Des del resum es poden recuperar
      queden > 2 &&
        boto(`Descartar les ${queden} que no he pogut llegir`, () =>
          resolPagines(
            cua.slice(pos).flatMap((d) => (d.tipus === 'pagina' ? [d.f] : [])),
            'descartat',
          ),
        ),
    ),
  ];
}
function resolPagines(F, estat) {
  for (const f of F) {
    if (estat === 'manual') aMa(f);
    else f.estat = estat;
  }
  cua = cua.filter((d) => d.tipus !== 'pagina' || !F.includes(d.f));
  mou(0);
}

// ─── Noms ────────────────────────────────────────────────────────────
function obreNoms() {
  const actius = fulls.filter(compta);
  pas('noms');
  $('omr-noms-files').replaceChildren(...actius.map(filaNom));
  pintaNoms();
  pintaCapcaleres(actius).catch((e) => console.warn('[OMR]', e));
  const buit = actius.findIndex((f) => !f.alumne);
  campsNom()[Math.max(0, buit)]?.focus({ preventScroll: buit <= 0 });
}
const campsNom = () => [...$('omr-noms-files').querySelectorAll('input')];

function filaNom(f, i) {
  const camp = el('input', {
    className: 'name-input',
    value: f.alumne,
    placeholder: `alum_${i + 1}`,
    autocomplete: 'off',
    spellcheck: false,
    'aria-label': `Nom de l'alumne de ${f.nom}`,
    oninput() {
      f.alumne = this.value.trim();
      pintaNoms();
    },
    onkeydown(e) {
      if (e.isComposing) return;
      const cap = { Enter: 1, ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!cap) return;
      e.preventDefault();
      if (e.key === 'Enter') accepta(f);
      const seguent = campsNom()[i + cap] || (cap > 0 && $('omr-noms-surt'));
      if (seguent) (seguent.focus(), seguent.select?.());
    },
  });
  return el(
    'div',
    { className: 'omr-fila' },
    el('canvas', { className: 'omr-retall', role: 'img', 'aria-label': `Capçalera de ${f.nom}` }),
    el(
      'div',
      null,
      el('span', { className: 'omr-pag' }, f.nom),
      camp,
      el('button', { className: 'omr-suggerit', tabIndex: -1, onclick: () => accepta(f) }),
      el(
        'button',
        {
          className: 'btn omr-salta',
          tabIndex: -1,
          title:
            'No hi ha cap full d’aquest alumne: aquí hi va el següent de la llista, i els de sota també es mouen',
          onclick: () => saltaNom(i),
        },
        'No ha entregat el full',
      ),
    ),
  );
}
/** El nom de la llista que quadra amb el que hi ha escrit, si no és ja un nom sencer. */
function suggerit(f) {
  if (!f.alumne || llista.includes(f.alumne)) return '';
  const usats = new Set(fulls.filter((g) => g !== f && compta(g)).map((g) => g.alumne));
  return suggereix(f.alumne, llista, usats);
}
function accepta(f) {
  f.alumne = suggerit(f) || f.alumne;
  pintaNoms();
}
function posaNoms(noms) {
  fulls.filter(compta).forEach((f, i) => (f.alumne = noms[i] || ''));
  pintaNoms();
}
const saltaNom = (i) => {
  const noms = fulls.filter(compta).map((f) => f.alumne);
  posaNoms(salta(noms, i, llista));
};

/** Posa al dia els camps, els suggeriments i els comptes; no refà les files, i així no es perd el focus. */
function pintaNoms() {
  const actius = fulls.filter(compta);
  const cops = new Map();
  for (const { alumne } of actius) cops.set(alumne, (cops.get(alumne) || 0) + 1);
  [...$('omr-noms-files').children].forEach((fila, i) => {
    const f = actius[i];
    const camp = fila.querySelector('input');
    if (camp.value.trim() !== f.alumne) camp.value = f.alumne;
    camp.classList.toggle('repetit', !!f.alumne && cops.get(f.alumne) > 1);
    const s = suggerit(f);
    fila.querySelector('.omr-suggerit').textContent = s && `↵ ${s}`;
    fila.querySelector('.omr-salta').hidden = !llista.includes(f.alumne);
  });
  const amb = actius.filter((f) => f.alumne).length;
  $('omr-noms-compta').textContent = `Noms: ${amb} de ${actius.length}`;
  const sense = llista.filter((nom) => !cops.has(nom));
  $('omr-btn-ordre').hidden = !llista.length;
  $('omr-llista-info').textContent = !llista.length
    ? ''
    : `${plural(llista.length, 'nom', 'noms')} a la llista.` +
      (amb && sense.length ? ` Sense full: ${enumera(sense, 6)}.` : '');
}

/** La part de dalt de cada full, on hi ha l'etiqueta o el nom escrit. */
async function pintaCapcaleres(actius) {
  const files = [...$('omr-noms-files').children];
  for (const [i, f] of actius.entries()) {
    if (!files[i].isConnected) return; // s'ha tornat al resum
    const c = files[i].querySelector('canvas');
    if (f.forma !== null) {
      await pintaRetall(c, f, zonaCapcalera(f));
      continue;
    }
    const m = await dibuixa(await doc.getPage(f.pag), 1400).catch(() => null);
    if (!m) continue;
    c.width = m.width;
    c.height = Math.round(m.width * 0.26);
    c.getContext('2d').drawImage(m, 0, 0);
  }
}

// ─── Imatges ─────────────────────────────────────────────────────────
const mapes = new Map(); // full → ImageBitmap de la pàgina redreçada; només els últims
async function mapa(f) {
  if (!f.img) return null;
  if (!mapes.has(f)) {
    mapes.set(f, createImageBitmap(f.img));
    if (mapes.size > 6) {
      const [vell, m] = mapes.entries().next().value;
      mapes.delete(vell);
      m.then((b) => b.close());
    }
  }
  return mapes.get(f);
}

// Les zones són [x0, y0, x1, y1] en unitats de la forma: el costat d'una casella en fa 10,84 (3,81 mm)
function zonaFila(f, q) {
  const { files, caselles } = formes[f.forma];
  const primera = (r) => caselles[r.ini];
  const [x, y] = primera(files[q]);
  // El número de l'ítem és a l'esquerra de la columna, encara que la fila comenci més a la dreta
  const veines = files.filter((r) => Math.abs(primera(r)[0] - x) < 60);
  const esquerra = Math.min(...veines.map((r) => primera(r)[0]));
  const dreta = caselles[files[q].ini + files[q].n - 1][0];
  return [esquerra - 68, y - 17, dreta + 14, y + 17];
}
/** De la primera casella es dedueix on és la capçalera: l'etiqueta va a dalt a la dreta. */
function zonaCapcalera(f) {
  const { W, files, caselles } = formes[f.forma];
  const [x, y] = caselles[files[0].ini];
  return [x + 77, Math.max(0, y - 243), Math.min(W, x + 447), y - 148];
}

async function pintaRetall(c, f, [x0, y0, x1, y1]) {
  const k = Math.min(4, 700 / (x1 - x0));
  c.width = Math.round((x1 - x0) * k);
  c.height = Math.round((y1 - y0) * k);
  const m = await mapa(f);
  if (!m) return;
  const e = m.width / formes[f.forma].W;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = 'high';
  x.drawImage(m, x0 * e, y0 * e, (x1 - x0) * e, (y1 - y0) * e, 0, 0, c.width, c.height);
}

/** El full sencer, amb un marc a cada resposta llegida i la fila q ressaltada. */
async function pintaPlana({ f, tipus, q }) {
  const c = $('omr-plana');
  const torn = ++pintaPlana.torn;
  const m = f.img ? await mapa(f) : await dibuixa(await doc.getPage(f.pag), 1400).catch(() => null);
  if (torn !== pintaPlana.torn) return; // mentrestant s'ha passat a un altre dubte
  const x = c.getContext('2d');
  c.width = m ? m.width : 10;
  c.height = m ? m.height : 10;
  if (!m) return;
  x.drawImage(m, 0, 0);
  if (f.forma === null) {
    c.parentElement.scrollTop = 0;
    return;
  }

  const { W, files, caselles } = formes[f.forma];
  const e = c.width / W;
  f.respostes.forEach((v, r) => {
    const o = 'ABCDE'.indexOf(v);
    if (o < 0 || (tipus !== 'paper' && f.motius[r] && !f.vist.has(r))) return;
    const [u, w, h] = caselles[files[r].ini + o];
    x.strokeStyle = 'rgba(26,79,138,.75)';
    x.lineWidth = 1.6 * e;
    x.strokeRect((u - h - 3) * e, (w - h - 3) * e, (2 * h + 6) * e, (2 * h + 6) * e);
  });
  const z = zonaFila(f, tipus === 'resposta' ? q : 0);
  if (tipus === 'resposta') {
    x.fillStyle = 'rgba(255,190,0,.30)';
    x.fillRect(z[0] * e, z[1] * e, (z[2] - z[0]) * e, (z[3] - z[1]) * e);
  }
  const mig = ((z[1] + z[3]) / 2) * e * (c.clientWidth / c.width);
  c.parentElement.scrollTop = tipus === 'resposta' ? mig - c.parentElement.clientHeight / 2 : 0;
}
pintaPlana.torn = 0;

// ─── Teclat de la revisió ────────────────────────────────────────────
function tecla(e) {
  if ($('omr-overlay').classList.contains('off') || pasActual() !== 'revisa') return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Escape' || e.key === 'Tab') return;
  const { tipus, f, q } = cua[pos];
  const fes = (acte) => {
    e.preventDefault();
    if (!e.repeat) acte();
  };
  if (e.key === 'ArrowLeft') return fes(() => mou(-1));
  if (e.key === 'ArrowRight') return fes(() => mou(1));
  if (tipus !== 'resposta') return;
  const k = normalizeKey(e);
  const tecles = getKeyCfg();
  const triada = [...opcions(q), RES].find(({ accio }) => tecles[accio] === k);
  if (triada) return fes(() => decideix(triada.v));
  if (k === tecles.erase) return fes(() => mou(-1));
  if (e.key === 'Enter') return fes(() => decideix(f.respostes[q] === '!' ? '_' : f.respostes[q]));
}

// ─── Esdeveniments ───────────────────────────────────────────────────
export function initOmrListeners() {
  $('omr-sim-menes').replaceChildren(
    ...MENES.map((m) =>
      el(
        'label',
        null,
        el('input', { type: 'checkbox', value: m.id, checked: true }),
        ` ${m.text}`,
      ),
    ),
  );
  $('omr-sim-tots').addEventListener('click', () =>
    casellesSim().forEach((c) => (c.checked = true)),
  );
  $('omr-sim-cap').addEventListener('click', () =>
    casellesSim().forEach((c) => (c.checked = false)),
  );
  $('omr-sim-fes').addEventListener('click', simula);
  $('omr-btn-simula').addEventListener('click', pasSimula);
  $('omr-sim-torna').addEventListener('click', () => pas('tria'));
  const fitxers = $('omr-files');
  $('omr-btn-tria').addEventListener('click', () => fitxers.click());
  fitxers.addEventListener('change', () => {
    const F = [...fitxers.files];
    fitxers.value = '';
    llegeix(F);
  });
  const zonaTria = $('omr-tria');
  zonaTria.addEventListener('dragover', (e) => {
    e.preventDefault();
    zonaTria.classList.add('sobre');
  });
  zonaTria.addEventListener('dragleave', () => zonaTria.classList.remove('sobre'));
  zonaTria.addEventListener('drop', (e) => {
    e.preventDefault();
    zonaTria.classList.remove('sobre');
    llegeix([...e.dataTransfer.files]);
  });

  $('omr-llista').addEventListener('input', () => {
    llista = llegeixLlista($('omr-llista').value);
    pintaNoms();
  });
  $('omr-btn-ordre').addEventListener('click', () => {
    posaNoms(perOrdre(llista, fulls.filter(compta).length));
    $('omr-llista').closest('details').open = false; // deixa lloc per repassar-los
  });
  $('omr-btn-anulla').addEventListener('click', () => {
    marxa++;
    fulls.length ? pintaResum() : pas('tria');
  });
  $('omr-btn-close').addEventListener('click', closeOmr);
  $('omr-btn-nova').addEventListener('click', () => (simulacio ? pasSimula() : pas('tria')));
  $('omr-btn-revisa').addEventListener('click', () => revisa());
  $('omr-btn-lleus').addEventListener('click', () => revisa(true));
  $('omr-btn-noms').addEventListener('click', obreNoms);
  $('omr-btn-enrere').addEventListener('click', () => mou(-1));
  $('omr-btn-endavant').addEventListener('click', () => mou(1));
  $('omr-btn-surt').addEventListener('click', pintaResum);
  $('omr-noms-surt').addEventListener('click', pintaResum);
  document.addEventListener('keydown', tecla);
  window.addEventListener('beforeunload', (e) => {
    if (simulacio || !fulls.some(compta)) return;
    e.preventDefault();
    e.returnValue = '';
  });
}
