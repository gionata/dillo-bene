// Sorgente del Web Worker che fa girare TinyASR in locale.
//
// Adattato dalla demo ufficiale di TinyASR (dkaraush/tinyasr, web/index.html,
// Apache-2.0), semplificato per Dillo Bene:
// - solo WASM a singolo thread (niente SharedArrayBuffer / COOP / COEP:
//   su GitHub Pages quegli header non si possono impostare, e il fallback
//   a singolo thread è quello che la demo stessa usa in quel caso);
// - solo modalità "file": trascrive una registrazione completa, che è
//   quello che serve all'esercizio "Leggi ad alta voce";
// - niente tinylid (rilevamento lingua): la lingua è fissata a 'en'
//   dalla pagina che usa l'engine;
// - niente tinypar (paragrafi): per testi brevi non serve.
//
// Protocollo (postMessage):
//   main -> worker:
//     { type: 'init', wasm: ArrayBuffer, vad: ArrayBuffer }
//       -> { type: 'ready', version: number } | { type: 'error', message }
//     { type: 'model', file: string, buf: ArrayBuffer }
//       -> { type: 'loaded', file: string } | { type: 'error', message }
//     { type: 'transcribe', file: string, lang: string, pcm: Float32Array }
//       -> { type: 'progress', done: number }*
//       -> { type: 'result', words: TinyAsrWord[], ms: number }
//       | { type: 'error', message }
//   I buffer vanno trasferiti (transfer list) per non copiarli.
//
// Le funzioni WASM usate sono quelle dell'API C di TinyASR v10
// (include/tinyasr.h): tinyasr_load, tinyasr_file_new, tinyasr_file_push,
// tinyasr_file_next, tinyasr_file_finish, tinyasr_file_free.
// tinyasr_file_next restituisce un array JSON di { text, start, end }
// (secondi); tinyasr_file_new prende ESATTAMENTE una lingua: con una
// lingua che il modello non ha restituisce NULL e il motivo in `err`.
// Per il pacchetto en-es-it-pt le lingue sono ["en", "es", "it", "pt"]
// (verificato in locale con tinyasr_lang_count il 31 dicembre 2026).

export const TINYASR_WORKER_SOURCE = `
// Worker TinyASR (singolo thread). Vedi src/lib/tinyasr-worker-source.ts.
let x = null;
let MEM = null;
let vad = null;
const models = {};

const mem = () => new Uint8Array(MEM.buffer);

function str(p) {
  if (!p) return null;
  const m = mem();
  let e = p;
  while (m[e]) e++;
  return new TextDecoder().decode(m.slice(p, e));
}

function put(b) {
  const p = x.tinyasr_alloc(b.length);
  mem().set(b, p);
  return [p, b.length];
}

function free(a) {
  x.tinyasr_dealloc(a[0], a[1]);
}

function cstr(s) {
  return put(new TextEncoder().encode(s + '\\0'));
}

function withPcm(a, f) {
  const p = x.tinyasr_alloc(a.length * 4);
  new Float32Array(MEM.buffer, p, a.length).set(a);
  try {
    return f(p);
  } finally {
    x.tinyasr_dealloc(p, a.length * 4);
  }
}

function loadModel(file, buf) {
  if (models[file]) return;
  const a = put(new Uint8Array(buf));
  const v = put(vad);
  const err = x.tinyasr_alloc(256);
  const m = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);
  free(a);
  free(v);
  const e = str(err);
  x.tinyasr_dealloc(err, 256);
  if (!m) throw new Error(e || ('could not load ' + file));
  models[file] = m;
}

function createFile(file, lang) {
  const l = cstr(lang);
  const err = x.tinyasr_alloc(512);
  mem()[err] = 0;
  const f = x.tinyasr_file_new(models[file], l[0], 0, err, 512);
  const e = str(err);
  free(l);
  x.tinyasr_dealloc(err, 512);
  if (!f) throw new Error(e || 'could not start recognition');
  return f;
}

onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === 'init') {
      const inst = await WebAssembly.instantiate(m.wasm, {
        env: { now: () => performance.now() / 1000 }
      });
      x = inst.instance.exports;
      MEM = x.memory;
      vad = new Uint8Array(m.vad);
      postMessage({ type: 'ready', version: x.tinyasr_version() });
    } else if (m.type === 'model') {
      loadModel(m.file, m.buf);
      postMessage({ type: 'loaded', file: m.file });
    } else if (m.type === 'transcribe') {
      const t0 = performance.now();
      const totalSec = m.pcm.length / 16000;
      const f = createFile(m.file, m.lang);
      const words = [];
      const drain = () => {
        let r;
        while ((r = x.tinyasr_file_next(f))) {
          words.push(...JSON.parse(str(r)));
        }
      };
      for (let off = 0; off < m.pcm.length; off += 80000) {
        const ch = m.pcm.subarray(off, Math.min(off + 80000, m.pcm.length));
        withPcm(ch, (p) => x.tinyasr_file_push(f, p, ch.length));
        drain();
        postMessage({
          type: 'progress',
          done: totalSec > 0 ? Math.min(1, x.tinyasr_file_position(f) / totalSec) : 1
        });
      }
      x.tinyasr_file_finish(f);
      drain();
      const lang = str(x.tinyasr_file_lang(f));
      x.tinyasr_file_free(f);
      postMessage({ type: 'result', words, lang, ms: performance.now() - t0 });
    }
  } catch (err) {
    postMessage({ type: 'error', message: String((err && err.stack) || err) });
  }
};
`;
