// ═══════════════════════════════════════════════════════════════════════
// lector.js — Llegeix fulls de respostes sense plantilla ni coordenades.
//
// lector.c (WebAssembly) toca els píxels. Aquest mòdul s'ocupa de la geometria:
//   mira()        què hi ha a cada pàgina: quadrats buits, gir i miniatura;
//   aprenForma()  superposa els quadrats de tots els fulls i dedueix el full
//                 de respostes: caselles, files i columnes;
//   Lector        encaixa cada pàgina amb la forma, la llegeix i decideix.
//
// Mateix codi al navegador i a Node. Cap dependència.
// Unitats de la forma: el costat d'una casella fa C = 10,84.
// ═══════════════════════════════════════════════════════════════════════

export const C = 10.84;
const MOSTRA_X = 96,
  MOSTRA_Y = 132;
export const mediana = (a) => {
  const b = Float64Array.from(a).sort();
  return b.length ? b[b.length >> 1] : 0;
};

// ─── Àlgebra mínima ───────────────────────────────────────────────────
function resol(A, b) {
  // Gauss amb pivotació; null si és singular
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    if (Math.abs(A[p][i]) < 1e-10) return null;
    [A[i], A[p]] = [A[p], A[i]];
    [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / A[i][i];
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c];
    b[i] /= A[i][i];
  }
  return b;
}
export const aplica = (m, x, y) => {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
};
function inversa(m) {
  const [a, b, c, d, e, f, g, h, i] = m,
    A = e * i - f * h,
    B = f * g - d * i,
    D = d * h - e * g,
    t = 1 / (a * A + b * B + c * D);
  return [
    A * t,
    (c * h - b * i) * t,
    (b * f - c * e) * t,
    B * t,
    (a * i - c * g) * t,
    (c * d - a * f) * t,
    D * t,
    (b * g - a * h) * t,
    (a * e - b * d) * t,
  ];
}
// Mínims quadrats de parelles [x, y, u, v]. grau 0: semblança · 1: afinitat · 2: projectiva
function ajusta(par, grau) {
  const k = [4, 6, 8][grau],
    A = Array.from({ length: k }, () => new Float64Array(k)),
    b = new Float64Array(k),
    n = par.length;
  let mx = 0,
    my = 0,
    mu = 0,
    mv = 0;
  for (const [x, y, u, v] of par) {
    mx += x / n;
    my += y / n;
    mu += u / n;
    mv += v / n;
  }
  let sx = 1e-9,
    su = 1e-9;
  for (const [x, y, u, v] of par) {
    sx += Math.hypot(x - mx, y - my) / n;
    su += Math.hypot(u - mu, v - mv) / n;
  }
  const eq = (g, t) => {
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) A[i][j] += g[i] * g[j];
      b[i] += g[i] * t;
    }
  };
  for (const [X, Y, U, V] of par) {
    const x = (X - mx) / sx,
      y = (Y - my) / sx,
      u = (U - mu) / su,
      v = (V - mv) / su;
    if (grau === 0) {
      eq([x, -y, 1, 0], u);
      eq([y, x, 0, 1], v);
    } else if (grau === 1) {
      eq([x, y, 1, 0, 0, 0], u);
      eq([0, 0, 0, x, y, 1], v);
    } else {
      eq([x, y, 1, 0, 0, 0, -u * x, -u * y], u);
      eq([0, 0, 0, x, y, 1, -v * x, -v * y], v);
    }
  }
  for (let i = 0; i < k; i++) A[i][i] += 1e-9;
  const s = resol(
    A.map((r) => [...r]),
    [...b],
  );
  if (!s) return null;
  const h =
    grau === 0
      ? [s[0], -s[1], s[2], s[1], s[0], s[3], 0, 0, 1]
      : grau === 1
        ? [...s, 0, 0, 1]
        : [...s, 1];
  // desfà la normalització: H = N₂⁻¹ · h · N₁
  const p = [
    h[0] / sx,
    h[1] / sx,
    h[2] - (h[0] * mx + h[1] * my) / sx,
    h[3] / sx,
    h[4] / sx,
    h[5] - (h[3] * mx + h[4] * my) / sx,
    h[6] / sx,
    h[7] / sx,
    h[8] - (h[6] * mx + h[7] * my) / sx,
  ];
  const m = [
    su * p[0] + mu * p[6],
    su * p[1] + mu * p[7],
    su * p[2] + mu * p[8],
    su * p[3] + mv * p[6],
    su * p[4] + mv * p[7],
    su * p[5] + mv * p[8],
    p[6],
    p[7],
    p[8],
  ];
  return m.map((v) => v / m[8]);
}

// ─── Què hi ha en una pàgina ──────────────────────────────────────────
// Les caselles són el grup més nombrós de quadrats de la mateixa mida.
function grupPrincipal(q) {
  const s = q.map((z) => z.s).sort((a, b) => a - b);
  let n = 0,
    a = 0;
  for (let i = 0, j = 0; j < s.length; j++) {
    while (s[i] < s[j] * 0.86) i++;
    if (j - i + 1 > n) {
      n = j - i + 1;
      a = i;
    }
  }
  const m = mediana(s.slice(a, a + n)),
    g = q.filter((z) => Math.abs(z.s / m - 1) < 0.1);
  return { g, costat: mediana(g.map((z) => z.s)) + mediana(g.map((z) => z.t)) };
}
// Gir de la quadrícula (entre −45° i 45°): direcció cap als veïns i, després, l'angle que més alinea files i columnes.
function gir(g, c) {
  const V = new Float64Array(90);
  for (const a of g) {
    const d = [];
    for (const b of g)
      if (a !== b) {
        const x = b.x - a.x,
          y = b.y - a.y,
          r = x * x + y * y;
        if (r < 100 * c * c) d.push([r, x, y]);
      }
    d.sort((p, q) => p[0] - q[0]);
    for (const [, x, y] of d.slice(0, 3)) {
      const t = ((((Math.atan2(y, x) * 180) / Math.PI) % 90) + 90) % 90;
      V[Math.floor(t) % 90]++;
    }
  }
  let k = 0,
    m = -1;
  for (let i = 0; i < 90; i++) {
    const v = V[i] + V[(i + 1) % 90] + V[(i + 89) % 90];
    if (v > m) {
      m = v;
      k = i;
    }
  }
  let b = 0;
  m = -1;
  for (let t = k - 1.5; t <= k + 2.5; t += 0.05) {
    const r = (t * Math.PI) / 180,
      co = Math.cos(r),
      si = Math.sin(r),
      H = [new Map(), new Map()];
    for (const z of g) {
      const p = [z.x * co + z.y * si, -z.x * si + z.y * co];
      for (let e = 0; e < 2; e++) {
        const i = Math.floor(p[e] / (0.12 * c));
        H[e].set(i, (H[e].get(i) || 0) + 1);
      }
    }
    let v = 0;
    for (const h of H) for (const [i, n] of h) v += n * n + n * (h.get(i + 1) || 0);
    if (v > m) {
      m = v;
      b = t;
    }
  }
  if (b > 45) b -= 90;
  return (b * Math.PI) / 180;
}

// ─── Encaix d'una pàgina amb la forma ─────────────────────────────────
// Transformada de Hough de la translació per a cada quart de volta, i mínims quadrats amb els que hi cauen.
// Una quadrícula s'encaixa amb ella mateixa del revés o una fila més avall: ho desfà la miniatura de l'imprès.
function hipotesis(T, pag, voltes = [0, 1, 2, 3]) {
  const { g, costat: c, gir: th } = pag,
    pas = 0.6 * c,
    out = [],
    cel = new Map(),
    K = (i, j) => i * 65536 + j;
  g.forEach((z, i) => {
    const k = K(Math.floor(z.x / c), Math.floor(z.y / c));
    (cel.get(k) || cel.set(k, []).get(k)).push(i);
  });
  const prop = (u, v, tol) => {
    let b = -1,
      d = tol * tol;
    const a = Math.floor(u / c),
      e = Math.floor(v / c);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const k of cel.get(K(a + i, e + j)) || []) {
          const r = (g[k].x - u) ** 2 + (g[k].y - v) ** 2;
          if (r < d) {
            d = r;
            b = k;
          }
        }
    return b;
  };
  for (const q of voltes) {
    const f = th + (q * Math.PI) / 2,
      a = (c / C) * Math.cos(f),
      b = (c / C) * Math.sin(f),
      vots = new Map(),
      L = T.map(([x, y]) => [a * x - b * y, b * x + a * y]);
    for (const [x, y] of L)
      for (const z of g) {
        const k = K(Math.round((z.x - x) / pas) + 32768, Math.round((z.y - y) / pas) + 32768);
        vots.set(k, (vots.get(k) || 0) + 1);
      }
    const suma = (k) => {
      let s = 0;
      for (const d of [0, 1, -1, 65536, -65536, 65537, -65537, 65535, -65535])
        s += vots.get(k + d) || 0;
      return s;
    };
    let mx = 0;
    for (const v of vots.values()) if (v > mx) mx = v; // els vots bons es poden repartir entre cel·les veïnes
    const top = [...vots]
        .filter(([, v]) => v >= 0.25 * mx)
        .map(([k]) => [k, suma(k)])
        .sort((x, y) => y[1] - x[1])
        .slice(0, 160),
      fets = [];
    for (const [k] of top) {
      const tx = (Math.floor(k / 65536) - 32768) * pas,
        ty = ((k % 65536) - 32768) * pas;
      if (fets.some(([x, y]) => Math.hypot(x - tx, y - ty) < 2.2 * pas) || fets.length > 13)
        continue;
      fets.push([tx, ty]);
      let m = [a, -b, tx, b, a, ty, 0, 0, 1],
        par = [],
        bo = true;
      for (const [tol, grau] of [
        [0.95, 0],
        [0.8, 0],
        [0.6, 1],
        [0.45, 1],
        [0.4, 1],
      ]) {
        par = [];
        for (const [x, y] of T) {
          const [u, v] = aplica(m, x, y),
            i = prop(u, v, tol * c);
          if (i >= 0) par.push([x, y, g[i].x, g[i].y]);
        }
        const gr = par.length < 6 ? 0 : grau;
        if (par.length < 3) {
          bo = false;
          break;
        }
        const s = ajusta(par, gr);
        if (!s) {
          bo = false;
          break;
        }
        m = s;
      }
      if (!bo) continue;
      const res = (M) =>
        Math.sqrt(
          par.reduce((s, [x, y, u, v]) => {
            const [p, r] = aplica(M, x, y);
            return s + (p - u) ** 2 + (r - v) ** 2;
          }, 0) / par.length,
        ) / c;
      let r = res(m);
      if (par.length >= 12 && (r > 0.05 || par.length < 0.97 * Math.min(T.length, g.length))) {
        // perspectiva: la zona encaixada creix a poc a poc
        let q2 = par;
        for (const tol of [0.6, 0.6, 0.6, 0.5, 0.45, 0.35]) {
          const h2 = ajusta(q2, 2);
          if (!h2) break;
          const q3 = [];
          for (const [x, y] of T) {
            const [u, v] = aplica(h2, x, y),
              i = prop(u, v, tol * c);
            if (i >= 0) q3.push([x, y, g[i].x, g[i].y]);
          }
          if (q3.length < 0.9 * q2.length) break;
          q2 = q3;
        }
        const h2 = q2.length >= 12 ? ajusta(q2, 2) : null;
        if (h2 && (q2.length > par.length || (q2.length === par.length && r > 0.05))) {
          m = h2;
          par = q2;
          r = res(m);
        } else if (h2 && q2.length >= 0.97 * par.length && r > 0.05) {
          m = h2;
          par = q2;
          r = res(m);
        }
      }
      const esc = (Math.hypot(m[0], m[3]) * C) / c;
      if (esc < 0.8 || esc > 1.25) continue;
      out.push({ m, n: par.length, r });
    }
  }
  return out;
}
// Valor de la miniatura en una graella de punts fixos de la forma, amb uns quants punts més per cada costat (marge)
function mostra(pag, m, zona, marge = 0) {
  const { d, w, h } = pag.mini,
    k = w / pag.w,
    bx = 0.025 * w,
    by = 0.025 * h,
    X = MOSTRA_X + 2 * marge,
    Y = MOSTRA_Y + 2 * marge,
    o = new Float32Array(X * Y);
  for (let j = -marge, i = 0; j < MOSTRA_Y + marge; j++)
    for (let e = -marge; e < MOSTRA_X + marge; e++, i++) {
      const [u, v] = aplica(
          m,
          zona[0] + ((zona[2] - zona[0]) * e) / (MOSTRA_X - 1),
          zona[1] + ((zona[3] - zona[1]) * j) / (MOSTRA_Y - 1),
        ),
        x = u * k - 0.5,
        y = v * k - 0.5,
        a = Math.floor(x),
        b = Math.floor(y);
      if (a < bx || b < by || a >= w - 1 - bx || b >= h - 1 - by) {
        o[i] = NaN;
        continue;
      } // les vores no compten: hi surt la tapa de l'escàner
      const p = x - a,
        q = y - b,
        z = b * w + a;
      o[i] =
        (d[z] * (1 - p) + d[z + 1] * p) * (1 - q) + (d[z + w] * (1 - p) + d[z + w + 1] * p) * q;
    }
  return senseFons(o, X, Y);
}
// Treu la mitjana de l'entorn i en limita el valor: així compten les lletres i les línies, i no l'ombra, el to del paper ni les taques fosques.
function senseFons(o, W, H) {
  const R = 4,
    S = new Float64Array((W + 1) * (H + 1)),
    N = new Int32Array((W + 1) * (H + 1)),
    r = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0, a = 0, n = 0; x < W; x++) {
      const v = o[y * W + x];
      if (v === v) {
        a += v;
        n++;
      }
      const i = (y + 1) * (W + 1) + x + 1;
      S[i] = S[i - W - 1] + a;
      N[i] = N[i - W - 1] + n;
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - R),
        x1 = Math.min(W, x + R + 1),
        y0 = Math.max(0, y - R),
        y1 = Math.min(H, y + R + 1),
        k = (A) =>
          A[y1 * (W + 1) + x1] - A[y0 * (W + 1) + x1] - A[y1 * (W + 1) + x0] + A[y0 * (W + 1) + x0];
      r[y * W + x] = Math.max(-45, Math.min(45, o[y * W + x] - k(S) / k(N)));
    }
  return r;
}
function correla(a, b) {
  let n = 0,
    x = 0,
    y = 0,
    xx = 0,
    yy = 0,
    xy = 0;
  for (let i = 0; i < a.length; i++)
    if (a[i] === a[i] && b[i] === b[i]) {
      n++;
      x += a[i];
      y += b[i];
      xx += a[i] * a[i];
      yy += b[i] * b[i];
      xy += a[i] * b[i];
    }
  const vx = xx / n - (x / n) ** 2,
    vy = yy / n - (y / n) ** 2;
  return n < 0.4 * a.length || vx < 1 || vy < 1
    ? 0
    : (xy / n - (x * y) / n / n) / Math.sqrt(vx * vy);
}
// minim: part dels quadrats que han de coincidir. Mentre s'aprèn la forma encara hi falten les caselles marcades.
export function encaixa(T, ref, zona, pag, minim = 0.8) {
  if (pag.g.length < 6) return { ok: false, motiu: pag.sq.length < 3 ? 'blanc' : 'forma' };
  const dret = millor(hipotesis(T, pag, [0]), T, ref, zona, pag, minim);
  if (dret.ok && dret.cor > 0.7 && dret.part > 0.95) return dret; // gairebé tots els fulls van drets: les altres voltes no cal mirar-les
  const e = millor(hipotesis(T, pag), T, ref, zona, pag, minim);
  if (e.ok || pag.g.length < 16) return e;
  // una foto molt inclinada: primer s'adreça la quadrícula de la pàgina tota sola, i es torna a provar
  const R = redreca(pag, 0),
    I = inversa(R),
    q = {
      ...pag,
      g: pag.g.map((z) => {
        const [x, y] = aplica(R, z.x, z.y);
        return { x, y };
      }),
      costat: C,
      gir: 0,
    };
  const e2 = millor(
    hipotesis(T, q).map((h) => ({ ...h, m: compon(I, h.m) })),
    T,
    ref,
    zona,
    pag,
    minim,
  );
  return e2.ok ? e2 : e;
}
const compon = (a, b) => {
  const r = [];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      r.push(a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j]);
  return r.map((v) => v / r[8]);
};
/** Una pàgina amb els marcs tan trencats que no s'hi troben quadrats, o ben pocs. Es busca on és a partir d'on eren un
    parell dels altres fulls, dreta i del revés: primer es mou sencera, amb tres girs, i després s'hi afina el lloc, el gir
    i la mida. */
function perSemblanca(F, pag) {
  const { ref, zona, vistes } = F,
    MARGE = 6,
    pas = [(zona[2] - zona[0]) / (MOSTRA_X - 1), (zona[3] - zona[1]) / (MOSTRA_Y - 1)],
    cx = (zona[0] + zona[2]) / 2,
    cy = (zona[1] + zona[3]) / 2;
  const mou = (m, [dx, dy, gir, mida]) => {
    const c = mida * Math.cos(gir),
      s = mida * Math.sin(gir);
    return compon(m, [c, -s, cx + dx - c * cx + s * cy, s, c, cy + dy - s * cx - c * cy, 0, 0, 1]);
  };
  const llocs = [];
  for (const { p, inv } of new Set([vistes[0], vistes[vistes.length >> 1]])) {
    const k = pag.w / p.w,
      dreta = compon([k, 0, 0, 0, k, 0, 0, 0, 1], inversa(inv));
    for (const m0 of [dreta, compon([-1, 0, pag.w, 0, -1, pag.h, 0, 0, 1], dreta)])
      for (const gir of [-0.035, 0, 0.035]) {
        const m = mou(m0, [0, 0, gir, 1]),
          g = mostra(pag, m, zona, MARGE);
        for (let dy = -MARGE; dy <= MARGE; dy++)
          for (let dx = -MARGE; dx <= MARGE; dx++) {
            const cor = correlaMoguda(ref, g, MARGE + dx, MARGE + dy, MARGE);
            llocs.push({ m, v: [dx * pas[0], dy * pas[1], 0, 1], cor });
          }
      }
  }
  llocs.sort((a, b) => b.cor - a.cor);
  const { m } = llocs[0];
  if (llocs[0].cor < 0.2) return { ok: false, motiu: 'forma', cor: llocs[0].cor };
  // el millor lloc que no és el mateix: una fila més amunt, o del revés
  const on = (l) => aplica(mou(l.m, l.v), cx, cy),
    c0 = on(llocs[0]),
    alt = llocs.find((l) => {
      const c = on(l);
      return (
        Math.hypot(c[0] - c0[0], c[1] - c0[1]) > 1.5 * C * Math.hypot(m[0], m[3]) ||
        l.m[0] * m[0] + l.m[3] * m[3] < 0
      );
    });
  let v = llocs[0].v,
    cor = correla(ref, mostra(pag, mou(m, v), zona));
  for (let f = 1; f > 0.1; f /= 2)
    for (let canvi = true; canvi;) {
      canvi = false;
      for (const [k, d] of [2, 2, 0.008, 0.005].entries())
        for (const s of [d * f, -d * f]) {
          const u = v.map((x, i) => (i === k ? x + s : x)),
            c = correla(ref, mostra(pag, mou(m, u), zona));
          if (c > cor) [cor, v, canvi] = [c, u, true];
        }
    }
  const marge = llocs[0].cor - (alt ? alt.cor : 0);
  return { ok: cor > 0.5 && marge > 0.04, m: mou(m, v), cor, part: 0, marge, motiu: 'forma' };
}
/** correla() amb una mostra més ampla, b, agafada a partir del punt (dx, dy). Un punt de cada quatre. */
const MITJA = [0, 1].map(() => new Float32Array((MOSTRA_X * MOSTRA_Y) / 4));
function correlaMoguda(a, b, dx, dy, marge) {
  const [u, v] = MITJA,
    W = MOSTRA_X + 2 * marge;
  for (let y = 0, i = 0; y < MOSTRA_Y; y += 2)
    for (let x = 0; x < MOSTRA_X; x += 2, i++) {
      u[i] = a[y * MOSTRA_X + x];
      v[i] = b[(y + dy) * W + x + dx];
    }
  return correla(u, v);
}
function millor(H, T, ref, zona, pag, minim) {
  H.sort((a, b) => b.n - a.n);
  if (!H.length) return { ok: false, motiu: 'forma' };
  const bons = H.filter((h) => h.n >= 0.65 * H[0].n).slice(0, 32),
    cx = (zona[0] + zona[2]) / 2,
    cy = (zona[1] + zona[3]) / 2;
  for (const h of bons) {
    h.cor = correla(ref, mostra(pag, h.m, zona));
    h.c = aplica(h.m, cx, cy);
  }
  bons.sort((a, b) => b.cor + (0.15 * b.n) / H[0].n - (a.cor + (0.15 * a.n) / H[0].n));
  const h = bons[0],
    part = h.n / Math.min(T.length, pag.g.length);
  const alt = bons.find(
      (b) =>
        Math.hypot(b.c[0] - h.c[0], b.c[1] - h.c[1]) > 0.7 * pag.costat ||
        b.m[0] * h.m[0] + b.m[3] * h.m[3] < 0,
    ),
    marge = alt ? h.cor - alt.cor : 1;
  return {
    ...h,
    part,
    marge,
    ok: h.n >= 6 && part >= minim && h.cor > (minim < 0.8 ? 0.5 : 0.35) && marge > 0.04,
    motiu: 'forma',
  };
}

// ─── Deducció del full de respostes ───────────────────────────────────
/** Quarts de volta de la quadrícula, o null si no és clar. Als fulls impresos la lletra de cada opció va a l'esquerra de
    la casella, i a la dreta no hi ha res: el costat més fosc diu cap on es llegeix, encara que tota la pila vagi del revés. */
export function voltesDe(p) {
  const { d, w, h } = p.mini;
  const k = (p.costat * w) / p.w; // costat d'una casella a la miniatura
  const S = [0, 1, 2, 3].map((q) => {
    const co = Math.cos(p.gir + (q * Math.PI) / 2) * k;
    const si = Math.sin(p.gir + (q * Math.PI) / 2) * k;
    let s = 0;
    for (const z of p.g)
      for (const r of [0.9, 1.1, 1.3, 1.5])
        for (const t of [-0.3, 0, 0.3]) {
          const x = Math.floor((z.x * w) / p.w - r * co - t * si);
          const y = Math.floor((z.y * w) / p.w - r * si + t * co);
          s += x >= 0 && y >= 0 && x < w && y < h ? 255 - d[y * w + x] : 0;
        }
    return s / (12 * p.g.length);
  });
  const [primer, segon, , darrer] = [...S].sort((a, b) => b - a);
  return segon - darrer < 0.9 * (primer - darrer) ? S.indexOf(primer) : null;
}
function grups(v, tol) {
  // valors que difereixen menys de tol, encadenats
  const o = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]),
    out = [];
  for (const [x, i] of o) {
    const g = out[out.length - 1];
    if (g && x - g.m < tol) {
      g.i.push(i);
      g.m += (x - g.m) / g.i.length;
    } else out.push({ m: x, i: [i] });
  }
  return out;
}
// Files horitzontals i columnes verticals, encara que la pàgina de referència sigui una foto en perspectiva:
// s'enllaça cada casella amb la veïna de la dreta i la de sota, i es busca la projectiva que ho alinea tot.
export function redreca(p0, quart) {
  const th = p0.gir + (quart * Math.PI) / 2,
    co = Math.cos(th),
    si = Math.sin(th),
    k = C / p0.costat,
    q = p0.g.map((z) => [(z.x * co + z.y * si) * k, (-z.x * si + z.y * co) * k]),
    n = q.length;
  const uf = [0, 1].map(() => Array.from({ length: n }, (_, i) => i)),
    arrel = (u, a) => {
      while (u[a] !== a) a = u[a] = u[u[a]];
      return a;
    };
  for (let i = 0; i < n; i++)
    for (let e = 0; e < 2; e++) {
      let b = -1,
        d = (e ? 9 : 14) * C;
      for (let j = 0; j < n; j++) {
        const t = q[j][e] - q[i][e],
          o = Math.abs(q[j][1 - e] - q[i][1 - e]);
        if (t > 0.8 * C && t < d && o < 0.3 * C + 0.07 * t) {
          d = t;
          b = j;
        }
      }
      if (b >= 0) uf[1 - e][arrel(uf[1 - e], i)] = arrel(uf[1 - e], b); // e = 0 (a la dreta) → mateixa fila (uf[1]); e = 1 (a sota) → mateixa columna (uf[0])
    }
  const grup = uf.map((u) => u.map((_, i) => arrel(u, i))),
    mida = grup.map((g) => {
      const m = new Map();
      g.forEach((x) => m.set(x, (m.get(x) || 0) + 1));
      return m;
    });
  let H = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const par = q.map(([x, y]) => [x, y, x, y]),
    llargs = mida.map((m) => [...m.values()].filter((v) => v >= 3).length),
    grau = llargs[0] >= 3 && llargs[1] >= 3 && n >= 16 ? 2 : 1;
  for (let it = 0; it < 6; it++) {
    const p = q.map(([x, y]) => aplica(H, x, y));
    for (let e = 0; e < 2; e++) {
      const s = new Map();
      p.forEach((v, i) => s.set(grup[e][i], (s.get(grup[e][i]) || 0) + v[e]));
      p.forEach((v, i) => {
        par[i][2 + e] = s.get(grup[e][i]) / mida[e].get(grup[e][i]);
      });
    }
    const h = ajusta(par, grau);
    if (!h) break;
    H = h;
  }
  return compon(H, [k * co, k * si, 0, -k * si, k * co, 0, 0, 0, 1]);
}
/** Caselles provisionals a partir de les pàgines mirades: les vistes buides i les que falten a la quadrícula. */
export function aprenForma(pagines, gira = null) {
  const ord = pagines.filter((p) => p.g.length >= 6).sort((a, b) => b.g.length - a.g.length);
  if (!ord.length) return null;
  const p0 = ord[0],
    dreta = voltesDe(p0),
    quart = gira ?? dreta ?? 0,
    i00 = redreca(p0, quart); // píxels de la referència → quadrícula recta
  const c0 = [
      [0, 0],
      [p0.w, 0],
      [0, p0.h],
      [p0.w, p0.h],
    ].map(([x, y]) => aplica(i00, x, y)),
    ox = Math.min(...c0.map((c) => c[0])),
    oy = Math.min(...c0.map((c) => c[1]));
  const W = Math.max(...c0.map((c) => c[0])) - ox,
    H = Math.max(...c0.map((c) => c[1])) - oy,
    i0 = i00.map((v, k) => (k < 3 ? v - ox * i00[6 + k] : k < 6 ? v - oy * i00[3 + k] : v)),
    m0 = inversa(i0);
  const cl = p0.g.map((z) => {
    const [x, y] = aplica(i0, z.x, z.y);
    return { x, y, n: 1 };
  });
  const X = cl.map((c) => c.x),
    Y = cl.map((c) => c.y),
    mg = 60,
    zona = [
      Math.max(0, Math.min(...X) - mg),
      Math.max(0, Math.min(...Y) - 2.5 * mg),
      Math.min(W, Math.max(...X) + mg),
      Math.min(H, Math.max(...Y) + mg),
    ];
  let ref = mostra(p0, m0, zona),
    np = 1;
  const mos = [ref],
    vistes = [{ p: p0, inv: i0 }],
    voltes = [0, 0, 0, 0],
    volta = (m) => (Math.round(Math.atan2(m[3], m[0]) / (Math.PI / 2)) + 4) % 4;
  voltes[volta(m0)]++;
  for (const p of ord.slice(1)) {
    const e = encaixa(
      cl.filter((c) => c.n >= Math.min(2, Math.ceil(np / 6))).map((c) => [c.x, c.y]),
      ref,
      zona,
      p,
      0.5,
    );
    if (!e.ok) continue;
    np++;
    voltes[volta(e.m)]++;
    const inv = inversa(e.m);
    vistes.push({ p, inv });
    for (const z of p.g) {
      const [x, y] = aplica(inv, z.x, z.y);
      let b = null,
        d = (0.42 * C) ** 2;
      for (const c of cl) {
        const r = (c.x - x) ** 2 + (c.y - y) ** 2;
        if (r < d) {
          d = r;
          b = c;
        }
      }
      if (b) {
        b.n++;
        b.x += (x - b.x) / b.n;
        b.y += (y - b.y) / b.n;
      } else cl.push({ x, y, n: 1 });
    }
    if (mos.length < 9) {
      mos.push(mostra(p, e.m, zona));
      ref = ref.map((_, i) => mediana(mos.map((m) => m[i]).filter((v) => v === v)));
    }
  }
  // si les lletres no ho han deixat clar, val el que diguin la majoria de fulls: es torna a començar girant la referència
  const q = voltes.indexOf(Math.max(...voltes));
  if (q && gira === null && dreta === null) return aprenForma(pagines, 4 - q);
  // columnes i línies de la quadrícula, amb les caselles vistes en prou fulls
  const segures = cl.filter((c) => c.n >= Math.max(1, Math.min(2, np - 1), 0.1 * np)),
    tol = 0.38 * C;
  const cols = grups(
      segures.map((c) => c.x),
      tol,
    ),
    mx = Math.max(...cols.map((c) => c.i.length)),
    prin = cols.filter((c) => c.i.length >= Math.max(Math.min(3, mx), 0.22 * mx)).map((c) => c.m),
    gaps = prin.slice(1).map((x, i) => x - prin[i]);
  const gm = gaps.length ? mediana(gaps) : 1e9,
    blocs = [[]];
  // Una ratlla de l'escàner pot tapar una columna a tots els fulls: hi queda un forat del doble, amb les mateixes files a
  // banda i banda
  const filesDe = (x) => segures.filter((c) => Math.abs(c.x - x) < tol).map((c) => c.y);
  const hiFaltaUna = (x, y) => {
    const [P, Q] = [filesDe(x), filesDe(y)],
      iguals = P.filter((v) => Q.some((w) => Math.abs(v - w) < 0.25 * C)).length,
      calen = np < 4 ? 0.5 : 0.7; // amb pocs fulls, les creus també en tapen
    return Math.abs((y - x) / gm - 2) < 0.12 && iguals > calen * Math.min(P.length, Q.length);
  };
  prin.forEach((x, i) => {
    const nova = i && gaps[i - 1] > 1.55 * gm;
    if (nova && !hiFaltaUna(prin[i - 1], x)) blocs.push([]);
    blocs[blocs.length - 1].push(x);
  });
  // cada bloc arriba fins a mig camí del veí, o una columna i escaig més enllà de les seves
  const lim = blocs.map((b, i) => [
    Math.max(b[0] - 1.4 * gm, i ? (blocs[i - 1].at(-1) + b[0]) / 2 : -1e9),
    Math.min(b.at(-1) + 1.4 * gm, i + 1 < blocs.length ? (b.at(-1) + blocs[i + 1][0]) / 2 : 1e9),
  ]);
  const linies = grups(
      segures.map((c) => c.y),
      tol,
    ),
    caselles = [],
    esCol = (x) => prin.some((p) => Math.abs(p - x) < tol);
  const dolentes = new Set(
    linies
      .filter((l) => l.i.filter((i) => !esCol(segures[i].x)).length > l.i.length / 2)
      .map((l) => l.m),
  ); // files que no segueixen les columnes
  const rares = new Set(linies.filter((l) => dolentes.has(l.m)).flatMap((l) => l.i));
  // La columna del mig d'aquests forats i una més a cada banda: si hi són o no, ho diran els marcs
  const provades = blocs.map((b) => [
    ...b.slice(1).flatMap((x, i) => (x - b[i] > 1.55 * gm ? [(x + b[i]) / 2] : [])),
    ...(gaps.length ? [b[0] - gm, b.at(-1) + gm] : []),
  ]);
  for (const c of cols)
    if (!prin.includes(c.m) && c.i.filter((i) => !rares.has(i)).length >= Math.min(2, np)) {
      const k = lim.findIndex(([p, q]) => c.m > p && c.m < q);
      if (k >= 0) blocs[k].push(c.m);
    }
  blocs.forEach((b, k) => {
    for (const x of provades[k])
      if (x > lim[k][0] && x < lim[k][1] && !b.some((v) => Math.abs(v - x) < 2 * tol)) b.push(x);
  });
  for (const l of linies) {
    if (!dolentes.has(l.m)) continue;
    for (const i of l.i) {
      const { x, y, n } = segures[i];
      caselles.push({ x, y, linia: l.m, bloc: -1, vist: n });
    }
  }
  // Les files de cada bloc es busquen a part: a l'un i a l'altre poden anar a alçades diferents, i si la diferència és
  // petita, totes juntes sortirien repetides
  blocs.forEach((b, bi) => {
    const q = segures.filter((c, i) => !rares.has(i) && c.x > lim[bi][0] && c.x < lim[bi][1]);
    const files = grups(
      q.map((c) => c.y),
      0.6 * C,
    );
    for (const y of filesQueFalten(files.map((l) => l.m)))
      for (const x of b) caselles.push({ x, y, linia: y, bloc: bi, vist: 0 });
    for (const l of files) {
      const dins = l.i.map((i) => q[i]);
      dins.forEach((c) => caselles.push({ x: c.x, y: c.y, linia: l.m, bloc: bi, vist: c.n }));
      const y = mediana(dins.map((c) => c.y));
      for (const x of b)
        if (!dins.some((c) => Math.abs(c.x - x) < tol)) {
          const v = cl.find((c) => Math.abs(c.x - x) < tol && Math.abs(c.y - y) < tol);
          caselles.push({ x, y, linia: l.m, bloc: bi, vist: v ? v.n : 0 });
        }
    }
  });
  return { W, H, caselles, zona, ref, np, vistes, vists: cl, tancada: false, files: [] };
}
/** On podria haver-hi una fila que no s'ha vist, perquè en tots els fulls en té les caselles marcades: als forats on n'hi
    caben unes quantes de justes, i just abans i després de cada tros de files seguides. Els marcs diran si hi són. */
function filesQueFalten(Y) {
  const pas = mediana(Y.slice(1).map((y, i) => y - Y[i]));
  if (!pas) return [];
  const out = [Y[0] - pas];
  Y.forEach((y, i) => {
    const d = Y[i + 1] - y || Infinity;
    const k = Math.round(d / pas);
    if (k === 1) return;
    if (k < 8 && Math.abs(d / pas - k) < 0.3) for (let j = 1; j < k; j++) out.push(y + (j * d) / k);
    else out.push(y + pas, ...(d < Infinity ? [Y[i + 1] - pas] : []));
  });
  return out;
}
/** Es queda amb les caselles que tenen marc de debò i les agrupa per preguntes. marcs[i] = marcs mesurats a la pàgina i. */
export function tancaForma(F, marcs) {
  const n = F.caselles.length,
    s = Float64Array.from({ length: n }, (_, b) => mediana(marcs.map((m) => m[b]))),
    bo = mediana([...s].filter((_, b) => F.caselles[b].vist > 0)),
    queda = [];
  F.caselles.forEach((c, b) => {
    c.marc = s[b];
    if (c.segura || (!c.fora && s[b] > Math.max(0.05, 0.24 * bo))) queda.push(b);
  });
  const cas = queda.map((b) => F.caselles[b]),
    files = new Map();
  cas.forEach((c, i) => {
    const k = c.camp || c.bloc + '|' + c.linia;
    (files.get(k) || files.set(k, []).get(k)).push(i);
  });
  const fs = [...files.values()]
    .filter((v) => v.length >= 2 && v.length <= 10)
    .map((v) => {
      const c = cas[v[0]],
        e = c.camp && c.camp !== 'model' ? 'y' : 'x';
      return {
        i: v.sort((a, b) => cas[a][e] - cas[b][e]),
        bloc: c.bloc,
        y: c.linia,
        extra: c.bloc < 0,
        camp: c.camp,
      };
    });
  fs.sort((a, b) => a.extra - b.extra || a.bloc - b.bloc || a.y - b.y);
  const ord = fs.flatMap((f) => f.i); // índexs nous, seguits per files
  F.queda = ord.map((i) => queda[i]);
  F.caselles = ord.map((i) => cas[i]);
  let k = 0,
    num = 0;
  F.files = fs.map((f) => {
    const o = {
      ini: k,
      n: f.i.length,
      extra: f.extra,
      nom: f.extra ? '' : String(++num),
      y: f.y,
      bloc: f.bloc,
      camp: f.camp,
    };
    k += f.i.length;
    return o;
  });
  F.caselles.forEach((c, i) => {
    const f = F.files.findIndex((z) => i >= z.ini && i < z.ini + z.n);
    c.fila = f;
    c.op = i - F.files[f].ini;
  });
  F.tancada = true;
  return F;
}

// ─── Lector: pont amb el nucli en C ───────────────────────────────────
export class Lector {
  /** wasm: els bytes de lector.wasm, o el mòdul ja compilat. */
  static async crea(wasm) {
    const r = await WebAssembly.instantiate(wasm);
    return new Lector((r.instance || r).exports);
  }
  constructor(E) {
    this.E = E;
    this.f32 = (p, n) => new Float32Array(E.memory.buffer, p, n);
    this.u8 = (p, n) => new Uint8Array(E.memory.buffer, p, n);
    this.temp = 0;
    this.cap = 0;
  }
  // Compte: la memòria pot créixer aquí, i llavors les vistes demanades abans deixen de valer.
  _tmp(n) {
    if (n > this.cap) {
      this.temp = this.E.lec_grab(n);
      this.cap = n;
      if (!this.temp) throw new Error('memòria insuficient');
    }
    return this.temp;
  }
  /** Posa una imatge al nucli: Uint8Array de grisos (w·h) o de RGBA (4·w·h). */
  posa(d, w, h) {
    const p = this.E.lec_image(w, h);
    if (!p) throw new Error('memòria insuficient');
    this.w = w;
    this.h = h;
    this.px = p;
    if (d.length === w * h) this.u8(p, w * h).set(d);
    else {
      const q = this._tmp(w * h * 4);
      this.u8(q, w * h * 4).set(d);
      this.E.lec_gray(q, w * h);
    }
    this.ratlles = this.E.lec_neteja(); // ratlles verticals de l'escàner que s'han esborrat
  }
  /** Còpia en grisos de la imatge posada: així no cal tornar-la a descodificar. */
  grisos() {
    return this.u8(this.px, this.w * this.h).slice();
  }
  /** Primer cop d'ull a la imatge posada. minim: costat interior de la casella més petita, en parts de l'ample de la pàgina. */
  mira(minim = 0.0085) {
    const n = Math.max(0, this.E.lec_detect(minim)),
      a = this.f32(this.E.lec_squares(), 4 * n),
      sq = Array.from({ length: n }, (_, i) => ({
        x: a[4 * i],
        y: a[4 * i + 1],
        s: a[4 * i + 2],
        t: a[4 * i + 3],
      }));
    const mw = 280,
      mhMax = Math.ceil((this.h * mw) / this.w) + 2,
      p = this._tmp(mw * mhMax),
      mh = this.E.lec_thumb(mw, p),
      mini = { w: mw, h: mh, d: this.u8(p, mw * mh).slice() };
    const { g, costat } = n >= 3 ? grupPrincipal(sq) : { g: [], costat: 0 };
    return { w: this.w, h: this.h, sq, g, costat, gir: g.length >= 6 ? gir(g, costat) : 0, mini };
  }
  _forma(F) {
    const n = F.caselles.length,
      clau = n + (F.tancada ? 0.5 : 0);
    if (this.F === F && this.clau === clau) return;
    const b = this.f32(this.E.lec_buf(), 8 + 6 * n);
    b[0] = n;
    b[1] = F.tancada ? F.files.length : 1;
    b[2] = F.W;
    b[3] = F.H;
    F.caselles.forEach((c, i) => {
      const k = 8 + 6 * i;
      b[k] = c.x;
      b[k + 1] = c.y;
      b[k + 2] = c.fila ?? 0;
      b[k + 3] = c.op ?? 0;
      b[k + 4] = ((c.h ?? 1) * C) / 2;
      b[k + 5] = c.grup ?? 0;
    });
    if (!this.E.lec_form()) throw new Error('massa caselles');
    this.F = F;
    this.clau = clau;
  }
  /** Encaixa la pàgina posada amb la forma i en mesura les caselles. */
  llegeix(F, pag) {
    this._forma(F);
    let e = encaixa(
      F.caselles.filter((c) => c.vist > 0).map((c) => [c.x, c.y]),
      F.ref,
      F.zona,
      pag,
    );
    if (!e.ok && F.tancada && pag.g.length < 16) e = perSemblanca(F, pag);
    if (!e.ok) return { estat: e.motiu, cor: e.cor, part: e.part };
    const n = F.caselles.length,
      ps = this.E.lec_consts(1),
      t = this._tmp(n * ps * ps);
    this.f32(this.E.lec_M(), 9).set(e.m);
    const st = this.E.lec_read(),
      R = this.f32(this.E.lec_result(), 32);
    this.E.lec_ink_save(t);
    return {
      estat: st ? 'dubtos' : 'ok',
      inv: inversa(e.m),
      cor: e.cor,
      part: e.part,
      marge: e.marge,
      residu: R[1],
      marcs: this.f32(this.E.lec_frames(), n).slice(),
      desv: this.f32(this.E.lec_left(), 2 * n).slice(), // on s'ha vist cada marc respecte d'on es llegeix
      bons: this.u8(this.E.lec_fits(), n).slice(),
      escala: R[3],
      // Sense grisos: escaneig d'1 bit. Un JPEG o un canvi de mida n'hi afegeixen uns quants a les vores
      bit1: R[8] < 0.2 && R[9] < 0.005,
      tinta: this.u8(t, n * ps * ps).slice(),
    };
  }
  /** Tota la pàgina llegida, redreçada sobre la forma, de w píxels d'ample. */
  pagina(F, w) {
    const h = Math.round((w * F.H) / F.W),
      p = this._tmp(w * h);
    this.E.lec_crop(0, 0, F.W, F.H, w, h, p);
    return { w, h, d: this.u8(p, w * h).slice() };
  }
  /** Treu de les lectures provisionals les caselles que no existien. */
  compacta(F, l) {
    const q = this.E.lec_consts(1) ** 2,
      t = new Uint8Array(F.queda.length * q);
    F.queda.forEach((b, i) => t.set(l.tinta.subarray(b * q, (b + 1) * q), i * q));
    l.tinta = t;
    l.marcs = F.queda.map((b) => l.marcs[b]);
    l.bons = F.queda.map((b) => l.bons[b]);
  }
  /** Part de les caselles amb el marc al lloc previst. */
  static encaix(l) {
    let n = 0;
    for (const b of l.bons) n += b;
    return n / l.bons.length;
  }
  /** Part amb tinta d'un rectangle de la imatge de la casella b, amb els límits de 0 a 1. */
  static tinta(l, b, [x0, x1, y0, y1], llindar) {
    const ps = Math.sqrt(l.tinta.length / l.bons.length),
      [u0, u1, v0, v1] = [x0, x1, y0, y1].map((v) => Math.round(v * ps));
    let n = 0;
    for (let y = v0; y < v1; y++)
      for (let x = u0; x < u1; x++) if (l.tinta[(b * ps + y) * ps + x] > llindar) n++;
    return n / (u1 - u0) / (v1 - v0);
  }
  /** Una casella ennegrida: tota la part de dins amb tinta i, a dalt i a baix, paper. No se'n veu el marc, però segur que
      hi és. Una X o una lletra impresa no arriben a la meitat. */
  static plena(l, b) {
    return (
      Lector.tinta(l, b, [0.35, 0.65, 0.35, 0.65], 90) > 0.75 &&
      Lector.tinta(l, b, [0, 1, 0, 0.1], 60) < 0.4 &&
      Lector.tinta(l, b, [0, 1, 0.9, 1], 60) < 0.4
    );
  }
  /** Ni marc ni tinta: aquí no hi ha cap casella. Una de marcada pot no ensenyar el marc, però llavors té tinta a dins. */
  static paper(l, b) {
    return l.marcs[b] < 0.15 && Lector.tinta(l, b, [0.35, 0.65, 0.35, 0.65], 60) < 0.25;
  }
  /** Pitjor fila o columna sencera: cap translació d'una quadrícula la torna a ella mateixa, i sempre en deixa una de fora. */
  static vora(F, l) {
    const hi = Array.from(l.bons, (v, b) => v || +Lector.plena(l, b)),
      S = new Map(),
      va = (k, v) => {
        const q = S.get(k) || S.set(k, [0, 0]).get(k);
        q[0] += v;
        q[1]++;
      };
    F.caselles.forEach((c, b) => {
      if (F.files[c.fila].extra) return;
      va('f' + c.fila, hi[b]);
      va('c' + c.bloc + '|' + c.op + '|' + F.files[c.fila].n, hi[b]);
    });
    let m = 1;
    for (const [a, n] of S.values()) m = Math.min(m, a / n);
    return m;
  }
  /** La lectura d'una pàgina mal encaixada no és de fiar, per molt segura que sembli cada fila. */
  static fiable(F, l) {
    return Lector.encaix(l) >= 0.8 && Lector.vora(F, l) >= 0.5;
  }
  _tinta(l) {
    const p = this._tmp(l.tinta.length);
    this.u8(p, l.tinta.length).set(l.tinta);
    this.E.lec_ink_load(p);
  }
  /** Aprèn la tinta impresa: amb un full en blanc, o amb els mateixos fulls omplerts. */
  aprenTinta(F, lects, blanc = false) {
    this._forma(F);
    this.E.lec_learn_reset();
    for (const l of lects) {
      this._tinta(l);
      this.E.lec_learn_add();
    }
    this.E.lec_learn_end(blanc ? 1 : 0);
  }
  /** encercla = false: una casella plena i encerclada no torna a comptar (al Cangur no hi ha aquesta regla). */
  regla({ encercla }) {
    this.E.lec_regla(encercla ? 1 : 0);
  }
  /** Decisió de cada fila: { v: opció, −1 en blanc, −2 no vàlida; p; v2; p2; motiu ≠ 0 → a revisar }. */
  decideix(F, l, tau = 0.99) {
    this._forma(F);
    this._tinta(l);
    this.E.lec_decide(tau);
    const a = this.f32(this.E.lec_rows(), 6 * F.files.length),
      P = this.f32(this.E.lec_probs(), 4 * F.caselles.length);
    l.files = F.files.map((_, r) => ({
      v: a[6 * r],
      p: a[6 * r + 1],
      v2: a[6 * r + 2],
      p2: a[6 * r + 3],
      motiu: a[6 * r + 4],
    }));
    l.estats = F.caselles.map((_, b) => {
      let k = 0;
      for (let c = 1; c < 4; c++) if (P[4 * b + c] > P[4 * b + k]) k = c;
      return k;
    });
    l.probs = P.slice();
    l.boli = this.f32(this.E.lec_result(), 32)[4];
    return l;
  }
}
