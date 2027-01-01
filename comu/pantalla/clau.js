// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/clau.js — La clau de respostes: enganxar-la, obrir-la o
// teclejar-la, i veure què hi ha posat.
//
// La clau no porta dades de ningú: el navegador la recorda fins que
// s'esborra. Cada lletra que es tecleja queda posada a l'instant, i per això
// no hi ha cap botó de desar.
//
// Una «part» és el que s'entra d'un cop: al Cangur, un nivell i un model; a
// les altres proves, tota la clau. Cada prova diu quines té amb l'objecte K.
// ═══════════════════════════════════════════════════════════════════════

import { el, enumera, omple } from '../base.js';
import { casellaDelCostat } from '../feina.js';
import { triaFitxers } from '../fitxers.js';
import { obreFinestra, tria } from './dialeg.js';
import { creaCaselles, posaCasella } from './graella.js';
import { icona } from './icones.js';
import { queFa, teclesDe } from './tecles.js';

/** Els índexs de les respostes que hi falten. */
export const faltenA = (respostes) => respostes.flatMap((v, q) => (v === null ? [q] : []));

/** Els índexs on dues claus diuen coses diferents. Un forat no contradiu res. */
export const xoquenA = (a, b) =>
  a.flatMap((v, q) => (v !== null && b[q] !== null && v !== b[q] ? [q] : []));

/** «3r ESO B (preguntes 4 i 17)» */
export function diuPreguntes(nom, etiquetes) {
  const quines =
    etiquetes.length > 6
      ? `${etiquetes.length} preguntes`
      : `${etiquetes.length === 1 ? 'pregunta' : 'preguntes'} ${enumera(etiquetes)}`;
  return `${nom} (${quines})`;
}

/** «hi falta la 12», «hi falten la 12 i la 27» o, si són moltes, «hi falten 15 respostes». */
export function queHiFalta(etiquetes) {
  if (etiquetes.length > 8) return `hi falten ${etiquetes.length} respostes`;
  return `${etiquetes.length === 1 ? 'hi falta' : 'hi falten'} ${enumera(etiquetes.map((q) => `la ${q}`))}`;
}

/** La clau que hi ha posada i la d'un fitxer es contradiuen. Torna 'posada' o 'fitxer'. */
export const triaClau = async (frase) =>
  (await tria({
    titol: 'Aquest fitxer porta una altra clau',
    text: [
      `No diu el mateix que la que tens posada: ${frase}.`,
      'Si la correcta és la del fitxer, la que tens posada se substituirà.',
    ],
    opcions: [
      { text: 'Quedar-me la que tinc', valor: 'posada' },
      { text: 'Fer servir la del fitxer', valor: 'fitxer', principal: true },
    ],
  })) ?? 'fitxer';

/**
 * K:
 *   titol                      el de la finestra
 *   nom(id)                    com es diu una part
 *   feina(id)                  la feina que cal donar a la prova per saber com és la graella d'aquella part
 *   respostes(id)              el que hi ha posat: [lletra o null], o null si no hi ha res
 *   posa([{ id, respostes }])  les posa; amb respostes null, la treu
 *   tria                       [{ id, text }] les parts entre les quals es tria, si no se sap de quina és
 *   calTriar                   true si s'ha de saber la part abans d'entrar-la de cap manera; si no, ho diu el que s'enganxa
 *   germanes(id)               [{ id, text }] les que es poden triar mentre es tecleja, o []
 *   seguent(id)                la que toca quan s'ha acabat aquesta, o null
 *   oficial(id)                { text, respostes } si ja se sap la que ha publicat qui fa la prova, o null
 *   entenText(text, id)        { parts: [{ id, respostes }], avisos }
 *   entenFitxer(fitxer, id)    el mateix, en una promesa. null si s'ha deixat de contestar alguna pregunta
 *   textos                     { deQuina, enganxa, exemple, fitxer, boto, accepta, res }
 *   posat(ara, vesA)           els elements que diuen què hi ha posat. ara: la part que es tecleja, o null
 *   buida()                    promesa: esborrar-la tota, si l'usuari hi està d'acord. Torna si s'ha fet
 *   hiHaRes()                  si n'hi ha cap de posada
 * on: la part que s'obre. directa: si es vol començar teclejant-la. Torna una promesa, que es compleix quan es tanca.
 */
export function obreFinestraClau(app, K, { on = null, directa = false } = {}) {
  const { prova } = app;
  let part = on;
  let q = 0; //          casella on s'escriu
  let proposta = null; // { parts, avisos }: el que s'ha entès del text o del fitxer, abans de posar-ho

  const pestanyes = el('div', { className: 'pestanyes-text', role: 'tablist' });
  const zona = el('div', { className: 'clau-zona' });
  const posat = el('section', { className: 'clau-posada' });
  const treu = el(
    'button',
    { type: 'button', className: 'boto petit perill', onclick: esborraTota },
    'Esborrar tota la clau',
  );
  const w = obreFinestra({
    titol: K.titol,
    mida: 'mitjana',
    classe: 'finestra-clau',
    cos: [pestanyes, zona, posat],
    peu: [
      treu,
      el(
        'button',
        { type: 'button', className: 'boto principal', onclick: () => w.demanaTancar() },
        'Fet',
      ),
    ],
    potTancar: () => {
      if (!proposta || mode === 'tecleja') return true;
      proposaTancar();
      return false;
    },
  });

  const n = () => prova.numPreguntes(K.feina(part));
  const deLaPart = () => K.respostes(part) || Array(n()).fill(null);
  const etiquetes = (id, Q) => Q.map((k) => prova.etiqueta(k, K.feina(id)));

  // ─── Les maneres d'entrar-la ───
  const oficial = () => (part ? K.oficial(part) : null);
  const MODES = [
    ['oficial', 'Oficial', pintaOficial],
    ['enganxa', 'Enganxar', pintaEnganxa],
    ['fitxer', 'Fitxer', pintaFitxer],
    ['tecleja', 'Teclejar', pintaTecleja],
  ];
  const modes = () => MODES.filter(([id]) => id !== 'oficial' || oficial());
  let mode = directa ? 'tecleja' : modes()[0][0];
  const perTriar = () => !part && K.calTriar;
  function canvia(nou) {
    mode = nou;
    proposta = null;
    pinta();
  }

  function pintaOficial() {
    const { text, respostes } = oficial();
    const ja = K.respostes(part);
    const igual = ja && ja.every((v, k) => v === respostes[k]);
    const boto = el(
      'button',
      {
        type: 'button',
        className: 'boto principal',
        onclick() {
          K.posa([{ id: part, respostes: [...respostes] }]);
          pinta();
        },
      },
      ja ? 'Substituir la que hi ha per l’oficial' : 'Fer servir la clau oficial',
    );
    omple(
      zona,
      el('p', null, text),
      igual ? el('p', { className: 'be' }, icona('fet'), ' És la que hi ha posada.') : boto,
    );
    if (!igual) boto.focus();
  }

  const text = el('textarea', {
    rows: 5,
    spellcheck: false,
    placeholder: K.textos.exemple,
    'aria-label': 'Clau enganxada',
    oninput() {
      proposta = this.value.trim() ? K.entenText(this.value, part) : null;
      pintaProposta();
    },
  });
  const entesa = el('div', { className: 'clau-entesa', 'aria-live': 'polite' });

  /** De quina part és el que s'entrarà, si no ho ha de dir el mateix text. */
  const quina = () => K.calTriar && el('h3', { className: 'clau-quina' }, K.nom(part));

  function pintaEnganxa() {
    text.value = '';
    omple(zona, quina(), el('p', null, K.textos.enganxa), text, entesa);
    pintaProposta();
    text.focus();
  }
  function pintaFitxer() {
    const boto = el(
      'button',
      { type: 'button', className: 'boto principal', onclick: obreFitxer },
      K.textos.boto,
    );
    omple(zona, quina(), el('p', null, K.textos.fitxer), boto, entesa);
    pintaProposta();
    boto.focus();
  }
  async function obreFitxer() {
    const [f] = await triaFitxers({ accepta: K.textos.accepta, uns: false });
    if (!f) return;
    omple(entesa, el('p', { className: 'mut' }, 'Llegint…'));
    try {
      proposta = await K.entenFitxer(f, part);
      if (proposta && !proposta.parts.length && !proposta.avisos.length)
        proposta.avisos = [`A ${f.name} no hi trobo cap clau.`];
      pintaProposta();
    } catch (e) {
      omple(entesa, el('p', { className: 'mal' }, e.message));
    }
  }

  /** El que s'ha entès, abans de posar-ho. */
  function pintaProposta() {
    if (!proposta) return omple(entesa);
    const { parts, avisos } = proposta;
    const quant = ({ id, respostes }) => {
      const falten = faltenA(respostes).length;
      return K.nom(id) + (falten ? ` (${respostes.length - falten} de ${respostes.length})` : '');
    };
    const canvien = parts.flatMap(({ id, respostes }) => {
      const Q = xoquenA(K.respostes(id) || [], respostes);
      return Q.length ? [diuPreguntes(K.nom(id), etiquetes(id, Q))] : [];
    });
    omple(
      entesa,
      parts.length
        ? el('p', { className: 'be' }, icona('fet'), ` He entès ${enumera(parts.map(quant))}.`)
        : !avisos.length && el('p', { className: 'mal' }, K.textos.res),
      avisos.length > 0 &&
        el('ul', { className: 'compte' }, ...avisos.map((a) => el('li', null, a))),
      canvien.length > 0 &&
        el(
          'p',
          { className: 'compte' },
          `Substituirà la que hi ha posada, que era diferent: ${enumera(canvien, 4)}.`,
        ),
      parts.length > 0 &&
        el(
          'button',
          { type: 'button', className: 'boto principal', onclick: posaProposta },
          'Posar aquesta clau',
        ),
    );
  }
  function posaProposta() {
    const { parts } = proposta;
    K.posa(parts);
    part = parts[0].id;
    proposta = null;
    text.value = '';
    omple(entesa, el('p', { className: 'be' }, icona('fet'), ' Posada. A sota la pots repassar.'));
    pintaPosat();
  }
  async function proposaTancar() {
    const { parts } = proposta;
    if (!parts.length) {
      proposta = null;
      return w.tanca();
    }
    const si = await tria({
      titol: 'Encara no l’has posada',
      text: `He entès ${enumera(parts.map((p) => K.nom(p.id)))}, però encara no ho has acceptat.`,
      opcions: [
        { text: 'Tancar sense posar-la', valor: false },
        { text: 'Posar-la', valor: true, principal: true },
      ],
    });
    if (si === null) return;
    if (si) posaProposta();
    proposta = null;
    w.tanca();
  }

  // ─── Teclejar-la ───
  let C = null;
  function pintaTria() {
    omple(
      zona,
      el('p', null, K.textos.deQuina),
      el(
        'div',
        { className: 'tria-nivell' },
        ...K.tria.map(({ id, text: t }) =>
          el('button', { type: 'button', className: 'boto', onclick: () => vesA(id) }, t),
        ),
      ),
    );
  }
  function pintaTecleja() {
    if (!part) return pintaTria();
    const f = K.feina(part);
    C = creaCaselles(prova, f, (k) => {
      q = k;
      pintaCaselles();
      C.node.focus();
    });
    C.node.tabIndex = 0;
    C.node.setAttribute('role', 'group');
    C.node.setAttribute('aria-label', `Clau de ${K.nom(part)}`);
    C.node.addEventListener('keydown', tecla);
    omple(
      zona,
      el('h3', { className: 'clau-quina' }, K.nom(part)),
      K.germanes(part).length > 0 &&
        el(
          'div',
          { className: 'junts models' },
          ...K.germanes(part).map(({ id, text: t }) =>
            el(
              'button',
              {
                type: 'button',
                className: 'boto petit',
                'aria-pressed': String(id === part),
                onclick: () => vesA(id),
              },
              t,
            ),
          ),
        ),
      C.node,
      el('div', { className: 'clau-lletres' }),
      el('p', { className: 'clau-context', 'aria-live': 'polite' }),
    );
    pintaCaselles();
    C.node.focus();
  }
  /** Els botons de la pregunta on és el cursor. */
  function pintaLletres() {
    const opcions = prova.opcions(Math.min(q, n() - 1), K.feina(part));
    omple(
      zona.querySelector('.clau-lletres'),
      ...opcions.map((t, i) =>
        el(
          'button',
          {
            type: 'button',
            className: 'boto',
            title: `Tecla ${teclesDe(i)}`,
            onclick: () => escriu(i),
          },
          t,
        ),
      ),
      el(
        'button',
        { type: 'button', className: 'boto', title: 'Tecla X', onclick: esborra },
        icona('esborra', 'Esborrar'),
      ),
    );
  }
  function vesA(id) {
    part = id;
    mode = !K.respostes(id) && oficial() ? 'oficial' : 'tecleja';
    q = faltenA(deLaPart())[0] ?? 0;
    pinta();
  }
  function pintaCaselles() {
    const f = K.feina(part);
    const R = deLaPart();
    R.forEach((v, k) => {
      const t = v === null ? null : prova.textValor(v, k, f);
      posaCasella(C.caselles[k], {
        text: t ?? '·',
        classes: [k === q && 'ara', !v && 'falta'],
        dita: `Pregunta ${prova.etiqueta(k, f)}: ${t ?? 'per entrar'}`,
      });
    });
    pintaLletres();
    const falten = faltenA(R).length;
    const context = zona.querySelector('.clau-context');
    if (falten) return omple(context, `Hi ha ${R.length - falten} respostes de ${R.length}.`);
    const seguent = K.seguent(part);
    omple(
      context,
      el('span', { className: 'be' }, icona('fet'), ` ${K.nom(part)}, completa. `),
      seguent &&
        el(
          'button',
          {
            type: 'button',
            className: 'boto principal petit',
            onclick: () => vesA(seguent.id),
          },
          seguent.text,
          el('kbd', null, '↵'),
        ),
    );
  }
  function posaLletra(k, v) {
    const R = deLaPart().map((x, i) => (i === k ? v : x));
    K.posa([{ id: part, respostes: R.some(Boolean) ? R : null }]);
    pintaPosat();
  }
  function escriu(i) {
    if (q >= n() || i >= prova.opcions(q, K.feina(part)).length) return;
    posaLletra(q, 'ABCDE'[i]);
    q++;
    pintaCaselles();
    C.node.focus();
  }
  /** Com a la graella: esborra la d'aquí o, si és buida, la d'abans. */
  function esborra() {
    const k = q < n() && deLaPart()[q] ? q : q - 1;
    if (k < 0) return;
    q = k;
    posaLletra(k, null);
    pintaCaselles();
    C.node.focus();
  }
  const FA = {
    opcio: ({ i }) => escriu(i),
    esborra,
    retorn: () => zona.querySelector('.clau-context button')?.click(),
    mou({ capA }) {
      const columnes = prova
        .columnes(K.feina(part))
        .map((c) => c.blocs.flatMap((b) => b.preguntes));
      q = casellaDelCostat(q, capA, columnes);
      pintaCaselles();
    },
  };
  function tecla(e) {
    const t = queFa(e, q < n() ? prova.opcions(q, K.feina(part)) : []);
    if (!t || !(t.fa in FA)) return;
    e.preventDefault();
    FA[t.fa](t);
  }

  // ─── Què hi ha posat ───
  function pintaPosat() {
    const ara = mode === 'tecleja' ? part : null;
    omple(posat, el('h3', null, 'Què hi ha posat'), ...K.posat(ara, vesA));
    treu.hidden = !K.hiHaRes();
  }
  async function esborraTota() {
    if (!(await K.buida())) return;
    q = 0;
    pinta();
  }

  function pinta() {
    if (mode === 'oficial' && !oficial()) mode = 'enganxa';
    pestanyes.hidden = perTriar();
    omple(
      pestanyes,
      ...modes().map(([id, nom]) =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': String(id === mode),
            onclick: () => canvia(id),
          },
          nom,
        ),
      ),
    );
    pintaPosat();
    if (perTriar()) pintaTria();
    else MODES.find(([id]) => id === mode)[2]();
  }
  pinta();
  // si, amb la finestra oberta, es deixa anar un Excel amb una clau, s'ha de veure
  const deixaDEscoltar = app.pantalla.escolta(pintaPosat);
  return w.resultat.finally(deixaDEscoltar);
}
