# Dillo Bene

Esercizi di **dizione, sintassi e grammatica inglese** per utenti italiani che imparano
l'inglese. Parli ad alta voce, l'app trascrive quello che dici, ti mostra gli errori
di pronuncia e di grammatica e te li spiega in italiano.

> **Stato:** scaffold iniziale (v0.1.0). La struttura del progetto c'è, la trascrizione
> e gli esercizi non sono ancora attivi.

## Perché tutto in locale

- **Niente backend, niente server:** il sito è statico e gira su un normale spazio
  hosting PHP. L'elaborazione avviene sul dispositivo dell'utente.
- **Privacy:** l'audio non lascia mai il telefono o il PC.
- **Costo quasi zero:** niente server da mantenere per ogni trascrizione.

## Stack

| Livello | Scelta |
| --- | --- |
| Framework web | Svelte 5 + SvelteKit |
| Build statica | `@sveltejs/adapter-static`, `prerender = true` |
| Linguaggio | TypeScript, Vite |
| Trascrizione | TinyASR, pacchetto `en-es-it-pt` (~30,7 MB), via WebAssembly |
| Grammatica inglese | Harper (`harper.js`), via WebAssembly |
| Spiegazioni | Regole didattiche scritte in italiano, niente LLM via API |
| Progressi | IndexedDB / localStorage, PWA |
| Android | Stesso codice statico, in seguito wrapper Capacitor |
| Pubblicità | AdSense sul web, AdMob su Android |

La stessa base di codice serve per più coppie di lingue: per la futura app per lo
spagnolo basta cambiare la lingua target in `src/lib/config.ts` e i contenuti
degli esercizi. La lingua dell'interfaccia resta l'italiano.

## Sviluppo

Requisiti: Node.js 20+ (consigliato 22 o 24) e npm.

```sh
npm install
npm run dev        # server di sviluppo, http://localhost:5173
npm run check      # controllo TypeScript + Svelte
npm run build      # build statica in build/
npm run preview    # anteprima della build
```

## Deploy su hosting PHP statico

1. `npm run build`
2. Carica il **contenuto** della cartella `build/` in `public_html` (non la cartella
   stessa).
3. Il file `static/.htaccess` viene copiato in `build/.htaccess`: imposta il MIME
   `application/wasm`, la cache per modelli e WASM, e documenta gli header
   COOP/COEP per il WASM multithread (decommentare solo se l'hosting li permette;
   altrimenti l'app usa il fallback a singolo thread).
4. Il sito **deve** essere in HTTPS: il microfono richiede un contesto sicuro.

## GitHub Pages

Il progetto si può pubblicare anche su GitHub Pages, oltre che sullo spazio PHP.

- **URL atteso:** https://gionata.github.io/dillo-bene/
- **Come funziona:** il workflow `.github/workflows/deploy-pages.yml` a ogni push
  su `main` fa checkout, setup Node 24, `npm ci`, `npm run build` con
  `BASE_PATH=/dillo-bene`, carica `build/` come artifact e fa il deploy.
  In Settings > Pages del repository impostare Source su "GitHub Actions".
- **I 3 punti che lo rendono possibile:**
  1. `static/.nojekyll` vuoto, copiato in `build/`: senza di esso Jekyll di Pages
     ignora la cartella `_app/` e il sito resta bianco.
  2. `paths.base`: in `vite.config.ts` la base è `''` di default (dev locale e
     deploy PHP in root) e diventa `/dillo-bene` solo con la variabile
     d'ambiente `BASE_PATH`, impostata dal workflow. Link, favicon e manifest
     usano `resolve()` e `asset()` di `$app/paths` (in SvelteKit 3 `base` non
     è più esportato), così funzionano in entrambi i casi.
  3. Il workflow GitHub Actions (permessi: `contents: read`, `pages: write`,
     `id-token: write`; concorrenza `pages`; ambiente `github-pages`).
- **Limiti noti di GitHub Pages:** sito max 1 GB, bandwidth soft 100 GB/mese,
  10 build/ora (soft). Pages non permette di impostare header HTTP
  personalizzati, quindi **COOP/COEP non sono impostabili**: il WASM multithread
  non è garantito lì e si usa il fallback WASM a singolo thread. Sullo spazio
  PHP, invece, gli header si possono impostare da `.htaccess`.
- **Il modello TinyASR non va mai committato nel repo** (circa 30 MB): va
  scaricato a runtime dal dispositivo, da Hugging Face o dallo spazio PHP.

## Struttura

```text
.github/workflows/
  deploy-pages.yml  # deploy automatico su GitHub Pages
src/
  routes/
    +layout.ts        # prerender = true, trailingSlash = 'always'
    +layout.svelte    # navigazione, favicon, manifest PWA
    +page.svelte      # home
    esercizi/+page.svelte  # placeholder dei 3 esercizi MVP
  lib/
    config.ts         # lingua target (en), lingua interfaccia (it), esercizi
static/
  .htaccess           # MIME wasm, cache, COOP/COEP (solo hosting PHP)
  .nojekyll           # disattiva Jekyll su GitHub Pages
  favicon.svg
  manifest.webmanifest
  robots.txt
vite.config.ts        # adapter-static + paths.base (BASE_PATH)
```

## Esercizi (MVP)

1. **Leggi ad alta voce** — testo noto, confronto parola per parola con la trascrizione.
2. **Ripeti dopo il modello** — shadowing di frasi di esempio.
3. **Rispondi a un prompt** — parlato libero, fluidità e grammatica.

## Licenza

Codice sotto [Apache License 2.0](LICENSE). Copyright 2026 Gionata Massi.

I contenuti didattici (testi degli esercizi, spiegazioni) sono separati dal codice
e avranno una licenza dedicata.
