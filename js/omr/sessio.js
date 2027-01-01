// ═══════════════════════════════════════════════════════════════════════
// sessio.js — Una lectura sencera, de la primera pàgina a l'última.
//
// 1. mira() una mostra de pàgines repartides per tot el document;
// 2. apren() en dedueix el full de respostes i la tinta que hi ha impresa, i
//    diu de quina prova és. Si hi ha fulls de més d'una prova barrejats, fa
//    una forma per a cada un i després només llegeix els de la prova triada;
// 3. llegeix() cada pàgina i n'oblida la imatge: la memòria no creix amb el
//    nombre d'alumnes. Les pàgines que no s'assemblen a cap forma apresa es
//    poden tornar a mirar i aprendre amb aprenMes().
//
// El fan servir el worker del web i les proves de proves/omr, amb el mateix codi.
// ═══════════════════════════════════════════════════════════════════════
import { Lector, aprenForma, mediana } from './lector.js';
import { reconeix, resultat, tanca } from './formulari.js';

export const AMPLE = 1190; // amplada de les imatges redreçades que s'ensenyen: 2 píxels per punt
export const MOSTRA = 30; // pàgines que es miren per deduir el full
const AMB_CASELLES = 30; // amb menys quadrats no se'n pot aprendre res: és la redacció, un dors o un full molt mal escanejat
const FORMES = 6; // proves diferents que hi pot haver barrejades

/** Pàgines repartides per un document de n. De cada tram no s'agafa sempre la mateixa posició: en un escaneig a
    doble cara, amb un pas parell, totes serien dorsos. */
export function mostra(n, quantes = MOSTRA) {
  const k = Math.min(n, quantes);
  const lloc = (i) => i + ((0.5 + i * 0.618034) % 1);
  return [...new Set(Array.from({ length: k }, (_, i) => Math.floor((lloc(i) * n) / k)))];
}

/** Tria la mostra. mira(i) mira la pàgina i torna quants quadrats hi ha trobat. Per cada pàgina sense caselles
    se'n mira una altra, i així en un document amb els dorsos també se n'aprèn de prou fulls. */
export async function miraMostra(n, mira, quantes = MOSTRA) {
  const mirades = new Set();
  let bones = 0;
  for (let volta = 0; volta < 4 && bones < quantes; volta++) {
    const queden = [...Array(n).keys()].filter((i) => !mirades.has(i));
    for (const k of mostra(queden.length, quantes - bones)) {
      mirades.add(queden[k]);
      if ((await mira(queden[k])) >= AMB_CASELLES) bones++;
    }
  }
}

/** Les caselles que cap full de la mostra no ensenya buides són, de moment, on diuen les del costat, i es poden desviar mig
    mil·límetre. Es posen on se n'ha trobat el marc. Torna quantes se n'han mogut. */
function recolloca(F, lects, tria) {
  let mogudes = 0;
  for (const b of tria) {
    const D = lects.filter((l) => l.marcs[b] > 0.25);
    if (!D.length) continue;
    const [dx, dy] = [0, 1].map((e) => mediana(D.map((l) => l.desv[2 * b + e])));
    const d = Math.hypot(dx, dy);
    if (d < 0.4 || d > 2) continue;
    F.caselles[b].x += dx;
    F.caselles[b].y += dy;
    mogudes++;
  }
  return mogudes;
}

export class Sessio {
  /** proves[k][i] = opcions de l'ítem i de la prova k. */
  static async crea(wasm, proves) {
    const s = new Sessio();
    s.modul = await WebAssembly.compile(wasm);
    s.L = await Lector.crea(s.modul);
    s.proves = proves;
    s.vistes = new Map();
    s.formes = []; // { L, F, prova }; prova null: un full amb caselles que no és de cap prova coneguda
    s.prova = null;
    return s;
  }
  /** Primer cop d'ull a una pàgina de la mostra (grisos o RGBA). Torna quants quadrats hi ha trobat. */
  mira(id, d, w, h) {
    this.L.posa(d, w, h);
    const p = this.L.mira();
    this.vistes.set(id, { p, w, h, d: this.L.grisos() });
    return p.sq.length;
  }
  /**
   * Dedueix el full, o els fulls, de les pàgines mirades: { prova, formes } o { error }.
   * Si n'hi ha de més d'una prova, es llegeixen els de `vol` o, si no n'hi ha cap d'aquella, els de la que en té més.
   */
  async apren(vol = null) {
    await this._aprenTot();
    const pagines = (k) => this.formes.reduce((s, f) => s + (f.prova === k ? f.pagines : 0), 0);
    const trobades = [...new Set(this.formes.map((f) => f.prova))].filter((k) => k !== null);
    if (!trobades.length) return { error: this._perQue() };
    this.prova = trobades.includes(vol) ? vol : trobades.sort((a, b) => pagines(b) - pagines(a))[0];
    return { prova: this.prova, formes: this.descriu() };
  }
  /** Segona ronda, amb pàgines que no eren com les de la mostra. Torna quants fulls nous ha après. */
  async aprenMes() {
    const n = this.formes.length;
    await this._aprenTot();
    return this.formes.length - n;
  }
  _perQue() {
    if (!this.formes.length)
      return 'No hi he trobat cap full de respostes. Si n’hi ha, torna’ls a escanejar en escala de grisos, a 200 ppp o més.';
    const { files, pagines } = this.formes[0];
    return (
      `Hi he trobat un full amb ${files.length} files de caselles, i no quadra amb cap de les proves que conec.` +
      (pagines < 4
        ? ' Amb tan pocs fulls hi pot haver files massa tapades: prova de llegir-los junt amb més fulls de la mateixa prova.'
        : '')
    );
  }
  /** Fa una forma amb les pàgines que s'assemblen, una altra amb les que queden, etc. */
  async _aprenTot() {
    let V = [...this.vistes.values()].filter((v) => v.p.sq.length >= AMB_CASELLES);
    while (V.length && this.formes.length < FORMES) {
      const usades = await this._apren(V);
      if (!usades.size) return;
      V = V.filter((v) => !usades.has(v));
    }
  }
  async _apren(V) {
    const F = aprenForma(V.map((v) => v.p));
    if (!F) return new Set();
    const L = await Lector.crea(this.modul);
    const lects = new Map();
    for (const v of V) {
      L.posa(v.d, v.w, v.h);
      const l = L.llegeix(F, v.p);
      if (l.estat === 'ok') lects.set(v, l);
    }
    if (!lects.size) return new Set();
    let bones = [...lects.values()];
    // Una casella ennegrida tapa el marc; amb un sol full, no quedaria cap altra manera de saber que hi és
    const marcs = bones.map((l) =>
      l.marcs.map((v, b) => (v < 0.5 && Lector.plena(l, b) ? 0.6 : v)),
    );
    const paper = F.caselles.map((_, b) => bones.every((l) => Lector.paper(l, b)));
    const { prova = null, tria, files } = reconeix(F, marcs, this.proves, paper);
    if (tria) {
      const mogudes = recolloca(F, bones, tria);
      tanca(F, marcs, tria);
      if (mogudes)
        bones = [...lects.keys()].map((v) => {
          L.posa(v.d, v.w, v.h);
          return L.llegeix(F, v.p);
        });
      else for (const l of bones) L.compacta(F, l);
      L.aprenTinta(
        F,
        bones.filter((l) => l.tinta),
      );
    }
    this.formes.push({ L, F, prova, files, pagines: lects.size });
    return new Set(lects.keys());
  }
  /** Mides, caselles i files de cada full après. */
  descriu() {
    return this.formes.map(({ F, prova }) => ({
      prova,
      W: F.W,
      H: F.H,
      marge: 68, // el que ocupen el número i la lletra impresos a l'esquerra de la primera casella
      caselles: F.caselles.map((c) => [c.x, c.y, 5.42]),
      files: F.files.map((f) => ({ ini: f.ini, n: f.n })),
    }));
  }
  /** Llegeix una pàgina. Si era de la mostra no cal tornar a donar la imatge. im: la pàgina redreçada, en grisos.
      estat: 'ok' · 'dubtos' (no encaixa prou bé) · 'altra' (és d'una altra prova; null si no és cap de les conegudes) ·
      'altre' (no s'assembla a cap forma) · 'blanc' (no hi ha caselles). */
  llegeix(id, d, w, h, ambImatge = true) {
    const v = this.vistes.get(id);
    this.vistes.delete(id);
    let p = v?.p;
    let q = v;
    if (d) {
      this.L.posa(d, w, h);
      p = this.L.mira();
      q = { d: this.L.grisos(), w, h };
    }
    let m = null;
    let retirada = 0; // com s'assembla el que hi ha imprès al d'un full après, encara que no hi acabi d'encaixar
    for (const [forma, { L, F, prova }] of this.formes.entries()) {
      L.posa(q.d, q.w, q.h);
      const l = L.llegeix(F, p);
      if (l.tinta && (!m || l.cor > m.l.cor)) m = { forma, l, prova };
      retirada = Math.max(retirada, l.cor || 0);
    }
    if (!m) return { estat: p.sq.length < AMB_CASELLES && retirada < 0.5 ? 'blanc' : 'altre' };
    // Un full mig tapat fa una forma que no és de cap prova. Si no n'hi ha uns quants d'iguals, que algú se'l miri
    if (m.prova === null && this.formes[m.forma].pagines < 5) return { estat: 'altre' };
    if (m.prova !== this.prova) return { estat: 'altra', prova: m.prova };
    const { L, F } = this.formes[m.forma];
    const { l } = m;
    const im = ambImatge ? L.pagina(F, AMPLE) : null;
    L.decideix(F, l);
    return {
      estat: Lector.fiable(F, l) && l.estat === 'ok' ? 'ok' : 'dubtos',
      forma: m.forma,
      bit1: l.bit1,
      im,
      ...resultat(F, l),
    };
  }
}
