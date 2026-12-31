// Esercizi di grammatica: frasi inglesi con errori tipici da interferenza
// italiana, da correggere. Ogni esercizio ha la soluzione attesa e una
// spiegazione in italiano scritta qui nel codice.
//
// Nota onesta su Harper (verificato con harper.js 3.2.0 in Node il
// 31 dicembre 2026, su queste stesse frasi): Harper segnala gli errori
// degli esercizi 1–4 (terza persona, do/does, a/an, "I am agree"), ma
// **non** segnala quelli degli esercizi 5–8 (età con "have", modale + "to",
// comparativo "more tall", present perfect + "yesterday"). Per questo il
// confronto con la soluzione attesa è il giudizio principale dell'esercizio
// e Harper è solo un secondo parere: l'interfaccia lo dice chiaramente
// dove Harper non vede l'errore.

export interface GrammarExercise {
	id: string;
	topic: string;
	level: string;
	/** Frase sbagliata (errore tipico italiano). */
	wrong: string;
	/** Frase corretta attesa. */
	correct: string;
	/** Spiegazione in italiano della regola. */
	explanation: string;
	/** Indizio in italiano, senza rivelare la soluzione. */
	hint: string;
	/** Harper segnala questo errore? (verificato, vedi nota sopra) */
	harperCatches: boolean;
}

export const grammarExercises: GrammarExercise[] = [
	{
		id: 'third-person-s',
		topic: 'Terza persona -s',
		level: 'A2',
		wrong: 'He go to school every day.',
		correct: 'He goes to school every day.',
		explanation:
			'Con he, she e it il verbo al presente prende -s: he goes, she works. In italiano la desinenza cambia a ogni persona; in inglese solo alla terza persona singolare.',
		hint: 'Pensa a cosa succede al verbo con "he" al presente.',
		harperCatches: true
	},
	{
		id: 'do-does',
		topic: 'Do / does',
		level: 'A2',
		wrong: "She don't like apples.",
		correct: "She doesn't like apples.",
		explanation:
			'Con he, she e it si usa "does" (e "doesn’t" al negativo), non "do": she doesn’t like, he doesn’t go. "Don’t" vale per I, you, we e they.',
		hint: 'Il soggetto è "she": quale forma del verbo "do" ci vuole?',
		harperCatches: true
	},
	{
		id: 'a-an',
		topic: 'Articolo a / an',
		level: 'A2',
		wrong: 'This is a example of a good book.',
		correct: 'This is an example of a good book.',
		explanation:
			'Davanti a una parola che inizia per suono vocalico si usa "an": an example, an hour. Davanti a consonante si usa "a": a book, a car.',
		hint: 'La parola dopo l’articolo inizia per vocale: quale articolo ci vuole?',
		harperCatches: true
	},
	{
		id: 'am-agree',
		topic: 'Verbi senza "am"',
		level: 'A2',
		wrong: 'I am agree with you.',
		correct: 'I agree with you.',
		explanation:
			'"Agree" è un verbo completo: si dice "I agree". In italiano diremmo "sono d’accordo" con il verbo essere, ma in inglese "agree" non è un aggettivo e non vuole "am" davanti.',
		hint: '"Agree" è un verbo, non un aggettivo: serve davvero "am"?',
		harperCatches: true
	},
	{
		id: 'age-with-be',
		topic: 'L’età con "be"',
		level: 'A2',
		wrong: 'I have 20 years old.',
		correct: 'I am 20 years old.',
		explanation:
			'L’età in inglese si dice con il verbo "be": I am 20 years old. "I have 20 years old" è un calco dell’italiano "ho 20 anni".',
		hint: 'In inglese l’età non si "ha": con quale verbo si dice?',
		harperCatches: false
	},
	{
		id: 'modal-no-to',
		topic: 'Modali senza "to"',
		level: 'A2',
		wrong: 'He can to swim very well.',
		correct: 'He can swim very well.',
		explanation:
			'Dopo i verbi modali (can, must, should, will…) il verbo va alla forma base, senza "to": can swim, must go. In italiano diremmo "posso nuotare", ma in inglese il "to" non ci va.',
		hint: 'Dopo "can" il verbo va alla forma base: cosa va tolto?',
		harperCatches: false
	},
	{
		id: 'comparative-er',
		topic: 'Comparativo -er',
		level: 'A2',
		wrong: 'She is more tall than me.',
		correct: 'She is taller than me.',
		explanation:
			'Gli aggettivi di una sillaba formano il comparativo con -er: tall → taller, big → bigger. "More" si usa con gli aggettivi lunghi: more beautiful, more interesting.',
		hint: '"Tall" è un aggettivo corto: come si forma il suo comparativo?',
		harperCatches: false
	},
	{
		id: 'present-perfect-past',
		topic: 'Present perfect e tempo concluso',
		level: 'B1',
		wrong: 'I have seen him yesterday.',
		correct: 'I saw him yesterday.',
		explanation:
			'Con un tempo concluso (yesterday, last week, … ago) si usa il past simple, non il present perfect: "I saw him yesterday". Il present perfect ("I have seen") si usa quando il "quando" non è precisato.',
		hint: '"Yesterday" è un tempo concluso: quale tempo verbale ci vuole?',
		harperCatches: false
	}
];

/** Normalizza una frase per il confronto: minuscole, spazi singoli, niente punto finale, apostrofi uniformati. */
export function normalizeSentence(sentence: string): string {
	return sentence
		.trim()
		.toLowerCase()
		.replace(/[’‘]/g, "'")
		.replace(/\s+/g, ' ')
		.replace(/[.!?]+$/, '');
}

export interface AnswerCheck {
	correct: boolean;
}

export function checkAnswer(userText: string, exercise: GrammarExercise): AnswerCheck {
	return { correct: normalizeSentence(userText) === normalizeSentence(exercise.correct) };
}
