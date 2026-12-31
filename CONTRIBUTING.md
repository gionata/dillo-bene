# Contribuire a Dillo Bene

Grazie per l’interesse! Il progetto è open source (Apache-2.0) e accetta contributi.

## Come contribuire

1. Fai un fork del repository e crea un branch dal `main`, es. `feature/nome-breve`.
2. Fai modifiche piccole e mirate, con un commit per ogni cambiamento logico.
3. Prima di aprire una pull request, verifica che passino:
   ```sh
   npm run check
   npm run build
   ```
4. Descrivi nella pull request cosa cambia e perché, e come l’hai provato.

## Regole

- **Niente backend:** il progetto è un sito statico, l’elaborazione resta in locale.
  Non aggiungere dipendenze server, API key o servizi a pagamento.
- **Privacy:** nessun dato vocale o personale deve mai lasciare il dispositivo.
- **Niente segreti nel repo:** mai chiavi AdMob/AdSense, token o credenziali.
  Vanno solo in variabili d’ambiente locali, mai committate.
- **Contenuti didattici:** testi di esercizi e spiegazioni in italiano chiaro,
  con attenzione agli errori tipici di chi parla italiano.
- **Non committare** `node_modules/`, `build/` o modelli (TinyASR, Harper):
  sono scaricati o generati in locale e già coperti da `.gitignore`.
