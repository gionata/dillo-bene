<script lang="ts">
	import { resolve } from '$app/paths';
	import { exercises } from '../../lib/config';
</script>

<svelte:head>
	<title>Esercizi — Dillo Bene</title>
	<meta name="description" content="Gli esercizi di Dillo Bene: leggi ad alta voce, grammatica, ripeti, rispondi a un prompt." />
</svelte:head>

<h1>Esercizi</h1>
<p>
	Gli esercizi di Dillo Bene. «Leggi ad alta voce» usa la trascrizione in locale
	con TinyASR, gli esercizi di grammatica usano il controllo grammaticale in
	locale con Harper.
</p>

<ul>
	{#each exercises as exercise}
		<li>
			<h2>{exercise.title}</h2>
			<p>{exercise.description}</p>
			{#if exercise.id === 'read-aloud'}
				<p><a href={resolve('/esercizi/leggi')}>Apri l'esercizio →</a></p>
				<p><em>Attivo in via sperimentale</em> — trascrizione TinyASR in locale, grammatica Harper in locale, ascolto del modello con la voce di sistema.</p>
			{:else if exercise.id === 'grammar'}
				<p><a href={resolve('/esercizi/grammatica')}>Apri gli esercizi →</a></p>
				<p><em>Attivo in via sperimentale</em> — otto frasi da correggere, controllo Harper in locale, ascolto della frase corretta con la voce di sistema.</p>
			{:else}
				<p><em>In arrivo</em> — non ancora attivo.</p>
			{/if}
		</li>
	{/each}
</ul>

<p><a href={resolve('/')}>← Torna alla home</a></p>
