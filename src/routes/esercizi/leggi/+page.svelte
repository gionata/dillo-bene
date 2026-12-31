<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { readAloudTexts } from '../../../lib/config';
	import {
		Recorder,
		TinyAsrEngine,
		tinyasrUnsupportedReason,
		TINYASR_MODEL_DOWNLOAD_MB
	} from '../../../lib/tinyasr';
	import type { LoadProgress, TranscribeResult } from '../../../lib/tinyasr';
	import { compareWords, wordsPerMinute } from '../../../lib/compare';
	import type { Comparison } from '../../../lib/compare';
	import {
		applySuggestion,
		checkGrammar,
		harperUnsupportedReason,
		loadHarper,
		HARPER_WASM_MB
	} from '../../../lib/harper';
	import type { GrammarIssue, GrammarSuggestion } from '../../../lib/harper';
	import { SpeechPlayer, speechUnsupportedReason, wordSpans } from '../../../lib/speech';

	const text = readAloudTexts[0];
	const textWords = wordSpans(text.text);

	type Phase = 'idle' | 'loading' | 'ready' | 'recording' | 'transcribing' | 'done';

	let phase = $state<Phase>('idle');
	let error = $state<string | null>(null);
	let progress = $state<LoadProgress | null>(null);
	let transcribeDone = $state(0);
	let elapsed = $state(0);
	let result = $state<TranscribeResult | null>(null);
	let comparison = $state<Comparison | null>(null);

	// Grammatica Harper sulla trascrizione.
	type HarperPhase = 'idle' | 'loading' | 'ready' | 'error';
	let harperPhase = $state<HarperPhase>('idle');
	let harperError = $state<string | null>(null);
	let harperIssues = $state<GrammarIssue[] | null>(null);
	let harperMs = $state(0);

	let engine: TinyAsrEngine | null = null;
	let recorder: Recorder | null = null;
	let timer: ReturnType<typeof setInterval> | null = null;

	// Ascolto del modello con la voce di sistema.
	let speaker: SpeechPlayer | null = null;
	let speaking = $state(false);
	let speakingLoading = $state(false);
	let activeWord = $state<number | null>(null);
	let speechError = $state<string | null>(null);
	let speechSupported = $state(true);

	function stopTimer() {
		if (timer !== null) {
			clearInterval(timer);
			timer = null;
		}
	}

	function stopListening() {
		speaker?.stop();
		speaking = false;
		activeWord = null;
	}

	onMount(() => {
		const reason = speechUnsupportedReason();
		if (reason) {
			speechSupported = false;
			speechError = reason;
		}
	});

	onDestroy(() => {
		stopTimer();
		stopListening();
		recorder?.dispose();
		recorder = null;
		engine?.dispose();
		engine = null;
	});

	/** Legge il testo atteso con la voce di sistema (modello corretto). */
	async function listenModel() {
		if (speaking) {
			stopListening();
			return;
		}
		speechError = null;
		speakingLoading = true;
		try {
			speaker ??= new SpeechPlayer();
			await speaker.speak(text.text, {
				onWord: (i) => {
					activeWord = i;
				},
				onEnd: () => {
					speaking = false;
					activeWord = null;
				},
				onError: (m) => {
					speechError = m;
					speaking = false;
					activeWord = null;
				}
			});
			speaking = true;
		} catch (err) {
			speechError = err instanceof Error ? err.message : 'La lettura non è partita.';
			speaking = false;
			activeWord = null;
		} finally {
			speakingLoading = false;
		}
	}

	async function loadEngine() {
		error = null;
		const unsupported = tinyasrUnsupportedReason();
		if (unsupported) {
			error = unsupported;
			return;
		}
		phase = 'loading';
		progress = null;
		try {
			engine = new TinyAsrEngine();
			await engine.load((p) => {
				progress = p;
			});
			phase = 'ready';
		} catch (err) {
			engine?.dispose();
			engine = null;
			phase = 'idle';
			error = err instanceof Error ? err.message : 'Caricamento del modello fallito.';
		}
	}

	async function startRecording() {
		error = null;
		result = null;
		comparison = null;
		stopListening();
		try {
			recorder = await Recorder.start();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Microfono non disponibile.';
			return;
		}
		phase = 'recording';
		elapsed = 0;
		timer = setInterval(() => {
			elapsed = recorder?.elapsedSec ?? elapsed;
		}, 200);
	}

	async function stopAndTranscribe() {
		if (!recorder || !engine) return;
		stopTimer();
		phase = 'transcribing';
		transcribeDone = 0;
		try {
			const recording = await recorder.stop();
			recorder = null;
			if (recording.pcm.length < 16000) {
				error = 'Registrazione troppo corta: parla per almeno un secondo.';
				phase = 'ready';
				return;
			}
			const res = await engine.transcribe(recording.pcm, (done) => {
				transcribeDone = done;
			});
			result = res;
			comparison = compareWords(
				text.text,
				res.words.map((w) => w.text)
			);
			phase = 'done';
		} catch (err) {
			recorder?.dispose();
			recorder = null;
			phase = 'ready';
			error = err instanceof Error ? err.message : 'Trascrizione fallita.';
		}
	}

	function retry() {
		error = null;
		result = null;
		comparison = null;
		transcribeDone = 0;
		elapsed = 0;
		stopListening();
		harperPhase = 'idle';
		harperError = null;
		harperIssues = null;
		phase = 'ready';
	}

	async function checkHarper() {
		if (!result) return;
		const unsupported = harperUnsupportedReason();
		if (unsupported) {
			harperPhase = 'error';
			harperError = unsupported;
			return;
		}
		harperPhase = 'loading';
		harperError = null;
		harperIssues = null;
		try {
			await loadHarper();
			const t0 = performance.now();
			harperIssues = await checkGrammar(result.text);
			harperMs = performance.now() - t0;
			harperPhase = 'ready';
		} catch (err) {
			harperPhase = 'error';
			harperError =
				err instanceof Error
					? `Controllo grammaticale fallito: ${err.message}`
					: 'Controllo grammaticale fallito.';
		}
	}

	function applyHarperSuggestion(issue: GrammarIssue, suggestion: GrammarSuggestion) {
		if (!result) return;
		const fixed = applySuggestion(result.text, issue, suggestion);
		result = { ...result, text: fixed };
		// Le posizioni degli altri errori si riferivano al testo di prima.
		harperIssues = null;
		harperPhase = 'idle';
	}

	function harperSuggestionLabel(s: GrammarSuggestion): string {
		if (s.kind === 'remove') return 'Rimuovi';
		if (s.kind === 'insert') return `Aggiungi «${s.text}»`;
		return `Sostituisci con «${s.text}»`;
	}

	function formatSeconds(s: number): string {
		return `${s.toFixed(1)} s`;
	}
</script>

<svelte:head>
	<title>Leggi ad alta voce — Dillo Bene</title>
	<meta
		name="description"
		content="Leggi un testo inglese ad alta voce: TinyASR lo trascrive in locale e confronta parola per parola quello che hai detto con il testo atteso."
	/>
</svelte:head>

<h1>Leggi ad alta voce</h1>
<p>
	Leggi il testo qui sotto ad alta voce, in inglese. L'app trascrive quello che dici
	<strong>sul tuo dispositivo</strong> e confronta parola per parola con il testo atteso.
</p>

<section class="testo" aria-label="Testo da leggere">
	<h2>{text.title} <span class="livello">Livello {text.level}</span></h2>
	<p class="inglese" lang="en">{#each textWords as w, i}<span
				class="parola-letta {activeWord === i ? 'attiva' : ''}">{w.text}</span
			>{' '}{/each}</p>
	<p class="traduzione">{text.translation}</p>
	{#if speechSupported}
		<button onclick={listenModel} disabled={speakingLoading}>
			{speaking
				? '■ Ferma l’ascolto'
				: speakingLoading
					? 'Caricamento voce…'
					: '▶ Ascolta il modello'}
		</button>
		<p class="nota">
			Ascolta la pronuncia corretta prima di leggere, oppure dopo, per
			confrontarla con la tua. La parola pronunciata si evidenzia mentre viene letta.
		</p>
		{#if speechError}
			<p class="errore" role="alert">{speechError}</p>
		{/if}
	{:else if speechError}
		<p class="nota">{speechError}</p>
	{/if}
</section>

{#if error}
	<p class="errore" role="alert">{error}</p>
{/if}

{#if phase === 'idle'}
	<p>
		La prima volta il modello di trascrizione va scaricato: circa
		<strong>{TINYASR_MODEL_DOWNLOAD_MB} MB</strong> (motore + modello inglese).
		Resta poi nella cache del browser e le volte dopo non si riscarica.
		L'audio non lascia mai il tuo dispositivo.
	</p>
	<button class="primary" onclick={loadEngine}>Scarica il modello e prepara l'esercizio</button>
{/if}

{#if phase === 'loading' && progress}
	<p>{progress.label}</p>
	{#if progress.totalMB}
		<progress value={progress.loadedMB} max={progress.totalMB}></progress>
		<p>
			{progress.loadedMB.toFixed(1)} / {progress.totalMB.toFixed(1)} MB
			{#if progress.fromCache}(già in cache){/if}
		</p>
	{:else}
		<progress></progress>
	{/if}
	<p>Non chiudere la pagina durante il download.</p>
{/if}

{#if phase === 'ready'}
	<button class="primary" onclick={startRecording}>● Inizia a registrare</button>
	<p>Parla in modo naturale, a voce normale, vicino al microfono.</p>
{/if}

{#if phase === 'recording'}
	<p class="registrazione">● Registrazione in corso… {formatSeconds(elapsed)}</p>
	<button class="primary" onclick={stopAndTranscribe}>■ Ferma e trascrivi</button>
{/if}

{#if phase === 'transcribing'}
	<p>Trascrizione in corso…</p>
	<progress value={transcribeDone} max={1}></progress>
{/if}

{#if phase === 'done' && result && comparison}
	<section aria-label="Risultato">
		<h2>Risultato</h2>
		<p>
			Parole corrette: <strong>{comparison.correct} / {comparison.total}</strong>
			({comparison.score}%) · Velocità:
			<strong>{wordsPerMinute(result.words.length, result.durationSec)} parole/minuto</strong>
			· Durata: <strong>{formatSeconds(result.durationSec)}</strong>
			· Trascrizione in {(result.ms / 1000).toFixed(1)} s
		</p>

		{#if result.words.length === 0}
			<p class="errore">
				Non ho sentito parole: prova a parlare più vicino al microfono e a voce
				più alta, poi riprova.
			</p>
		{:else}
			<h3>Quello che hai detto</h3>
			<p class="trascritto" lang="en">{result.text}</p>

			<h3>Confronto con il testo atteso</h3>
			<p class="legenda">
				<span class="parola corretta">verde: corretta</span> ·
				<span class="parola sostituita">rossa: detta diversamente</span> ·
				<span class="parola omessa">barrata: omessa</span>
			</p>
			<p class="confronto" lang="en">
				{#each comparison.aligned as w, i}
					<span
						class="parola {w.status} {activeWord === i ? 'parlata' : ''}"
						title={w.said ? `Detto: ${w.said}` : 'Non detta'}
					>
						{w.expected}{#if w.status === 'substituted'} <small>→ {w.said}</small>{/if}
					</span>{' '}
				{/each}
			</p>
			{#if comparison.added.length > 0}
				<p>Parole in più rispetto al testo: <strong>{comparison.added.join(', ')}</strong></p>
			{/if}
		{/if}

		<h3>Ascolta come si dice</h3>
		<p>
			Riascolta la versione corretta del testo e confrontala con come l’hai
			detta tu, poi riprova con lo stesso testo.
		</p>
		{#if speechSupported}
			<button onclick={listenModel} disabled={speakingLoading}>
				{speaking
					? '■ Ferma l’ascolto'
					: speakingLoading
						? 'Caricamento voce…'
						: '▶ Ascolta come si dice'}
			</button>
		{/if}
		{#if speechError}
			<p class="errore" role="alert">{speechError}</p>
		{/if}

		<h3>Grammatica (Harper, in locale)</h3>
		{#if harperPhase === 'idle'}
			<p>
				Controlla la grammatica di quello che hai detto con Harper, sempre sul
				tuo dispositivo.
			</p>
			<button onclick={checkHarper}>Controlla la grammatica</button>
		{:else if harperPhase === 'loading'}
			<p>Caricamento di Harper in corso… (circa {HARPER_WASM_MB} MB la prima volta, poi in cache)</p>
			<progress></progress>
		{:else if harperPhase === 'error' && harperError}
			<p class="errore" role="alert">{harperError}</p>
			<button onclick={checkHarper}>Riprova il controllo grammaticale</button>
		{:else if harperPhase === 'ready' && harperIssues !== null}
			{#if harperIssues.length === 0}
				<p>
					Harper non trova errori di grammatica nella trascrizione (controllo in
					{(harperMs / 1000).toFixed(1)} s). Attenzione: Harper non vede tutti gli
					errori, e un errore di trascrizione può nascondere un errore di grammatica.
				</p>
			{:else}
				<p>Harper ha trovato {harperIssues.length} {harperIssues.length === 1 ? 'errore' : 'errori'}:</p>
				<ul class="errori">
					{#each harperIssues as issue (issue.start + '-' + issue.end + '-' + issue.problem)}
						<li>
							<p>
								<strong lang="en">«{issue.problem}»</strong>
								— {issue.kindLabel}
								{#if issue.source === 'regola'}(regola didattica){/if}
							</p>
							{#if issue.source === 'harper'}
								<p class="messaggio">
									Harper (in inglese): <span lang="en">{issue.message}</span>
								</p>
							{/if}
							{#if issue.explanation}
								<p>
									<strong>{issue.explanation.title}.</strong>
									{issue.explanation.text}
								</p>
							{/if}
							{#if issue.suggestions.length > 0}
								<div class="azioni">
									{#each issue.suggestions as sug (sug.kind + sug.text)}
										<button onclick={() => applyHarperSuggestion(issue, sug)}>
											{harperSuggestionLabel(sug)}
										</button>
									{/each}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
				<p class="nota">
					Se hai applicato un suggerimento, la trascrizione qui sopra è cambiata:
					premi di nuovo «Controlla la grammatica» per ricontrollarla.
				</p>
			{/if}
		{/if}

		<button class="primary" onclick={retry}>Riprova con lo stesso testo</button>
	</section>
	<p class="nota">
		La trascrizione è sperimentale: TinyASR può sbagliare, soprattutto con accenti
		forti o rumore di fondo. Se una parola ti sembra corretta ma risulta sbagliata,
		riascolta la registrazione e confrontala con il testo.
	</p>
{/if}

<p><a href={resolve('/esercizi')}>← Torna agli esercizi</a></p>

<style>
	.testo {
		background: #f6f6f4;
		border: 1px solid #ddd;
		border-radius: 0.5rem;
		padding: 1rem;
		margin: 1rem 0;
	}
	.livello {
		font-size: 0.85rem;
		font-weight: 400;
		color: #555;
	}
	.inglese {
		font-size: 1.25rem;
		line-height: 1.6;
	}
	.traduzione {
		color: #555;
		font-style: italic;
	}
	button {
		font: inherit;
		padding: 0.6rem 1.2rem;
		border-radius: 0.5rem;
		border: 1px solid #0b6e4f;
		background: #fff;
		color: #0b6e4f;
		cursor: pointer;
	}
	button.primary {
		background: #0b6e4f;
		color: #fff;
	}
	progress {
		width: 100%;
		height: 0.75rem;
	}
	.errore {
		background: #fdecea;
		border: 1px solid #f5c6c0;
		border-radius: 0.5rem;
		padding: 0.75rem 1rem;
	}
	.registrazione {
		color: #c23b2b;
		font-weight: 700;
	}
	.trascritto {
		background: #f6f6f4;
		border: 1px solid #ddd;
		border-radius: 0.5rem;
		padding: 0.75rem 1rem;
		font-size: 1.1rem;
	}
	.confronto {
		font-size: 1.15rem;
		line-height: 2;
	}
	.parola {
		border-radius: 0.25rem;
		padding: 0.1rem 0.25rem;
	}
	.parola.corretta {
		background: #dcf2e3;
	}
	.parola.sostituita {
		background: #fdecea;
	}
	.parola.omessa {
		background: #fff3cd;
		text-decoration: line-through;
	}
	.parola small {
		font-size: 0.8rem;
	}
	.parola-letta {
		border-radius: 0.25rem;
		padding: 0.1rem 0.25rem;
	}
	.parola-letta.attiva,
	.parola.parlata {
		background: #bbdefb;
		outline: 2px solid #64b5f6;
	}
	.legenda {
		color: #555;
		font-size: 0.9rem;
	}
	.errori {
		padding-left: 1.25rem;
	}
	.errori li {
		margin: 0.75rem 0;
	}
	.messaggio {
		color: #555;
		font-size: 0.95rem;
	}
	.azioni {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0.5rem 0;
	}
	.nota {
		color: #555;
		font-size: 0.9rem;
	}
</style>
