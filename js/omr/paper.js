// ═══════════════════════════════════════════════════════════════════════
// js/omr/paper.js — Paper, bolígraf i escàner de mentida, per al simulador.
//
// Les coordenades són mil·límetres d'un A4. Aquí no se sap què és una
// pregunta: el full de cada prova el dibuixa js/omr/simulador.js.
// El fitxer és igual a step-quiz/comp4eso i a step-quiz/cangur.
// ═══════════════════════════════════════════════════════════════════════

const K = 1654 / 210; // píxels per mil·límetre: 200 ppp
const TAU = 2 * Math.PI;

/** Atzar amb llavor: r() de 0 a 1, r.entre(a, b), r.sencer(n) de 0 a n − 1 i r.barreja(v). */
export function atzar(llavor = Math.floor(Math.random() * 2 ** 31)) {
  let s = llavor >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  r.entre = (a, b) => a + (b - a) * r();
  r.sencer = (n) => Math.floor(r() * n);
  r.barreja = (v) => {
    const w = [...v];
    for (let i = w.length - 1; i > 0; i--) {
      const j = r.sencer(i + 1);
      [w[i], w[j]] = [w[j], w[i]];
    }
    return w;
  };
  return r;
}

const llenc = () => Object.assign(document.createElement('canvas'), { width: 1654, height: 2339 });

export class Paper {
  constructor(r) {
    this.r = r;
    this.c = llenc();
    this.x = this.c.getContext('2d');
    this.x.scale(K, K);
    this.x.lineCap = this.x.lineJoin = 'round';
    this.x.fillStyle = '#fff';
    this.x.fillRect(0, 0, 210, 297);
    this.caselles = new Map(); // clau → { x, y, h }: centre i mitja cara
    this.boli = { gruix: r.entre(0.5, 0.7), to: r.sencer(55), mida: r.entre(1.0, 1.25) };
  }

  // ─── El que hi ha imprès ───
  text(x, y, s, mida, { negreta = false, alinea = 'left', color = '#1c1c1c' } = {}) {
    this.x.font = `${negreta ? 'bold ' : ''}${mida * 1.37}px Arial, "Liberation Sans", sans-serif`;
    this.x.textAlign = alinea;
    this.x.textBaseline = 'middle';
    this.x.fillStyle = color;
    this.x.fillText(s, x, y);
  }
  rect(x0, y0, x1, y1, { vora = '#828282', gruix = 0.25, fons = null } = {}) {
    if (fons) {
      this.x.fillStyle = fons;
      this.x.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    if (!vora) return;
    this.x.strokeStyle = vora;
    this.x.lineWidth = gruix;
    this.x.strokeRect(x0, y0, x1 - x0, y1 - y0);
  }
  casella(clau, x, y, costat) {
    const h = costat / 2;
    this.rect(x - h, y - h, x + h, y + h, { vora: '#1c1c1c', gruix: 0.3, fons: '#fff' });
    if (clau !== null) this.caselles.set(clau, { x, y, h });
  }

  // ─── El que hi fa l'alumne ───
  _trac(punts, { to = this.boli.to, gruix = this.boli.gruix } = {}) {
    const x = this.x;
    x.save();
    x.globalCompositeOperation = 'multiply'; // la tinta no tapa el que hi ha imprès
    x.strokeStyle = `rgb(${to},${to},${to})`;
    x.lineWidth = gruix;
    x.beginPath();
    punts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.stroke();
    x.restore();
  }
  /** tipus: 'x', 'fluixa', 'ratlla' (mitja X), 'tic', 'gargot', 'plena', 'mitja' (ni buida ni plena) o 'encerclada'. */
  marca(clau, tipus = 'x') {
    const { r, boli } = this;
    const { x, y, h } = this.caselles.get(clau);
    const cx = x + r.entre(-0.12, 0.12) * h;
    const cy = y + r.entre(-0.12, 0.12) * h;
    if (tipus === 'x' || tipus === 'fluixa' || tipus === 'ratlla') {
      const com = tipus === 'fluixa' ? { to: 176, gruix: 0.42 } : {};
      for (const base of tipus === 'ratlla' ? [(3 * TAU) / 8] : [TAU / 8, (3 * TAU) / 8]) {
        const a = base + r.entre(-0.12, 0.12);
        const l = h * 1.25 * boli.mida * r.entre(0.92, 1.08);
        const p = r.entre(-0.1, 0.1) * h; // una mica corbat
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const corba = [-1, -0.5, 0, 0.5, 1].map((t) => {
          const q = p * (1 - t * t);
          return [cx + l * t * c - q * s, cy + l * t * s + q * c];
        });
        this._trac(corba, com);
      }
    } else if (tipus === 'tic') {
      const T = [
        [-0.8, -0.1],
        [-0.2, 0.75],
        [1.25, -1.15],
      ];
      this._trac(T.map(([a, b]) => [cx + a * h, cy + b * h]));
    } else if (tipus === 'gargot') {
      const punts = [];
      for (let t = -1, i = 0; t <= 1; t += 0.29, i++) {
        const dalt = i % 2 ? 0.35 : -0.35; // va i ve de biaix, i deixa paper entre volta i volta
        punts.push([x + (t + dalt) * 0.85 * h, y - Math.sign(dalt) * r.entre(0.9, 1.15) * h]);
      }
      this._trac(punts, { gruix: 0.45 });
    } else {
      const dreta = tipus === 'mitja' ? 0.05 : 0.95; // 'mitja' només n'omple una part
      const punts = [];
      for (let t = -0.95, i = 0; t <= 0.96; t += 0.2, i++) {
        const costats = [x - 0.95 * h, x + dreta * h];
        if (i % 2) costats.reverse();
        for (const a of costats) punts.push([a + r.entre(-0.06, 0.06) * h, y + t * h]);
      }
      this._trac(punts, { gruix: Math.max(0.55, boli.gruix) });
      if (tipus !== 'encerclada') return;
      const volta = Array.from({ length: 41 }, (_, i) => {
        const a = (TAU * 1.04 * i) / 40;
        return [cx + 2.05 * h * Math.cos(a), cy + 1.9 * h * Math.sin(a)];
      });
      this._trac(volta);
    }
  }
  /** Un altre paper a sobre, posat de través, que tapa mig full. */
  tapa() {
    const { x, r } = this;
    x.save();
    x.translate(105, 185);
    x.rotate(r.entre(0.12, 0.25) * (r() < 0.5 ? -1 : 1));
    x.shadowColor = 'rgba(0,0,0,.5)';
    x.shadowBlur = 10;
    x.fillStyle = '#e9e9e9';
    x.fillRect(-130, -48, 260, 96);
    x.restore();
  }

  // ─── L'escàner ───
  /** El full una mica girat, amb el gris i el soroll d'un escàner, en un fitxer JPG. */
  async escaneja(nom) {
    const { r } = this;
    const c = llenc();
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.translate(c.width / 2 + r.entre(-8, 8), c.height / 2 + r.entre(-8, 8));
    x.rotate(r.entre(-0.011, 0.011));
    x.drawImage(this.c, -c.width / 2, -c.height / 2);
    const im = x.getImageData(0, 0, c.width, c.height);
    const p = im.data;
    for (let i = 0; i < p.length; i += 4) {
      const v = 16 + p[i] * 0.905 + (r() - 0.5) * 14;
      p[i] = p[i + 1] = p[i + 2] = v;
    }
    x.putImageData(im, 0, 0);
    const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
    this.c.width = c.width = 0; // allibera la memòria ara
    return new File([b], `${nom}.jpg`, { type: 'image/jpeg' });
  }
}

/** Reparteix les menes de dubte entre els fulls. menes: [{ id, lloc }], amb lloc 'resposta', 'id' o 'pagina'; quants: de
    cada mena. Torna, per a cada full, { pagina, id, respostes: Map(pregunta → mena) }. Els fulls tapats no en porten cap
    altre, i de problemes d'identificació n'hi ha com a molt un per full. */
export function reparteix(r, n, Q, menes, quants) {
  const F = Array.from({ length: n }, () => ({ pagina: null, id: null, respostes: new Map() }));
  const de = (lloc) => menes.filter((m) => m.lloc === lloc);
  const ordre = r.barreja([...F.keys()]);
  const tapats = Math.min(quants, Math.floor(n / 5)); // en un grup petit, que en quedin per aprendre el full
  for (const m of de('pagina')) for (let k = 0; k < tapats; k++) F[ordre.pop()].pagina = m.id;
  const bons = r.barreja(ordre);
  let i = 0;
  for (let k = 0; k < tapats; k++)
    for (const m of de('id')) if (i < bons.length) F[bons[i++]].id = m.id;
  i = r.sencer(bons.length);
  for (let k = 0; k < quants; k++)
    for (const m of de('resposta')) {
      const { respostes } = F[bons[i++ % bons.length]];
      let q;
      do q = r.sencer(Q);
      while (respostes.has(q));
      respostes.set(q, m.id);
    }
  return F;
}

/** Omple una pregunta de n opcions. bona: l'opció contestada. Torna la resposta de debò, com la diria una persona. */
export function contesta(p, q, n, bona, mena) {
  const altra = (bona + 1 + p.r.sencer(n - 1)) % n;
  const clau = (o) => `${q}|${o}`;
  if (mena === 'dues') {
    p.marca(clau(bona));
    p.marca(clau(altra));
    return null;
  }
  if (mena === 'anullada') {
    p.marca(clau(bona));
    p.marca(clau(bona), 'plena');
    return '_';
  }
  if (mena === 'mitja') {
    p.marca(clau(bona), 'mitja');
    return null;
  }
  if (mena === 'encerclada') {
    p.marca(clau(bona), 'encerclada');
    return '_'; // al Cangur no recupera la resposta
  }
  if (mena === 'corregida' || mena === 'guixada' || mena === 'recuperada') {
    p.marca(clau(altra));
    p.marca(clau(altra), mena === 'guixada' ? 'gargot' : 'plena');
  }
  const marca = { fluixa: 'fluixa', ratlla: 'ratlla', tic: 'tic', recuperada: 'encerclada' };
  p.marca(clau(bona), marca[mena] || 'x');
  return 'ABCDE'[bona];
}

/** Compara el que s'ha posat als fulls amb el que ha dit el lector. V: el que torna fesFulls(). Un dubte és 2 si el lector
    el consulta sempre, 1 si és dels poc importants i 0 si no en diu res. demana(v, d): què en fa, del lloc dubtós d del full
    v; llegit(v, q): { valor, dubte } o null si el full no s'ha llegit. Torna, de cada lloc dubtós, què n'ha fet (vist) i si la
    lectura és bona (be), i el recompte de respostes, errors callats i dubtes de més. */
export function compara(V, demana, llegit) {
  const be = (v, d) => d.lloc === 'resposta' && llegit(v, d.q)?.valor === v.respostes[d.q];
  const dubtes = V.flatMap((v) =>
    v.dubtes.map((d) => ({ ...d, nom: v.nom, vist: demana(v, d), be: be(v, d) })),
  );
  let respostes = 0;
  let errors = 0;
  let demes = 0;
  for (const v of V)
    v.respostes.forEach((bona, q) => {
      const l = llegit(v, q);
      if (!l) return;
      respostes++;
      if (l.dubte === 2 && !v.dubtes.some((d) => d.q === q)) demes++;
      if (l.dubte < 2 && bona !== null && l.valor !== bona) errors++;
    });
  return { dubtes, respostes, errors, demes };
}
