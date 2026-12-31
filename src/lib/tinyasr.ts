// Engine TinyASR in locale per Dillo Bene.
//
// Come funziona (fonti verificate il 31 dicembre 2026):
// - il runtime WASM e i modelli sono quelli ufficiali di TinyASR
//   (dkaraush/tinyasr, Apache-2.0; demo: https://dkaraush.github.io/tinyasr/web/);
// - runtime: https://dkaraush.github.io/tinyasr/web/tinyasr-relaxed.wasm
//   (0,86 MB; se il browser non lo accetta, tinyasr.wasm, 0,87 MB);
// - modello: https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/en-es-it-pt.tzf.gz
//   (32,2 MB scaricati, 36,9 MB decompressi; lingue: en, es, it, pt —
//   verificato con tinyasr_lang_count in locale il 31 dicembre 2026);
// - VAD Silero (obbligatorio per tinyasr_load):
//   .../models/silero_vad.onnx.gz (1,9 MB scaricati).
// - Niente pacchetto npm ufficiale per il web: l'API è il WASM della demo
//   ufficiale + l'API C v10 (include/tinyasr.h). Il worker in
//   tinyasr-worker-source.ts ne è un adattamento semplificato.
// - Tutto gira in locale: l'audio non lascia il dispositivo. I file
//   scaricati restano nella Cache API del browser dopo il primo uso.
//
// Scelte deliberate:
// - solo WASM a singolo thread: GitHub Pages non può impostare COOP/COEP,
//   quindi SharedArrayBuffer non è garantito; il singolo thread è il
//   fallback che usa la demo stessa, ed è comunque ~65x tempo reale.
// - trascrizione in modalità "file" (una registrazione completa alla
//   volta), non streaming: più semplice e deterministica per un esercizio
//   di lettura, e restituisce le parole con timestamp start/end.
// - niente "context biasing" con il testo atteso: il bias spingerebbe il
//   modello a sentire le parole attese anche quando sono dette male,
//   e l'esercizio deve invece evidenziare gli errori.
// - niente tinylid: la lingua è fissata a 'en' (l'esercizio è in inglese).

import { TINYASR_WORKER_SOURCE } from './tinyasr-worker-source';

export const TINYASR_MODEL_FILE = 'en-es-it-pt.tzf';
export const TINYASR_MODEL_DOWNLOAD_MB = 32.2;
export const TINYASR_LANG = 'en';

const WASM_BASE = 'https://dkaraush.github.io/tinyasr/web/';
const MODEL_BASE =
	'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/';
const CACHE_NAME = 'dillo-bene-tinyasr-v1';

export interface TinyAsrWord {
	text: string;
	start: number; // secondi
	end: number; // secondi
}

export interface TranscribeResult {
	words: TinyAsrWord[];
	text: string;
	lang: string;
	durationSec: number;
	ms: number;
}

export type LoadStage = 'wasm' | 'vad' | 'model' | 'init' | 'ready';

export interface LoadProgress {
	stage: LoadStage;
	/** Testo italiano da mostrare durante lo scaricamento. */
	label: string;
	loadedMB: number;
	totalMB: number | null;
	fromCache: boolean;
}

// ---------------------------------------------------------------------------
// Supporto del browser
// ---------------------------------------------------------------------------

/** Restituisce null se il browser può far girare l'esercizio, altrimenti il motivo in italiano. */
export function tinyasrUnsupportedReason(): string | null {
	if (typeof window === 'undefined') return 'Questa pagina va aperta in un browser.';
	if (!window.isSecureContext)
		return 'Serve una connessione sicura (HTTPS): il microfono non è disponibile su HTTP.';
	if (typeof WebAssembly === 'undefined' || typeof WebAssembly.validate !== 'function')
		return 'Questo browser non supporta WebAssembly, necessario per la trascrizione in locale.';
	if (typeof DecompressionStream === 'undefined')
		return 'Questo browser non supporta la decompressione gzip (DecompressionStream), necessaria per scaricare il modello.';
	if (typeof Worker === 'undefined')
		return 'Questo browser non supporta i Web Worker, necessari per la trascrizione in locale.';
	if (!navigator.mediaDevices?.getUserMedia)
		return 'Questo browser non supporta l’accesso al microfono (getUserMedia).';
	if (typeof AudioContext === 'undefined' || !('audioWorklet' in AudioContext.prototype))
		return 'Questo browser non supporta AudioWorklet, necessario per registrare a 16 kHz.';
	return null;
}

// ---------------------------------------------------------------------------
// Download con progresso + Cache API
// ---------------------------------------------------------------------------

async function gunzipIfNeeded(buf: ArrayBuffer): Promise<ArrayBuffer> {
	const head = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
	if (head[0] !== 0x1f || head[1] !== 0x8b) return buf;
	return await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')))
		.arrayBuffer();
}

async function openCache(): Promise<Cache | null> {
	try {
		if (typeof caches === 'undefined') return null;
		return await caches.open(CACHE_NAME);
	} catch {
		return null;
	}
}

async function fetchCached(
	url: string,
	onProgress: (loaded: number, total: number | null) => void
): Promise<{ buf: ArrayBuffer; fromCache: boolean }> {
	const cache = await openCache();
	if (cache) {
		const hit = await cache.match(url);
		if (hit) {
			const buf = await hit.arrayBuffer();
			onProgress(buf.byteLength, buf.byteLength);
			return { buf, fromCache: true };
		}
	}
	let res: Response;
	try {
		res = await fetch(url);
	} catch {
		throw new Error(
			'Non riesco a raggiungere il server da cui si scarica il modello. Controlla la connessione e riprova.'
		);
	}
	if (!res.ok) throw new Error(`Download fallito (${res.status}) da ${new URL(url).hostname}.`);
	const total = Number(res.headers.get('content-length')) || null;
	if (!res.body) {
		const buf = await res.arrayBuffer();
		onProgress(buf.byteLength, total ?? buf.byteLength);
		return { buf, fromCache: false };
	}
	const reader = res.body.getReader();
	const parts: Uint8Array[] = [];
	let got = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		parts.push(value);
		got += value.length;
		onProgress(got, total);
	}
	const buf = new Uint8Array(got);
	let off = 0;
	for (const p of parts) {
		buf.set(p, off);
		off += p.length;
	}
	const out = buf.buffer;
	if (cache) {
		try {
			await cache.put(url, new Response(out.slice(0)));
		} catch {
			// Cache piena o non disponibile: si riscarica al prossimo uso, non è un errore.
		}
	}
	return { buf: out, fromCache: false };
}

// ---------------------------------------------------------------------------
// Registrazione microfono a 16 kHz mono
// ---------------------------------------------------------------------------

// Ricampionatore AudioWorklet: stessa idea della demo ufficiale TinyASR
// (interpolazione lineare su media a 3 campioni quando si scende di almeno
// 2x), riscritto in forma leggibile. Invia blocchi da 640 campioni (40 ms).
const WORKLET_SOURCE = `
class Resampler extends AudioWorkletProcessor {
	constructor() {
		super();
		this.ratio = sampleRate / 16000;
		this.pos = 0;
		this.prev = 0;
		this.prevAvg = 0;
		this.out = [];
	}
	process(inputs) {
		const input = inputs[0][0];
		if (!input) return true;
		const n = input.length;
		const ratio = this.ratio;
		const avg = new Float32Array(n);
		for (let j = 0; j < n; j++) {
			const a = j > 0 ? input[j - 1] : this.prev;
			const b = input[j];
			const c = j + 1 < n ? input[j + 1] : input[j];
			avg[j] = ratio >= 2 ? (a + b + c) / 3 : b;
		}
		let t = this.pos;
		while (t < n - 1) {
			const k = Math.floor(t);
			const f = t - k;
			const a = k < 0 ? this.prevAvg : avg[k];
			this.out.push(a + (avg[k + 1] - a) * f);
			t += ratio;
		}
		this.pos = t - n;
		this.prev = input[n - 1];
		this.prevAvg = avg[n - 1];
		if (this.out.length >= 640) {
			const chunk = Float32Array.from(this.out);
			this.out = [];
			this.port.postMessage(chunk, [chunk.buffer]);
		}
		return true;
	}
}
registerProcessor('dillo-bene-resampler', Resampler);
`;

export function microphoneErrorMessage(err: unknown): string {
	const name = (err as { name?: string })?.name ?? '';
	if (name === 'NotAllowedError')
		return 'Permesso microfono negato: consenti l’accesso al microfono nelle impostazioni del browser e riprova.';
	if (name === 'NotFoundError')
		return 'Nessun microfono trovato su questo dispositivo.';
	if (name === 'NotReadableError')
		return 'Il microfono è occupato da un’altra app: chiudila e riprova.';
	if (name === 'SecurityError')
		return 'Il browser ha bloccato il microfono: apri il sito in HTTPS.';
	return `Microfono non disponibile (${name || 'errore sconosciuto'}).`;
}

export interface Recording {
	pcm: Float32Array; // mono, 16 kHz, [-1, 1]
	durationSec: number;
}

export class Recorder {
	private stream: MediaStream;
	private ctx: AudioContext;
	private node: AudioWorkletNode;
	private chunks: Float32Array[] = [];
	private samples = 0;
	private startedAt = 0;

	private constructor(stream: MediaStream, ctx: AudioContext, node: AudioWorkletNode) {
		this.stream = stream;
		this.ctx = ctx;
		this.node = node;
		this.startedAt = performance.now();
		node.port.onmessage = (ev: MessageEvent<Float32Array>) => {
			const chunk = ev.data;
			this.chunks.push(chunk);
			this.samples += chunk.length;
		};
	}

	static async start(): Promise<Recorder> {
		let stream: MediaStream;
		try {
			// Audio "grezzo" (senza cancellazione eco / soppressione rumore /
			// controllo automatico del guadagno): il modello è allenato su
			// audio grezzo, come nella demo ufficiale.
			stream = await navigator.mediaDevices.getUserMedia({
				audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
			});
		} catch (err) {
			throw new Error(microphoneErrorMessage(err));
		}
		const ctx = new AudioContext();
		const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'text/javascript' }));
		try {
			await ctx.audioWorklet.addModule(url);
		} finally {
			URL.revokeObjectURL(url);
		}
		const src = ctx.createMediaStreamSource(stream);
		const node = new AudioWorkletNode(ctx, 'dillo-bene-resampler');
		src.connect(node);
		if (ctx.state === 'suspended') await ctx.resume();
		return new Recorder(stream, ctx, node);
	}

	get elapsedSec(): number {
		return (performance.now() - this.startedAt) / 1000;
	}

	/** Ferma la registrazione e restituisce l'audio a 16 kHz mono. */
	async stop(): Promise<Recording> {
		// Un attimo per far arrivare l'ultimo blocco dal worklet.
		await new Promise((r) => setTimeout(r, 120));
		this.stream.getTracks().forEach((t) => t.stop());
		this.node.disconnect();
		await this.ctx.close().catch(() => undefined);
		const total = this.chunks.reduce((s, c) => s + c.length, 0);
		const pcm = new Float32Array(total);
		let off = 0;
		for (const c of this.chunks) {
			pcm.set(c, off);
			off += c.length;
		}
		return { pcm, durationSec: total / 16000 };
	}

	/** Ferma senza restituire l'audio (errore o annullamento). */
	dispose(): void {
		this.stream.getTracks().forEach((t) => t.stop());
		this.node.disconnect();
		void this.ctx.close().catch(() => undefined);
	}
}

// ---------------------------------------------------------------------------
// Engine: worker + caricamento modelli
// ---------------------------------------------------------------------------

type WorkerOut =
	| { type: 'ready'; version: number }
	| { type: 'loaded'; file: string }
	| { type: 'progress'; done: number }
	| { type: 'result'; words: TinyAsrWord[]; lang: string; ms: number }
	| { type: 'error'; message: string };

export class TinyAsrEngine {
	private worker: Worker | null = null;
	private pending: {
		resolve: (v: WorkerOut) => void;
		reject: (e: Error) => void;
		timeout: ReturnType<typeof setTimeout>;
	} | null = null;
	private onTranscribeProgress: ((done: number) => void) | null = null;
	private loaded = false;

	private callWorker(msg: object, transfer: Transferable[], timeoutMs: number): Promise<WorkerOut> {
		if (!this.worker) throw new Error('Engine non avviato.');
		return new Promise<WorkerOut>((resolve, reject) => {
			const timeout = setTimeout(() => {
				this.pending = null;
				reject(new Error('Il motore di trascrizione non risponde: ricarica la pagina e riprova.'));
			}, timeoutMs);
			this.pending = { resolve, reject, timeout };
			this.worker!.postMessage(msg, transfer);
		});
	}

	private onWorkerMessage = (ev: MessageEvent<WorkerOut>): void => {
		const m = ev.data;
		if (m.type === 'progress') {
			this.onTranscribeProgress?.(m.done);
			return;
		}
		if (m.type === 'error') {
			const p = this.pending;
			this.pending = null;
			if (p) {
				clearTimeout(p.timeout);
				p.reject(new Error(m.message));
			}
			return;
		}
		const p = this.pending;
		this.pending = null;
		if (p) {
			clearTimeout(p.timeout);
			p.resolve(m);
		}
	};

	/**
	 * Scarica (o riusa dalla cache) WASM + VAD + modello e li carica nel worker.
	 * Il primo uso scarica circa 35 MB in tutto (WASM ~0,9 MB, VAD ~1,9 MB,
	 * modello ~32,2 MB); le volte dopo è tutto in cache.
	 */
	async load(onProgress: (p: LoadProgress) => void): Promise<void> {
		const report = (stage: LoadStage, label: string, loadedMB: number, totalMB: number | null, fromCache: boolean) =>
			onProgress({ stage, label, loadedMB, totalMB, fromCache });

		// 1. Runtime WASM: prima la variante relaxed-SIMD (più veloce dove
		// supportata), altrimenti quella base — come fa la demo ufficiale.
		let wasmBuf: ArrayBuffer | null = null;
		let wasmFromCache = false;
		try {
			const r = await fetchCached(WASM_BASE + 'tinyasr-relaxed.wasm', (loaded, total) =>
				report('wasm', 'Scaricamento del motore TinyASR…', loaded / 1e6, total ? total / 1e6 : null, false)
			);
			if (WebAssembly.validate(r.buf)) {
				wasmBuf = r.buf;
				wasmFromCache = r.fromCache;
			}
		} catch {
			wasmBuf = null;
		}
		if (!wasmBuf) {
			const r = await fetchCached(WASM_BASE + 'tinyasr.wasm', (loaded, total) =>
				report('wasm', 'Scaricamento del motore TinyASR…', loaded / 1e6, total ? total / 1e6 : null, false)
			);
			if (!WebAssembly.validate(r.buf))
				throw new Error('Il file WebAssembly di TinyASR scaricato non è valido.');
			wasmBuf = r.buf;
			wasmFromCache = r.fromCache;
		}
		if (wasmFromCache) report('wasm', 'Motore TinyASR già in cache.', 0.9, 0.9, true);

		// 2. VAD Silero (obbligatorio per tinyasr_load).
		const vadRes = await fetchCached(MODEL_BASE + 'silero_vad.onnx.gz', (loaded, total) =>
			report('vad', 'Scaricamento del rilevatore di voce (Silero VAD)…', loaded / 1e6, total ? total / 1e6 : null, false)
		);
		const vadBuf = await gunzipIfNeeded(vadRes.buf);

		// 3. Modello en-es-it-pt.
		const modelRes = await fetchCached(
			MODEL_BASE + TINYASR_MODEL_FILE + '.gz',
			(loaded, total) =>
				report(
					'model',
					'Scaricamento del modello inglese (en-es-it-pt, circa 32 MB)…',
					loaded / 1e6,
					total ? total / 1e6 : TINYASR_MODEL_DOWNLOAD_MB,
					false
				)
		);
		if (modelRes.fromCache)
			report('model', 'Modello già in cache.', TINYASR_MODEL_DOWNLOAD_MB, TINYASR_MODEL_DOWNLOAD_MB, true);
		const modelBuf = await gunzipIfNeeded(modelRes.buf);

		// 4. Worker + init.
		report('init', 'Avvio del motore in locale…', 0, null, false);
		const url = URL.createObjectURL(new Blob([TINYASR_WORKER_SOURCE], { type: 'text/javascript' }));
		this.worker = new Worker(url);
		URL.revokeObjectURL(url);
		this.worker.onmessage = this.onWorkerMessage;
		this.worker.onerror = () => {
			const p = this.pending;
			this.pending = null;
			p?.reject(new Error('Il worker di trascrizione si è interrotto.'));
		};
		const ready = await this.callWorker(
			{ type: 'init', wasm: wasmBuf, vad: vadBuf },
			[wasmBuf, vadBuf],
			30_000
		);
		if (ready.type !== 'ready') throw new Error('Avvio del motore fallito.');
		if (ready.version !== 10)
			throw new Error(`Versione API TinyASR inattesa (${ready.version}, attesa 10).`);

		const loadedMsg = await this.callWorker(
			{ type: 'model', file: TINYASR_MODEL_FILE, buf: modelBuf },
			[modelBuf],
			120_000
		);
		if (loadedMsg.type !== 'loaded') throw new Error('Caricamento del modello fallito.');
		this.loaded = true;
		report('ready', 'Pronto.', 0, null, false);
	}

	/** Trascrive una registrazione completa (16 kHz mono). Restituisce parole con timestamp. */
	async transcribe(
		pcm: Float32Array,
		onProgress?: (done: number) => void
	): Promise<TranscribeResult> {
		if (!this.loaded || !this.worker) throw new Error('Prima carica il modello.');
		if (pcm.length < 1600) throw new Error('Registrazione troppo corta: parla per almeno un secondo.');
		// ATTENZIONE: il buffer di pcm viene trasferito al worker (transfer list)
		// e quindi viene "detached": dopo la postMessage pcm.length diventa 0.
		// La durata va calcolata PRIMA del trasferimento, altrimenti il risultato
		// mostra Durata 0.0 s e 0 parole/minuto (bug segnalato il 31 dic 2026).
		const durationSec = pcm.length / 16000;
		this.onTranscribeProgress = onProgress ?? null;
		try {
			const res = await this.callWorker(
				{ type: 'transcribe', file: TINYASR_MODEL_FILE, lang: TINYASR_LANG, pcm },
				[pcm.buffer],
				120_000
			);
			if (res.type !== 'result') throw new Error('Trascrizione fallita.');
			return {
				words: res.words,
				text: res.words.map((w) => w.text).join(' '),
				lang: res.lang,
				durationSec,
				ms: res.ms
			};
		} finally {
			this.onTranscribeProgress = null;
		}
	}

	dispose(): void {
		this.pending = null;
		this.worker?.terminate();
		this.worker = null;
		this.loaded = false;
	}
}
