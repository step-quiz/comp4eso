// ═══════════════════════════════════════════════════════════════════════
// comu/pantalla/visor.js — El full de l'alumne, tan gran com hi càpiga.
//
// Dues mides amb un clic: «Respostes», que omple l'amplada amb la part de les
// preguntes, i «Sencer». Si el full ha passat pel lector òptic, es veu recte i
// amb la fila de la pregunta marcada, i es mou sol per seguir-la. Si no, es
// veu tal com és i recorda el lloc on s'havia desplaçat.
// ═══════════════════════════════════════════════════════════════════════

import { el, endarrereix, enumera, majuscula, omple } from '../base.js';
import { deQuiEs, numFulls, onEs, totsElsAlumnes } from '../feina.js';
import { zonaFila, zonaPreguntes } from '../omr/zones.js';
import { avisa } from './avis.js';
import { icona } from './icones.js';

const ZOOM = { min: 0.15, max: 6, pas: 1.25 };
const MARGE = 10; // píxels de paper al voltant de les preguntes
const A_LA_MEMORIA = 6; // imatges que es guarden per passar d'un full a l'altre sense esperar

export function creaVisor(app, { noEsSeu, obreFitxers }) {
  // ─── La barra ───
  const quin = el('span', { className: 'quin' });
  const deQui = el('span', { className: 'de-qui' });
  const boto = (dins, titol, onclick, props) =>
    el(
      'button',
      { type: 'button', className: 'boto petit', title: titol, onclick, ...props },
      dins,
    );
  const enrere = boto(icona('esquerra', 'Full anterior'), 'Full anterior', () => passa(-1));
  const endavant = boto(icona('dreta', 'Full següent'), 'Full següent', () => passa(1));
  const seu = boto('No és seu…', 'Dir de qui és aquest full', () => noEsSeu(app.fullALaVista()));
  const bRespostes = boto('Respostes', 'Ampliar la part de les preguntes', () =>
    encaixa('respostes'),
  );
  const bSencer = boto('Sencer', 'Veure tot el full', () => encaixa('sencer'));
  const barra = el(
    'header',
    { className: 'barra' },
    enrere,
    quin,
    endavant,
    deQui,
    seu,
    el(
      'div',
      { className: 'junts mides' },
      bRespostes,
      bSencer,
      boto(icona('menys', 'Més petit'), 'Més petit', () => amplia(1 / ZOOM.pas)),
      boto(icona('mes', 'Més gran'), 'Més gran', () => amplia(ZOOM.pas)),
    ),
  );

  // ─── El full ───
  const imatge = el('div', { className: 'imatge' });
  const marca = el('div', { className: 'marca', hidden: true });
  const paper = el('div', { className: 'paper' }, imatge, marca);
  const missatge = el('div', { className: 'missatge' });
  const finestra = el('div', { className: 'finestra-full', tabIndex: -1 }, paper, missatge);
  const node = el(
    'section',
    { className: 'caixa visor', 'aria-label': 'Full escanejat' },
    barra,
    finestra,
  );

  let mida = 'respostes'; //   'respostes', 'sencer' o 'lliure'
  let k = 1; //                píxels de pantalla per unitat del full
  let demanat = null; //       el número del full que es veu, o que s'està obrint
  let obert = null; //         el full ja obert: el que torna prepara()
  let torn = 0; //             per descartar el que arribi tard
  let versio = -1; //          la de app.fulls que hi ha dibuixada
  let dalt = null; //          on s'havia desplaçat, si el full no té forma: es conserva d'un full a l'altre

  // ─── Quin full es veu ───
  function passa(pas) {
    const f = app.feina.ara;
    const n = (app.fullALaVista() ?? (pas > 0 ? 0 : numFulls(f) + 1)) + pas;
    if (n < 1 || n > numFulls(f)) return;
    mostra(n);
  }
  /** Ensenya un full i, si és d'algú, s'hi posa: la graella i el full són sempre del mateix alumne. */
  function mostra(n) {
    const amo = deQuiEs(app.feina.ara, n);
    if (amo) app.vesA(amo.a.id);
    app.mira({ fullSolt: amo ? null : n });
  }

  const memoria = new Map(); // n → promesa del que torna prepara()
  function porta(n) {
    if (!memoria.has(n)) {
      memoria.set(n, prepara(n));
      if (memoria.size > A_LA_MEMORIA) {
        const [vell, p] = memoria.entries().next().value;
        memoria.delete(vell);
        p.then(
          (x) => x?.tanca?.(),
          () => {},
        );
      }
    }
    return memoria.get(n);
  }
  /** Obre un full: { n, W, H, forma, dibuixa(context, escala), tanca() }. La forma només hi és si l'ha llegit el lector. */
  async function prepara(n) {
    const lectura = app.fulls.lectures.get(n);
    if (lectura?.img && lectura.forma) {
      const mapa = await createImageBitmap(lectura.img);
      const { W, H } = lectura.forma;
      const dibuixa = (x) => x.drawImage(mapa, 0, 0, x.canvas.width, x.canvas.height);
      return { n, W, H, forma: lectura.forma, dibuixa, tanca: () => mapa.close() };
    }
    const { doc, p } = app.fulls.troba(app.feina.ara.documents, n);
    let pagina = await doc.getPage(p);
    const v = pagina.getViewport({ scale: 1 });
    const dibuixa = async (x, escala) => {
      const aquesta = pagina || (await doc.getPage(p)); // una imatge només es pot dibuixar un cop
      pagina = null;
      const viewport = aquesta.getViewport({ scale: escala });
      await aquesta.render({ canvasContext: x, viewport, intent: 'print' }).promise;
      aquesta.cleanup?.();
    };
    return { n, W: v.width, H: v.height, forma: null, dibuixa };
  }

  async function carrega(n) {
    const meu = ++torn;
    demanat = n;
    try {
      const full = await porta(n);
      if (meu !== torn) return;
      obert = full;
      imatge.replaceChildren();
      encaixa(mida, true);
      // els del costat, per endavant
      for (const m of [n + 1, n - 1])
        if (m >= 1 && m <= numFulls(app.feina.ara)) porta(m).catch(() => {});
    } catch (e) {
      if (meu !== torn) return;
      console.error('[visor]', e);
      memoria.delete(n);
      obert = null;
      avisa(`No s’ha pogut ensenyar el full ${n}. ${e.message}`, { to: 'mal', clau: 'visor' });
    }
  }

  // ─── Mida ───
  const area = () => {
    const { clientWidth: w, clientHeight: h } = finestra;
    return { w: w || 600, h: h || 600 };
  };
  function encaixa(quina, nou = false) {
    if (!obert) return;
    const { w, h } = area();
    const { W, H, forma } = obert;
    if (quina !== 'lliure') {
      const z = forma ? zonaPreguntes(forma) : null;
      const ample = quina === 'respostes' ? (z ? z[2] - z[0] : W) : W;
      k = (w - 2 * (quina === 'respostes' ? 0 : MARGE)) / ample;
      if (quina === 'sencer') k = Math.min(k, (h - 2 * MARGE) / H);
      // si hi caben totes les files, val més que es vegin totes que no pas omplir l'amplada
      else if (z) k = Math.min(k, Math.max(h / (z[3] - z[1]), 0.8 * k));
    }
    mida = quina;
    pintaMida();
    if (quina === 'respostes' && !obert.forma) finestra.scrollTop = dalt ?? H * k * 0.4;
    segueix(nou);
  }
  function amplia(factor, punt = null) {
    if (!obert) return;
    const { w, h } = area();
    const [px, py] = punt || [w / 2, h / 2];
    const [x, y] = [(finestra.scrollLeft + px) / k, (finestra.scrollTop + py) / k];
    k = Math.min(ZOOM.max, Math.max(ZOOM.min, k * factor));
    mida = 'lliure';
    pintaMida();
    finestra.scrollTo(x * k - px, y * k - py);
  }
  function pintaMida() {
    const { W, H } = obert;
    paper.style.width = `${W * k}px`;
    paper.style.height = `${H * k}px`;
    bRespostes.setAttribute('aria-pressed', String(mida === 'respostes'));
    bSencer.setAttribute('aria-pressed', String(mida === 'sencer'));
    pintaMarca();
    dibuixa();
  }

  /** Dibuixa la pàgina a la mida que es veu. La versió anterior es queda, ampliada, fins que la nova és a punt. */
  const dibuixa = endarrereix(async () => {
    if (!obert) return;
    const full = obert;
    const { n, W, H } = full;
    const escala = Math.min(k * devicePixelRatio, 4200 / Math.max(W, H));
    const c = el('canvas', { width: Math.round(W * escala), height: Math.round(H * escala) });
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    try {
      await full.dibuixa(x, escala);
    } catch (e) {
      if (obert === full)
        avisa(`No s’ha pogut dibuixar el full ${n}. ${e.message}`, { to: 'mal', clau: 'visor' });
      return;
    }
    if (obert !== full) return; // mentrestant s'ha passat a un altre
    imatge.replaceChildren(c);
    node.dataset.dibuixat = String(n);
  }, 30);

  // ─── La fila marcada ───
  function pintaMarca() {
    const { a, q } = app.feina.ara ? onEs(app.feina.ara) : {};
    const hi = obert?.forma && a && a.full === obert.n && q < a.respostes.length;
    marca.hidden = !hi;
    if (!hi) return null;
    const z = zonaFila(obert.forma, q);
    Object.assign(marca.style, {
      left: `${z[0] * k}px`,
      top: `${z[1] * k}px`,
      width: `${(z[2] - z[0]) * k}px`,
      height: `${(z[3] - z[1]) * k}px`,
    });
    return z;
  }
  /** Mou el full només si la fila no es veu bé: que no es mogui a cada resposta. */
  function segueix(nou = false) {
    const z = pintaMarca();
    if (!obert?.forma || mida === 'sencer') return;
    const { w, h } = area();
    const P = zonaPreguntes(obert.forma);
    const [x0, y0, x1, y1] = (z || P).map((v) => v * k);
    const [vx, vy] = [finestra.scrollLeft, finestra.scrollTop];
    const marge = 0.12 * h;
    const esVeu =
      x0 >= vx - 2 &&
      x1 <= vx + w + 2 &&
      y0 >= vy + (nou ? 0 : marge / 3) &&
      y1 <= vy + h - marge / 3;
    if (!nou && (!z || esVeu)) return;
    // tot el bloc de preguntes si hi cap; si no, la fila al mig
    const alt = (P[3] - P[1]) * k;
    const top =
      alt <= h
        ? (P[1] + P[3]) * 0.5 * k - h / 2
        : Math.min(Math.max((y0 + y1) / 2 - h / 2, P[1] * k), P[3] * k - h);
    const ample = (P[2] - P[0]) * k;
    const left = ample <= w + 2 ? (P[0] + P[2]) * 0.5 * k - w / 2 : (x0 + x1) / 2 - w / 2;
    finestra.scrollTo({ left, top, behavior: nou ? 'instant' : 'smooth' });
  }

  // ─── Pintar ───
  function pinta() {
    const f = app.feina.ara;
    node.hidden = !app.ambVisor();
    if (versio !== app.fulls.versio) oblida();
    if (node.hidden) return;
    const n = app.fullALaVista();
    const total = numFulls(f);
    const { a } = onEs(f);
    const amo = n && deQuiEs(f, n)?.a;
    enrere.disabled = n !== null && n <= 1;
    endavant.disabled = n !== null && n >= total;
    omple(quin, 'Full ', el('b', null, n ?? '—'), ` de ${total}`);
    deQui.textContent = amo ? `de ${app.nomDe(amo)}` : '';
    seu.hidden = !amo || app.fulls.tancats(f.documents).length > 0;

    const obrible = n && (app.fulls.troba(f.documents, n) || app.fulls.lectures.has(n));
    if (!obrible) {
      torn++;
      demanat = obert = null;
      paper.hidden = true;
      return pintaMissatge(f, n, a);
    }
    paper.hidden = false;
    omple(missatge, ...(amo ? [] : deNingu(n, a)));
    missatge.className = `missatge ${amo ? '' : 'tira'}`;
    missatge.hidden = !missatge.childElementCount;
    if (demanat !== n) carrega(n);
    else segueix();
  }
  /** Un full que no és de ningú: es pot dir de qui és sense sortir d'aquí. */
  function deNingu(n, a) {
    if (app.pantalla.ara.fitxa?.nova) return []; // s'està escrivint de qui és
    return [
      el('p', null, el('b', null, `El full ${n} no és de cap alumne.`)),
      a &&
        !a.full &&
        boto(`És de ${app.nomDe(a)}`, '', () => app.posaFull(a.id, n), {
          className: 'boto principal petit',
        }),
      boto('És d’un altre…', '', () => noEsSeu(n)),
    ];
  }
  function pintaMissatge(f, n, a) {
    missatge.hidden = false;
    missatge.className = 'missatge';
    const tancats = app.fulls.tancats(f.documents);
    if (tancats.length) {
      const noms = enumera(
        tancats.flatMap((d) => d.fitxers),
        3,
      );
      return omple(
        missatge,
        el(
          'p',
          null,
          'Els fulls no es desen mai. Per tornar-los a veure, obre un altre cop ',
          el('b', null, noms),
          '.',
        ),
        el(
          'div',
          null,
          boto('Triar el fitxer', '', obreFitxers, { className: 'boto principal' }),
          boto('Treballar sense els fulls', '', () => app.mira({ senseVisor: true }), {
            className: 'boto',
          }),
        ),
      );
    }
    if (n) return omple(missatge);
    const propietaris = new Set(totsElsAlumnes(f).map((x) => x.full));
    const lliures = Array.from({ length: numFulls(f) }, (_, i) => i + 1).filter(
      (m) => !propietaris.has(m),
    );
    omple(
      missatge,
      el(
        'p',
        null,
        a
          ? el('b', null, `${majuscula(app.nomDe(a))} no té cap full.`)
          : 'Tria un alumne per veure’n el full.',
      ),
      lliures.length > 0 &&
        el(
          'p',
          null,
          lliures.length === 1
            ? 'Hi ha un full que no és de ningú: '
            : 'Aquests fulls no són de ningú: ',
          ...lliures
            .slice(0, 12)
            .map((m) => boto(String(m), `Veure el full ${m}`, () => mostra(m))),
          lliures.length > 12 && ` i ${lliures.length - 12} més.`,
        ),
    );
  }

  // ─── Ratolí, dits i finestra ───
  finestra.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = finestra.getBoundingClientRect();
      amplia(Math.exp(-e.deltaY / 300), [e.clientX - r.left, e.clientY - r.top]);
    },
    { passive: false },
  );
  let agafat = null;
  finestra.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('button')) return;
    agafat = { x: e.clientX + finestra.scrollLeft, y: e.clientY + finestra.scrollTop };
    finestra.setPointerCapture(e.pointerId);
    finestra.classList.add('agafat');
  });
  finestra.addEventListener('pointermove', (e) => {
    if (agafat) finestra.scrollTo(agafat.x - e.clientX, agafat.y - e.clientY);
  });
  const deixa = () => {
    agafat = null;
    finestra.classList.remove('agafat');
  };
  finestra.addEventListener('pointerup', deixa);
  finestra.addEventListener('pointercancel', deixa);
  finestra.addEventListener('scroll', () => {
    if (obert && !obert.forma && mida !== 'sencer') dalt = finestra.scrollTop;
  });
  new ResizeObserver(
    endarrereix(() => {
      if (obert && !node.hidden && mida !== 'lliure') encaixa(mida, true);
    }, 60),
  ).observe(finestra);

  /** Els documents han canviat: el que hi havia a la memòria ja no val. */
  function oblida() {
    versio = app.fulls.versio;
    torn++;
    demanat = obert = null;
    for (const p of memoria.values())
      p.then(
        (x) => x?.tanca?.(),
        () => {},
      );
    memoria.clear();
    imatge.replaceChildren();
    dalt = null;
  }
  return { node, pinta };
}
