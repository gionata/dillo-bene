// Controllo grammaticale inglese in locale con Harper (harper.js).
//
// Fonti verificate il 31 dicembre 2026:
// - pacchetto npm ufficiale `harper.js` 3.2.0, Apache-2.0, repo
//   https://github.com/Automattic/harper (packages/harper.js);
// - docs ufficiali: https://writewithharper.com/docs/harperjs/introduction
//   ("npm install --save harper.js", API in early access) e
//   https://writewithharper.com/docs/harperjs/node (in Node si usa
//   LocalLinter; in browser è consigliato WorkerLinter, che gira in un
//   Web Worker e non blocca l'interfaccia);
// - API: `new WorkerLinter({ binary, dialect: Dialect.American })` /
//   `new LocalLinter({ binary, dialect })`, poi `setup()` e
//   `lint(text, { language: 'plaintext' })` -> Lint[] con `span().start/end`,
//   `message()`, `lint_kind()`, `get_problem_text()` e `suggestions()`
//   (Suggestion: `kind()` 0 Replace / 1 Remove / 2 InsertAfter,
//   `get_replacement_text()`).
//
// Scelta di caricamento: il pacchetto npm è la via ufficiale documentata.
// Il WASM di Harper (harper_wasm_bg.wasm, ~20,6 MB) viene emesso da Vite
// come asset della build (nome con hash, in cache dopo il primo uso) e
// caricato solo al primo controllo grammaticale (import dinamico), mai
// committato nel repo (node_modules/ e build/ non sono nel repo).
// Niente CDN esterno a runtime: il sito resta autocontenuto e funziona
// anche offline dopo il primo caricamento. L'inglese controllato è
// americano (Dialect.American), il più comune nei materiali didattici.
//
// Nel browser si usa WorkerLinter; se il worker non parte (alcuni WebView
// o browser particolari), si ripiega su LocalLinter sullo stesso thread:
// per testi brevi il controllo resta sotto il secondo.

import type { Dialect as DialectType, Linter } from 'harper.js';
import { didacticRules, explainHarperLint, kindLabelIt } from './grammar-explanations';

export const HARPER_VERSION = '3.2.0';
export const HARPER_WASM_MB = 20.6;

export type SuggestionKind = 'replace' | 'remove' | 'insert';

export interface GrammarSuggestion {
	kind: SuggestionKind;
	text: string;
}

/** Un errore grammaticale, in forma semplice e serializzabile. */
export interface GrammarIssue {
	start: number;
	end: number;
	problem: string;
	/** Messaggio originale di Harper (inglese) o della regola didattica (italiano). */
	message: string;
	kind: string;
	kindLabel: string;
	source: 'harper' | 'regola';
	suggestions: GrammarSuggestion[];
	explanation: { title: string; text: string } | null;
}

// Istanza condivisa: si carica una sola volta per sessione di pagina.
let linterPromise: Promise<Linter> | null = null;

async function createLinter(): Promise<Linter> {
	const harper = await import('harper.js');
	const { binary } = await import('harper.js/binary');
	const dialect: DialectType = harper.Dialect.American;
	// Prima scelta: worker dedicato (docs ufficiali per il browser).
	try {
		const workerLinter = new harper.WorkerLinter({ binary, dialect });
		await workerLinter.setup();
		return workerLinter;
	} catch (err) {
		// Ripiego: stesso motore, sullo stesso thread. Per testi brevi
		// (frasi ed esercizi) il controllo resta veloce.
		try {
			const local = new harper.LocalLinter({ binary, dialect });
			await local.setup();
			return local;
		} catch {
			throw err instanceof Error ? err : new Error('Avvio di Harper fallito.');
		}
	}
}

/** Carica Harper (prima volta: ~20 MB di WASM, poi in cache del browser). */
export function loadHarper(): Promise<Linter> {
	if (!linterPromise) linterPromise = createLinter();
	return linterPromise;
}

/** True se il browser può far girare Harper, altrimenti il motivo in italiano. */
export function harperUnsupportedReason(): string | null {
	if (typeof window === 'undefined') return 'Questa pagina va aperta in un browser.';
	if (typeof WebAssembly === 'undefined') return 'Questo browser non supporta WebAssembly.';
	if (typeof Worker === 'undefined')
		return 'Questo browser non supporta i Web Worker, necessari per Harper.';
	return null;
}

function suggestionKindName(kind: number): SuggestionKind {
	if (kind === 1) return 'remove';
	if (kind === 2) return 'insert';
	return 'replace';
}

/**
 * Controlla un testo inglese in locale con Harper + regole didattiche.
 * Restituisce gli errori in ordine di posizione nel testo. Non lancia
 * eccezioni per testi vuoti: restituisce un array vuoto.
 */
export async function checkGrammar(text: string): Promise<GrammarIssue[]> {
	if (!text.trim()) return [];
	const linter = await loadHarper();
	const issues: GrammarIssue[] = [];

	const lints = await linter.lint(text, { language: 'plaintext' });
	try {
		for (const lint of lints) {
			const span = lint.span();
			const kind = lint.lint_kind();
			const message = lint.message();
			const problem = lint.get_problem_text();
			issues.push({
				start: span.start,
				end: span.end,
				problem,
				message,
				kind,
				kindLabel: kindLabelIt(kind),
				source: 'harper',
				suggestions: lint.suggestions().map((s) => ({
					kind: suggestionKindName(s.kind()),
					text: s.get_replacement_text()
				})),
				explanation: explainHarperLint(kind, message, problem)
			});
		}
	} finally {
		for (const lint of lints) {
			try {
				lint.free();
			} catch {
				// Alcune implementazioni non richiedono free(): ignorare.
			}
		}
	}

	// Regole didattiche per gli errori tipici italiani che Harper non vede.
	// Se Harper ha già segnalato lo stesso pezzo di testo, la regola non
	// aggiunge un doppione.
	for (const rule of didacticRules(text)) {
		if (issues.some((i) => rule.start < i.end && rule.end > i.start)) continue;
		issues.push({
			start: rule.start,
			end: rule.end,
			problem: rule.problem,
			message: rule.explanation.title,
			kind: 'Regola didattica',
			kindLabel: 'Regola didattica',
			source: 'regola',
			suggestions:
				rule.suggestion === null ? [] : [{ kind: 'replace', text: rule.suggestion }],
			explanation: rule.explanation
		});
	}

	return issues.sort((a, b) => a.start - b.start);
}

/** Applica un suggerimento a un testo (sostituzione sul segmento segnalato). */
export function applySuggestion(text: string, issue: GrammarIssue, suggestion: GrammarSuggestion): string {
	if (suggestion.kind === 'remove') return text.slice(0, issue.start) + text.slice(issue.end);
	if (suggestion.kind === 'insert')
		return text.slice(0, issue.end) + suggestion.text + text.slice(issue.end);
	return text.slice(0, issue.start) + suggestion.text + text.slice(issue.end);
}
