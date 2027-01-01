// Ajudes de les proves de pantalla de 4t, a sobre de les comunes: fulls, claus i alumnes d'aquestes proves.
import { obreCorrector, tecles } from '../../comu/proves/ajudes.mjs';
import { examen } from '../../js/prova.js';

export { tecles };

/** Qui ja hi ha entrat alguna vegada: ha dit si es desa i ja ha vist les tecles. */
export const VETERA = { 'comp4eso-desar': true, 'comp4eso-tecles-vistes': true };

export const MAT = 'mat 2025-26';
export const CAT = 'cat 2025-26';
export const CT = 'ct 2025-26';
/** La clau oficial en un text, amb la lletra de la casella: 'CCDCADAB…' */
export const oficial = (id) => examen(id).clau.join('');

export async function corrector(t, { memoria = VETERA, ...opcions } = {}) {
  const c = await obreCorrector(t, { memoria, ...opcions });
  const { p } = c;
  return Object.assign(c, {
    async aMa(nom = 'Matemàtiques 2025-26', grup = '') {
      await p.getByText('Entrar les respostes a mà').click();
      if (grup) await p.locator('#grup-nou').fill(grup);
      await p.locator('dialog').getByRole('button', { name: nom }).click();
    },
    /** Entra un alumne sencer amb el teclat. text: les lletres de les caselles. */
    async alumne(nom, text) {
      await p.locator('#fitxa-nom').fill(nom);
      await p.keyboard.press('Enter');
      await p.keyboard.type(tecles(text));
    },
    /** Posa la clau oficial de la feina oberta. */
    async clauOficial() {
      await c.pas('Clau').click();
      await c.boto('Fer servir la clau oficial').click();
      await c.boto('Fet').click();
    },
    /** Un PDF amb fulls simulats: lots [{ id, n, llavor, menes }]. Torna { fitxer, veritat }. */
    async pdf(nom, lots) {
      const { imatges, veritat } = await p.evaluate(async (lots) => {
        const { fesFulls } = await import('/js/omr/simulador.js');
        const { examen } = await import('/js/prova.js');
        const r = { imatges: [], veritat: [] };
        for (const { id, ...lot } of lots) {
          const e = examen(id);
          const com = { examen: e, clau: e.clau, menes: [], quants: 1, correccions: false };
          const fets = await fesFulls({ ...com, ...lot });
          r.veritat.push(...fets.veritat);
          for (const f of fets.fitxers) {
            const B = new Uint8Array(await f.arrayBuffer());
            r.imatges.push(btoa(B.reduce((s, x) => s + String.fromCharCode(x), '')));
          }
        }
        return r;
      }, lots);
      return { fitxer: await c.pdfDImatges(nom, imatges), veritat };
    },
  });
}
