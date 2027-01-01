// ═══════════════════════════════════════════════════════════════════════
// comu/proves/ajudes.mjs — El que fan servir les proves de pantalla de tots
// els correctors: obrir-lo com qui ja el fa servir, mirar què hi ha i deixar-hi
// anar fitxers. Cada prova hi afegeix el que és seu a proves/pantalla/ajudes.mjs.
// ═══════════════════════════════════════════════════════════════════════

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { obre } from './banc.mjs';

/** Una lletra → la tecla que l'escriu. */
export const tecles = (text) =>
  [...text].map((v) => ({ A: 'a', B: 's', C: 'd', D: 'f', E: 'h', _: 'u', '?': 'l' })[v]).join('');

/** On s'ha de poder fer servir. */
export const APARELLS = {
  'portàtil petit': { pantalla: { width: 1280, height: 600 } },
  'pantalla gran': { pantalla: { width: 1920, height: 960 } },
  'tauleta de costat': {
    pantalla: { width: 1024, height: 700 },
    opcions: { hasTouch: true, isMobile: true },
  },
  'tauleta dreta': {
    pantalla: { width: 768, height: 1024 },
    opcions: { hasTouch: true, isMobile: true },
  },
};

/**
 * El que es veu i no està bé: lletra de menys de 13 píxels, text que no hi cap, i peces que surten de la pantalla o que
 * en tenen una altra a sobre.
 */
export const defectes = (p) =>
  p.evaluate(() => {
    const on = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
    const D = [];
    const diu = (e) => `${e.className || e.tagName} «${e.textContent.trim().slice(0, 30)}»`;
    for (const e of on.querySelectorAll('*')) {
      if (!e.checkVisibility() || e.closest('.nomes-lector')) continue;
      const ambText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const estil = getComputedStyle(e);
      if (ambText && parseFloat(estil.fontSize) < 13)
        D.push(`lletra de ${estil.fontSize}: ${diu(e)}`);
      // els punts suspensius ja són la manera de dir que un nom no hi cap
      const talla = ambText && estil.display !== 'inline' && estil.textOverflow !== 'ellipsis';
      if (talla && e.scrollWidth > e.clientWidth + 1) D.push(`no hi cap: ${diu(e)}`);
      if (e.matches('button, input') && !e.closest('.marc-taula, ul')) {
        const r = e.getBoundingClientRect();
        if (r.right > innerWidth + 1 || r.left < -1) D.push(`surt de la pantalla: ${diu(e)}`);
        // si el centre és a la part que es veu, a sobre no hi ha d'haver res més que l'avís breu
        const [x, y] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
        const marc = e
          .closest('.finestra-cos, .graella, .alumnes, .inici')
          ?.getBoundingClientRect();
        const esVeu =
          y > (marc?.top ?? 0) && y < Math.min(innerHeight, marc?.bottom ?? innerHeight);
        const dalt = esVeu && document.elementFromPoint(x, y);
        if (dalt && !e.contains(dalt) && !dalt.contains(e) && !dalt.closest('.avisos'))
          D.push(`a sota de ${diu(dalt)}: ${diu(e)}`);
      }
    }
    if (document.documentElement.scrollWidth > innerWidth)
      D.push('la pàgina es desplaça de costat');
    return D;
  });

/**
 * Obre el corrector i, en acabar la prova, comprova que no hi ha hagut cap error ni cap petició a fora.
 * opcions: les d'obre() de banc.mjs.
 */
export async function obreCorrector(t, opcions) {
  const b = await obre(opcions);
  t.after(async () => {
    await b.tanca();
    assert.deepEqual(b.problemes, []);
  });
  const p = b.pagina;
  return {
    p,
    context: b.context,
    adreca: b.adreca,
    problemes: b.problemes,
    boto: (nom) => p.getByRole('button', { name: nom, exact: typeof nom === 'string' }),
    pas: (nom) => p.locator('.pas', { hasText: nom }),
    text: (selector) => p.locator(selector).innerText(),
    /** Les respostes que es veuen a la graella, una per casella: '·' per entrar i '_' en blanc. */
    caselles: () =>
      p
        .locator('.graella .casella b')
        .allInnerTexts()
        .then((v) => v.map((x) => ({ '': '·', '—': '_' })[x] ?? x)),
    alumnes: () =>
      p.locator('.alumnes li button').evaluateAll((v) =>
        v.map((b) =>
          [...b.children]
            .map((x) => x.textContent.trim())
            .filter(Boolean)
            .join(' '),
        ),
      ),
    ara: () => p.locator('.alumnes li button.ara .codi').innerText(),
    /** Deixa anar fitxers sobre la pàgina: [{ nom, dades (Buffer) }]. */
    async deixa(...fitxers) {
      const F = fitxers.map(({ nom, dades }) => ({
        nom,
        b64: Buffer.from(dades).toString('base64'),
      }));
      await p.evaluate((F) => {
        const dt = new DataTransfer();
        for (const { nom, b64 } of F)
          dt.items.add(new File([Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))], nom));
        for (const quin of ['dragenter', 'dragover', 'drop'])
          document.body.dispatchEvent(
            new DragEvent(quin, { dataTransfer: dt, bubbles: true, cancelable: true }),
          );
      }, F);
    },
    /** Prem un botó que baixa un fitxer: { nom, dades }. */
    async baixa(boto) {
      const [d] = await Promise.all([p.waitForEvent('download'), boto.click()]);
      return { nom: d.suggestedFilename(), dades: await readFile(await d.path()) };
    },
    /** Un Excel fet amb el codi de l'aplicació. fulls: com els vol fesLlibre(). */
    async excel(nom, fulls) {
      const b64 = await p.evaluate(async (fulls) => {
        const { fesLlibre } = await import('/comu/excel.js');
        const b = new Uint8Array(await (await fesLlibre(fulls)).arrayBuffer());
        return btoa(b.reduce((s, x) => s + String.fromCharCode(x), ''));
      }, fulls);
      return { nom, dades: Buffer.from(b64, 'base64') };
    },
    /** Els fulls d'un Excel, com els llegeix l'aplicació: [{ nom, ocult, files }]. */
    llibre: ({ nom, dades }) =>
      p.evaluate(
        async ([nom, b64]) => {
          const { llegeixLlibre } = await import('/comu/excel.js');
          const B = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0));
          return llegeixLlibre(new File([B], nom));
        },
        [nom, Buffer.from(dades).toString('base64')],
      ),
    /** Un PDF amb una imatge per pàgina: imatges, en base 64. */
    async pdfDImatges(nom, imatges) {
      const b64 = await p.evaluate(async (imatges) => {
        const { jspdf } = await import('/comu/llibreries.js');
        const JsPDF = await jspdf();
        const doc = new JsPDF({ unit: 'mm', format: 'a4' });
        imatges.forEach((im, k) => {
          if (k) doc.addPage();
          doc.addImage(im, 'JPEG', 0, 0, 210, 297);
        });
        return doc.output('datauristring').split(',')[1];
      }, imatges);
      return { nom, dades: Buffer.from(b64, 'base64') };
    },
    /** Espera que s'acabi la lectura òptica. */
    async llegit() {
      await p
        .locator('.lectura[data-pas="resum"], .lectura[data-pas="error"]')
        .waitFor({ timeout: 120e3 });
    },
    /** Que s'hagi pogut desar i pintar tot. */
    respira: (ms = 150) => p.waitForTimeout(ms),
  };
}
