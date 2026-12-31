// Spiegazioni didattiche in italiano per gli errori di grammatica.
//
// Due fonti, tenute distinte perché hanno affidabilità diversa:
// 1. gli errori segnalati da Harper (harper.js): `explainHarperLint`
//    traduce la categoria in italiano e, quando il messaggio di Harper
//    corrisponde a un errore tipico di chi parla italiano, aggiunge una
//    spiegazione scritta qui, in italiano;
// 2. le "regole didattiche" (`didacticRules`): pochi controlli a espressioni
//    regolari per errori tipici da interferenza italiana che Harper
//    **non** segnala (verificato con harper.js 3.2.0 il 31 dicembre 2026:
//    "I have 20 years old", "He can to swim", "more tall",
//    "I have seen him yesterday" non producono alcun lint).
//    Sono regole strette e conservative: meglio non segnalare che segnalare
//    un falso errore. Non sono Harper: nell'interfaccia vanno mostrate
//    come "regola didattica", non come errore di Harper.
//
// Per gli altri errori di Harper si mostra il messaggio originale (in
// inglese) con la categoria tradotta: non si inventano regole.

export interface Explanation {
	title: string;
	text: string;
}

export interface DidacticIssue {
	start: number;
	end: number;
	problem: string;
	suggestion: string | null;
	explanation: Explanation;
}

/** Categoria Harper in italiano (etichetta breve). */
export function kindLabelIt(kind: string): string {
	const labels: Record<string, string> = {
		Agreement: 'Accordo',
		Grammar: 'Grammatica',
		Spelling: 'Ortografia',
		Punctuation: 'Punteggiatura',
		Capitalization: 'Maiuscole',
		Typo: 'Refuso',
		WordChoice: 'Scelta della parola',
		Usage: 'Uso',
		Style: 'Stile',
		Redundancy: 'Ridondanza',
		Repetition: 'Ripetizione',
		Formatting: 'Formattazione',
		Regionalism: 'Variante regionale',
		Readability: 'Leggibilità',
		BoundaryError: 'Confine di frase',
		Eggcorn: 'Parola confusa',
		Malapropism: 'Parola sbagliata',
		Nonstandard: 'Forma non standard',
		Miscellaneous: 'Altro',
		Enhancement: 'Miglioramento',
		WordOrder: 'Ordine delle parole'
	};
	return labels[kind] ?? kind;
}

/**
 * Spiegazione in italiano per un errore segnalato da Harper, quando il
 * messaggio corrisponde a un errore tipico di chi parla italiano.
 * Restituisce null quando non c'è una spiegazione dedicata: in quel caso
 * l'interfaccia mostra solo il messaggio originale di Harper.
 */
export function explainHarperLint(
	kind: string,
	message: string,
	problem: string
): Explanation | null {
	const msg = message.toLowerCase();
	const prob = problem.toLowerCase();

	if (msg.includes('indefinite article')) {
		return {
			title: 'Articolo indeterminativo: a / an',
			text: 'Davanti a una parola che inizia per suono vocalico si usa "an", non "a": an example, an hour. Davanti a consonante si usa "a": a book, a car. In italiano l’articolo non cambia così, perciò è facile sbagliare.'
		};
	}
	// Prima il caso specifico don't/doesn't, poi l'accordo generico:
	// il messaggio di Harper per "don't" è lo stesso dell'accordo generico.
	if (prob === "don't" || prob.includes("don't")) {
		return {
			title: 'Do / does: la terza persona singolare',
			text: 'Con he, she e it si usa "does" (e "doesn’t" al negativo), non "do": she doesn’t like, he doesn’t go. "Don’t" vale per I, you, we e they.'
		};
	}
	if (msg.includes('agree in grammatical number') || msg.includes('make the verb agree')) {
		return {
			title: 'Accordo soggetto–verbo',
			text: 'In inglese il verbo cambia con il soggetto: con he, she e it il presente prende -s (he goes, she doesn’t). In italiano la desinenza cambia a ogni persona; in inglese solo alla terza persona singolare.'
		};
	}
	if (msg.includes("doesn't need") || msg.includes('is a verb, so it')) {
		return {
			title: 'Alcuni verbi non vogliono "am" davanti',
			text: 'Verbi come agree, like, know sono già completi da soli: si dice "I agree", non "I am agree". In italiano diremmo "sono d’accordo", ma in inglese "agree" è già un verbo, non un aggettivo.'
		};
	}
	if (kind === 'Spelling') {
		return {
			title: 'Ortografia',
			text: 'La parola è scritta in modo diverso da come Harper se l’aspetta. Controlla il suggerimento: a volte è solo una lettera, a volte è una parola inglese simile ma diversa da quella che volevi dire.'
		};
	}
	if (kind === 'Capitalization') {
		return {
			title: 'Maiuscole',
			text: 'In inglese prendono la maiuscola i nomi propri, i giorni, i mesi e il pronome "I". "I" è sempre maiuscolo, anche in mezzo alla frase.'
		};
	}
	if (kind === 'Punctuation') {
		return {
			title: 'Punteggiatura',
			text: 'Harper segnala un problema di punteggiatura (virgole, punti, apostrofi). L’apostrofo in inglese serve per i possessivi (John’s book) e le forme contratte (don’t, it’s).'
		};
	}
	return null;
}

// ---------------------------------------------------------------------------
// Regole didattiche: errori tipici italiani che Harper non segnala.
// ---------------------------------------------------------------------------

const COMPARATIVES: Record<string, string> = {
	tall: 'taller',
	big: 'bigger',
	small: 'smaller',
	fast: 'faster',
	slow: 'slower',
	long: 'longer',
	short: 'shorter',
	high: 'higher',
	low: 'lower',
	old: 'older',
	young: 'younger',
	easy: 'easier',
	hard: 'harder',
	cheap: 'cheaper',
	rich: 'richer',
	strong: 'stronger',
	weak: 'weaker',
	hot: 'hotter',
	cold: 'colder',
	nice: 'nicer',
	safe: 'safer',
	dark: 'darker',
	light: 'lighter',
	near: 'nearer',
	far: 'farther'
};

const PAST_PARTICIPLES =
	'seen|been|done|gone|eaten|taken|given|written|spoken|bought|brought|caught|taught|thought|met|left|found|made|said|told|heard|kept|sent|spent|built|chosen|driven|forgotten|worn|broken|hidden|fallen|risen|stolen|woken';

/** Regole didattiche su un testo inglese. Restituisce gli errori trovati. */
export function didacticRules(text: string): DidacticIssue[] {
	const issues: DidacticIssue[] = [];
	const push = (start: number, end: number, problem: string, suggestion: string | null, explanation: Explanation) => {
		// Evita due segnalazioni sullo stesso pezzo di testo.
		if (issues.some((i) => start < i.end && end > i.start)) return;
		issues.push({ start, end, problem, suggestion, explanation });
	};

	// L'età si dice con "be": "I have 20 years old" -> "I am 20 years old".
	for (const m of text.matchAll(/\bhave (\d{1,3}) years old\b/gi)) {
		const n = m[1];
		push(m.index, m.index + m[0].length, m[0], `am ${n} years old`, {
			title: 'L’età si dice con il verbo be',
			text: 'In inglese l’età si esprime con "be", non con "have": I am 20 years old. "I have 20 years old" è un calco dell’italiano "ho 20 anni".'
		});
	}

	// Dopo i modali il verbo va senza "to": "can to swim" -> "can swim".
	for (const m of text.matchAll(/\b(can|could|must|should|will|would|may|might) to ([a-z]+)\b/gi)) {
		const modal = m[1];
		const verb = m[2];
		push(m.index, m.index + m[0].length, m[0], `${modal} ${verb}`, {
			title: 'Dopo i verbi modali, il verbo va senza "to"',
			text: 'Dopo can, must, should, will e gli altri modali il verbo va alla forma base, senza "to": can swim, must go. In italiano diremmo "posso nuotare", ma in inglese il "to" non ci va.'
		});
	}

	// Comparativo degli aggettivi corti: "more tall" -> "taller".
	for (const m of text.matchAll(
		/\bmore (tall|big|small|fast|slow|long|short|high|low|old|young|easy|hard|cheap|rich|strong|weak|hot|cold|nice|safe|dark|light|near|far)\b/gi
	)) {
		const adj = m[1].toLowerCase();
		push(m.index, m.index + m[0].length, m[0], COMPARATIVES[adj], {
			title: 'Comparativo degli aggettivi corti',
			text: 'Gli aggettivi di una sillaba formano il comparativo con -er: tall → taller, big → bigger. "More" si usa con gli aggettivi lunghi: more beautiful, more interesting.'
		});
	}

	// Present perfect + tempo concluso: "I have seen him yesterday" -> past simple.
	for (const m of text.matchAll(
		new RegExp(
			`\\b(have|has) (${PAST_PARTICIPLES})\\b[^.!?]{0,60}\\b(yesterday|last week|last month|last year|last night|last Monday|last Tuesday|last Wednesday|last Thursday|last Friday|last Saturday|last Sunday|\\d+ (days?|weeks?|months?|years?) ago)\\b`,
			'gi'
		)
	)) {
		push(m.index, m.index + m[0].length, m[0], null, {
			title: 'Present perfect e tempo concluso non vanno insieme',
			text: 'Con un tempo concluso (yesterday, last week, … ago) si usa il past simple, non il present perfect: "I saw him yesterday", non "I have seen him yesterday". Il present perfect (I have seen) si usa quando il "quando" non è precisato.'
		});
	}

	return issues.sort((a, b) => a.start - b.start);
}
