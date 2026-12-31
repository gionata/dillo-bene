import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// Base path del sito:
// - '' (default): sviluppo locale e deploy sullo spazio PHP, dove il sito
//   sta nella root del dominio.
// - '/dillo-bene': GitHub Pages, dove il sito sta nella sottocartella
//   https://gionata.github.io/dillo-bene/.
// Si attiva con la variabile d'ambiente BASE_PATH (il workflow di Pages
//   la imposta a /dillo-bene); senza di essa resta '' e nulla cambia
//   per il dev locale e per il deploy PHP.
// Il cast serve a TypeScript: paths.base accetta solo '' o un path
// che inizia con '/'.
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
	plugins: [
		sveltekit({
			paths: { base },
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter({
				// Output statico: tutto in build/, da caricare così com'è
				// in public_html dell'hosting PHP.
				pages: 'build',
				assets: 'build'
			})
		})
	]
});
