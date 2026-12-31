<script lang="ts">
	import { resolve } from '$app/paths';
	import { appName, targetLangName, uiLangName } from '../lib/config';
</script>

<svelte:head>
	<title>{appName} — Impara l'inglese parlando</title>
	<meta
		name="description"
		content="Dillo Bene: esercizi di dizione, sintassi e grammatica inglese per chi parla italiano. Tutto sul tuo dispositivo, niente server."
	/>
</svelte:head>

<h1>{appName}</h1>
<p><strong>Impara l'inglese parlando.</strong></p>
<p>
	Dillo Bene è un'app per utenti italiani che imparano l'inglese. Parli ad alta voce,
	l'app trascrive quello che dici, ti mostra gli errori di pronuncia e di grammatica
	e ti spiega in italiano come correggerli.
</p>

<h2>Come funziona</h2>
<ul>
	<li>
		<strong>Trascrizione in locale:</strong> il modello TinyASR gira direttamente nel browser
		o sul telefono, con WebAssembly. L'audio non lascia mai il tuo dispositivo.
	</li>
	<li>
		<strong>Grammatica in locale:</strong> il controllo grammaticale inglese (Harper)
		gira anch'esso sul dispositivo.
	</li>
	<li>
		<strong>Ascolto del modello:</strong> la pronuncia corretta si può ascoltare
		con la voce del dispositivo, prima di parlare e dopo, per confrontarla
		con la propria.
	</li>
	<li>
		<strong>Spiegazioni in italiano:</strong> gli errori tipici di chi parla italiano
		— articoli, preposizioni, <em>do/does</em>, present perfect — spiegati in italiano.
	</li>
</ul>

<p>
	Lingua di studio: <strong>{targetLangName}</strong> · Lingua dell'interfaccia:
	<strong>{uiLangName}</strong>
</p>

<p>
	<a href={resolve('/esercizi')}>Vai agli esercizi →</a>
</p>

<p class="stato">
	<strong>Stato:</strong> trascrizione e grammatica attive in via sperimentale. L'esercizio
	<a href={resolve('/esercizi/leggi')}>«Leggi ad alta voce»</a> usa TinyASR in locale
	(modello inglese, circa 32 MB al primo uso, poi in cache) e Harper in locale per la
	grammatica (circa 20 MB al primo uso, poi in cache). Gli
	<a href={resolve('/esercizi/grammatica')}>esercizi di grammatica</a> sono otto frasi
	da correggere, con spiegazioni in italiano.
</p>

<style>
	.stato {
		background: #fff8e1;
		border: 1px solid #ffe082;
		border-radius: 0.5rem;
		padding: 0.75rem 1rem;
	}
</style>
