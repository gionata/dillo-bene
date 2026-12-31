<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		grammarExercises,
		checkAnswer
	} from '../../../lib/grammar-exercises';
	import type { GrammarExercise } from '../../../lib/grammar-exercises';
	import {
		applySuggestion,
		checkGrammar,
		harperUnsupportedReason,
		loadHarper,
		HARPER_WASM_MB
	} from '../../../lib/harper';
	import type { GrammarIssue, GrammarSuggestion } from '../../../lib/harper';
	import { SpeechPlayer, speechUnsupportedReason, wordSpans } from '../../../lib/speech';

	type HarperPhase = 'idle' | 'loading' | 'ready' | 'error';

	let harperPhase = $state<HarperPhase>('idle');
	let harperError = $state<string | null>(null);

	// Ascolto della frase corretta con la voce di sistema.
	let speaker: SpeechPlayer | null = null;
	let speakingExId = $state<string | null>(null);
	let speakingWord = $state<number | null>(null);
	let speakingLoadingId = $state<string | null>(null);
	let speechError = $state<string | null>(null);
	let speechErrorId = $state<string | null>(null);
	let speechSupported = $state(true);

	onMount(() => {
		const reason = speechUnsupportedReason();
		if (reason) {
			speechSupported = false;
			speechError = reason;
		}
	});

	onDestroy(() => {
		speaker?.stop();
	});

	function stopListening() {
		speaker?.stop();
		speakingExId = null;
		speakingWord = null;
	}

	/** Legge la frase corretta dell'esercizio con la voce di sistema. */
	async function listenCorrect(ex: GrammarExercise) {
		if (speakingExId === ex.id) {
			stopListening();
			return;
		}
		stopListening();
		speechError = null;
		speechErrorId = null;
		speakingLoadingId = ex.id;
		try {
			speaker ??= new SpeechPlayer();
			await speaker.speak(ex.correct, {
				onWord: (i) => {
					speakingWord = i;
				},
				onEnd: () => {
					speakingExId = null;
					speakingWord = null;
				},
				onError: (m) => {
					speechError = m;
					speechErrorId = ex.id;
					speakingExId = null;
					speakingWord = null;
				}
			});
			speakingExId = ex.id;
		} catch (err) {
			speechError = err instanceof Error ? err.message : 'La lettura non è partita.';
			speechErrorId = ex.id;
			speakingExId = null;
			speakingWord = null;
		} finally {
			speakingLoadingId = null;
		}
	}

	// Stato per esercizio: risposta, verificato, corretto, soluzione mostrata.
	let answers = $state<Record<string, string>>(
		Object.fromEntries(grammarExercises.map((e) => [e.id, e.wrong]))
	);
	let checked = $state<Record<string, boolean>>({});
	let correct = $state<Record<string, boolean>>({});
	let showSolution = $state<Record<string, boolean>>({});
	let issues = $state<Record<string, GrammarIssue[]>>({});
	let checking = $state<Record<string, boolean>>({});

	const score = $derived(
		grammarExercises.filter((e) => checked[e.id] && correct[e.id]).length
	);
	const checkedCount = $derived(grammarExercises.filter((e) => checked[e.id]).length);

	async function ensureHarper(): Promise<boolean> {
		if (harperPhase === 'ready') return true;
		// Se un altro controllo sta già caricando Harper, si attende lo
		// stesso caricamento (loadHarper condivide la promessa).
		const unsupported = harperUnsupportedReason();
		if (unsupported) {
			harperPhase = 'error';
			harperError = unsupported;
			return false;
		}
		harperPhase = 'loading';
		harperError = null;
		try {
			await loadHarper();
			harperPhase = 'ready';
			return true;
		} catch (err) {
			harperPhase = 'error';
			harperError =
				err instanceof Error
					? `Harper non si è caricato: ${err.message}`
					: 'Harper non si è caricato.';
			return false;
		}
	}

	async function check(ex: GrammarExercise) {
		const answer = answers[ex.id] ?? '';
		checked[ex.id] = true;
		correct[ex.id] = checkAnswer(answer, ex).correct;
		// Harper: secondo parere sulla frase scritta dall'utente.
		checking[ex.id] = true;
		try {
			if (await ensureHarper()) {
				issues[ex.id] = await checkGrammar(answer);
			} else {
				issues[ex.id] = [];
			}
		} catch {
			issues[ex.id] = [];
			if (harperPhase !== 'error') {
				harperPhase = 'error';
				harperError = 'Controllo Harper fallito: riprova.';
			}
		} finally {
			checking[ex.id] = false;
		}
	}

	function apply(ex: GrammarExercise, issue: GrammarIssue, suggestion: GrammarSuggestion) {
		answers[ex.id] = applySuggestion(answers[ex.id], issue, suggestion);
		// Le posizioni degli altri errori si riferivano al testo di prima:
		// si ricontrolla da capo.
		issues[ex.id] = [];
		checked[ex.id] = false;
	}

	function reset(ex: GrammarExercise) {
		if (speakingExId === ex.id) stopListening();
		answers[ex.id] = ex.wrong;
		checked[ex.id] = false;
		correct[ex.id] = false;
		showSolution[ex.id] = false;
		issues[ex.id] = [];
	}

	function suggestionLabel(s: GrammarSuggestion): string {
		if (s.kind === 'remove') return 'Rimuovi';
		if (s.kind === 'insert') return `Aggiungi «${s.text}»`;
		return `Sostituisci con «${s.text}»`;
	}
</script>

<svelte:head>
	<title>Esercizi di grammatica — Dillo Bene</title>
	<meta
		name="description"
		content="Correggi frasi inglesi con errori tipici di chi parla italiano. Controllo in locale con Harper e spiegazioni in italiano."
	/>
</svelte:head>

<h1>Esercizi di grammatica</h1>
<p>
	Otto frasi in inglese, ognuna con un errore tipico di chi parla italiano.
	Correggi la frase e premi <strong>Controlla</strong>: il confronto con la
	soluzione attesa dice se è giusta, e Harper (in locale, sul tuo dispositivo)
	dà un secondo parere.
</p>
<p class="nota">
	Harper non vede tutti gli errori: per esempio non segnala «I have 20 years
	old» né «He can to swim». Per questo la soluzione attesa e la spiegazione
	in italiano contano più di Harper — dove Harper non vede l’errore, te lo
	diciamo esplicitamente.
</p>

<p>
	Punteggio: <strong>{score} / {grammarExercises.length}</strong>
	{#if checkedCount > 0}({checkedCount} verificate){/if}
</p>

{#if harperPhase === 'loading'}
	<p>Caricamento di Harper in corso… (circa {HARPER_WASM_MB} MB la prima volta, poi in cache)</p>
	<progress></progress>
{/if}
{#if harperError}
	<p class="errore" role="alert">{harperError}</p>
{/if}
{#if !speechSupported && speechError}
	<p class="nota">{speechError}</p>
{/if}

{#each grammarExercises as ex, i (ex.id)}
	<section class="esercizio" aria-label={`Esercizio ${i + 1}: ${ex.topic}`}>
		<h2>
			{i + 1}. {ex.topic}
			<span class="livello">Livello {ex.level}</span>
		</h2>
		<p class="frase" lang="en">{ex.wrong}</p>
		<p class="indizio">Indizio: {ex.hint}</p>

		<label>
			La tua correzione
			<textarea
				rows="2"
				lang="en"
				bind:value={answers[ex.id]}
				aria-label={`Correzione per l'esercizio ${i + 1}`}
			></textarea>
		</label>

		<div class="azioni">
			<button class="primary" onclick={() => check(ex)} disabled={checking[ex.id]}>
				{checking[ex.id] ? 'Controllo…' : 'Controlla'}
			</button>
			<button onclick={() => (showSolution[ex.id] = !showSolution[ex.id])}>
				{showSolution[ex.id] ? 'Nascondi soluzione' : 'Mostra soluzione'}
			</button>
			<button onclick={() => reset(ex)}>Ricomincia</button>
		</div>

		{#if checked[ex.id]}
			{#if correct[ex.id]}
				<p class="giusta" role="status">✓ Corretta! Corrisponde alla soluzione attesa.</p>
			{:else}
				<p class="sbagliata" role="status">
					Non ancora: confronta la tua frase con la soluzione qui sotto.
				</p>
			{/if}
		{/if}

		{#if showSolution[ex.id] || (checked[ex.id] && !correct[ex.id])}
			<div class="soluzione">
				<p>
					<strong>Soluzione:</strong>
					<span lang="en"
						>{#each wordSpans(ex.correct) as w, j}<span
								class="parola-letta {speakingExId === ex.id && speakingWord === j ? 'attiva' : ''}">{w.text}</span
							>{' '}{/each}</span
					>
				</p>
				<p>{ex.explanation}</p>
				{#if speechSupported}
					<button
						onclick={() => listenCorrect(ex)}
						disabled={speakingLoadingId !== null && speakingLoadingId !== ex.id}
					>
						{speakingExId === ex.id
							? '■ Ferma l’ascolto'
							: speakingLoadingId === ex.id
								? 'Caricamento voce…'
								: '▶ Ascolta la frase corretta'}
					</button>
				{/if}
				{#if speechError && speechErrorId === ex.id}
					<p class="errore" role="alert">{speechError}</p>
				{/if}
				{#if !ex.harperCatches}
					<p class="nota">
						Nota: Harper <strong>non</strong> segnala questo errore — per questo
						serve la regola qui sopra.
					</p>
				{/if}
			</div>
		{/if}

		{#if checked[ex.id] && !checking[ex.id]}
			{#if (issues[ex.id] ?? []).length === 0}
				<p class="nota">
					Harper non trova errori di grammatica nella tua frase.
					{#if !correct[ex.id]}
						Attenzione però: Harper non vede tutti gli errori (vedi la soluzione).
					{/if}
				</p>
			{:else}
				<h3>Cosa dice Harper della tua frase</h3>
				<ul class="errori">
					{#each issues[ex.id] as issue (issue.start + '-' + issue.end + '-' + issue.problem)}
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
										<button onclick={() => apply(ex, issue, sug)}>
											{suggestionLabel(sug)}
										</button>
									{/each}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</section>
{/each}

<p><a href={resolve('/esercizi')}>← Torna agli esercizi</a></p>

<style>
	.nota {
		color: #555;
		font-size: 0.9rem;
	}
	.esercizio {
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
	.frase {
		font-size: 1.2rem;
	}
	.indizio {
		color: #555;
		font-style: italic;
	}
	label {
		display: block;
		font-weight: 700;
		margin: 0.5rem 0;
	}
	textarea {
		display: block;
		width: 100%;
		box-sizing: border-box;
		font: inherit;
		padding: 0.5rem;
		margin-top: 0.25rem;
		border: 1px solid #999;
		border-radius: 0.5rem;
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
	button:disabled {
		opacity: 0.6;
		cursor: wait;
	}
	.azioni {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0.5rem 0;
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
	.giusta {
		background: #dcf2e3;
		border: 1px solid #a3d9b1;
		border-radius: 0.5rem;
		padding: 0.75rem 1rem;
	}
	.sbagliata {
		background: #fff3cd;
		border: 1px solid #ffe082;
		border-radius: 0.5rem;
		padding: 0.75rem 1rem;
	}
	.soluzione {
		background: #f6f6f4;
		border: 1px solid #ddd;
		border-radius: 0.5rem;
		padding: 0.75rem 1rem;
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
	.parola-letta {
		border-radius: 0.25rem;
		padding: 0.1rem 0.25rem;
	}
	.parola-letta.attiva {
		background: #bbdefb;
		outline: 2px solid #64b5f6;
	}
</style>
