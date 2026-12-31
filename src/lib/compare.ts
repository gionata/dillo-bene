// Confronto parola per parola tra testo atteso e trascrizione.
//
// Allineamento con distanza di edit a livello di parola (costo 1 per
// sostituzione, omissione e aggiunta). A parità di costo si preferisce la
// sostituzione alla coppia omissione+aggiunta, così una parola detta male
// resta agganciata alla parola attesa invece di apparire come due errori
// separati. Testi brevi (< 50 parole): la matrice completa è trascurabile.

export type WordStatus = 'correct' | 'substituted' | 'omitted';

export interface AlignedWord {
	/** Parola attesa, con la punteggiatura originale del testo. */
	expected: string;
	/** Parola trascritta corrispondente, null se omessa. */
	said: string | null;
	status: WordStatus;
}

export interface Comparison {
	aligned: AlignedWord[];
	/** Parole trascritte che non corrispondono a nessuna parola attesa. */
	added: string[];
	correct: number;
	total: number;
	/** Percentuale di parole attese dette correttamente (0–100). */
	score: number;
}

/** Normalizza una parola per il confronto: minuscole, senza accenti e senza punteggiatura ai bordi. */
export function normalizeWord(word: string): string {
	return word
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
}

/** Divide un testo in parole (spazi), tenendo la punteggiatura attaccata alla parola. */
export function splitWords(text: string): string[] {
	return text.split(/\s+/).filter((w) => w.length > 0);
}

export function compareWords(expectedText: string, saidWords: string[]): Comparison {
	const expected = splitWords(expectedText);
	const said = saidWords.map((w) => ({ raw: w, norm: normalizeWord(w) }));
	const expNorm = expected.map(normalizeWord);
	const n = expected.length;
	const m = said.length;

	// dp[i][j] = costo minimo per allineare le prime i parole attese
	// con le prime j parole dette.
	const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
	for (let i = 1; i <= n; i++) dp[i][0] = i; // tutte omesse
	for (let j = 1; j <= m; j++) dp[0][j] = j; // tutte aggiunte
	for (let i = 1; i <= n; i++) {
		for (let j = 1; j <= m; j++) {
			const sub = dp[i - 1][j - 1] + (expNorm[i - 1] === said[j - 1].norm ? 0 : 1);
			const del = dp[i - 1][j] + 1; // attesa omessa
			const ins = dp[i][j - 1] + 1; // detta in più
			dp[i][j] = Math.min(sub, del, ins);
		}
	}

	// Backtrack. A parità di costo: sostituzione/corretta, poi omissione, poi aggiunta.
	const aligned: AlignedWord[] = [];
	const added: string[] = [];
	let i = n;
	let j = m;
	while (i > 0 || j > 0) {
		if (i > 0 && j > 0) {
			const cost = expNorm[i - 1] === said[j - 1].norm ? 0 : 1;
			if (dp[i][j] === dp[i - 1][j - 1] + cost) {
				aligned.unshift({
					expected: expected[i - 1],
					said: said[j - 1].raw,
					status: cost === 0 ? 'correct' : 'substituted'
				});
				i--;
				j--;
				continue;
			}
		}
		if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
			aligned.unshift({ expected: expected[i - 1], said: null, status: 'omitted' });
			i--;
			continue;
		}
		// Resta solo l'aggiunta (j > 0).
		added.unshift(said[j - 1].raw);
		j--;
	}

	const correct = aligned.filter((w) => w.status === 'correct').length;
	return {
		aligned,
		added,
		correct,
		total: n,
		score: n === 0 ? 0 : Math.round((100 * correct) / n)
	};
}

/** Parole al minuto: parole trascritte / minuti di parlato. */
export function wordsPerMinute(wordCount: number, durationSec: number): number {
	if (durationSec <= 0) return 0;
	return Math.round(wordCount / (durationSec / 60));
}
