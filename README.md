# Dillo Bene

Esercizi di **dizione, sintassi e grammatica inglese** per utenti italiani che imparano
l'inglese. Parli ad alta voce, l'app trascrive quello che dici, ti mostra gli errori
di pronuncia e di grammatica e te li spiega in italiano.

> **Stato:** trascrizione, grammatica e ascolto del modello attivi in via sperimentale (v0.4.0).
> L'esercizio «Leggi ad alta voce» trascrive in locale con TinyASR e
> confronta parola per parola con il testo atteso; gli esercizi di
> grammatica fanno correggere 8 frasi con errori tipici italiani, con
> controllo Harper in locale. La pronuncia corretta si ascolta con la
> voce di sistema del dispositivo, prima di parlare e dopo. Gli altri due esercizi non sono ancora attivi.

## Perché tutto in locale

- **Niente backend, niente server:** il sito è statico e gira su un normale spazio
  hosting PHP. L'elaborazione avviene sul dispositivo dell'utente.
- **Privacy:** l'audio non lascia mai il telefono o il PC.
- **Costo quasi zero:** niente server da mantenere per ogni trascrizione.

## Trascrizione con TinyASR (attiva in via sperimentale)

L'esercizio «Leggi ad alta voce» (`src/routes/esercizi/leggi/`) registra dal
microfono, trascrive in locale e confronta parola per parola con il testo atteso.

**Non esiste un pacchetto npm ufficiale per il web**: l'API usata è il WASM
della demo ufficiale di TinyASR + l'API C v10 (`include/tinyasr.h`).
Fonti verificate il 31 dicembre 2026:

- Repo: https://github.com/dkaraush/tinyasr (Apache-2.0, commit `c2e03f2`)
- Demo ufficiale: https://dkaraush.github.io/tinyasr/web/ — il file
  `web/index.html` è l'implementazione web di riferimento (worker, WASM
  single-thread e multithread, `tinyasr_file_*`, ricampionamento a 16 kHz)
- Modelli: https://huggingface.co/TelegramMessenger/TinyASR (Apache-2.0)

File scaricati a runtime (mai committati nel repo), con progresso e Cache API:

| File | URL | Peso |
| --- | --- | --- |
| `tinyasr-relaxed.wasm` (fallback `tinyasr.wasm`) | `https://dkaraush.github.io/tinyasr/web/` | ~0,9 MB |
| `silero_vad.onnx.gz` (obbligatorio per `tinyasr_load`) | `.../TelegramMessenger/TinyASR/resolve/main/models/` | ~1,9 MB |
| `en-es-it-pt.tzf.gz` | `.../TelegramMessenger/TinyASR/resolve/main/models/` | ~32,2 MB |

Il pacchetto `en-es-it-pt` contiene le lingue `en, es, it, pt` (verificato in
locale con `tinyasr_lang_count` il 31 dicembre 2026): per l'inglese si usa
la lingua `en` di questo pacchetto, che serve anche per la futura app
spagnola. Nota: la demo ufficiale usa invece `en-ru-uk` per l'inglese
(è il pacchetto con il benchmark inglese pubblicato, WER 7,8% su FLEURS);
se `en` su `en-es-it-pt` dovesse dare problemi, il fallback è cambiare
`TINYASR_MODEL_FILE` in `src/lib/tinyasr.ts` in `en-ru-uk.tzf`.

Come funziona il codice (`src/lib/tinyasr.ts`, `src/lib/tinyasr-worker-source.ts`,
`src/lib/compare.ts`):

- registrazione con `getUserMedia` (audio grezzo, senza echo cancellation /
  soppressione rumore / AGC) e ricampionamento a 16 kHz mono in un
  AudioWorklet (stesso algoritmo della demo ufficiale);
- trascrizione in un Web Worker (WASM a **singolo thread**: GitHub Pages non
  può impostare COOP/COEP, quindi niente SharedArrayBuffer), in modalità
  "file" (`tinyasr_file_new/push/next/finish`), beam di default (4);
- confronto parola per parola con edit distance (`compareWords`): corrette /
  sostituite / omesse / aggiunte, punteggio %, parole al minuto e durata;
- niente "context biasing" con il testo atteso: spingerebbe il modello a
  sentire le parole attese anche quando sono dette male.

Verificato in locale il 31 dicembre 2026 (Node, WASM + modello reali):
caricamento modello ~400 ms, `tinyasr_version()` 10, silenzio di 2 s →
nessuna parola, voce reale "Hello!" → `Hello!` con timestamp 0,08–0,24 s.
**Verificato in browser reale il 31 dicembre 2026**: 19/19 parole corrette
(100%), 116 parole/minuto, durata 9,8 s, trascrizione in 0,7 s.

Per provare: apri https://gionata.github.io/dillo-bene/esercizi/leggi/,
clicca «Scarica il modello» (circa 35 MB la prima volta, poi in cache),
consenti il microfono, leggi il testo e clicca «Ferma e trascrivi».

## Grammatica con Harper (attiva in via sperimentale, v0.3.0)

Il controllo grammaticale inglese gira in locale con Harper (`harper.js`,
WASM). Fonti verificate il 31 dicembre 2026:

- Pacchetto npm ufficiale `harper.js` **3.2.0**, Apache-2.0, repo
  https://github.com/Automattic/harper (`packages/harper.js`)
- Docs ufficiali: https://writewithharper.com/docs/harperjs/introduction
  (`npm install --save harper.js`, API in early access) e
  https://writewithharper.com/docs/harperjs/node (in Node si usa
  `LocalLinter`; in browser è consigliato `WorkerLinter`)
- API: `new WorkerLinter({ binary, dialect: Dialect.American })`, `setup()`,
  `lint(text, { language: 'plaintext' })` → Lint con `span()`, `message()`,
  `lint_kind()`, `get_problem_text()`, `suggestions()` (kind 0 Replace /
  1 Remove / 2 InsertAfter)

Come funziona il codice (`src/lib/harper.ts`, `src/lib/grammar-explanations.ts`,
`src/lib/grammar-exercises.ts`):

- `harper.js` installato da npm (via ufficiale documentata): il WASM
  (`harper_wasm_bg.wasm`, ~20,6 MB) viene emesso da Vite come asset della
  build (nome con hash, in cache dopo il primo uso) e caricato solo al primo
  controllo grammaticale (import dinamico + `WorkerLinter`, con ripiego su
  `LocalLinter` se il worker non parte). Niente file grossi committati nel
  repo, niente CDN esterno a runtime: il sito resta autocontenuto.
- Dialetto: inglese americano. Ogni errore mostra il pezzo di testo, la
  categoria tradotta in italiano, il messaggio originale di Harper (in
  inglese), i suggerimenti applicabili con un clic e — quando il messaggio
  corrisponde a un errore tipico italiano (articoli a/an, accordo
  soggetto–verbo, do/does, verbi senza "am") — una spiegazione in italiano
  scritta nel codice. Per gli altri errori non si inventano regole.
- **Limite onesto, verificato con harper.js 3.2.0 in Node il 31 dicembre
  2026 sulle stesse frasi degli esercizi**: Harper segnala la terza persona
  ("He go"), do/does ("She don't"), a/an e "I am agree", ma **non** segnala
  "I have 20 years old", "He can to swim", "more tall" e "I have seen him
  yesterday". Per questi 4 casi ci sono "regole didattiche" a espressioni
  regolari in `grammar-explanations.ts` (strette e conservative, mostrate
  come regole didattiche, non come errori Harper) e, negli esercizi, il
  confronto con la soluzione attesa resta il giudizio principale.
- Dove si usa: dopo la trascrizione in «Leggi ad alta voce» (pulsante
  «Controlla la grammatica») e nella pagina
  `src/routes/esercizi/grammatica/` con 8 frasi da correggere per iscritto
  (soluzione attesa, spiegazione in italiano, punteggio, Harper come secondo
  parere con suggerimenti applicabili).

Verificato in locale il 31 dicembre 2026 (Node, `LocalLinter` reale):
0 lint su tutte le 8 frasi corrette e sul testo di lettura; 1 lint ciascuno
sulle 4 frasi sbagliate che Harper vede; 0 lint sulle 4 che non vede
(conferma dei flag `harperCatches` negli esercizi); controllo del testo di
lettura in ~14 ms. Build e `svelte-check` passano (0 errori).
**Non testato in un browser reale**: `WorkerLinter` (worker da data-URL),
caricamento del WASM da GitHub Pages e controllo via clic vanno provati sul
sito live.

Per provare: apri https://gionata.github.io/dillo-bene/esercizi/grammatica/,
correggi una frase e premi «Controlla» (primo caricamento di Harper: circa
20 MB, poi in cache). Oppure, dopo una trascrizione in
https://gionata.github.io/dillo-bene/esercizi/leggi/, premi
«Controlla la grammatica».

## Ascolto del modello con la voce di sistema (attivo in via sperimentale, v0.4.0)

La pronuncia corretta si ascolta con la sintesi vocale del dispositivo
(Web Speech API, `window.speechSynthesis`): nessuna registrazione, nessun
download di modelli, nessun invio a server, nessun autoplay — la lettura
parte solo dal pulsante e si ferma quando si cambia pagina, si distrugge
il componente o si inizia una registrazione.

Come funziona il codice (`src/lib/speech.ts`):

- voce inglese, preferenza en-US, ripiego en-GB e poi qualsiasi altra voce
  inglese disponibile (`pickEnglishVoice`); se non c'è nessuna voce
  inglese sul dispositivo, lo dice in italiano invece di leggere con una
  voce sbagliata; se il browser non supporta la sintesi vocale, i pulsanti
  non compaiono e viene mostrata una spiegazione;
- velocità 0.88 (leggermente rallentata per chi impara), pitch 1;
- le voci si caricano in modo asincrono (`voiceschanged`): la prima
  lettura attende che siano pronte, con un timeout di 2 s;
- evidenziazione parola per parola tramite gli eventi `boundary` di
  `SpeechSynthesisUtterance` (`wordIndexAtChar`): se il browser non li
  emette, l'ascolto funziona comunque senza evidenziazione;
- il pulsante diventa «Ferma l'ascolto» mentre parla.
- Dove si usa: in «Leggi ad alta voce» prima («Ascolta il modello»,
  accanto al testo) e dopo la trascrizione («Ascolta come si dice»,
  sotto il risultato — legge sempre il testo atteso, mai la trascrizione
  dell'utente), con la parola pronunciata evidenziata nel testo e nel
  confronto; negli esercizi di grammatica, nella soluzione («Ascolta la
  frase corretta»).

Limite onesto: la qualità della voce dipende dalle voci installate sul
dispositivo (su Android, dalle voci di Google TTS o del produttore).
**Non testato in un browser reale**: la sintesi vocale dipende dalle
voci del dispositivo e non è testabile da qui — vanno provati sul sito
live la voce scelta, la velocità e l'evidenziazione parola per parola
(su Chrome/Android gli eventi `boundary` di parola a volte non arrivano:
in quel caso l'ascolto funziona, ma senza evidenziazione).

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
    esercizi/+page.svelte  # lista degli esercizi
    esercizi/leggi/+page.svelte  # esercizio "Leggi ad alta voce" (TinyASR + Harper attivi)
    esercizi/grammatica/+page.svelte  # esercizi di grammatica (8 frasi, Harper attivo)
  lib/
    config.ts         # lingua target (en), lingua interfaccia (it), esercizi, testi lettura
    tinyasr.ts        # engine TinyASR: download/cache, registrazione 16 kHz, worker
    tinyasr-worker-source.ts  # worker WASM TinyASR (adattato dalla demo ufficiale)
    compare.ts        # confronto parola per parola, punteggio, parole/minuto
    harper.ts         # controllo grammaticale Harper in locale (WorkerLinter + ripiego LocalLinter)
    grammar-explanations.ts  # spiegazioni in italiano + regole didattiche per errori che Harper non vede
    grammar-exercises.ts  # 8 esercizi di grammatica (frase sbagliata, soluzione, spiegazione)
    speech.ts         # ascolto del modello con la voce di sistema (speechSynthesis, en-US, 0.88x)
static/
  .htaccess           # MIME wasm, cache, COOP/COEP (solo hosting PHP)
  .nojekyll           # disattiva Jekyll su GitHub Pages
  favicon.svg
  manifest.webmanifest
  robots.txt
vite.config.ts        # adapter-static + paths.base (BASE_PATH)
```

## Esercizi (MVP)

1. **Leggi ad alta voce** — testo noto, confronto parola per parola con la trascrizione, controllo grammaticale Harper, ascolto del modello con la voce di sistema prima e dopo.
2. **Esercizi di grammatica** — 8 frasi con errori tipici italiani da correggere per iscritto, con soluzione, spiegazione in italiano, controllo Harper e ascolto della frase corretta.
3. **Ripeti dopo il modello** — shadowing di frasi di esempio.
4. **Rispondi a un prompt** — parlato libero, fluidità e grammatica.

## Licenza

Codice sotto [Apache License 2.0](LICENSE). Copyright 2026 Gionata Massi.

I contenuti didattici (testi degli esercizi, spiegazioni) sono separati dal codice
e avranno una licenza dedicata.
