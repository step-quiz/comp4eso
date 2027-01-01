// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/munta.js — Munta un corrector sencer: la pantalla, el
// teclat, i tot el que es fa igual a totes les proves (començar, continuar,
// obrir fitxers, desar i passar d'un alumne al següent).
//
// munta(prova, fesPeces) crida fesPeces(app) un sol cop, per saber el que
// només sap cada prova. Què ha de tornar és a comu/README.md.
// ═══════════════════════════════════════════════════════════════════════

import { creaApp } from '../app.js';
import { el, enumera, plural, preferencies } from '../base.js';
import { creaDesat } from '../desat.js';
import { llegeixLlibre } from '../excel.js';
import { ambAlumnes, fullLliure, onEs, situacio, totsElsAlumnes } from '../feina.js';
import { ACCEPTA, baixa, classifica, escoltaFitxers, triaFitxers } from '../fitxers.js';
import * as Magatzem from '../magatzem.js';
import { obreFitxers } from '../omr/pagines.js';
import { obreAjuda } from './ajuda.js';
import { creaAlumnes, pendents } from './alumnes.js';
import { avisa } from './avis.js';
import { obreBaixar } from './baixar.js';
import { creaCapcalera } from './capcalera.js';
import { enganxaLlista } from './classe.js';
import { preguntaDeQuiEs } from './dequi.js';
import { confirma, tria } from './dialeg.js';
import { creaFitxa } from './fitxa.js';
import { creaGraella } from './graella.js';
import { creaInici } from './inici.js';
import { creaLectura } from './lectura.js';
import { creaPeu } from './peu.js';
import { escoltaTeclat } from './teclat.js';
import { presentaTecles } from './tecles.js';
import { creaVisor } from './visor.js';

export function munta(prova, fesPeces) {
  const app = creaApp(prova);
  const nomSeccio = (id) => prova.seccions?.nom(id) ?? '';
  const compte = { to: 'compte' };

  // ─── Com està cada pas ───
  function passos(f) {
    const clau = { id: 'clau', nom: 'Clau', ...peces.clau.estat(f), fes: () => peces.clau.obre() };
    if (!f) {
      const buit = (id, nom, detall) => ({ id, nom, detall, com: 'pendent' });
      return [
        buit('fulls', 'Fulls', 'o a mà'),
        buit('respostes', 'Respostes', 'repassar-les'),
        clau,
        buit('resultats', 'Resultats', 'i documents'),
      ];
    }
    const S = totsElsAlumnes(f).map(situacio);
    const comencats = S.filter((s) => !s.buit).length;
    const complets = S.filter((s) => s.complet).length;
    const mirar = f.seccions.reduce((t, s) => t + pendents(f, s.id).length, 0);
    const notes = peces.quantesNotes(f);
    const tots = complets > 0 && complets === comencats;
    return [
      pasFulls(f),
      {
        id: 'respostes',
        nom: 'Respostes',
        ...(mirar
          ? { detall: `${mirar} per mirar`, com: 'mirar' }
          : complets
            ? {
                detall: plural(complets, 'alumne fet', 'alumnes fets'),
                com: tots ? 'fet' : 'pendent',
              }
            : { detall: 'per entrar', com: 'pendent' }),
        fes: aLesRespostes,
      },
      clau,
      {
        id: 'resultats',
        nom: 'Resultats',
        detall: notes ? plural(notes, 'nota', 'notes') : 'quan vulguis',
        com: tots && notes === complets ? 'fet' : 'pendent',
        fes: aResultats,
      },
    ];
  }
  function pasFulls(f) {
    const pas = { id: 'fulls', nom: 'Fulls', fes: aFulls };
    const queden = lectura.quedenFulls();
    if (queden) return { ...pas, detall: `${queden} per identificar`, com: 'mirar' };
    if (!f.documents.length) return { ...pas, detall: 'a mà', com: 'pendent' };
    const n = totsElsAlumnes(f).filter((a) => a.full).length;
    return { ...pas, detall: plural(n, 'alumne', 'alumnes'), com: 'fet' };
  }

  // ─── Anar d'un lloc a l'altre ───
  /** Va al primer que queda per mirar, encara que sigui d'una altra pestanya. */
  function aLesRespostes() {
    const f = app.feina.ara;
    const ids = [f.activa, ...f.seccions.map((s) => s.id).filter((id) => id !== f.activa)];
    const [primer] = ids.flatMap((id) => pendents(f, id));
    if (primer) app.vesA(primer.id);
    graella.focus();
  }
  function aResultats() {
    if (ambAlumnes(app.feina.ara).length) return peces.resultats({ baixa: aBaixar });
    avisa('Encara no hi ha cap alumne.', { ...compte, clau: 'resultats', segons: 6 });
  }
  const aBaixar = () =>
    obreBaixar(
      () => peces.documents(app.feina.ara, { haBaixat: desat.haBaixat }),
      peces.dadesPerBaixar,
    );
  const aAjuda = (obre = null) =>
    obreAjuda({
      ...peces.ajuda(),
      desat,
      simula: () => lectura.simula(),
      opcions: app.feina.ara ? app.maxOpcions() : undefined,
      obre,
    });

  function nouAlumne() {
    const des = app.fullALaVista() ?? 1;
    app.mira({ fitxa: { nova: true }, fullSolt: fullLliure(app.feina.ara, des) });
  }

  /** El que ve després d'un alumne complet: un que tingui res per mirar, un de nou o els resultats. */
  function despres(f) {
    const { s, a } = onEs(f);
    const i = s.alumnes.indexOf(a);
    const altres = [...s.alumnes.slice(i + 1), ...s.alumnes.slice(0, i)];
    const pendent = altres.find((x) => !situacio(x).buit && !situacio(x).complet);
    if (pendent) {
      const que = situacio(pendent).mirar ? 'Següent dubte' : 'Següent';
      return { text: `${que}: ${app.nomDe(pendent)}`, fes: () => app.vesA(pendent.id) };
    }
    if (!f.documents.length || fullLliure(f)) return { text: 'Alumne següent', fes: nouAlumne };
    const altra = f.seccions.find((x) => x !== s && pendents(f, x.id).length);
    if (altra) {
      return { text: `Passar a ${nomSeccio(altra.id)}`, fes: () => app.obreSeccio(altra.id) };
    }
    return { text: 'Veure els resultats', fes: aResultats };
  }

  /** La tecla Retorn: dona per bo el dubte on és el cursor o, si l'alumne és complet, va al següent. */
  function retorn() {
    const f = app.feina.ara;
    const { a, q } = onEs(f);
    if (!a) return nouAlumne();
    if (a.motius[q] && a.respostes[q] !== null) return app.confirma();
    const { fets, total, complet } = situacio(a);
    if (complet) return despres(f).fes();
    const text = a.motius[q]
      ? 'Aquesta l’has de contestar tu: mira el full i escriu la resposta.'
      : `Encara hi falten ${plural(total - fets, 'resposta', 'respostes')}.`;
    avisa(text, { ...compte, clau: 'retorn', segons: 6 });
  }

  // ─── Desar ───
  async function baixaTot() {
    const f = app.feina.ara;
    try {
      baixa(await peces.fitxer.llibre(f), peces.fitxer.nom(f));
      desat.haBaixat();
    } catch (e) {
      avisa(`No s’ha pogut fer el fitxer. ${e.message}`, { to: 'mal' });
    }
  }
  /** Ctrl+S */
  function desa() {
    if (!desat.permis) return baixaTot();
    desat.desaJa();
    const accio = { text: 'Baixar-ne una còpia', fes: baixaTot };
    avisa('La feina es desa sola en aquest navegador.', { accio, clau: 'desa' });
  }
  /** Abans de deixar una feina que no està desada enlloc. Torna false si es vol continuar amb ella. */
  async function potDeixarla() {
    if (desat.permis && desat.pendent()) await desat.desaJa();
    if (!desat.pendent()) return true;
    const n = plural(totsElsAlumnes(app.feina.ara).length, 'alumne', 'alumnes');
    const que = await tria({
      titol: 'Aquesta feina no està desada',
      text: `Hi ha ${n}. Si la deixes sense desar-la, es perdrà.`,
      opcions: [
        { text: 'Deixar-la sense desar', valor: 'perd', perill: true },
        { text: 'Continuar amb ella', valor: 'queda' },
        { text: 'Baixar el fitxer i deixar-la', valor: 'baixa', principal: true },
      ],
    });
    if (que === 'baixa') await baixaTot();
    return que === 'baixa' || que === 'perd';
  }

  // ─── Començar i continuar ───
  /** Posa a la pantalla una feina que ja existia. Si porta una altra clau, es pregunta quina val. */
  async function obreFeina(f, desada = null) {
    const clau = await peces.clau.reconcilia(f.clau, f);
    app.obre(f);
    if (desada) desat.jaEsta(desada);
    peces.clau.posa(clau);
  }
  async function aMa() {
    const f = await peces.comenca('Després en podràs afegir d’altres.');
    if (!f) return;
    app.obre(f);
    nouAlumne();
  }
  /** Entrar les respostes a mà mirant un document, sense llegir-lo. */
  async function aMaMirant(doc) {
    if (!app.feina.ara) {
      const f = await peces.comenca('Entraràs tu les respostes, amb els fulls a la vista.');
      if (!f) return;
      app.obre(f);
    }
    const inici = app.posaDocument(doc);
    app.mira({ fullSolt: inici + 1 });
    nouAlumne();
    lectura.prepara(doc, inici);
  }
  async function continua(id) {
    try {
      const r = await Magatzem.llegeix(id);
      if (!r) throw new Error('Ja no hi és.');
      await obreFeina(r.feina, r.desada);
    } catch (e) {
      avisa(`No s’ha pogut obrir la feina. ${e.message}`, { to: 'mal' });
      inici.pintaFeines();
    }
  }
  async function esborraFeina(id, resum) {
    const si = await confirma({
      titol: 'Vols esborrar aquesta feina?',
      text: `${resum.titol}: ${resum.detall}. No es pot desfer.`,
      si: 'Esborrar-la',
      no: 'No',
      perill: true,
    });
    if (!si) return;
    await Magatzem.esborra(id);
    inici.pintaFeines();
  }
  async function aInici() {
    if (await potDeixarla()) app.tanca();
  }

  // ─── Fitxers que arriben ───
  /** Tot el que es deixa anar o es tria: fulls, claus i feines desades. */
  async function rep(fitxers) {
    const { fulls, llibres, textos, altres } = classifica(fitxers);
    if (peces.entenText) llibres.push(...textos);
    else altres.push(...textos);
    // el que arriba és de debò, i no s'ha de barrejar amb els fulls inventats
    if (app.feina.ara?.simulada && fulls.length + llibres.length) app.tanca();
    if (altres.length) {
      const noms = enumera(
        altres.map((f) => f.name),
        3,
      );
      avisa(`No sé què fer amb ${noms}. Puc obrir PDF, JPG, PNG i Excel (.xlsx).`, compte);
    }
    for (const f of llibres) await repLlibre(f);
    if (fulls.length) await repFulls(fulls);
  }
  async function repLlibre(fitxer) {
    try {
      const r = /\.txt$/i.test(fitxer.name)
        ? peces.entenText(await fitxer.text())
        : await peces.entenLlibre(await llegeixLlibre(fitxer), fitxer.name);
      if (!r) return; // s'ha preguntat alguna cosa, i s'ha tancat sense contestar
      if (r.feina) {
        if (!(await potDeixarla())) return;
        await obreFeina(r.feina);
        r.oberta?.();
        const n = plural(totsElsAlumnes(r.feina).length, 'alumne', 'alumnes');
        avisa(`Oberta: ${n}.`, { clau: 'oberta' });
      } else if (r.clau) {
        peces.clau.posa(await peces.clau.reconcilia(r.clau));
        const accio = { text: 'Veure-la', fes: () => peces.clau.obre() };
        avisa(`Clau posada: ${r.dita}.`, { accio, clau: 'clau' });
      } else {
        return avisa(`A ${fitxer.name} no hi trobo ni respostes ni cap clau.`, compte);
      }
      if (r.avisos.length) avisa(enumera(r.avisos, 3), compte);
    } catch (e) {
      avisa(e.message, { to: 'mal' });
    }
  }
  /** Es llegeixen, si no és que la feina oberta els tenia apuntats i només cal tornar-los a veure. */
  async function repFulls(fitxers) {
    const f = app.feina.ara;
    if (f && app.fulls.tancats(f.documents).length) {
      const doc = await obreFitxers(fitxers).catch(() => null);
      if (doc && app.fulls.quin(f.documents, doc) >= 0) {
        const inici = app.posaDocument(doc);
        avisa(`Ja tornes a tenir els fulls de ${doc.nom}.`, { clau: 'fulls' });
        return lectura.prepara(doc, inici);
      }
    }
    lectura.llegeix(fitxers);
  }
  const obreTriant = async () =>
    rep(await triaFitxers({ accepta: peces.entenText ? `${ACCEPTA},.txt` : ACCEPTA }));

  /** El pas «Fulls»: la lectura que ha quedat a mitges, tornar a obrir els que ja no hi són o afegir-ne més. */
  async function aFulls() {
    if (lectura.quedenFulls()) return lectura.mostra();
    const { documents } = app.feina.ara;
    const tancats = app.fulls.tancats(documents);
    const diu = (D) =>
      enumera(
        D.map((d) => `${enumera(d.fitxers, 2)} (${plural(d.pagines, 'pàgina', 'pàgines')})`),
        5,
      );
    const [text, si] = !documents.length
      ? [
          'En aquesta feina entres les respostes a mà. Si escaneges els fulls, l’aplicació les pot llegir.',
          'Triar els fulls',
        ]
      : tancats.length
        ? [`Per tornar a veure els fulls, obre un altre cop ${diu(tancats)}.`, 'Triar els fulls']
        : [`Hi ha oberts ${diu(documents)}.`, 'Afegir més fulls'];
    if (await confirma({ titol: 'Fulls', text, si, no: 'Tancar' })) obreTriant();
  }

  // ─── La pantalla ───
  /** Ja es pot començar a escriure. El primer cop de tots, s'ensenyen les tecles. */
  async function alComencar() {
    const vistes = `${prova.id}-tecles-vistes`;
    graella.focus();
    await desat.preguntat();
    if (!preferencies.llegeix(vistes)) {
      preferencies.desa(vistes, true);
      await presentaTecles(app.maxOpcions());
    }
    graella.focus();
  }

  const peces = fesPeces(app);
  const lectura = creaLectura(app, peces.lectura, {
    potDeixarla,
    aMa: aMaMirant,
    alPassar() {
      aLesRespostes();
      alComencar();
    },
  });
  const desat = creaDesat(app, {
    resum: peces.resum,
    baixaTot,
    alCanviar: () => capcalera.pintaDesat(),
  });
  const capcalera = creaCapcalera(app, {
    passos,
    subtitol: peces.subtitol,
    desat: desat.estat,
    aInici,
    baixa: aBaixar,
    ajuda: () => aAjuda(),
  });
  const alumnes = creaAlumnes(app, {
    nouAlumne,
    llista: () => enganxaLlista(app),
    noms: peces.noms,
  });
  const visor = creaVisor(app, {
    noEsSeu: (n) => preguntaDeQuiEs(app, n),
    obreFitxers: obreTriant,
  });
  const graella = creaGraella(app, {
    edita: (camp) => app.mira({ fitxa: { id: onEs(app.feina.ara).a.id, camp } }),
    retorn,
    nouAlumne,
    despres,
  });
  const fitxa = creaFitxa(app, { alComencar, jaEstan: aResultats });
  const inici = creaInici(app, {
    presentacio: peces.inici.presentacio,
    opcions: [
      {
        text: 'Entrar les respostes a mà',
        detall: 'Amb el teclat, mirant els fulls de paper',
        fes: aMa,
      },
      ...peces.inici.opcions,
      {
        text: 'Provar-ho amb fulls inventats',
        detall: 'Per veure com va sense tenir cap full',
        fes: () => lectura.simula(),
      },
    ],
    triaFitxers: obreTriant,
    feines: () => Magatzem.llista(prova.id),
    continua,
    esborra: esborraFeina,
  });
  const peu = creaPeu(app, { ajuda: () => aAjuda('tecles') });
  const cos = el(
    'main',
    { className: 'cos', hidden: true },
    alumnes.node,
    visor.node,
    graella.node,
    fitxa.node,
  );
  document.body.append(capcalera.node, inici.node, cos, peu.node);

  function pinta() {
    const f = app.feina.ara;
    capcalera.pinta();
    inici.pinta();
    peu.pinta();
    cos.hidden = !f;
    document.body.classList.toggle('a-l-inici', !f);
    document.title = [f && peces.titol(f), prova.titol].filter(Boolean).join(' · ');
    if (!f) return;
    const { fitxa: ambFitxa, plegada } = app.pantalla.ara;
    cos.classList.toggle('sense-visor', !app.ambVisor());
    cos.classList.toggle('plegada', plegada);
    graella.node.hidden = !!ambFitxa;
    alumnes.pinta();
    if (!ambFitxa) graella.pinta();
    fitxa.pinta();
    visor.pinta();
  }
  app.feina.escolta(pinta);
  app.pantalla.escolta(pinta);
  escoltaTeclat(app, { retorn, desa, ajuda: () => aAjuda() });
  escoltaFitxers(rep);
  Magatzem.neteja().catch(() => {}); // sense magatzem també es pot treballar
  pinta();
  return app;
}
