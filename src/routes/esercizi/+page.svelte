<script lang="ts">
	import { resolve } from '$app/paths';
	import { exercises } from '../../lib/config';
</script>

<svelte:head>
	<title>Esercizi — Dillo Bene</title>
	<meta name="description" content="I tre tipi di esercizio di Dillo Bene: leggi ad alta voce, ripeti, rispondi a un prompt." />
</svelte:head>

<h1>Esercizi</h1>
<p>
	Tre tipi di esercizio. Tutti usano la trascrizione in locale con TinyASR
	e il controllo grammaticale in locale con Harper.
</p>

<ul>
	{#each exercises as exercise}
		<li>
			<h2>{exercise.title}</h2>
			<p>{exercise.description}</p>
			<p><em>In arrivo</em> — non ancora attivo in questo scaffold.</p>
		</li>
	{/each}
</ul>

<p><a href={resolve('/')}>← Torna alla home</a></p>
