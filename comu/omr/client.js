// ═══════════════════════════════════════════════════════════════════════
// comu/omr/client.js — El lector òptic vist des de la pàgina.
//
//   const lector = await creaLector(new URL('./omr/', import.meta.url));
//   const r = await lector.crida('llegeix', { i, d, w, h }, [d.buffer]);
//
// `carpeta` és la del lector de cada prova: hi ha d'haver lector.wasm i worker.js.
// Treballa en un worker. Si el navegador no en sap (Firefox anterior al
// 114, per exemple), fa el mateix al fil de la pàgina: va igual de bé però
// la pàgina respon a batzegades mentre llegeix.
// ═══════════════════════════════════════════════════════════════════════

export async function creaLector(carpeta) {
  const resposta = await fetch(new URL('lector.wasm', carpeta));
  if (!resposta.ok) throw new Error(`No trobo lector.wasm (HTTP ${resposta.status}).`);
  const wasm = await resposta.arrayBuffer();
  if (!globalThis.WebAssembly?.validate(wasm)) {
    // li falten les instruccions SIMD: Chrome 91, Firefox 89 i Safari 16.4 ja les tenen
    throw new Error(
      'Aquest navegador és massa antic per a la lectura òptica. Actualitza’l, o fes servir un Chrome, un Edge o un Firefox recents.',
    );
  }

  const pendents = new Map(); // id → [resol, rebutja]
  let ultim = 0;
  let envia = null;

  const rep = ({ id, r, err }) => {
    const p = pendents.get(id);
    if (!p) return;
    pendents.delete(id);
    if (err === undefined) p[0](r);
    else p[1](new Error(err));
  };
  const crida = (t, dades = {}, transfereix = []) =>
    new Promise((ok, no) => {
      const id = ++ultim;
      pendents.set(id, [ok, no]);
      envia({ ...dades, t, id }, transfereix);
    });

  try {
    const w = new Worker(new URL('worker.js', carpeta), { type: 'module' });
    w.onmessage = (e) => rep(e.data);
    w.onerror = (e) => {
      // el worker s'ha trencat: que ningú no es quedi esperant
      for (const [, no] of pendents.values()) no(new Error(e.message || 'el lector s’ha aturat'));
      pendents.clear();
    };
    envia = (m, tr) => w.postMessage(m, tr);
    await crida('nova', { wasm });
  } catch (e) {
    console.warn('[OMR] Sense worker, llegeixo al fil de la pàgina:', e.message);
    const { aten } = await import(new URL('worker.js', carpeta).href);
    envia = (m) => aten(m).then(rep);
    await crida('nova', { wasm });
  }
  return { crida };
}
