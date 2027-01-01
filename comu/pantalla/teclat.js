// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/teclat.js — El teclat de la pantalla principal.
//
// No fa res si hi ha una finestra oberta o si s'està escrivint en un camp.
// Tab i Retorn només són nostres quan el focus és a la graella: a qualsevol
// altre lloc serveixen per moure's pels botons, com sempre. De la graella se'n
// surt amb Esc.
// ═══════════════════════════════════════════════════════════════════════

import { BLANC, NO_VALIDA, alumneDelCostat, dubteDelCostat, mouCasella } from '../feina.js';
import { avisa } from './avis.js';
import { finestraOberta } from './dialeg.js';
import { queFa } from './tecles.js';

export function escoltaTeclat(app, { retorn, desa, ajuda }) {
  const { prova } = app;
  const columnes = () =>
    prova.columnes(app.feina.ara).map((c) => c.blocs.flatMap((b) => b.preguntes));

  const FA = {
    opcio: ({ i }) => app.escriuOpcio(i),
    blanc: () => app.escriu(BLANC),
    noValida: () => app.escriu(NO_VALIDA),
    esborra: () => app.esborra(),
    mou: ({ capA }) => app.mou((f) => mouCasella(f, capA, columnes())),
    alumne: ({ pas }) => app.mou((f) => alumneDelCostat(f, pas)),
    dubte({ pas }) {
      const f = app.feina.ara;
      app.mou((g) => dubteDelCostat(g, pas));
      if (app.feina.ara === f) avisa('No queda cap altre dubte per mirar.', { clau: 'dubtes' });
    },
    retorn,
    desa,
    ajuda,
    desfes: () => app.desfes(),
    refes: () => app.refes(),
  };

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || finestraOberta()) return;
    const t = queFa(e, app.opcionsAra());
    const focus = document.activeElement;
    if (e.key === 'Escape' && focus?.closest('.graella')) {
      document.querySelector('.passos button:not(:disabled)')?.focus();
      return;
    }
    if (!t) return;
    if (!app.feina.ara) {
      if (t.fa === 'desa') e.preventDefault(); // que el navegador no proposi desar la pàgina
      if (t.fa === 'ajuda') ajuda();
      return;
    }
    const escriu = focus?.matches('input, textarea, select');
    if (escriu && t.fa !== 'desa') return;
    if (app.pantalla.ara.fitxa && t.fa !== 'desa') return;
    const lliure = !focus || focus === document.body || !!focus.closest('.graella');
    if (!lliure && (t.fa === 'retorn' || t.fa === 'dubte')) return;
    e.preventDefault();
    FA[t.fa](t);
  });
}
