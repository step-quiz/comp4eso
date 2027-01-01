// ═══════════════════════════════════════════════════════════════════════
// js/noms.js — Posar nom als fulls mirant-ne la capçalera.
//
// Es pot fer amb els fulls acabats de llegir o amb els alumnes que ja són a
// la graella. Amb la llista de la classe n'hi ha prou d'escriure el
// començament de cada nom, o d'omplir-los tots de cop si van en ordre.
// ═══════════════════════════════════════════════════════════════════════

import { el, enumera, omple, pla, plural } from '../comu/base.js';
import { obreFinestra } from '../comu/pantalla/dialeg.js';
import { llegeixLlista, perOrdre, salta, suggereix } from './llista.js';

/**
 * files: [{ full, nom, dibuixa(canvas) }]   full: com es diu («pàg. 7»); dibuixa() en torna una promesa
 * llista: els noms de la classe que ja se sàpiguen
 * Torna la promesa de { noms, llista }: un nom per fila ('' si no se n'ha posat cap) i la llista que hagi quedat.
 */
export async function obreNoms({ files, llista: inicial }) {
  const noms = files.map((f) => f.nom);
  let llista = inicial;

  const compta = el('p', { role: 'status' });
  const text = el('textarea', {
    rows: 5,
    spellcheck: false,
    'aria-label': 'Llista de la classe',
    value: llista.join('\n'),
    oninput() {
      llista = llegeixLlista(this.value);
      pinta();
    },
  });
  const ordre = el(
    'button',
    { type: 'button', className: 'boto', onclick: ompleTots },
    'Omplir-los per ordre de llista',
  );
  const enganxa = el(
    'details',
    { className: 'enganxa', open: !llista.length },
    el('summary', null, 'Llista de la classe'),
    el(
      'p',
      null,
      'Enganxa-hi els noms, un per línia. Després només cal escriure el començament de cada nom i prémer Retorn. Si els fulls van en el mateix ordre que la llista, es poden omplir tots de cop.',
    ),
    text,
  );
  const F = files.map(creaFila);
  const w = obreFinestra({
    titol: 'Posar els noms',
    mida: 'gran',
    classe: 'finestra-noms',
    cos: [
      enganxa,
      el('div', { className: 'compte-noms' }, compta, ordre),
      el('div', { className: 'files-noms' }, ...F.map((f) => f.node)),
    ],
    peu: [
      el(
        'button',
        { type: 'button', className: 'boto principal', onclick: () => w.demanaTancar() },
        'Fet',
      ),
    ],
  });

  function creaFila({ full, dibuixa }, i) {
    const llenc = el('canvas', { role: 'img', 'aria-label': `Capçalera: ${full}` });
    const camp = el('input', {
      type: 'text',
      autocomplete: 'off',
      spellcheck: false,
      maxLength: 80,
      'aria-label': `Nom de l’alumne: ${full}`,
      oninput() {
        noms[i] = this.value.trim();
        pinta();
      },
      onkeydown(e) {
        const pas = { Enter: 1, ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (!pas || e.isComposing) return;
        e.preventDefault();
        if (e.key === 'Enter') accepta(i);
        const altra = F[i + pas]?.camp || (pas > 0 && w.peu.querySelector('button'));
        altra?.focus();
        altra?.select?.();
      },
    });
    const suggerit = el('button', {
      type: 'button',
      className: 'enllac',
      tabIndex: -1,
      onclick: () => accepta(i),
    });
    const repetit = el('p', { className: 'compte' }, 'Aquest nom surt en més d’un full.');
    const noHiEs = el(
      'button',
      {
        type: 'button',
        className: 'enllac',
        tabIndex: -1,
        title: 'Aquí hi va el següent de la llista, i els de sota també pugen un lloc',
        onclick: () => posa(salta(noms, i, llista)),
      },
      'No ha entregat el full',
    );
    const node = el(
      'div',
      { className: 'fila-nom' },
      llenc,
      el('div', null, el('small', null, full), camp, suggerit, repetit, noHiEs),
    );
    return { node, llenc, camp, suggerit, repetit, noHiEs, dibuixa };
  }

  /** El nom de la llista que quadra amb el que hi ha escrit, si no és ja un nom sencer. */
  function proposta(i) {
    if (!noms[i] || llista.includes(noms[i])) return '';
    return suggereix(noms[i], llista, new Set(noms.filter((_, k) => k !== i)));
  }
  function accepta(i) {
    noms[i] = proposta(i) || noms[i];
    pinta();
  }
  function posa(nous) {
    nous.forEach((nom, i) => (noms[i] = nom));
    pinta();
  }
  function ompleTots() {
    posa(perOrdre(llista, files.length));
    enganxa.open = false; // deixa lloc per repassar-los
  }

  /** Posa al dia els camps i els comptes sense refer les files: així no es perd el focus. */
  function pinta() {
    const cops = new Map();
    for (const nom of noms) if (nom) cops.set(pla(nom), (cops.get(pla(nom)) || 0) + 1);
    F.forEach(({ camp, suggerit, repetit, noHiEs }, i) => {
      if (camp.value.trim() !== noms[i]) camp.value = noms[i];
      const s = proposta(i);
      suggerit.hidden = !s;
      omple(suggerit, el('kbd', null, '↵'), ` ${s}`);
      repetit.hidden = !(cops.get(pla(noms[i])) > 1);
      noHiEs.hidden = !llista.includes(noms[i]);
    });
    const amb = noms.filter(Boolean).length;
    const sense = llista.filter((nom) => !cops.has(pla(nom)));
    compta.className = amb === noms.length ? 'be' : 'mut';
    omple(
      compta,
      `${amb} de ${plural(noms.length, 'full amb nom', 'fulls amb nom')}.`,
      llista.length > 0 && ` ${plural(llista.length, 'nom', 'noms')} a la llista.`,
      amb > 0 && sense.length > 0 && ` Sense full: ${enumera(sense, 6)}.`,
    );
    ordre.hidden = !llista.length;
  }
  pinta();
  (llista.length ? F[Math.max(0, noms.indexOf(''))].camp : text).focus();

  for (const { llenc, dibuixa } of F) {
    if (!llenc.isConnected) break; // s'ha tancat la finestra
    await dibuixa(llenc).catch((e) => console.warn('[noms]', e));
  }
  await w.resultat;
  return { noms: noms.map((nom) => nom.trim()), llista };
}
