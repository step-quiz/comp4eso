// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/revisio.js — Els dubtes d'una lectura, d'un en un: el tros
// de full ampliat, el full sencer i les respostes possibles.
//
// Un dubte és { f, tipus, q }, on f és el registre d'un full (js/omr/revisio.js):
//   resposta   una pregunta: què ha marcat?
//   paper      un full que ha perdut traços a l'escàner: es compara tot
//   pagina     una pàgina que no s'ha pogut llegir: què se'n fa?
// Cada prova n'hi pot afegir d'altres amb `mes`, com la identificació al Cangur.
//
// Retorn accepta el que ha llegit el programa. On acceptar sense mirar faria
// mal (una pàgina que no s'ha llegit, un full esborrat), Retorn no fa res.
// ═══════════════════════════════════════════════════════════════════════

import { el, omple } from '../base.js';
import { BLANC, NO_VALIDA } from '../feina.js';
import { ESBORRAT } from '../omr/motius.js';
import { casellesDe, zonaFila } from '../omr/zones.js';
import { dita, lletra } from './graella.js';
import { icona } from './icones.js';
import { queFa, teclesDe } from './tecles.js';

/**
 * prova, feina   com a la graella: d'aquí surten els números i les opcions de cada pregunta
 * imatges        el que torna creaRetalls()
 * motiu(m)       el text d'un motiu
 * quin(f)        com es diu un full: «pàg. 7 · codi 107»
 * mes            { [tipus]: { pinta(d, r), tecla(e, d, r), zones(f) } }, on r és aquesta revisió
 * resolt(d)      si un dubte de la cua ja no ho és, perquè s'ha arreglat amb un altre
 * mesDubtes(cua) els que hagin aparegut mentre es revisava. Només es pregunta un cop
 * acaba()        ja no en queda cap, o es torna al resum
 */
export function creaRevisio({
  prova,
  feina,
  imatges,
  motiu,
  quin,
  mes = {},
  resolt = () => false,
  mesDubtes = () => [],
  acaba,
}) {
  let cua = [];
  let pos = 0;
  let repas = false;
  let torn = 0;

  const compta = el('b', { className: 'compta' });
  const qui = el('span', { className: 'quin' });
  const enrere = el(
    'button',
    {
      type: 'button',
      className: 'boto petit',
      title: 'Dubte anterior (←)',
      onclick: () => r.mou(-1),
    },
    icona('esquerra', 'Dubte anterior'),
  );
  const endavant = el(
    'button',
    {
      type: 'button',
      className: 'boto petit',
      title: 'Deixar-lo i passar al següent (→)',
      onclick: () => r.mou(1),
    },
    icona('dreta', 'Dubte següent'),
  );
  const plana = el('canvas', { role: 'img', 'aria-label': 'Full sencer' });
  const marc = el('div', { className: 'plana' }, plana);
  const zona = el('div', { className: 'dubte' });
  const node = el(
    'section',
    { className: 'revisio', tabIndex: -1 },
    el(
      'header',
      null,
      el('button', { type: 'button', className: 'boto petit', onclick: acaba }, 'Tornar al resum'),
      compta,
      qui,
      enrere,
      endavant,
    ),
    el('div', { className: 'dos' }, marc, zona),
  );

  const boto = (text, onclick, props) =>
    el('button', { type: 'button', className: 'boto', onclick, ...props }, text);
  /** Un tros de full ampliat. */
  const retall = (f, z, classe = '') => {
    const c = el('canvas', { className: `retall ${classe}` });
    imatges.retall(c, f, z).catch((e) => console.warn('[revisio]', e));
    return c;
  };

  const TIPUS = {
    resposta: {
      pinta({ f, q }) {
        const llegit = f.respostes[q];
        const opcions = [
          ...prova
            .opcions(q, feina)
            .map((text, i) => ({ v: 'ABCDE'[i], text, tecla: teclesDe(i) })),
          { v: BLANC, text: 'En blanc', tecla: 'U' },
          { v: NO_VALIDA, text: 'No vàlida', tecla: 'L' },
        ];
        const valor = ({ v, text, tecla }) =>
          el(
            'button',
            {
              type: 'button',
              className: 'valor',
              'aria-pressed': String(v === llegit),
              onclick: () => decideix(v),
            },
            el('b', null, text),
            el('kbd', null, tecla),
          );
        const n = opcions.length - 2;
        return [
          el('h3', null, `Pregunta ${prova.etiqueta(q, feina)}`),
          retall(f, zonaFila(imatges.forma(f), q)),
          el('p', null, f.vist.has(q) ? 'Ja l’has confirmada.' : motiu(f.motius[q])),
          el('div', { className: 'valors' }, ...opcions.slice(0, n).map(valor)),
          el('div', { className: 'valors' }, ...opcions.slice(n).map(valor)),
          el(
            'p',
            { className: 'mut' },
            el('kbd', null, '↵'),
            ' accepta el que ha llegit el programa: ',
            el('b', null, dita(prova, llegit, q, feina)),
            '.',
          ),
        ];
      },
      tecla(e, { f, q }) {
        const opcions = prova.opcions(q, feina);
        const t = queFa(e, opcions);
        if (t?.fa === 'opcio' && t.i < opcions.length) decideix('ABCDE'[t.i]);
        else if (t?.fa === 'blanc') decideix(BLANC);
        else if (t?.fa === 'noValida') decideix(NO_VALIDA);
        else if (t?.fa === 'esborra') r.mou(-1);
        else if (t?.fa === 'retorn') decideix(f.respostes[q]);
        else return false;
        return true;
      },
      zones: ({ f, q }) => [zonaFila(imatges.forma(f), q)],
    },

    paper: {
      pinta({ f }) {
        const fila = (v, q) =>
          el(
            'span',
            { className: f.motius[q] & ~ESBORRAT ? 'mirar' : '' },
            prova.etiqueta(q, feina),
            el('b', null, lletra(prova, v, q, feina) || '·'),
          );
        return [
          el('h3', null, 'Compara aquest full amb el paper'),
          el(
            'p',
            null,
            'S’ha escanejat en blanc i negre pur i s’hi han perdut traços: hi pot faltar alguna marca. Això és el que n’he llegit:',
          ),
          el('div', { className: 'totes' }, ...f.respostes.map(fila)),
          el(
            'div',
            { className: 'opcions' },
            boto('Tot coincideix', () => resolPaper(f, 'be')),
            boto('Repassar-lo pregunta per pregunta', () => resolPaper(f, 'files')),
            boto('Entraré jo les respostes', () => resolPaper(f, 'ma')),
          ),
        ];
      },
    },

    pagina: {
      pinta({ f }) {
        const queden = cua
          .slice(pos)
          .filter((d) => d.tipus === 'pagina')
          .map((d) => d.f);
        return [
          el('h3', null, 'Pàgina no llegida'),
          el(
            'p',
            null,
            f.error ||
              'No s’assembla prou als altres fulls, o està massa tapada, tallada o moguda.',
          ),
          el(
            'div',
            { className: 'opcions' },
            boto('No és cap full: descartar-la', () => r.posaEstat([f], 'descartat')),
            boto('Entraré jo les respostes', () => r.posaEstat([f], 'manual')),
            // les d'un altre formulari serien molts clics, una per una; des del resum es poden recuperar
            queden.length > 2 &&
              boto(`Descartar les ${queden.length} que no he pogut llegir`, () =>
                r.posaEstat(queden, 'descartat'),
              ),
          ),
        ];
      },
    },
    ...mes,
  };

  function decideix(v) {
    const { f, q } = cua[pos];
    f.respostes[q] = v;
    f.vist.add(q);
    r.mou(1);
  }
  function resolPaper(f, com) {
    f.vist.add('paper');
    if (com === 'files') {
      cua.splice(pos, 1, ...f.respostes.map((_, q) => ({ f, tipus: 'resposta', q })));
      return pinta();
    }
    if (com === 'ma') buida(f);
    f.respostes.forEach((_, q) => f.vist.add(q));
    r.mou(1);
  }
  function buida(f) {
    f.respostes.fill(null);
    f.motius.fill(0);
  }

  function pinta() {
    const d = cua[pos];
    const { f, tipus } = d;
    compta.textContent = `${repas ? 'Repàs · ' : ''}${pos + 1} de ${cua.length}`;
    qui.textContent = quin(f);
    enrere.disabled = pos === 0;
    omple(zona, ...TIPUS[tipus].pinta(d, r));
    zona.scrollTop = 0;
    node.focus({ preventScroll: true }); // el botó que s'ha premut ja no hi és, i el teclat ha de continuar funcionant
    pintaPlana(d).catch((e) => console.warn('[revisio]', e));
  }
  async function pintaPlana(d) {
    const meu = ++torn;
    const { f, tipus } = d;
    const forma = f.forma === null ? null : imatges.forma(f);
    // al full s'hi emmarca el que s'ha llegit, menys les altres respostes que encara es dubten
    const marcades = !forma
      ? []
      : f.respostes.flatMap((v, k) => {
          const i = 'ABCDE'.indexOf(v ?? '-');
          const dubtosa = tipus !== 'paper' && f.motius[k] && !f.vist.has(k);
          return i < 0 || dubtosa ? [] : [casellesDe(forma, (_, j) => j === k)[i]];
        });
    const zones = forma ? (TIPUS[tipus].zones?.(d) ?? []) : [];
    const c = el('canvas');
    const on = await imatges.plana(c, f, { marcades, zones });
    if (meu !== torn) return; // mentrestant s'ha passat a un altre dubte
    plana.width = c.width;
    plana.height = c.height;
    plana.getContext('2d').drawImage(c, 0, 0);
    marc.scrollTop = on === null ? 0 : on * plana.clientHeight - marc.clientHeight / 2;
  }

  const r = {
    node,
    get cua() {
      return cua;
    },
    comenca(dubtes) {
      cua = dubtes;
      pos = 0;
      repas = false;
      if (cua.length) pinta();
      else acaba();
    },
    pinta,
    mou(pas) {
      pos = Math.max(0, pos + pas);
      while (pas > 0 && pos < cua.length && resolt(cua[pos])) pos++;
      if (pos < cua.length) return pinta();
      const nous = repas ? [] : mesDubtes(cua);
      if (!nous.length) return acaba();
      cua = nous;
      pos = 0;
      repas = true;
      pinta();
    },
    /** Posa un dubte davant del que es veu, i l'ensenya. */
    primer(d) {
      cua.splice(pos, 0, d);
      pinta();
    },
    /** Diu què se'n fa, d'uns fulls: 'descartat' o 'manual'. */
    posaEstat(F, estat) {
      for (const f of F) {
        f.estat = estat;
        if (estat === 'manual') buida(f);
      }
      const { f } = cua[pos];
      // un full que s'entrarà a mà s'ha de saber de qui és, si la prova ho demana
      if (estat === 'manual' && TIPUS.id) {
        cua[pos] = { f, tipus: 'id' };
        return pinta();
      }
      cua = cua.filter((d, i) => !F.includes(d.f) || i < pos);
      r.mou(0);
    },
    retall,
    boto,
    /** Torna true si la tecla ha servit per a alguna cosa. */
    tecla(e) {
      if (!cua[pos] || e.ctrlKey || e.metaKey || e.altKey) return false;
      const d = cua[pos];
      if (TIPUS[d.tipus].tecla?.(e, d, r)) return true;
      if (document.activeElement?.tagName === 'INPUT') return false;
      if (e.key === 'ArrowLeft') r.mou(-1);
      else if (e.key === 'ArrowRight') r.mou(1);
      else return false;
      return true;
    },
  };
  return r;
}
