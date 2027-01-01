// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/lectura.js — Lectura òptica dels fulls: la finestra i el procés.
//
//   llegint   el progrés, amb l'opció d'entrar les respostes a mà
//   resum     què s'ha llegit i què convé saber
//   revisió   els dubtes, d'un en un (comu/pantalla/revisio.js)
//   simula    fulls inventats, per veure com va
//
// Els alumnes passen a la graella d'un sol cop. Un full que no se sap de qui és
// no hi passa fins que s'aclareix; una resposta que es dubta, sí, i hi surt
// marcada.
//
// Aquí no se sap com és cap full. El que és de cada prova arriba amb l'objecte
// R, que fa js/lectura.js: què és cada peça es diu al contracte de comu/README.md.
// ═══════════════════════════════════════════════════════════════════════

import { el, enter, enumera, omple, plural } from '../base.js';
import { alumnes, mescla, nouAlumne, obreSeccio, situacio } from '../feina.js';
import { creaLector } from '../omr/client.js';
import { Anullada, llegeixDocument } from '../omr/lectura.js';
import { LLEU } from '../omr/motius.js';
import { obreFitxers } from '../omr/pagines.js';
import { compara } from '../omr/paper.js';
import { compta, dubtesLleus } from '../omr/registre.js';
import { creaRetalls } from '../omr/retalls.js';
import { avisa } from './avis.js';
import { obreFinestra, tria } from './dialeg.js';
import { icona } from './icones.js';
import { creaRevisio } from './revisio.js';

const boto = (text, onclick, classe = '') =>
  el('button', { type: 'button', className: `boto ${classe}`, onclick }, text);
const enllac = (text, onclick) =>
  el('button', { type: 'button', className: 'enllac', onclick }, text);

/**
 * potDeixarla()  promesa: si es pot deixar la feina que hi ha oberta
 * aMa(doc)       entrar les respostes a mà mirant un document
 * alPassar()     els alumnes ja són a la graella
 */
export function creaLectura(app, R, { potDeixarla, aMa, alPassar }) {
  let lector = null;
  let marxa = 0; //   el número de la lectura en curs: canvia si s'anul·la o en comença una altra
  let L = null; //    la lectura feta: { doc, formes, fulls, imatges, sessio, veritat, simulacio, revisio, feina }
  let w = null; //    la finestra, mentre és oberta

  // ─── La lectura ───
  /** Comença una lectura i torna la funció que comprova que encara interessa. */
  function comenca() {
    const jo = ++marxa;
    return () => {
      if (jo !== marxa) throw new Anullada();
    };
  }
  async function llegeixTot(doc, sessio, viu, progres) {
    lector ??= await creaLector(R.carpeta);
    await lector.crida('nova', sessio.dades);
    viu();
    return llegeixDocument({ lector, doc, mostres: R.mostres, viu, progres, ...sessio });
  }

  /** La lectura feta, si és de la feina oberta o encara no és de cap. La d'una altra feina ja no serveix. */
  function vigent() {
    if (L?.feina && L.feina !== app.feina.ara?.id) oblida();
    return L;
  }
  const actius = () => L.fulls.filter(compta);
  const sensePassar = () => actius().filter((f) => !f.passat);

  /** El progrés: { diu(text, fet, total) }. */
  function pasLlegint(titol, text, ...botons) {
    const barra = el('div');
    const estat = el('p', { role: 'status' }, text);
    pas(
      'llegint',
      titol,
      [el('div', { className: 'progres' }, barra), estat],
      [boto('Anul·lar', atura), ...botons],
    );
    return (que, fet, total) => {
      estat.textContent = que;
      barra.style.width = `${Math.round((100 * fet) / (total || 1))}%`;
    };
  }

  /**
   * veritat  què hi ha a cada full, si són del simulador
   * vol      el que la prova hagi de saber d'aquesta lectura en concret, o null
   */
  async function llegeix(fitxers, { veritat = null, vol = null } = {}) {
    if (vigent() && !veritat && !(await potDeixarLectura())) return;
    const viu = comenca();
    let doc = null;
    let volAMa = false; // ho ha demanat abans que el fitxer fos obert
    const aMaJa = () => {
      volAMa = true;
      if (!doc) return;
      atura();
      aMa(doc);
    };
    const progres = pasLlegint(
      'Llegint els fulls',
      'Preparant el lector…',
      !veritat && boto('No els llegeixis: entraré jo les respostes', aMaJa),
    );
    try {
      doc = await obreFitxers(fitxers);
      viu();
      if (volAMa) return aMaJa();
      const sessio = R.comenca({ vol });
      const apresa = async (apres) => {
        if ((await sessio.apresa?.(apres)) === false) atura();
        viu();
      };
      const { formes, fulls } = await llegeixTot(doc, { ...sessio, apresa }, viu, progres);
      sessio.acabada?.(fulls);
      oblida();
      L = { fitxers, doc, formes, fulls, sessio, imatges: creaRetalls({ doc, formes }), veritat };
      L.simulacio = veritat && comprova(veritat);
      pintaResum();
    } catch (e) {
      if (e instanceof Anullada) return;
      console.warn('[lectura]', e);
      noHaPogut(e, veritat ? null : doc);
    }
  }
  const atura = () => {
    marxa++;
    tancaFinestra();
  };
  function noHaPogut(e, doc) {
    pas(
      'error',
      'No s’han pogut llegir',
      [
        el('p', { className: 'mal' }, e.message),
        el(
          'p',
          null,
          `Comprova que siguin ${R.quins}, sencers i ben enfocats. Si pots, torna’ls a escanejar en escala de grisos i a 200 ppp o més.`,
        ),
      ],
      [
        doc && boto('Entrar jo les respostes', () => (tancaFinestra(), aMa(doc))),
        boto('Tancar', tancaFinestra, 'principal'),
      ],
    );
  }

  /** Llegeix un document sense tocar cap resposta, només per poder-hi marcar les files. Si no se'n surt, tant és. */
  async function prepara(doc, inici) {
    if (L?.doc === doc) return;
    const { id } = app.feina.ara;
    const viu = comenca();
    try {
      const { formes, fulls } = await llegeixTot(doc, R.comenca({ callada: true }), viu, () => {});
      if (app.feina.ara?.id !== id) return;
      app.fulls.posaLectures(inici, lectures(formes, fulls));
      app.repinta();
    } catch (e) {
      if (!(e instanceof Anullada))
        console.info('[lectura] No es podran marcar les files:', e.message);
    }
  }
  const lectures = (formes, fulls) =>
    new Map(fulls.filter((f) => f.img).map((f) => [f.pag, { img: f.img, forma: formes[f.forma] }]));

  // ─── La finestra ───
  function pas(nom, titol, cos, peu) {
    if (!w) {
      w = obreFinestra({ titol, classe: 'lectura', potTancar });
      w.caixa.addEventListener('keydown', (e) => {
        if (w.caixa.dataset.pas !== 'revisio' || e.defaultPrevented || e.repeat) return;
        if (L.revisio.tecla(e)) e.preventDefault();
      });
    }
    w.caixa.dataset.pas = nom; // la mida depèn del pas
    w.posaTitol(titol);
    omple(w.cos, ...cos);
    w.cos.scrollTop = 0;
    w.posaPeu(...peu);
  }
  function tancaFinestra() {
    w?.tanca();
    w = null;
  }
  /** Esc i la creu: de la revisió es torna al resum, i una lectura que no s'ha fet servir no es perd sense dir-ho. */
  function potTancar() {
    const nom = w.caixa.dataset.pas;
    if (nom === 'llegint') return false;
    if (nom === 'revisio') {
      pintaResum();
      return false;
    }
    if (nom === 'resum' && !L.feina && perPassar().length) {
      potDeixarLectura().then((si) => si && (oblida(), tancaFinestra()));
      return false;
    }
    w = null;
    return true;
  }
  async function potDeixarLectura() {
    if (!L || L.simulacio || !sensePassar().length) return true;
    return (
      (await tria({
        titol: 'Aquesta lectura encara no és a la graella',
        text: `Hi ha ${plural(sensePassar().length, 'full llegit que no hi ha passat', 'fulls llegits que no hi han passat')}. Si la deixes, l’hauràs de tornar a fer.`,
        opcions: [
          { text: 'Deixar-la', valor: 'deixa', perill: true },
          { text: 'Continuar', valor: null, principal: true },
        ],
      })) === 'deixa'
    );
  }
  function oblida() {
    L?.imatges.buida();
    L = null;
  }

  // ─── El resum ───
  /** Els fulls que ja es poden passar a la graella i encara no hi són. */
  function perPassar() {
    const pot = R.potPassar(L);
    return sensePassar().filter(pot);
  }
  const eines = {
    pinta: () => pintaResum(),
    /** Torna a llegir els mateixos fitxers. vol: vegeu llegeix(). */
    rellegeix: (vol) => llegeix(L.fitxers, { vol }),
  };

  function pintaResum() {
    const F = actius();
    const D = R.dubtes(L).filter((d) => !d.f.passat);
    const lleus = dubtesLleus(L.fulls).filter((d) => !d.f.passat);
    const quants = (tipus) => D.filter((d) => d.tipus === tipus).length;
    const [nr, nid, nb, np] = ['resposta', 'id', 'paper', 'pagina'].map(quants);
    const respostes = F.reduce((t, f) => t + f.respostes.length, 0);
    const cal = [
      nr && `${plural(nr, 'resposta', 'respostes')} de ${enter(respostes)}`,
      nid && `la identificació de ${plural(nid, 'full', 'fulls')}`,
      nb && plural(nb, 'full mig esborrat', 'fulls mig esborrats'),
      np && plural(np, 'pàgina que no he pogut llegir', 'pàgines que no he pogut llegir'),
    ].filter(Boolean);
    const passen = perPassar();
    const queden = sensePassar().length - passen.length;
    const A = avisos();
    const notaPeu = [
      nr + nb > 0 && 'Els dubtes que no miris ara quedaran marcats a la graella.',
      queden > 0 &&
        `${queden === 1 ? 'Un full no hi passarà' : `${queden} fulls no hi passaran`} fins que se sàpiga de qui ${queden === 1 ? 'és' : 'són'}.`,
    ].filter(Boolean);

    pas(
      'resum',
      L.simulacio ? 'Fulls inventats' : 'Lectura dels fulls',
      [
        el(
          'div',
          { className: 'resultat' },
          el('h3', null, plural(F.length, 'full llegit', 'fulls llegits')),
          el(
            'p',
            { className: cal.length ? 'compte' : 'be' },
            cal.length ? `Cal que miris ${enumera(cal)}.` : 'No queda cap dubte per mirar.',
          ),
          D.length > 0 &&
            el(
              'button',
              { type: 'button', className: 'boto principal', onclick: () => revisa(D) },
              `Revisar ${plural(D.length, 'dubte', 'dubtes')}`,
              icona('dreta'),
            ),
        ),
        lleus.length > 0 && ofereixLleus(lleus, D.length > 0),
        L.simulacio && pintaSimulacio(),
        ...R.resum(L, eines),
        A.length > 0 && el('ul', { className: 'notes' }, ...A.map((a) => el('li', null, ...a))),
        ...(R.mes?.(L, eines) ?? []),
      ],
      [
        boto('Tancar', () => w.demanaTancar()),
        passen.length > 0 &&
          boto(
            `Passar ${plural(passen.length, 'alumne', 'alumnes')} a la graella`,
            passa,
            D.length ? '' : 'principal',
          ),
        passen.length > 0 &&
          notaPeu.length > 0 &&
          el('p', { className: 'mut nota-peu' }, notaPeu.join(' ')),
      ],
    );
  }

  /** Els dubtes poc importants no es demanen: s'ofereixen. */
  function ofereixLleus(D, aPart) {
    const n = plural(D.length, 'dubte menys important', 'dubtes menys importants');
    const [crec, mira] =
      D.length === 1
        ? ['Crec que l’he llegit bé: si no el mires, val com està.', 'Mirar-lo']
        : ['Crec que els he llegit bé: si no els mires, valen com estan.', 'Mirar-los'];
    return el(
      'p',
      { className: 'mut' },
      `${aPart ? 'A part, hi' : 'Hi'} ha ${n}. ${crec} `,
      enllac(mira, () => revisa(D)),
    );
  }

  /** El que convé saber dels fulls encara que no calgui decidir res. Cada avís és una llista de textos i elements. */
  function avisos() {
    const A = [];
    const F = actius();
    const noms = (G) => enumera(G.map((f) => R.nomFull(f)));
    /** Apunta un avís sobre uns fulls, si n'hi ha cap. text(noms, fulls) torna el que se'n diu, i acció és un element. */
    const posa = (G, titol, text, accio = null) =>
      G.length && A.push([el('b', null, `${titol}: `), text(noms(G), G), accio].filter(Boolean));
    const amb = (estat) => L.fulls.filter((f) => f.estat === estat);

    posa(amb('perdut'), 'No els he pogut llegir', (n) => `${n}.`);
    posa(
      F.filter((f) => f.bit1),
      'Escanejats en blanc i negre pur',
      (n, G) =>
        `${G.length === F.length ? 'tots' : n}. Així es perden els traços fluixos: on es nota que en falten, et demano que miris el paper. Si pots, torna’ls a escanejar en escala de grisos.`,
    );
    R.avisos(L, posa, eines);
    posa(
      F.filter((f) => f.respostes.filter((v) => v === '_').length >= 0.8 * f.respostes.length),
      'Gairebé tot en blanc',
      (n) => `${n}.`,
    );
    posa(amb('blanc'), 'Pàgines sense caselles, que no he comptat', (n) => `${n}.`);
    const recupera = () => {
      for (const f of amb('descartat')) f.estat = f.forma === null ? 'perdut' : 'llegit';
      pintaResum();
    };
    posa(
      amb('descartat'),
      'Descartades per tu',
      (n) => `${n}. `,
      enllac('Recuperar-les', recupera),
    );
    return A;
  }

  // ─── La revisió ───
  function revisa(D) {
    L.revisio = creaRevisio({
      prova: app.prova,
      feina: null,
      imatges: L.imatges,
      motiu: app.prova.motiu,
      quin: R.nomFull,
      ...R.revisio(L),
      acaba: pintaResum,
    });
    pas('revisio', 'Revisar els dubtes', [L.revisio.node], []);
    L.revisio.comenca(D);
  }

  // ─── Passar els alumnes a la graella ───
  async function passa() {
    const oberta = app.feina.ara;
    // els alumnes inventats no s'han de barrejar mai amb els de debò
    const hiVan = oberta && (L.feina ? L.feina === oberta.id : !L.simulacio && R.hiVan(L, oberta));
    if (oberta && !hiVan && !(await potDeixarla())) return;
    const F = perPassar();
    const G = R.seccions(L, F); // [{ seccio, alumnes }]
    const { compara, llista, numPreguntes, seccions } = app.prova;

    // Algú que ja té respostes: poden ser els mateixos fulls escanejats un altre cop, o un full mal identificat
    const xoquen = !hiVan
      ? []
      : G.flatMap((g) => {
          const ja = new Set(
            alumnes(oberta, g.seccio)
              .filter((a) => !situacio(a).buit)
              .map(llista.clau),
          );
          return g.alumnes
            .filter((a) => llista.clau(a) && ja.has(llista.clau(a)))
            .map((a) => R.quiEs(a, g.seccio));
        });
    let quins = 'nous';
    if (xoquen.length) {
      quins = await tria({
        titol:
          xoquen.length === 1
            ? 'Aquest alumne ja té respostes'
            : 'Aquests alumnes ja tenen respostes',
        text: `A la graella ja hi ha respostes de: ${enumera(xoquen, 8)}. Amb quines et quedes?`,
        opcions: [
          { text: 'Les que ja hi havia', valor: 'vells' },
          { text: 'Les que acabo de llegir', valor: 'nous', principal: true },
        ],
      });
      if (!quins) return;
    }

    if (!hiVan) app.obre(obreSeccio(R.nova(L), G[0].seccio));
    const inici = app.posaDocument(L.doc);
    app.fulls.posaLectures(inici, lectures(L.formes, L.fulls));
    for (const f of F) f.passat = true;
    L.feina = app.feina.ara.id;
    app.mira({ fitxa: null });

    let dubtosos = 0;
    app.fes((f) => {
      let g = f;
      for (const { seccio, alumnes: A } of G) {
        g = obreSeccio(g, seccio, seccions?.ids);
        const nous = A.map((a) => nouAlumne(numPreguntes(g), { ...a, full: a.full + inici }));
        dubtosos += nous.reduce((t, a) => t + a.motius.filter(Boolean).length, 0);
        g = mescla(g, seccio, nous, { quins, compara, clau: llista.clau }).feina;
      }
      return obreSeccio(g, G[0].seccio);
    });
    const queden = sensePassar().length;
    const perduts = L.fulls.filter((f) => f.estat === 'perdut').length;
    tancaFinestra();
    avisa(
      `${plural(F.length, 'alumne', 'alumnes')} a la graella${dubtosos ? `, amb ${plural(dubtosos, 'dubte', 'dubtes')} per mirar` : ''}.`,
      { clau: 'passats' },
    );
    if (queden || perduts) {
      const que = [
        queden && plural(queden, 'full', 'fulls'),
        perduts &&
          plural(perduts, 'pàgina que no he pogut llegir', 'pàgines que no he pogut llegir'),
      ].filter(Boolean);
      avisa(`No hi ha passat ${enumera(que)}.`, {
        to: 'compte',
        accio: { text: 'Mirar-ho', fes: pintaResum },
        clau: 'queden',
      });
    }
    alPassar();
  }

  // ─── El simulador ───
  /** Fulls inventats que passen pel mateix lector que els de debò. */
  function simula() {
    const { menes: MENES } = R.simulador;
    const quants = el(
      'select',
      { id: 'sim-n' },
      ...[5, 10, 25].map((n) => el('option', { value: n, selected: n === 10 }, String(n))),
    );
    const menes = MENES.map((m) => el('input', { type: 'checkbox', value: m.id, checked: true }));
    const marca = (si) => menes.forEach((c) => (c.checked = si));
    const opcions = R.simulador.opcions?.() ?? { node: null, valor: () => null };
    const fes = () =>
      fesSimulacio({
        n: +quants.value,
        menes: menes.filter((c) => c.checked).map((c) => c.value),
        vol: opcions.valor(),
      });
    pas(
      'simula',
      'Provar-ho amb fulls inventats',
      [
        el(
          'p',
          null,
          'Faré uns quants fulls inventats, amb la seva clau, i els llegiré com si els haguessis escanejat. Podràs veure com es demanen els dubtes i com va la resta.',
        ),
        opcions.node,
        el('p', null, el('label', { for: 'sim-n' }, 'Quants fulls? '), quants),
        el(
          'details',
          { className: 'enganxa' },
          el('summary', null, 'Triar quins llocs dubtosos hi haurà'),
          el(
            'div',
            { className: 'menes' },
            ...MENES.map((m, i) => el('label', null, menes[i], ` ${m.text}`)),
          ),
          el(
            'p',
            null,
            enllac('Tots', () => marca(true)),
            ' · ',
            enllac('Cap', () => marca(false)),
          ),
        ),
      ],
      [boto('Tancar', () => w.demanaTancar()), boto('Fer els fulls', fes, 'principal')],
    );
  }
  async function fesSimulacio({ n, menes, vol }) {
    const viu = comenca();
    const progres = pasLlegint('Fent els fulls', 'Fent els fulls…');
    try {
      const { fitxers, veritat, clau } = await R.simulador.fes({
        n,
        menes,
        vol,
        async progres(i) {
          progres(`Fent el full ${i + 1} de ${n}`, i, n);
          await new Promise((ok) => setTimeout(ok)); // que es pugui pintar la barra i anul·lar
          viu();
        },
      });
      await llegeix(fitxers, { veritat: Object.assign(veritat, { clau }), vol });
    } catch (e) {
      if (e instanceof Anullada) return;
      console.warn('[lectura]', e);
      noHaPogut(e, null);
    }
  }

  /** Abans que ningú revisi res: què hi havia als fulls i què n'ha demanat el lector. */
  function comprova(veritat) {
    const dubtaDeQuiEs = new Set(
      R.dubtes(L)
        .filter((d) => d.tipus === 'id')
        .map((d) => d.f),
    );
    const full = (v) => L.fulls.find((f) => f.nom === v.nom);
    const grau = (f, q) => (f.motius[q] ? (f.motius[q] & LLEU ? 1 : 2) : 0);
    const demana = (v, d) => {
      const f = full(v);
      if (f.estat === 'perdut') return 2;
      if (d.lloc === 'resposta') return grau(f, d.q);
      return d.lloc === 'id' && dubtaDeQuiEs.has(f) ? 2 : 0;
    };
    const llegit = (v, q) => {
      const f = full(v);
      return f.estat === 'llegit' ? { valor: f.respostes[q], dubte: grau(f, q) } : null;
    };
    return compara(veritat, demana, llegit);
  }
  function pintaSimulacio() {
    const { dubtes: D, respostes, errors, demes } = L.simulacio;
    const feina = R.revisio(L).feina ?? null;
    // De cada lloc dubtós: 3 el consulta sempre, 2 és dels poc importants, 1 l'ha llegit bé tot sol, 0 se li ha escapat
    const com = (d) => (d.vist ? d.vist + 1 : +d.be);
    const [mal, sol, lleus, tots] = [0, 1, 2, 3].map((n) => D.filter((d) => com(d) === n).length);
    const que = ({ mena }) => R.simulador.menes.find((m) => m.id === mena).exemple;
    const on = (d) => (d.lloc === 'resposta' ? `pregunta ${app.prova.etiqueta(d.q, feina)}: ` : '');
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
    const repartits = enumera(
      [
        tots && `te’n consulta ${tots}`,
        lleus && `en deixa ${lleus} com a poc ${lleus === 1 ? 'important' : 'importants'}`,
        sol && `en llegeix bé ${sol} sense preguntar`,
        mal && `se n’hi escapen ${mal}`,
      ].filter(Boolean),
    );
    const llocs = plural(D.length, 'lloc dubtós', 'llocs dubtosos');
    const frases = [
      !D.length
        ? 'No hi he posat cap lloc dubtós.'
        : tots === D.length
          ? `Hi he posat ${llocs}, i el lector te’ls consulta tots.`
          : `Hi he posat ${llocs}: el lector ${repartits}.`,
      demes &&
        `També dubta de ${plural(demes, 'resposta que era clara', 'respostes que eren clares')}.`,
      errors
        ? `S’ha equivocat sense avisar en ${plural(errors, 'resposta', 'respostes')} de ${enter(respostes)}.`
        : `De les ${enter(respostes)} respostes llegides, cap no és equivocada sense avisar-te.`,
    ].filter(Boolean);
    return el(
      'div',
      { className: 'simulacio' },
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

  addEventListener('beforeunload', (e) => {
    // una lectura que encara no és a la graella no es desa enlloc
    if (!L || L.simulacio || !sensePassar().length) return;
    e.preventDefault();
    e.returnValue = '';
  });

  return {
    llegeix: (fitxers) => llegeix(fitxers),
    simula,
    prepara,
    /** Quants fulls d'una lectura encara no són a la graella. */
    quedenFulls: () => (vigent()?.feina ? sensePassar().length : 0),
    mostra: pintaResum,
  };
}
