// Configurazione dell'app Dillo Bene.
//
// La stessa base di codice serve per più coppie di lingue:
// basta cambiare `targetLang` (e i contenuti degli esercizi) per
// ottenere, ad esempio, l'app per lo spagnolo con interfaccia in italiano.
// La lingua dell'interfaccia resta l'italiano in entrambi i casi.

export const appName = 'Dillo Bene';

// Lingua di studio: inglese (codice BCP 47).
// Pacchetto TinyASR usato: en-es-it-pt (inglese, spagnolo, italiano, portoghese).
export const targetLang = 'en' as const;
export const targetLangName = 'inglese';

// Lingua dell'interfaccia e delle spiegazioni didattiche.
export const uiLang = 'it' as const;
export const uiLangName = 'italiano';

// Tipi di esercizio dell'MVP.
export interface Exercise {
	id: 'read-aloud' | 'shadowing' | 'free-speaking';
	title: string;
	description: string;
}

export const exercises: Exercise[] = [
	{
		id: 'read-aloud',
		title: 'Leggi ad alta voce',
		description:
			'Leggi un testo noto ad alta voce. La trascrizione viene confrontata parola per parola con il testo atteso: omissioni, sostituzioni e aggiunte vengono evidenziate.'
	},
	{
		id: 'shadowing',
		title: 'Ripeti dopo il modello',
		description:
			'Ascolta una frase di esempio e ripetila subito dopo. Allena ritmo, accento di frase e suoni difficili per chi parla italiano, come th e h aspirata.'
	},
	{
		id: 'free-speaking',
		title: 'Rispondi a un prompt',
		description:
			'Parla liberamente per rispondere a una domanda o descrivere un’immagine. Vengono misurati fluidità, pause, velocità e correttezza grammaticale.'
	}
];
