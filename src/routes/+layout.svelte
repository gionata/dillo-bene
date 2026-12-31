<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import { appName } from '../lib/config';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={asset('favicon.svg')} type="image/svg+xml" />
	<link rel="manifest" href={asset('manifest.webmanifest')} />
	<meta name="theme-color" content="#0b6e4f" />
</svelte:head>

<header>
	<nav>
		<a href={resolve('/')} class="logo">{appName}</a>
		<a href={resolve('/esercizi')}>Esercizi</a>
	</nav>
</header>

<main>
	{@render children()}
</main>

<footer>
	<p>
		{appName} — scaffold iniziale. L'audio resta sul tuo dispositivo:
		nessuna registrazione viene inviata a un server.
	</p>
</footer>

<style>
	header {
		border-bottom: 1px solid #ddd;
		padding: 0.75rem 1rem;
	}
	nav {
		display: flex;
		align-items: center;
		gap: 1.5rem;
		max-width: 720px;
		margin: 0 auto;
	}
	.logo {
		font-weight: 700;
		font-size: 1.25rem;
	}
	a {
		color: #0b6e4f;
		text-decoration: none;
	}
	main {
		max-width: 720px;
		margin: 0 auto;
		padding: 1rem;
	}
	footer {
		max-width: 720px;
		margin: 2rem auto 0;
		padding: 1rem;
		border-top: 1px solid #ddd;
		color: #555;
		font-size: 0.9rem;
	}
</style>
