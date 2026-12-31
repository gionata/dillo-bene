// Ascolto del modello con la voce di sistema (Web Speech API).
//
// La sintesi vocale è quella del dispositivo dell'utente: nessuna
// registrazione, nessun download di modelli, nessun invio a server.
// Funziona in locale su PC e smartphone; la qualità della voce dipende
// dalle voci installate sul dispositivo.
//
// Scelte:
// - lingua inglese, preferenza en-US, ripiego en-GB e poi qualsiasi altra
//   voce inglese disponibile;
// - velocità 0.88 (leggermente rallentata per chi impara), pitch 1;
// - le voci si caricano in modo asincrono (evento `voiceschanged`): la
//   prima lettura attende che siano pronte, con un timeout, e se non ce ne
//   sono si segnala in italiano invece di partire con una voce sbagliata;
// - evidenziazione parola per parola tramite gli eventi `boundary` di
//   SpeechSynthesisUtterance: se il browser non li emette, l'ascolto
//   funziona comunque, semplicemente senza evidenziazione (degrado con
//   grazia, senza errori);
// - mai autoplay: la lettura parte solo dal pulsante, e si ferma quando
//   si cambia pagina, si distrugge il componente o si inizia una
//   registrazione (chi usa il modulo chiama `stop()` in quei momenti).

/** Velocità di lettura: leggermente rallentata per chi impara l'inglese. */
export const SPEECH_RATE = 0.88;

export const SPEECH_PITCH = 1;

/** Lingua preferita per la voce del modello. */
export const SPEECH_LANG = 'en-US';

/** Voce inglese di ripiego se non c'è una voce americana. */
export const SPEECH_LANG_FALLBACK = 'en-GB';

/** Voce minima necessaria per la scelta: la usano anche i test in Node. */
export interface VoiceInfo {
	lang: string;
	name: string;
	localService?: boolean;
	default?: boolean;
}

function normLang(lang: string): string {
	return lang.trim().toLowerCase().replace('_', '-');
}

/**
 * Sceglie la migliore voce inglese tra quelle disponibili.
 * Preferenza: en-US, poi en-GB, poi qualsiasi altra voce inglese;
 * a parità di lingua, una voce locale e poi quella predefinita.
 * Restituisce null se non c'è nessuna voce inglese.
 */
export function pickEnglishVoice<T extends VoiceInfo>(voices: readonly T[]): T | null {
	let best: T | null = null;
	let bestScore = -1;
	for (const v of voices) {
		const lang = normLang(v.lang ?? '');
		const name = (v.name ?? '').toLowerCase();
		const isEnglish = lang.startsWith('en') || name.includes('english');
		if (!isEnglish) continue;
		let score = 0;
		if (lang === 'en-us') score = 100;
		else if (lang === 'en-gb') score = 90;
		else if (lang.startsWith('en')) score = 80;
		else score = 10; // lingua assente ma nome inglese
		if (name.includes('english')) score += 5;
		if (v.localService) score += 2;
		if (v.default) score += 1;
		if (score > bestScore) {
			bestScore = score;
			best = v;
		}
	}
	return best;
}

/** Parola con i suoi offset in caratteri nel testo. */
export interface WordSpan {
	text: string;
	start: number;
	end: number;
}

/** Divide un testo in parole (spazi), tenendo la punteggiatura attaccata. */
export function wordSpans(text: string): WordSpan[] {
	const spans: WordSpan[] = [];
	const re = /\S+/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(text)) !== null) {
		spans.push({ text: m[0], start: m.index, end: m.index + m[0].length });
	}
	return spans;
}

/**
 * Indice della parola che contiene la posizione in caratteri
 * (l'evento `boundary` riporta `charIndex`). Restituisce -1 se il testo
 * è vuoto, l'ultima parola se la posizione è oltre la fine.
 */
export function wordIndexAtChar(text: string, charIndex: number): number {
	const spans = wordSpans(text);
	if (spans.length === 0) return -1;
	for (let i = 0; i < spans.length; i++) {
		if (charIndex >= spans[i].start && charIndex < spans[i].end) return i;
	}
	if (charIndex < spans[0].start) return 0;
	return spans.length - 1;
}

/** Restituisce null se la sintesi vocale è disponibile, altrimenti il motivo in italiano. */
export function speechUnsupportedReason(): string | null {
	if (typeof window === 'undefined')
		return 'Questa pagina va aperta in un browser.';
	if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined')
		return 'Questo browser non supporta la sintesi vocale: l’ascolto del modello non è disponibile.';
	return null;
}

export interface SpeakCallbacks {
	/** Parola pronunciata in quel momento (indice in wordSpans del testo). */
	onWord?: (wordIndex: number) => void;
	/** Lettura finita (anche dopo uno stop). */
	onEnd?: () => void;
	/** Errore, con messaggio in italiano da mostrare. */
	onError?: (message: string) => void;
}

/**
 * Lettore del modello con la voce di sistema.
 * Una sola lettura alla volta: una nuova `speak()` ferma quella in corso.
 * `stop()` va chiamato quando si cambia pagina, si distrugge il
 * componente o si inizia una registrazione.
 */
export class SpeechPlayer {
	private utterance: SpeechSynthesisUtterance | null = null;
	private stopped = false;
	private generation = 0;
	private voicesPromise: Promise<SpeechSynthesisVoice[]> | null = null;

	/** Voci inglesi pronte (attende `voiceschanged` se servono). */
	private loadVoices(): Promise<SpeechSynthesisVoice[]> {
		if (this.voicesPromise) return this.voicesPromise;
		this.voicesPromise = new Promise<SpeechSynthesisVoice[]>((resolve) => {
			const synth = window.speechSynthesis;
			const ready = synth.getVoices();
			if (ready.length > 0) {
				resolve(ready);
				return;
			}
			let done = false;
			const finish = () => {
				if (done) return;
				done = true;
				synth.removeEventListener('voiceschanged', finish);
				resolve(synth.getVoices());
			};
			synth.addEventListener('voiceschanged', finish);
			// Le voci di solito arrivano in pochi millisecondi; se non
			// arrivano, non si resta bloccati in attesa per sempre.
			setTimeout(finish, 2000);
		});
		return this.voicesPromise;
	}

	/**
	 * Legge il testo ad alta voce. Si risolve quando la lettura parte
	 * (non quando finisce); la fine arriva in `onEnd`.
	 */
	async speak(text: string, callbacks: SpeakCallbacks = {}): Promise<void> {
		const unsupported = speechUnsupportedReason();
		if (unsupported) throw new Error(unsupported);
		this.stop();
		this.stopped = false;

		const voices = await this.loadVoices();
		const chosen = pickEnglishVoice(voices);
		if (!chosen) {
			throw new Error(
				'Nessuna voce inglese trovata su questo dispositivo: installa una voce inglese (en-US o en-GB) nelle impostazioni del sistema e riprova.'
			);
		}

		const utterance = new SpeechSynthesisUtterance(text);
		utterance.lang = chosen.lang || SPEECH_LANG;
		utterance.voice = chosen;
		utterance.rate = SPEECH_RATE;
		utterance.pitch = SPEECH_PITCH;
		// Gli eventi di una lettura fermata e sostituita da un'altra
		// non devono più toccare lo stato della lettura nuova.
		const gen = ++this.generation;
		const current = () => gen === this.generation;
		utterance.onboundary = (ev: SpeechSynthesisEvent) => {
			if (!current()) return;
			// Alcuni browser emettono boundary solo per frase: si usa solo
			// l'evento di parola, se c'è.
			if (ev.name !== 'word' && ev.name !== '') return;
			const idx = wordIndexAtChar(text, ev.charIndex);
			if (idx >= 0) callbacks.onWord?.(idx);
		};
		utterance.onend = () => {
			if (!current()) return;
			this.utterance = null;
			callbacks.onEnd?.();
		};
		utterance.onerror = (ev: SpeechSynthesisErrorEvent) => {
			if (!current()) return;
			// "canceled" arriva quando si ferma la lettura di proposito:
			// non è un errore da mostrare.
			if (ev.error === 'canceled' || ev.error === 'interrupted') {
				this.utterance = null;
				callbacks.onEnd?.();
				return;
			}
			this.utterance = null;
			callbacks.onError?.(
				'La lettura non è partita: riprova, e se il problema resta controlla le voci installate sul dispositivo.'
			);
		};
		this.utterance = utterance;
		window.speechSynthesis.speak(utterance);
	}

	/** Ferma la lettura in corso, se c'è. */
	stop(): void {
		this.stopped = true;
		// Gli eventi della lettura annullata non devono più arrivare:
		// chi chiama stop() aggiorna lo stato da sé.
		this.generation++;
		this.utterance = null;
		if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
			window.speechSynthesis.cancel();
		}
	}
}
