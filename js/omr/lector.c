/* lector.c — Lector de marques en C pur. No cal plantilla, ni coordenades, ni marques de registre.
 *
 * Es compila a WebAssembly amb build.sh, i el mateix binari serveix per al navegador i per a Node.
 * Aquí només hi ha el que toca píxels. La geometria (quins quadrats són caselles, com s'encaixa cada
 * full amb els altres i quines caselles formen una pregunta) és a lector.js.
 *
 *   1. detect()   Troba els quadrats buits de la pàgina, de qualsevol mida i amb qualsevol gir.
 *   2. (JS)       Encaixa la constel·lació de quadrats amb la de la forma i en treu la transformació M.
 *   3. refine()   Afina l'encaix amb els marcs de TOTES les caselles, també les escrites.
 *   4. sample()   Porta cada casella a una quadrícula de 80×80 i en mesura la tinta.
 *   5. learn()    Aprèn quina tinta és impresa: la que surt al mateix lloc a la majoria de fulls.
 *   6. decide()   Classifica cada casella i aplica la regla de cada fila sumant probabilitats.
 *
 * Unitats de la forma: la mitja cara d'una casella fa sempre BH = 5,42 (els punts del full oficial).
 */
#include <stdint.h>
#include <stddef.h>

#define API __attribute__((visibility("default")))
#define MAXBOX 640
#define MAXROW 200
#define MAXOPT 10 /* opcions per fila: les xifres del 0 al 9 */
#define MAXSQ 1200
#define BH 5.42f
#define PS 80   /* mostres per costat de la casella normalitzada      */
#define UM 3.1f /* mig camp de visió, en mitges cares de casella       */
#define NF 12   /* característiques per casella                        */
#define NC 4    /* classes: 0 buida · 1 marca · 2 plena · 3 encerclada */
#define NTH 72  /* angles del desplegament polar                       */
#define NR 26   /* radis: de 1,15 a 3,02 mitges cares                  */

/* ── Memòria ─────────────────────────────────────────────────────────── */
#ifdef __wasm__
extern unsigned char __heap_base;
static size_t heap_top = 0;
static void *grab(size_t n) {
  if (!heap_top) heap_top = (size_t)&__heap_base;
  size_t p = (heap_top + 15) & ~(size_t)15;
  heap_top = p + n;
  size_t have = (size_t)__builtin_wasm_memory_size(0) << 16;
  if (heap_top > have) {
    size_t pages = (heap_top - have + 65535) >> 16;
    if (__builtin_wasm_memory_grow(0, pages) == (size_t)-1) return 0;
  }
  return (void *)p;
}
static float fsqrt(float x) { return __builtin_sqrtf(x); }
static float ffloor(float x) { return __builtin_floorf(x); }
void *memset(void *d, int c, size_t n) {
  unsigned char *p = d;
  while (n--) *p++ = (unsigned char)c;
  return d;
}
void *memcpy(void *d, const void *s, size_t n) {
  unsigned char *p = d;
  const unsigned char *q = s;
  while (n--) *p++ = *q++;
  return d;
}
#else
#include <stdlib.h>
#include <math.h>
#include <string.h>
static void *grab(size_t n) { return malloc(n); }
static float fsqrt(float x) { return sqrtf(x); }
static float ffloor(float x) { return floorf(x); }
#endif

static float fabsf_(float x) { return x < 0 ? -x : x; }
static float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
/* e^x per a x moderats: reducció a 2^k i polinomi de grau 6 (error relatiu < 1e-6) */
static float fexp(float x) {
  if (x < -80) return 0;
  if (x > 80) x = 80;
  float k = ffloor(x * 1.44269504f + .5f), r = x - k * .69314718f;
  float p =
      1 +
      r * (1 + r * (.5f + r * (.16666667f + r * (.04166667f + r * (.00833333f + r * .00138889f)))));
  union {
    float f;
    int32_t i;
  } u;
  u.i = ((int32_t)k + 127) << 23;
  return p * u.f;
}

/* ── Estat ───────────────────────────────────────────────────────────── */
static struct { /* forma: el full de respostes */
  int nbox, nrow;
  float W, H, x0, y0, x1, y1;
  float bx[MAXBOX], by[MAXBOX], bh[MAXBOX];
  int row[MAXBOX], opt[MAXBOX], grp[MAXBOX],
      ngrp; /* bh: mitja cara · grp: caselles que es mouen juntes (< 0: candidates) */
  uint8_t mask[MAXBOX][PS * PS]; /* 1 = hi ha tinta impresa a prop: no es mira */
} T;
static struct {
  uint8_t *px;
  int w, h;
  size_t cap;
  uint8_t *sm;
  int32_t *lab;
  uint32_t *sum;
  int sw, sh, f;
  size_t scap;
} I;
typedef struct {
  float h[9];
} Hom; /* forma → píxels, projectiva */
static Hom M;
static float P2x[6], P2y[6]; /* camp de correcció quadràtic                     */
static float cx[MAXBOX], cy[MAXBOX], ex[MAXBOX][2], ey[MAXBOX][2]; /* centre i eixos en px */
static float ink[MAXBOX][PS * PS], feat[MAXBOX][NF], prob[MAXBOX][NC];
static float Kblk, Wht, pen;           /* negre, blanc del paper i to del bolígraf        */
static float R[32], rowOut[MAXROW][6]; /* resum de la pàgina i resultat de cada fila      */
static float sq[MAXSQ][4];             /* quadrats trobats: x, y, costat, gruix del marc  */
static float ox_[MAXBOX], oy_[MAXBOX], os_[MAXBOX];
static float queda_[MAXBOX][2]; /* on s'ha vist el marc respecte del lloc on es llegeix, en unitats */
static uint8_t fit_[MAXBOX]; /* marc trobat on toca */

API uint8_t *lec_image(int w, int h) {
  size_t n = (size_t)w * h;
  if (n > I.cap) {
    I.px = grab(n);
    I.cap = I.px ? n : 0;
  }
  I.w = w;
  I.h = h;
  return I.px;
}
API void lec_gray(const uint8_t *rgba,
                  int n) { /* RGBA → gris (Rec. 601), sobre el búfer d'imatge */
  for (int i = 0; i < n; i++, rgba += 4)
    I.px[i] = (uint8_t)((77 * rgba[0] + 150 * rgba[1] + 29 * rgba[2] + 128) >> 8);
}
/* Un bri de brutícia al vidre de l'alimentador deixa una ratlla vertical a tota la pàgina, i la deixa al
 * mateix lloc a tots els fulls: partiria una columna sencera de caselles. Cap línia impresa no va de
 * dalt a baix del paper. Es busca, i se substitueix pel que hi ha a banda i banda. */
API int lec_neteja(void) {
  enum { MW = 6000 };
  static uint16_t c[3][MW];
  int w = I.w, h = I.h, k = w / 420 < 3 ? 3 : w / 420, fets = 0;
  if (w > MW || w < 200) return 0;
  int e1 = h / 18, e2 = h - h / 18, n[3] = {0, 0, 0};
  for (int z = 0; z < 3; z++)
    for (int x = 0; x < w; x++) c[z][x] = 0;
  for (int y = 1; y < h; y += 3) {
    int z = y < e1 ? 0 : y >= e2 ? 2 : 1;
    const uint8_t *p = I.px + (size_t)y * w;
    n[z]++;
    for (int x = k; x < w - k; x++) {
      int a = p[x - k], b = p[x + k], m = a < b ? a : b;
      c[z][x] += m - p[x] > 9;
    }
  }
  for (int x = k; x < w - k; x++) {
#define FR(X, T)                               \
  (c[0][X] > T * n[0] && c[2][X] > T * n[2] && \
   c[0][X] + c[1][X] + c[2][X] > (T + .1f) * (n[0] + n[1] + n[2]))
    if (!FR(x, .68f)) continue;
    int a = x, b = x;
    while (a > k && x - a < 2 * k && FR(a - 1, .25f)) a--;
    while (b < w - k - 1 && b - x < 2 * k && FR(b + 1, .25f)) b++;
    a--;
    b++;
    for (int y = 0; y < h; y++) {
      uint8_t *p = I.px + (size_t)y * w;
      int A = p[a - 1], B = p[b + 1], q = b - a + 2;
      for (int i = a; i <= b; i++) p[i] = (uint8_t)((A * (b + 1 - i) + B * (i - a + 1)) / q);
    }
    fets++;
    x = b + 1;
  }
  return fets;
}
API float *lec_result(void) { return R; }
API float *lec_rows(void) { return &rowOut[0][0]; }
API float *lec_probs(void) { return &prob[0][0]; }
API float *lec_feats(void) { return &feat[0][0]; }
API float *lec_squares(void) { return &sq[0][0]; }
API float *lec_frames(void) { return os_; }
API float *lec_left(void) { return queda_[0]; }
API uint8_t *lec_fits(void) { return fit_; }
API float *lec_cx(void) { return cx; }
API float *lec_cy(void) { return cy; }
API float *lec_M(void) { return M.h; }
static float buf[8 + 6 * MAXBOX];
API float *lec_buf(void) { return buf; }
/* buf: nbox, nrow, W, H, 0, 0, 0, 0, (x, y, fila, opció, mitja cara, grup) × nbox */
API int lec_form(void) {
  int n = (int)buf[0];
  if (n < 1 || n > MAXBOX || buf[1] > MAXROW) return 0;
  T.nbox = n;
  T.nrow = (int)buf[1];
  T.W = buf[2];
  T.H = buf[3];
  T.x0 = T.y0 = 1e9f;
  T.x1 = T.y1 = -1e9f;
  T.ngrp = 0;
  for (int i = 0; i < n; i++) {
    const float *b = buf + 8 + 6 * i;
    T.bx[i] = b[0];
    T.by[i] = b[1];
    T.row[i] = (int)b[2];
    T.opt[i] = (int)b[3];
    T.bh[i] = b[4] > 0 ? b[4] : BH;
    T.grp[i] = (int)b[5];
    if (T.grp[i] > T.ngrp) T.ngrp = T.grp[i];
    if (b[0] < T.x0) T.x0 = b[0];
    if (b[0] > T.x1) T.x1 = b[0];
    if (b[1] < T.y0) T.y0 = b[1];
    if (b[1] > T.y1) T.y1 = b[1];
    memset(T.mask[i], 0, PS * PS);
  }
  return n;
}

/* ── Mostreig ────────────────────────────────────────────────────────── */
static inline float bil(float x, float y) { /* bilineal; fora de la pàgina, blanc */
  if (!(x >= 0 && y >= 0 && x < I.w - 1 && y < I.h - 1)) return 255.f;
  int ix = (int)x, iy = (int)y;
  float a = x - ix, b = y - iy;
  const uint8_t *p = I.px + (size_t)iy * I.w + ix, *q = p + I.w;
  return (p[0] * (1 - a) + p[1] * a) * (1 - b) + (q[0] * (1 - a) + q[1] * a) * b;
}
/* El mateix, quatre punts de cop (SIMD). No comprova res: els quatre han de caure dins de la pàgina. */
typedef float v4f __attribute__((vector_size(16)));
typedef int32_t v4i __attribute__((vector_size(16)));
#define V4F(v) __builtin_convertvector(v, v4f)
#define V4I(v) __builtin_convertvector(v, v4i)
#define MIN4(a, b) __builtin_elementwise_min(a, b)
#define MAX4(a, b) __builtin_elementwise_max(a, b)
static inline int32_t veins(const uint8_t *p) { /* un píxel i els de la dreta, sota i en diagonal */
  uint16_t dalt, baix;
  __builtin_memcpy(&dalt, p, 2);
  __builtin_memcpy(&baix, p + I.w, 2);
  return (int32_t)(dalt | (uint32_t)baix << 16);
}
static inline v4f bil4(v4f x, v4f y) {
  v4i ix = V4I(x), iy = V4I(y), k = iy * I.w + ix;
  v4i v = {veins(I.px + k[0]), veins(I.px + k[1]), veins(I.px + k[2]), veins(I.px + k[3])};
  v4f a = x - V4F(ix), b = y - V4F(iy), p0 = V4F(v & 255), p1 = V4F(v >> 8 & 255),
      q0 = V4F(v >> 16 & 255), q1 = V4F(v >> 24 & 255), p = p0 + (p1 - p0) * a,
      q = q0 + (q1 - q0) * a;
  return p + (q - p) * b;
}
/* el rectangle de centre (x, y) i mig costat (rx, ry) és tot dins de la pàgina? */
static int a_dins(float x, float y, float rx, float ry) {
  return x - rx >= 1 && y - ry >= 1 && x + rx < I.w - 2 && y + ry < I.h - 2;
}
static void basis(float x, float y, float *g) {
  float u = 2 * x / T.W - 1, v = 2 * y / T.H - 1;
  g[0] = 1;
  g[1] = u;
  g[2] = v;
  g[3] = u * v;
  g[4] = u * u;
  g[5] = v * v;
}
static void pt2px(float x, float y, float *u, float *v) { /* camp de correcció + homografia */
  float g[6], a = 0, c = 0;
  basis(x, y, g);
  for (int i = 0; i < 6; i++) {
    a += P2x[i] * g[i];
    c += P2y[i] * g[i];
  }
  x += a;
  y += c;
  float w = M.h[6] * x + M.h[7] * y + M.h[8];
  *u = (M.h[0] * x + M.h[1] * y + M.h[2]) / w;
  *v = (M.h[3] * x + M.h[4] * y + M.h[5]) / w;
}
/* resol A·x = b (n ≤ 8) per Gauss amb pivotació parcial; 0 si és singular */
static int solve(float *A, float *b, int n) {
  for (int i = 0; i < n; i++) {
    int p = i;
    for (int r = i + 1; r < n; r++)
      if (fabsf_(A[r * n + i]) > fabsf_(A[p * n + i])) p = r;
    if (fabsf_(A[p * n + i]) < 1e-12f) return 0;
    if (p != i) {
      for (int c = 0; c < n; c++) {
        float t = A[i * n + c];
        A[i * n + c] = A[p * n + c];
        A[p * n + c] = t;
      }
      float t = b[i];
      b[i] = b[p];
      b[p] = t;
    }
    for (int r = i + 1; r < n; r++) {
      float f = A[r * n + i] / A[i * n + i];
      for (int c = i; c < n; c++) A[r * n + c] -= f * A[i * n + c];
      b[r] -= f * b[i];
    }
  }
  for (int i = n - 1; i >= 0; i--) {
    for (int c = i + 1; c < n; c++) b[i] -= A[i * n + c] * b[c];
    b[i] /= A[i * n + i];
  }
  return 1;
}

static void sortf(float *v, int n) { /* Shell: prou per a n ≤ 4096 */
  for (int g = n / 2; g > 0; g = g == 2 ? 1 : (int)(g / 2.2f))
    for (int i = g; i < n; i++) {
      float t = v[i];
      int j = i;
      for (; j >= g && v[j - g] > t; j -= g) v[j] = v[j - g];
      v[j] = t;
    }
}

/* ── 1. Quadrats buits ───────────────────────────────────────────────── */
static int32_t find_(int32_t *p, int32_t a) {
  while (p[a] != a) {
    p[a] = p[p[a]];
    a = p[a];
  }
  return a;
}

/* Una casella buida és una regió clara tancada per un marc: es busquen components connexes
 * clares amb forma de quadrat. Els moments d'inèrcia fan que el gir no hi compti:
 *   àrea / (12·√det Σ) = 1 per a un quadrat, i el punt més llunyà és a 0,707·√àrea del centre
 *   (0,564 en un cercle, com l'interior d'una «o»). */
API int lec_detect(
    float minim) { /* minim: costat interior més petit, en parts del costat curt de la pàgina */
  int mn = I.w < I.h ? I.w : I.h, f = mn / 1000;
  if (f < 1) f = 1;
  int w = I.w / f, h = I.h / f, W1 = w + 1;
  size_t n = (size_t)w * h;
  if (n > I.scap) {
    I.sm = grab(n);
    I.lab = grab(n * 4);
    I.sum = grab((n + w + h + 1) * 4);
    I.scap = n;
    if (!I.sm || !I.lab || !I.sum) {
      I.scap = 0;
      return -1;
    }
  }
  I.sw = w;
  I.sh = h;
  I.f = f;
  uint8_t *s = I.sm;
  int32_t *L = I.lab;
  uint32_t *S = I.sum;
  for (int y = 0; y < h; y++)
    for (int x = 0; x < w; x++) {
      unsigned a = 0;
      for (int j = 0; j < f; j++) {
        const uint8_t *p = I.px + (size_t)(y * f + j) * I.w + x * f;
        for (int i = 0; i < f; i++) a += p[i];
      }
      s[y * w + x] = (uint8_t)(a / (f * f));
    }
  for (int x = 0; x <= w; x++) S[x] = 0;
  for (int y = 0; y < h; y++) {
    uint32_t r = 0;
    S[(y + 1) * W1] = 0;
    for (int x = 0; x < w; x++) {
      r += s[y * w + x];
      S[(y + 1) * W1 + x + 1] = S[y * W1 + x + 1] + r;
    }
  }
  int k = (w < h ? w : h) / 36;
  for (int y = 0; y < h; y++)
    for (int x = 0; x < w; x++) { /* llindar local: fosc si no arriba al 82 % del voltant */
      int x0 = x - k < 0 ? 0 : x - k, x1 = x + k >= w ? w : x + k + 1, y0 = y - k < 0 ? 0 : y - k,
          y1 = y + k >= h ? h : y + k + 1, i = y * w + x;
      float mean = (float)(S[y1 * W1 + x1] - S[y0 * W1 + x1] - S[y1 * W1 + x0] + S[y0 * W1 + x0]) /
                   ((x1 - x0) * (y1 - y0));
      if (s[i] < .82f * mean) {
        L[i] = -1;
        continue;
      }
      int32_t r = i;
      L[i] = i;
      if (x && L[i - 1] >= 0) {
        r = find_(L, i - 1);
        L[i] = r;
      }
      if (y && L[i - w] >= 0) {
        int32_t q = find_(L, i - w);
        if (q != r) {
          if (q < r) L[r] = q;
          else L[q] = r;
        }
      }
    }
  enum { SL = 6000 };
  static float m0[SL], mx[SL], my[SL], mxx[SL], myy[SL], mxy[SL], rm[SL];
  static int32_t root[SL];
  int ns = 0, out = 0;
  float lo = (minim > 0 ? minim : .0085f) * mn / f, hi = .055f * mn / f;
  for (size_t i = 0; i < n; i++) S[i] = 0;
  for (size_t i = 0; i < n; i++)
    if (L[i] >= 0) {
      L[i] = find_(L, L[i]);
      S[L[i]]++;
    }
  for (size_t i = 0; i < n; i++)
    if (L[i] == (int32_t)i) {
      float a = (float)S[i];
      if (a >= lo * lo && a <= hi * hi && ns < SL) {
        root[ns] = (int32_t)i;
        m0[ns] = mx[ns] = my[ns] = mxx[ns] = myy[ns] = mxy[ns] = rm[ns] = 0;
        S[i] = 0x80000000u | (uint32_t)ns++;
      } else S[i] = 0;
    }
  for (int pass = 0; pass < 2; pass++) {
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++) {
        int32_t l = L[y * w + x];
        if (l < 0 || !(S[l] & 0x80000000u)) continue;
        int c = S[l] & 0xFFFF;
        float dx = (float)(x - root[c] % w), dy = (float)(y - root[c] / w);
        if (!pass) {
          m0[c]++;
          mx[c] += dx;
          my[c] += dy;
          mxx[c] += dx * dx;
          myy[c] += dy * dy;
          mxy[c] += dx * dy;
        } else {
          dx -= mx[c];
          dy -= my[c];
          float d = dx * dx + dy * dy;
          if (d > rm[c]) rm[c] = d;
        }
      }
    if (!pass)
      for (int c = 0; c < ns; c++) {
        mx[c] /= m0[c];
        my[c] /= m0[c];
      }
  }
  for (int c = 0; c < ns && out < MAXSQ; c++) {
    float a = m0[c], ux = mx[c], uy = my[c], vx = mxx[c] / a - ux * ux + 1 / 12.f,
          vy = myy[c] / a - uy * uy + 1 / 12.f, vxy = mxy[c] / a - ux * uy;
    float det = vx * vy - vxy * vxy;
    if (det <= 0) continue;
    float q = a / (12 * fsqrt(det)), tr = vx + vy, dd = tr * tr / 4 - det,
          d = dd > 0 ? fsqrt(dd) : 0, ecc = (tr / 2 + d) / (tr / 2 - d + 1e-6f), side = fsqrt(a);
    if (q < .90f || q > 1.10f || ecc > 1.40f || (fsqrt(rm[c]) + .5f) / side < .635f) continue;
    float X = root[c] % w + ux, Y = root[c] / w + uy;
    int t = 0, m = 0; /* gruix del marc cap als quatre costats */
    for (int z = 0; z < 4; z++) {
      int p = 0, g = 0;
      for (; p < side; p++) {
        int xx = (int)(X +
                       (z == 0   ? p
                        : z == 1 ? -p
                                 : 0) +
                       .5f),
            yy = (int)(Y +
                       (z == 2   ? p
                        : z == 3 ? -p
                                 : 0) +
                       .5f);
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) break;
        if (L[yy * w + xx] < 0) g++;
        else if (g) break;
      }
      if (g && p < side) {
        t += g;
        m++;
      }
    }
    sq[out][0] = (X + .5f) * f - .5f;
    sq[out][1] = (Y + .5f) * f - .5f;
    sq[out][2] = side * f;
    sq[out][3] = m ? (float)t / m * f : 0;
    out++;
  }
  return out;
}
/* Miniatura de la pàgina, per comprovar que l'imprès coincideix (i si el full va del revés) */
API int lec_thumb(int tw, uint8_t *o) {
  int th = (int)((float)I.h * tw / I.w + .5f);
  for (int y = 0; y < th; y++)
    for (int x = 0; x < tw; x++) {
      int x0 = (int)((float)x * I.w / tw), x1 = (int)((float)(x + 1) * I.w / tw),
          y0 = (int)((float)y * I.h / th), y1 = (int)((float)(y + 1) * I.h / th);
      unsigned a = 0, k = 0;
      for (int j = y0; j < y1 && j < I.h; j += 2)
        for (int i = x0; i < x1 && i < I.w; i += 2) {
          a += I.px[(size_t)j * I.w + i];
          k++;
        }
      o[y * tw + x] = k ? (uint8_t)(a / k) : 255;
    }
  return th;
}
API uint8_t *lec_grab(int n) { return grab(n); }

/* ── 2. Encaix fi amb els marcs de les caselles ──────────────────────── */
static float lx[MAXBOX],
    ly[MAXBOX]; /* deformació local que el camp quadràtic no recull: el paper no avança mai del tot regular */
/* punts per on passa el marc de la casella b, relatius al centre: 9 per costat, en grups de quatre */
static struct {
  int b;
  float rx, ry;
  v4f x[3][9], y[3][9]; /* sobre el marc, una mica cap endins i una mica cap enfora */
} marc = {.b = -1};
static void axes(int b) {
  float x0, y0, x1, y1, X = T.bx[b] + lx[b], Y = T.by[b] + ly[b], h = T.bh[b];
  pt2px(X, Y, &cx[b], &cy[b]);
  pt2px(X - h, Y, &x0, &y0);
  pt2px(X + h, Y, &x1, &y1);
  ex[b][0] = (x1 - x0) / 2;
  ex[b][1] = (y1 - y0) / 2;
  pt2px(X, Y - h, &x0, &y0);
  pt2px(X, Y + h, &x1, &y1);
  ey[b][0] = (x1 - x0) / 2;
  ey[b][1] = (y1 - y0) / 2;
  if (b == marc.b) marc.b = -1;
}
/* negre i blanc de la zona de caselles: percentils d'una mostra regular */
static void levels(void) {
  uint32_t h[256] = {0}, n = 0, a = 0;
  float m = 6 * BH;
  for (int j = 0; j < 420; j++)
    for (int i = 0; i < 420; i++) {
      float x, y;
      pt2px(T.x0 - m + (T.x1 - T.x0 + 2 * m) * i / 419, T.y0 - m + (T.y1 - T.y0 + 2 * m) * j / 419,
            &x, &y);
      int X = (int)(x + .5f), Y = (int)(y + .5f);
      if (X < 0 || Y < 0 || X >= I.w || Y >= I.h) continue;
      h[I.px[(size_t)Y * I.w + X]]++;
      n++;
    }
  int g = 255;
  for (; g > 0; g--) {
    a += h[g];
    if (a * 4 > n) break;
  }
  Wht = (float)g;
  a = 0;
  for (g = 0; g < 255; g++) {
    a += h[g];
    if (a * 400 > n) break;
  }
  Kblk = (float)g;
  if (Wht - Kblk < 40) Kblk = Wht - 40;
}
static void prepara_marc(int b) {
  static const float RADI[3] = {1.f, .78f, 1.22f};
  marc.b = b;
  marc.rx = marc.ry = 0;
  for (int k = 0; k < 3; k++)
    for (int i = 0; i < 36; i++) {
      int side = i / 9;
      float t = -.8f + .2f * (i % 9), r = side & 1 ? RADI[k] : -RADI[k], u = side < 2 ? t : r,
            v = side < 2 ? r : t, x = u * ex[b][0] + v * ey[b][0], y = u * ex[b][1] + v * ey[b][1];
      marc.x[k][i / 4][i % 4] = x;
      marc.y[k][i / 4][i % 4] = y;
      if (fabsf_(x) > marc.rx) marc.rx = fabsf_(x);
      if (fabsf_(y) > marc.ry) marc.ry = fabsf_(y);
    }
}
/* Contrast d'una línia fina i fosca al llarg del marc, desplaçat (ox, oy) píxels: tinta al marc menys tinta
 * a banda i banda. És el que més temps s'emporta de tot el lector, i per això plega tan bon punt ja no pot
 * passar de «supera» (i llavors torna -1). */
static float frame_score(int b, float ox, float oy, float supera) {
  if (marc.b != b) prepara_marc(b);
  float X = cx[b] + ox, Y = cy[b] + oy, inv = 1.f / (Wht - Kblk), s = 0;
  int dins = a_dins(X, Y, marc.rx, marc.ry);
  for (int i = 0; i < 9; i++) {
    v4f g[3];
    for (int k = 0; k < 3; k++) {
      v4f x = marc.x[k][i] + X, y = marc.y[k][i] + Y;
      if (dins)
        g[k] = bil4(x, y);
      else
        for (int j = 0; j < 4; j++) g[k][j] = bil(x[j], y[j]);
    }
    v4f c = (MIN4(g[1], g[2]) - g[0]) * inv;
    c = MIN4(MAX4(c, (v4f){} - .2f), (v4f){} + .8f);
    s += c[0] + c[1] + c[2] + c[3];
    if (s + .8f * (32 - 4 * i) < 36 * supera) return -1;
  }
  return s / 36;
}
static float refine(float range, float step_px, float *inl,
                    int tots) { /* tots = 0: només les caselles del grup 0 */
  int n = T.nbox;
  static float dx[MAXBOX], dy[MAXBOX], w[MAXBOX], res[MAXBOX], tmp[MAXBOX];
  for (int b = 0; b < n; b++) {
    axes(b);
    if (!tots && T.grp[b]) {
      ox_[b] = oy_[b] = os_[b] = dx[b] = dy[b] = w[b] = 0;
      continue;
    }
    /* Una casella que ningú no ha deixat buida s'ha deduït, no vist: es busca més lluny i no mou les altres */
    int deduida = T.grp[b] < 0;
    float J = fsqrt(ex[b][0] * ex[b][0] + ex[b][1] * ex[b][1]) / T.bh[b], best = -1, ux = 0, uy = 0,
          r = (deduida && range < 2.4f ? 2.4f : range) * J, st = .42f * J;
    if (st < step_px) st = step_px;
    int K = (int)(r / st + .5f);
    if (K < 1) K = 1;
    if (K > 14) K = 14;
    st = r / K; /* cerca gruixuda i, al voltant del millor, dues de més fines */
    for (int j = -K; j <= K; j++)
      for (int i = -K; i <= K; i++) {
        float lluny = 1e-4f * (i * i + j * j) / (K * K + 1),
              s = frame_score(b, i * st, j * st, best + lluny) - lluny;
        if (s > best) {
          best = s;
          ux = i * st;
          uy = j * st;
        }
      }
    for (int z = 0; z < 2; z++) {
      float cx0 = ux, cy0 = uy;
      st *= .5f;
      if (st < .22f) break;
      for (int j = -1; j <= 1; j++)
        for (int i = -1; i <= 1; i++)
          if (i || j) {
            float s = frame_score(b, cx0 + i * st, cy0 + j * st, best);
            if (s > best) {
              best = s;
              ux = cx0 + i * st;
              uy = cy0 + j * st;
            }
          }
    }
    ox_[b] = ux;
    oy_[b] = uy;
    os_[b] = best > 0 ? best : 0;
    float det = ex[b][0] * ey[b][1] - ex[b][1] * ey[b][0]; /* px → unitats, amb els eixos locals */
    dx[b] = T.bh[b] * (ey[b][1] * ux - ey[b][0] * uy) / det;
    dy[b] = T.bh[b] * (-ex[b][1] * ux + ex[b][0] * uy) / det;
    w[b] = deduida ? 0 : os_[b] * os_[b];
  }
  float qx[6] = {0}, qy[6] = {0}, sig = 1;
  for (int it = 0; it < 6; it++) { /* mínims quadrats reponderats (Tukey) */
    float A[36], B[36], vx[6], vy[6], g[6];
    for (int i = 0; i < 36; i++) A[i] = 0;
    for (int i = 0; i < 6; i++) vx[i] = vy[i] = 0;
    for (int i = 0; i < n; i++) {
      float ww = w[i];
      basis(T.bx[i], T.by[i], g);
      if (it) {
        float t = res[i] / (4.685f * sig);
        ww *= t < 1 ? (1 - t * t) * (1 - t * t) : 0;
      }
      for (int p = 0; p < 6; p++) {
        for (int q = 0; q < 6; q++) A[p * 6 + q] += ww * g[p] * g[q];
        vx[p] += ww * g[p] * dx[i];
        vy[p] += ww * g[p] * dy[i];
      }
    }
    for (int p = 0; p < 6; p++)
      A[p * 6 + p] += 1e-4f + (p >= 3 ? 2e-2f : p ? 2e-3f : 0); /* regularització suau */
    for (int i = 0; i < 36; i++) B[i] = A[i];
    if (!solve(A, vx, 6) || !solve(B, vy, 6)) break;
    for (int i = 0; i < 6; i++) {
      qx[i] = vx[i];
      qy[i] = vy[i];
    }
    for (int i = 0; i < n; i++) {
      float ax = -dx[i], ay = -dy[i];
      basis(T.bx[i], T.by[i], g);
      for (int p = 0; p < 6; p++) {
        ax += qx[p] * g[p];
        ay += qy[p] * g[p];
      }
      tmp[i] = res[i] = fsqrt(ax * ax + ay * ay);
    }
    sortf(tmp, n);
    sig = 1.4826f * tmp[n / 2];
    if (sig < .06f) sig = .06f;
  }
  for (int i = 0; i < 6; i++) {
    P2x[i] += qx[i];
    P2y[i] += qy[i];
  }
  static float rx[MAXBOX], ry[MAXBOX], gx[MAXBOX], gy[MAXBOX];
  for (int i = 0; i < n; i++) {
    float g[6];
    rx[i] = dx[i];
    ry[i] = dy[i];
    basis(T.bx[i], T.by[i], g);
    for (int p = 0; p < 6; p++) {
      rx[i] -= qx[p] * g[p];
      ry[i] -= qy[p] * g[p];
    }
  }
  for (int b = 0; b < n;
       b++) { /* el que queda, suavitzat entre les caselles de la mateixa altura */
    float sx = 0, sy = 0, sw = .35f;
    for (int i = 0; i < n; i++) {
      float ax = (T.bx[i] - T.bx[b]) / 130, ay = (T.by[i] - T.by[b]) / 24, q = ax * ax + ay * ay,
            t = (rx[i] * rx[i] + ry[i] * ry[i]) / 6.25f;
      if (q > 9 || t >= 1 || os_[i] < .12f) continue;
      float ww = w[i] * (1 - t) * (1 - t) / (1 + q * (1 + q * .5f));
      sx += ww * rx[i];
      sy += ww * ry[i];
      sw += ww;
    }
    gx[b] = sx / sw;
    gy[b] = sy / sw;
  }
  for (int b = 0; b < n; b++) {
    lx[b] += gx[b];
    ly[b] += gy[b];
    float ax = rx[b] - gx[b], ay = ry[b] - gy[b];
    queda_[b][0] = ax;
    queda_[b][1] = ay;
    res[b] = fsqrt(ax * ax + ay * ay);
  }
  float s2 = 0;
  int k = 0;
  for (int i = 0; i < n; i++) {
    fit_[i] = res[i] < .8f && os_[i] > .05f;
    if (fit_[i]) {
      s2 += res[i] * res[i];
      k++;
    }
  }
  *inl = (float)k / n;
  return k ? fsqrt(s2 / k) : 99;
}

/* La correcció quadràtica surt de les preguntes. Més amunt i més avall seria extrapolar-la, i un error
 * petit s'hi multiplica: als altres grups se'ls dona la correcció de la vora de les preguntes. */
static void frena_extrapolacio(void) {
  float y0 = 1e9f, y1 = -1e9f, g[6], q[6];
  for (int b = 0; b < T.nbox; b++)
    if (!T.grp[b]) {
      if (T.by[b] < y0) y0 = T.by[b];
      if (T.by[b] > y1) y1 = T.by[b];
    }
  for (int b = 0; b < T.nbox; b++) {
    if (!T.grp[b]) continue;
    basis(T.bx[b], T.by[b], g);
    basis(T.bx[b], clampf(T.by[b], y0, y1), q);
    for (int i = 0; i < 6; i++) {
      lx[b] += P2x[i] * (q[i] - g[i]);
      ly[b] += P2y[i] * (q[i] - g[i]);
    }
  }
}
/* Un grup de caselles lluny de les altres (la identificació, a dalt del full) pot quedar uns quants
 * punts fora de lloc: el paper no avança igual. Es busca el desplaçament comú a tot el grup, que no
 * enganya: les caselles tenen separacions diferents i només n'hi ha un que les fa coincidir totes. Cada
 * casella es pot apartar una mica del comú (TOL), perquè la zona també pot haver sortit estirada.
 *
 * 1. Els marcs es miren en una graella de PAS unitats, i cada desplaçament suma els de totes les caselles.
 * 2. Un marc és més prim que la graella i s'hi pot escapar: els millors desplaçaments es tornen a puntuar
 *    afinant casella per casella, i guanya el que en fa coincidir més. */
enum { MG = 40, TOL = 3, KY = 24 + TOL, KX = 10 + TOL, NY = 2 * KY + 1, NX = 2 * KX + 1 };
static const float PAS = .6f, LLUNY = .008f; /* LLUNY: càstig per apartar-se del desplaçament comú */
static float marc_a(int b, float dx, float dy, float supera) { /* dx, dy en unitats de la forma */
  float h = 1 / T.bh[b];
  dx *= h;
  dy *= h;
  return frame_score(b, dx * ex[b][0] + dy * ey[b][0], dx * ex[b][1] + dy * ey[b][1], supera);
}
static void alinea(int g, float rx, float ry) {
  static float S[MG][NY][NX], total[NY][NX], h[NY][NX];
  int ky = (int)(ry / PAS + .5f) + TOL, kx = (int)(rx / PAS + .5f) + TOL, n = 0, id[MG];
  if (ky > KY) ky = KY;
  if (kx > KX) kx = KX;
  memset(total, 0, sizeof total);
  for (int b = 0; b < T.nbox && n < MG; b++) {
    if (T.grp[b] != g) continue;
    axes(b);
    for (int j = 0; j <= 2 * ky; j++)
      for (int i = 0; i <= 2 * kx; i++) S[n][j][i] = marc_a(b, (i - kx) * PAS, (j - ky) * PAS, -1);
    /* el millor lloc a menys de TOL passos, en dues passades: horitzontal i vertical */
    for (int j = 0; j <= 2 * ky; j++)
      for (int i = TOL; i <= 2 * kx - TOL; i++) {
        float m = -1;
        for (int d = -TOL; d <= TOL; d++) {
          float v = S[n][j][i + d] - LLUNY * (d * d);
          if (v > m) m = v;
        }
        h[j][i] = m;
      }
    for (int j = TOL; j <= 2 * ky - TOL; j++)
      for (int i = TOL; i <= 2 * kx - TOL; i++) {
        float m = -1;
        for (int d = -TOL; d <= TOL; d++) {
          float v = h[j + d][i] - LLUNY * (d * d);
          if (v > m) m = v;
        }
        total[j][i] += m;
      }
    id[n++] = b;
  }
  if (!n) return;
  float best = -1e9f, bx = 0, by = 0;
  for (int t = 0; t < 6; t++) {
    int mj = TOL, mi = TOL;
    float m = -1e9f;
    for (int j = TOL; j <= 2 * ky - TOL; j++)
      for (int i = TOL; i <= 2 * kx - TOL; i++)
        if (total[j][i] > m) m = total[j][i], mj = j, mi = i;
    if (m < -1e8f) break;
    float dx = (mi - kx) * PAS, dy = (mj - ky) * PAS, suma = 0;
    for (int k = 0; k < n; k++) {
      float v = -1, x = 0, y = 0;
      for (int j = mj - TOL; j <= mj + TOL; j++)
        for (int i = mi - TOL; i <= mi + TOL; i++) {
          float q = S[k][j][i] - LLUNY * ((j - mj) * (j - mj) + (i - mi) * (i - mi));
          if (q > v) v = q, x = (i - kx) * PAS, y = (j - ky) * PAS;
        }
      float fi = marc_a(id[k], x, y, -1);
      for (float pas = PAS / 2; pas > .1f; pas /= 2) {
        float x0 = x, y0 = y;
        for (int j = -1; j <= 1; j++)
          for (int i = -1; i <= 1; i++) {
            float q = marc_a(id[k], x0 + i * pas, y0 + j * pas, fi);
            if (q > fi) fi = q, x = x0 + i * pas, y = y0 + j * pas;
          }
      }
      suma += fi;
    }
    suma = suma / n - 6e-5f * (dx * dx + dy * dy);
    if (suma > best) best = suma, bx = dx, by = dy;
    for (int j = mj - 5; j <= mj + 5; j++)
      for (int i = mi - 5; i <= mi + 5; i++)
        if (j >= 0 && j < NY && i >= 0 && i < NX) total[j][i] = -1e9f;
  }
  if (g == 1) R[10] = bx, R[11] = by, R[12] = best;
  for (int b = 0; b < T.nbox; b++) {
    int q = T.grp[b] < 0 ? -T.grp[b] : T.grp[b];
    if (q == g) {
      lx[b] += bx;
      ly[b] += by;
    } else if (q > g) {
      lx[b] += .6f * bx;
      ly[b] += .6f * by;
    }
  }
}

/* ── 3. Caselles normalitzades i característiques ────────────────────── */
static void sample(int b) {
  axes(b);
  float d = 2 * UM / PS;
  uint32_t hist[256] = {0};
  static float g[PS * PS];
  int dins = a_dins(cx[b], cy[b], UM * (fabsf_(ex[b][0]) + fabsf_(ey[b][0])),
                    UM * (fabsf_(ex[b][1]) + fabsf_(ey[b][1])));
  const v4f DU = {.25f, .75f, .25f, .75f}, DV = {.25f, .25f, .75f, .75f};
  for (int j = 0; j < PS; j++)
    for (int i = 0; i < PS; i++) { /* mitjana de quatre punts */
      v4f u = (DU + (float)i) * d - UM, v = (DV + (float)j) * d - UM, t,
          x = u * ex[b][0] + v * ey[b][0] + cx[b], y = u * ex[b][1] + v * ey[b][1] + cy[b];
      if (dins)
        t = bil4(x, y);
      else
        for (int q = 0; q < 4; q++) t[q] = bil(x[q], y[q]);
      float s = (t[0] + t[1] + t[2] + t[3]) * .25f;
      g[j * PS + i] = s;
      hist[(int)s]++;
    }
  uint32_t acc = 0;
  float wl = Wht;
  for (int k = 255; k >= 0; k--) {
    acc += hist[k];
    if (acc * 100 > (uint32_t)PS * PS * 10) {
      wl = (float)k;
      break;
    }
  }
  float inv = 1.f / (wl - Kblk > 40 ? wl - Kblk : 40);
  for (int i = 0; i < PS * PS; i++) ink[b][i] = clampf((wl - g[i]) * inv, 0, 1.2f);
}
static float uu(int i) { return -UM + (i + .5f) * 2 * UM / PS; }
static int16_t polar[NTH][NR];
static int polReady = 0;
static const float RMIN = 1.15f, RSTEP = .075f;
static void polar_table(void) { /* índex de mostra per a cada (angle, radi) */
  float c = 1, sn = 0;
  const float cd = .99619470f, sd = .08715574f; /* cos i sin de 5° */
  for (int t = 0; t < NTH; t++) {
    for (int r = 0; r < NR; r++) {
      float R0 = RMIN + r * RSTEP;
      int i = (int)ffloor((R0 * c + UM) * PS / (2 * UM)),
          j = (int)ffloor((R0 * sn + UM) * PS / (2 * UM));
      polar[t][r] = (i < 0 || j < 0 || i >= PS || j >= PS) ? -1 : (int16_t)(j * PS + i);
    }
    float cn = c * cd - sn * sd;
    sn = sn * cd + c * sd;
    c = cn;
  }
  polReady = 1;
}
/* Cerca un traç tancat al voltant de la casella: camí r(θ) que suma més tinta amb |Δr| ≤ 1 pas
 * per cada 5° (programació dinàmica, dues voltes perquè principi i final coincideixin). */
static void ring(int b, const uint8_t *bw, float *f) {
  static int8_t v[NTH][NR];
  static float D[2][NR];
  static int8_t from[2 * NTH][NR];
  const uint8_t *mk = T.mask[b];
  for (int t = 0; t < NTH; t++)
    for (int r = 0; r < NR; r++) {
      int k = polar[t][r];
      v[t][r] = k < 0 || mk[k] ? -1 : (int8_t)bw[k];
    }
  for (int r = 0; r < NR; r++) D[0][r] = 0;
  for (int s = 0; s < 2 * NTH; s++) {
    int t = s % NTH;
    float *p = D[s & 1], *q = D[(s + 1) & 1];
    for (int r = 0; r < NR; r++) {
      float m = p[r];
      int8_t g = 0;
      if (r && p[r - 1] - .12f > m) {
        m = p[r - 1] - .12f;
        g = -1;
      }
      if (r + 1 < NR && p[r + 1] - .12f > m) {
        m = p[r + 1] - .12f;
        g = 1;
      }
      q[r] = m + (v[t][r] < 0 ? .45f : v[t][r]);
      from[s][r] = g;
    }
  }
  int r = 0;
  for (int k = 1; k < NR; k++)
    if (D[0][k] > D[0][r]) r = k;
  int obs = 0, on = 0, gap = 0, gobs = 0, run = 0, best = 0, miss = 0;
  float sr = 0, srr = 0;
  for (int s = 2 * NTH - 1; s >= NTH; s--) {
    int t = s % NTH;
    if (v[t][r] >= 0) {
      obs++;
      on += v[t][r];
      if (v[t][r]) {
        run++;
        miss = 0;
        if (run > best) best = run;
      } else if (++miss > 2) {
        run = 0;
        miss = 0;
      }
      if (v[t][r]) { /* hi ha blanc entre el farciment i el traç? */
        int w = 0, seen = 0;
        for (int k = r - 1; k >= 0 && r - k <= 12; k--)
          if (v[t][k] >= 0) {
            seen++;
            if (!v[t][k]) w++;
          }
        if (seen > 1) {
          gobs++;
          gap += w >= 2;
        }
      }
    }
    float R0 = RMIN + r * RSTEP;
    sr += R0;
    srr += R0 * R0;
    r += from[s][r];
    if (r < 0) r = 0;
    if (r >= NR) r = NR - 1;
  }
  f[6] = (float)on / NTH;    /* part de la volta amb tinta vista           */
  f[7] = (float)gap / NTH;   /* part de la volta amb blanc entremig        */
  f[10] = (float)best / NTH; /* tram continu més llarg                     */
  f[11] = sr / NTH;          /* radi mitjà                                 */
  (void)srr;
}

static void features(int b, float th) {
  const float IN = .80f;
  const float *p = ink[b];
  const uint8_t *mk = T.mask[b];
  float *f = feat[b];
  int n = 0, on = 0, tri[4] = {0}, trn[4] = {0}, dg = 0, dn = 0;
  float sum = 0, top = 0;
  static uint8_t bw[PS][PS];
  static float dist[PS][PS];
  float vals[24];
  int nv = 0;
  for (int j = 0; j < PS; j++)
    for (int i = 0; i < PS; i++) {
      float u = uu(i), v = uu(j), au = fabsf_(u), av = fabsf_(v);
      int k = j * PS + i;
      bw[j][i] = p[k] > th;
      if (au > IN || av > IN) continue;
      n++;
      sum += p[k];
      on += bw[j][i];
      int q = au > av ? (u > 0 ? 0 : 1) : (v > 0 ? 2 : 3);
      float rr = au > av ? au : av, off = au > av ? au - av : av - au;
      if (rr > .30f && off > .22f) {
        trn[q]++;
        tri[q] += bw[j][i];
      } /* triangles que una X deixa buits */
      if (off < .22f) {
        dn++;
        dg += bw[j][i];
      }
      if (nv < 24) vals[nv++] = p[k];
      else {
        int m = 0;
        for (int z = 1; z < 24; z++)
          if (vals[z] < vals[m]) m = z;
        if (p[k] > vals[m]) vals[m] = p[k];
      }
    }
  for (int z = 0; z < nv; z++) top += vals[z];
  top /= nv ? nv : 1; /* tinta dels 24 punts més foscos */
  float tmin = 1, tavg = 0;
  for (int q = 0; q < 4; q++) {
    float c = trn[q] ? (float)tri[q] / trn[q] : 0;
    tavg += c / 4;
    if (c < tmin) tmin = c;
  }
  /* forat més gran: transformada de distància 3-4 dins del requadre interior */
  int lo = (int)((UM - IN) * PS / (2 * UM)), hi = PS - 1 - lo;
  float hole = 0;
  for (int j = lo; j <= hi; j++)
    for (int i = lo; i <= hi; i++) {
      float d = bw[j][i] ? 0 : 1e3f,
            e = (float)((i - lo < hi - i ? i - lo : hi - i) < (j - lo < hi - j ? j - lo : hi - j)
                            ? (i - lo < hi - i ? i - lo : hi - i)
                            : (j - lo < hi - j ? j - lo : hi - j)) +
                1;
      if (!bw[j][i]) {
        if (e < d) d = e;
        if (j > lo) {
          float t = dist[j - 1][i] + 1;
          if (t < d) d = t;
          if (i > lo) {
            t = dist[j - 1][i - 1] + 1.3333f;
            if (t < d) d = t;
          }
          if (i < hi) {
            t = dist[j - 1][i + 1] + 1.3333f;
            if (t < d) d = t;
          }
        }
        if (i > lo) {
          float t = dist[j][i - 1] + 1;
          if (t < d) d = t;
        }
      }
      dist[j][i] = d;
    }
  for (int j = hi; j >= lo; j--)
    for (int i = hi; i >= lo; i--) {
      float d = dist[j][i];
      if (j < hi) {
        float t = dist[j + 1][i] + 1;
        if (t < d) d = t;
        if (i > lo) {
          t = dist[j + 1][i - 1] + 1.3333f;
          if (t < d) d = t;
        }
        if (i < hi) {
          t = dist[j + 1][i + 1] + 1.3333f;
          if (t < d) d = t;
        }
      }
      if (i < hi) {
        float t = dist[j][i + 1] + 1;
        if (t < d) d = t;
      }
      dist[j][i] = d;
      if (d > hole) hole = d;
    }
  int out = 0, outn = 0; /* tinta de més just per fora del marc */
  for (int j = 0; j < PS; j++)
    for (int i = 0; i < PS; i++) {
      int k = j * PS + i;
      if (mk[k]) continue;
      float u = fabsf_(uu(i)), v = fabsf_(uu(j)), m = u > v ? u : v;
      if (m < 1.14f || m > 1.7f) continue;
      outn++;
      out += bw[j][i];
    }
  ring(b, &bw[0][0], f);
  f[0] = (float)on / n;                /* cobertura interior                         */
  f[1] = sum / n;                      /* tinta mitjana interior                     */
  f[2] = hole / ((hi - lo + 1) * .5f); /* radi del forat blanc més gran (1 = buida)  */
  f[3] = tmin;                         /* triangle més buit dels quatre              */
  f[4] = tavg;                         /* mitjana dels quatre triangles              */
  f[5] = dn ? (float)dg / dn : 0;      /* cobertura de les diagonals                 */
  f[8] = top;                          /* foscor del traç                            */
  f[9] = outn ? (float)out / outn : 0; /* tinta exterior                             */
}

/* ── 4. Tinta impresa ────────────────────────────────────────────────── */
/* Dins d'una casella no hi ha res imprès, i el marc se sap on és. De la resta (lletres, línies de
 * taula), és imprès el que té tinta al mateix lloc a la majoria de fulls. Amb un full en blanc
 * n'hi ha prou amb aquell. */
static uint8_t *votes;
static int nlearn;
API void lec_learn_reset(void) {
  if (!votes) votes = grab((size_t)MAXBOX * PS * PS);
  memset(votes, 0, (size_t)MAXBOX * PS * PS);
  nlearn = 0;
}
API void lec_learn_add(void) {
  if (nlearn > 250) return;
  for (int b = 0; b < T.nbox; b++)
    for (int i = 0; i < PS * PS; i++) votes[b * PS * PS + i] += ink[b][i] > .14f;
  nlearn++;
}
API void lec_learn_end(int blank) {
  int need = (int)(.6f * nlearn + .999f);
  if (need < 1) need = 1;
  for (int b = 0; b < T.nbox; b++)
    for (int j = 0; j < PS; j++)
      for (int i = 0; i < PS; i++) {
        float u = fabsf_(uu(i)), v = fabsf_(uu(j)), m = u > v ? u : v;
        int hit = m > .86f && m < 1.14f;
        if (m >= .80f || blank)
          for (int dj = -2; dj <= 2 && !hit; dj++)
            for (int di = -2; di <= 2; di++) {
              int x = i + di, y = j + dj;
              if (x >= 0 && y >= 0 && x < PS && y < PS && votes[(b * PS + y) * PS + x] >= need) {
                hit = 1;
                break;
              }
            }
        if (!blank && nlearn < 4 && m >= .80f)
          hit = 1; /* amb menys de 4 fulls no se sap què és imprès */
        T.mask[b][j * PS + i] = (uint8_t)hit;
      }
}

/* ── 5. Classificador i regla de cada fila ───────────────────────────── */
#include "pesos.h"
static void classify(int b) {
#ifdef OMR_HID
  float h[OMR_HID], z[NC], m = -1e9f, s = 0;
  for (int j = 0; j < OMR_HID; j++) {
    float a = W_B1[j];
    for (int i = 0; i < NF; i++) a += (feat[b][i] - W_MU[i]) * W_IS[i] * W_A1[i][j];
    h[j] = a > 0 ? a : 0;
  }
  for (int c = 0; c < NC; c++) {
    z[c] = W_B2[c];
    for (int j = 0; j < OMR_HID; j++) z[c] += h[j] * W_A2[j][c];
    z[c] *= W_TEMP;
    if (z[c] > m) m = z[c];
  }
  for (int c = 0; c < NC; c++) {
    prob[b][c] = fexp(z[c] - m);
    s += prob[b][c];
  }
  for (int c = 0; c < NC; c++) prob[b][c] = prob[b][c] / s * (1 - 1e-6f) + 2.5e-7f;
#else
  for (int c = 0; c < NC; c++) prob[b][c] = .25f;
#endif
}

/* Una casella compta si té una X o si és plena i encerclada. Es recorren les 2^k
 * combinacions «compta / no compta» amb una probabilitat a priori sobre el nombre de
 * caselles que compten: gairebé sempre una; de vegades cap; molt rarament dues o més. */
static int cercle =
    1; /* 1: una casella plena i encerclada torna a comptar (proves de la Generalitat); 0: no (Cangur) */
API void lec_regla(int c) { cercle = c; }
static const float PRIOR[4] = {.05f, .94f, .01f, .0005f};
static float gruix; /* part de la casella que omplen les X d'aquest alumne (mediana) */
static void rows(float tau) {
  for (int r = 0; r < T.nrow; r++) {
    float v[MAXOPT], full[MAXOPT], faint = 0;
    int k = 0, id[MAXOPT];
    for (int b = 0; b < T.nbox; b++)
      if (T.row[b] == r && k < MAXOPT) {
        v[k] = prob[b][1] + (cercle ? prob[b][3] : 0);
        full[k] = prob[b][2] + (cercle ? 0 : prob[b][3]);
        id[k] = b;
        k++;
      }
    if (!k) {
      for (int i = 0; i < 6; i++) rowOut[r][i] = 0;
      rowOut[r][0] = -9;
      continue;
    }
    float post[MAXOPT + 2] = {0}, tot = 0; /* [0..k-1] lletra · k blanc · k+1 múltiple */
    int comb[4] = {1, k, k * (k - 1) / 2, k * (k - 1) * (k - 2) / 6};
    if (comb[3] < 1) comb[3] = 1;
    if (comb[2] < 1) comb[2] = 1;
    for (int m = 0; m < (1 << k); m++) {
      float p = 1;
      int c = 0, last = -1;
      for (int i = 0; i < k; i++)
        if (m >> i & 1) {
          p *= v[i];
          c++;
          last = i;
        } else p *= 1 - v[i];
      p *= PRIOR[c < 3 ? c : 3] / comb[c < 3 ? c : 3];
      post[c == 0 ? k : c == 1 ? last : k + 1] += p;
      tot += p;
    }
    int b1 = 0, b2 = -1;
    for (int i = 0; i < k + 2; i++) post[i] /= tot;
    for (int i = 1; i < k + 2; i++)
      if (post[i] > post[b1]) b1 = i;
    for (int i = 0; i < k + 2; i++)
      if (i != b1 && (b2 < 0 || post[i] > post[b2])) b2 = i;
    int reason = 0, nfull = 0;
    for (int i = 0; i < k; i++) {
      if (full[i] > .5f) nfull++;
      if (v[i] > .5f && feat[id[i]][8] < .55f * pen) faint = 1;
    }
    if (post[b1] < tau) reason |= 1;   /* poca certesa                    */
    if (b1 == k && nfull) reason |= 2; /* anul·lada i sense cap X nova     */
    if (b1 == k + 1) reason |= 4;      /* més d'una resposta               */
    if (faint) reason |= 8;            /* traç molt més fluix que la resta */
    for (int i = 0; i < k; i++)
      if (v[i] < .5f && full[i] < .5f && feat[id[i]][8] > .5f * pen && feat[id[i]][0] > .05f)
        reason |= 16; /* casella «buida» amb tinta */
    /* Una casella dubtosa. O una X que omple molt més que les altres X d'aquest alumne: pot ser una casella
     * ennegrida amb forats. O una de «plena» que n'omple poc més, o amb racons buits: pot ser una X més carregada. */
    for (int i = 0; i < k; i++) {
      const float *f = feat[id[i]];
      int massa = (f[0] > .80f && f[3] > .45f) || (f[0] > gruix + .20f && f[3] > .30f);
      int poc = (f[0] < gruix + .18f && f[3] < .9f) || f[3] < .75f;
      if ((v[i] > .10f && v[i] < .90f) || (prob[id[i]][1] > .5f && massa) || (full[i] > .5f && poc))
        reason |= 32;
    }
    rowOut[r][0] = b1 == k ? -1 : b1 == k + 1 ? -2 : (float)b1;
    rowOut[r][1] = post[b1];
    rowOut[r][2] = b2 == k ? -1 : b2 == k + 1 ? -2 : (float)b2;
    rowOut[r][3] = post[b2];
    rowOut[r][4] = (float)reason;
    rowOut[r][5] = (float)nfull;
  }
}

/* ── Execució ────────────────────────────────────────────────────────── */
/* R: 0 estat · 1 residu · 2 fracció de marcs que encaixen · 3 px per unitat · 4 to del bolígraf · 5 negre · 6 blanc
 *    7 llindar de tinta · 8 fracció de grisos clars · 9 part dels grisos mitjans que no és una vora (1 bit: < 0,2 i < 0,35) */
API int lec_read(void) { /* cal haver posat M; deixa la tinta de cada casella a ink */
  for (int i = 0; i < 32; i++) R[i] = 0;
  for (int i = 0; i < 6; i++) P2x[i] = P2y[i] = 0;
  for (int b = 0; b < T.nbox; b++) lx[b] = ly[b] = 0;
  float inl = 0, rms;
  levels();
  refine(1.9f, 1.f, &inl, 0);
  frena_extrapolacio();
  /* El número té les files a 12,2 unitats: en vertical cal mirar més enllà d'una fila, perquè una zona
   * moguda mitja fila encaixa gairebé igual de bé amb la fila del costat. */
  for (int g = 1; g <= T.ngrp; g++) g == 1 ? alinea(g, 6, 14) : alinea(g, 3, 3);
  if (T.ngrp) refine(2.f, .8f, &inl, 1);
  rms = refine(.9f, .5f, &inl, 1);
  R[1] = rms;
  R[2] = inl;
  axes(0);
  R[3] = fsqrt(ex[0][0] * ex[0][0] + ex[0][1] * ex[0][1]) / T.bh[0];
  R[5] = Kblk;
  R[6] = Wht;
  /* Un escaneig d'1 bit té pocs grisos clars. En té de mitjans si s'ha canviat de mida o s'ha desat en JPEG, però només a
   * les vores i a les ratlles primes: mai una zona de 5 × 5 */
  uint32_t lg = 0, mid = 0, zones = 0, seen = 0;
  for (size_t i = 0; i < (size_t)I.w * I.h; i += 11, seen++) {
    int g = I.px[i], x = (int)(i % I.w), y = (int)(i / I.w), lo = 255, hi = 0;
    lg += g > 191 && g < 253;
    if (g < 64 || g > 191 || x < 2 || y < 2 || x >= I.w - 2 || y >= I.h - 2) continue;
    mid++;
    for (int v = -2; v <= 2; v++)
      for (int u = -2; u <= 2; u++) {
        int k = I.px[i + (ptrdiff_t)v * I.w + u];
        lo = k < lo ? k : lo;
        hi = k > hi ? k : hi;
      }
    zones += lo > 63 && hi < 192;
  }
  R[8] = seen ? (float)lg / seen : 0;
  R[9] = mid ? (float)zones / mid : 0;
  for (int b = 0; b < T.nbox; b++) sample(b);
  R[0] = inl < .25f ? 2 : 0;
  return (int)R[0];
}
/* la tinta es pot desar i tornar a posar, per no haver de descodificar la imatge dues vegades */
API void lec_ink_save(uint8_t *o) {
  const float *p = (const float *)ink;
  for (int i = 0; i < T.nbox * PS * PS; i++) o[i] = (uint8_t)(p[i] * 200.f + .5f);
}
API void lec_ink_load(const uint8_t *o) {
  float *p = (float *)ink;
  for (int i = 0; i < T.nbox * PS * PS; i++) p[i] = o[i] * .005f;
}
API void lec_decide(float tau) {
  if (!polReady) polar_table();
  static float v[MAXBOX];
  int k = 0; /* to del bolígraf: mediana de les caselles clarament escrites */
  for (int b = 0; b < T.nbox; b++) {
    features(b, .28f);
    if (feat[b][0] > .07f) v[k++] = feat[b][8];
  }
  if (k >= 4) {
    sortf(v, k);
    pen = v[k / 2];
  } else pen = .8f;
  float th = clampf(.42f * pen, .16f, .40f);
  R[4] = pen;
  R[7] = th;
  for (int b = 0; b < T.nbox; b++) {
    features(b, th);
    classify(b);
  }
  k = 0;
  for (int b = 0; b < T.nbox; b++)
    if (prob[b][1] > .5f) v[k++] = feat[b][0];
  gruix = .5f;
  if (k >= 4) {
    sortf(v, k);
    gruix = v[k / 2];
  }
  rows(tau);
}
/* retall redreçat d'una zona de la forma, en grisos, per ensenyar-la a una persona */
API void lec_crop(float x0, float y0, float x1, float y1, int w, int h, uint8_t *o) {
  enum { SALT = 8 }; /* la transformació és tan suau que entre punts tan propers val una recta */
  const v4f PRIMERS = {0, 1, 2, 3};
  float px = (x1 - x0) / w;
  for (int j = 0; j < h; j++) {
    float y = y0 + (y1 - y0) * (j + .5f) / h, ax, ay, bx, by;
    uint8_t *fila = o + (size_t)j * w;
    pt2px(x0 + .5f * px, y, &bx, &by);
    for (int i = 0; i < w; i += SALT) {
      ax = bx;
      ay = by;
      pt2px(x0 + (i + SALT + .5f) * px, y, &bx, &by);
      float dx = (bx - ax) / SALT, dy = (by - ay) / SALT;
      if (i + SALT <= w && a_dins(ax, ay, 0, 0) && a_dins(bx, by, 0, 0))
        for (int k = 0; k < SALT; k += 4) {
          v4i g = V4I(bil4((PRIMERS + (float)k) * dx + ax, (PRIMERS + (float)k) * dy + ay));
          for (int q = 0; q < 4; q++) fila[i + k + q] = (uint8_t)g[q];
        }
      else
        for (int k = 0; k < SALT && i + k < w; k++) fila[i + k] = (uint8_t)bil(ax + k * dx, ay + k * dy);
    }
  }
}
API int lec_consts(int i) {
  return i == 0 ? MAXBOX : i == 1 ? PS : i == 2 ? NF : i == 3 ? MAXROW : MAXSQ;
}
