# Dillo Bene

Esercizi di **dizione, sintassi e grammatica inglese** per utenti italiani che imparano
l’inglese. Parli ad alta voce, l’app trascrive quello che dici, ti mostra gli errori
di pronuncia e di grammatica e te li spiega in italiano.

> **Stato:** scaffold iniziale (v0.1.0). La struttura del progetto c’è, la trascrizione
e gli esercizi non sono ancora attivi.

## Perché tutto in locale

- **Niente backend, niente server:** il sito è statico e gira su un normale spazio
  hosting PHP. L’elaborazione avviene sul dispositivo dell’utente.
- **Privacy:** l’audio non lascia mai il telefono o il PC.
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
degli esercizi. La lingua dell’interfaccia resta l’italiano.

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
   COOP/COEP per il WASM multithread (decommentare solo se l’hosting li permette;
   altrimenti l’app usa il fallback a singolo thread).
4. Il sito **deve** essere in HTTPS: il microfono richiede un contesto sicuro.

## Struttura

```text
src/
  routes/
    +layout.ts        # prerender = true, trailingSlash = ’always’
    +layout.svelte    # navigazione, favicon, manifest PWA
    +page.svelte      # home
    esercizi/+page.svelte  # placeholder dei 3 esercizi MVP
  lib/
    config.ts         # lingua target (en), lingua interfaccia (it), esercizi
static/
  .htaccess           # MIME wasm, cache, COOP/COEP
  favicon.svg
  manifest.webmanifest
  robots.txt
```

## Esercizi (MVP)

1. **Leggi ad alta voce** — testo noto, confronto parola per parola con la trascrizione.
2. **Ripeti dopo il modello** — shadowing di frasi di esempio.
3. **Rispondi a un prompt** — parlato libero, fluidità e grammatica.

## Licenza

Codice sotto [Apache License 2.0](LICENSE). Copyright 2026 Gionata Massi.

I contenuti didattici (testi degli esercizi, spiegazioni) sono separati dal codice
e avranno una licenza dedicata.
