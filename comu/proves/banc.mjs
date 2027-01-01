// ═══════════════════════════════════════════════════════════════════════
// comu/proves/banc.mjs — Obre el corrector en un navegador de debò, per a les
// proves de pantalla.
//
// Serveix el repositori amb les capçaleres de _headers, com fa Cloudflare, i
// falla si la pàgina demana res a cap altre web o si hi ha cap error a la
// consola: el corrector no ha d'enviar mai res enlloc.
//
// Demana Playwright. Si no és a node_modules, es diu on és amb PLAYWRIGHT; i
// amb NAVEGADOR es pot triar un Chrome ja instal·lat.
// ═══════════════════════════════════════════════════════════════════════

import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ARREL = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');

const TIPUS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

/** Les capçaleres de _headers que valen per a tot el web («/*»). */
function capcaleres() {
  const fitxer = join(ARREL, '_headers');
  if (!existsSync(fitxer)) return {};
  const [, bloc = ''] = readFileSync(fitxer, 'utf8').split(/^\/\*\s*$/m);
  const linies = bloc.split('\n').filter((l) => /^\s+\S/.test(l));
  return Object.fromEntries(
    linies.map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]),
  );
}

function serveix() {
  const fixes = capcaleres();
  const servidor = createServer((demana, respon) => {
    const ruta = normalize(decodeURIComponent(new URL(demana.url, 'http://x').pathname));
    const fitxer = join(ARREL, ruta.endsWith('/') ? `${ruta}index.html` : ruta);
    if (!fitxer.startsWith(ARREL) || !existsSync(fitxer) || !statSync(fitxer).isFile()) {
      respon.writeHead(404).end();
      return;
    }
    respon.writeHead(200, {
      ...fixes,
      'Content-Type': TIPUS[extname(fitxer)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    createReadStream(fitxer).pipe(respon);
  });
  return new Promise((ok) => servidor.listen(0, '127.0.0.1', () => ok(servidor)));
}

/**
 * Obre la pàgina. memoria: el que el navegador ja recorda d'altres dies, { clau: valor }, com ho desen les preferències.
 * Torna { pagina, context, adreca, problemes, tanca }: `problemes` és la llista d'errors de la consola, de peticions a
 * fora i de fitxers que no hi són, i ha de quedar buida.
 */
export async function obre({
  pantalla = { width: 1366, height: 768 },
  ruta = '/',
  opcions = {},
  memoria = null,
} = {}) {
  const servidor = await serveix();
  const adreca = `http://127.0.0.1:${servidor.address().port}`;
  const navegador = await chromium.launch({ executablePath: process.env.NAVEGADOR || undefined });
  const context = await navegador.newContext({
    viewport: pantalla,
    locale: 'ca-ES',
    timezoneId: 'Europe/Madrid',
    acceptDownloads: true,
    ...opcions,
  });
  const problemes = [];
  await context.route(
    (url) => !url.href.startsWith(adreca) && !/^(blob|data|about):/.test(url.href),
    (r) => {
      problemes.push(`petició a fora: ${r.request().url()}`);
      return r.abort();
    },
  );
  const vigila = (p) => {
    p.on('console', (m) => m.type() === 'error' && problemes.push(`consola: ${m.text()}`));
    p.on('pageerror', (e) => problemes.push(`error: ${e.stack || e.message}`));
    p.on('response', (r) => r.status() >= 400 && problemes.push(`${r.status()}: ${r.url()}`));
  };
  context.on('page', vigila);
  if (memoria) {
    await context.addInitScript((m) => {
      if (location.protocol === 'about:') return;
      for (const [k, v] of Object.entries(m))
        localStorage.getItem(k) ?? localStorage.setItem(k, JSON.stringify(v));
    }, memoria);
  }
  const pagina = await context.newPage();
  await pagina.goto(adreca + ruta);
  return {
    pagina,
    context,
    adreca,
    problemes,
    async tanca() {
      await navegador.close();
      servidor.closeAllConnections();
      await new Promise((ok) => servidor.close(ok));
    },
  };
}
