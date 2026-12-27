# Brewers Basketball Milano

Sito web del Brewers Basket A.S.D., pubblicato su GitHub Pages all'indirizzo `www.brewersbasketball.it` (vedi `CNAME`). È un sito statico (HTML + CSS + JS vanilla, nessun framework/build step): le pagine caricano i contenuti dinamici a runtime tramite `fetch()`, leggendo file JSON presenti nel repo (spesso via `raw.githubusercontent.com`, non con percorsi relativi).

Per modificare il sito basta modificare i file interessati e fare commit/push su `main`: GitHub Pages e la GitHub Action di rigenerazione manifest fanno il resto (vedi sezione [Automazioni](#automazioni-github-actions)).

## Indice

- [Pagine principali](#pagine-principali)
- [Componenti condivisi (header/footer)](#componenti-condivisi-headerfooter)
- [Dati (JSON) e come modificarli](#dati-json-e-come-modificarli)
- [Fogli di stile](#fogli-di-stile)
- [Automazioni (GitHub Actions)](#automazioni-github-actions)
- [Ritratti dei giocatori](#ritratti-dei-giocatori)
- [Partite: palestra, Coppa, statistiche degli avversari](#partite-palestra-coppa-statistiche-degli-avversari)
- [Prove automatiche](#prove-automatiche)
- [Altro](#altro)

## Pagine principali

| File | Cosa contiene | Come modificarla |
| --- | --- | --- |
| `index.html` | Home page: hero, prossima partita/evento (da `partite/calendario.json`), ultime news (da `articoli_per_news/manifest.json`), risultati recenti (da `partite/manifest.json`). | Testi/hero direttamente nell'HTML; i contenuti dinamici si aggiornano automaticamente aggiungendo articoli/partite (vedi sezione dati), non serve toccare questo file. |
| `article_list.html` | Elenco di tutte le news/articoli del club, letto da `articoli_per_news/manifest.json`. | Non richiede modifiche dirette: basta aggiungere un nuovo file in `articoli_per_news/` (vedi sotto). |
| `article_view.html` | Pagina di dettaglio di un singolo articolo (titolo, corpo, immagini), aperta con un parametro in query string che indica quale file JSON caricare da `articoli_per_news/`. | Per cambiare il layout dell'articolo si modifica il template HTML; il contenuto testuale si modifica nel JSON dell'articolo, non qui. |
| `calendario.html` | Calendario partite ed eventi del club, letto da `partite/calendario.json`, `partite/eventi.json` e dai manifest partite/articoli. | Aggiungere/modificare eventi in `partite/eventi.json` o partite in `partite/calendario.json`; l'HTML gestisce solo la visualizzazione. |
| `risultati_partite.html` | Dettaglio di una partita (tabellino, statistiche giocatori), letto dal file JSON della singola partita dentro `partite/Stagione_*/`. | Il contenuto viene dal JSON della partita; l'HTML va toccato solo per cambiare il layout del tabellino. |
| `roster.html` | Elenco giocatori e staff della squadra, letto da `roster/brewers_roster.json`. | Aggiungere/rimuovere/modificare giocatori e staff in `roster/brewers_roster.json` (vedi sotto). |
| `roster_details.html` | Scheda di dettaglio di un giocatore (foto, statistiche stagionali, partite giocate), letta da `roster/stats/<idpl>.json` e dai manifest partite. | Aggiornare le statistiche nel file JSON del giocatore in `roster/stats/`; niente modifiche HTML necessarie per aggiornare i numeri. |
| `staff_details.html` | Scheda di dettaglio per un membro dello staff, con logica simile a `roster_details.html` (parametro `?giocatore=<id>` e fetch da `roster/stats/<id>.json`). | Aggiornare/creare il file in `roster/stats/` corrispondente all'`id` usato nel link. |
| `stats.html` | Pagina statistiche aggregate della squadra/giocatori, calcolate a partire da `roster/brewers_roster.json` e dai file partite (`partite/manifest.json`, `partite/calendario.json`). | Contenuti generati automaticamente dai dati; modificare l'HTML solo per cambiare grafici/tabelle mostrate. |
| `top_prestazioni.html` | Classifica delle migliori prestazioni individuali della stagione, calcolata dai file partite. | Aggiornata automaticamente aggiungendo/aggiornando i file in `partite/`. |
| `direttivo.html` | Presentazione del direttivo/consiglio del club (foto e testi dei membri). | Contenuto statico scritto direttamente nell'HTML: cercare la card della persona e modificare nome/ruolo/testo/immagine lì. |
| `storia.html` | Cronistoria/storia del club. | Testo statico nell'HTML, da modificare direttamente. |
| `regolamento.html` | Regolamento del club. | Testo statico nell'HTML. |
| `gdpr.html` | Informativa privacy/GDPR su riprese fotografiche e video. | Testo statico nell'HTML. |
| `safeguarding.html` | Policy di safeguarding del club. | Testo statico nell'HTML. |
| `sponsor.html` | Pagina sponsor del club (loghi, descrizioni, gallerie foto in `images/sponsor/`). | Aggiungere immagini in `images/sponsor/<nome_sponsor>/` e aggiornare i riferimenti/testi nell'HTML. |
| `contatti.html` | Informazioni di contatto/sponsorizzazione. | Testo statico nell'HTML. |
| `contattaci.html` | Form/pagina di contatto per il pubblico. | Testo e (se presente) configurazione del form nell'HTML. |
| `404.html` | Pagina di errore 404 personalizzata. | Testo statico nell'HTML. |
| `test_homepage.html`, `testpage.html` | Pagine di prova/prototipo (non collegate alla navigazione principale). | Sperimentare liberamente; non sono pagine di produzione. |

## Componenti condivisi (header/footer)

`widget/brewers_header.html` e `widget/brewers_footer.html` contengono rispettivamente il menu di navigazione e il footer comuni a (quasi) tutte le pagine. **Ogni pagina li carica a runtime** con una `fetch('https://raw.githubusercontent.com/sverza/Brewers/main/widget/brewers_header.html')` (idem per il footer), quindi:

- Per cambiare voci di menu, logo, social o footer basta modificare questi due file una sola volta: la modifica si riflette automaticamente su tutte le pagine.
- Attenzione: la fetch punta al branch `main` su GitHub, non a un file locale. Le modifiche sono visibili solo **dopo il push su `main`** (non basta salvare il file in locale), e possono richiedere qualche minuto per via della cache di `raw.githubusercontent.com`.
- `ServerCode/brewers_header.js` contiene la logica JS dei menu a tendina (dropdown) usata dall'header.

## Dati (JSON) e come modificarli

La maggior parte dei contenuti "editoriali" (news, partite, roster) non è scritta nell'HTML ma in file JSON, così da poter aggiornare il sito senza toccare codice.

- **Roster** — `roster/brewers_roster.json`: elenco `staff` e `players` (nome, ruolo, immagine, `idpl`/id usato per collegare le statistiche). Aggiungere/rimuovere un giocatore da qui aggiorna automaticamente `roster.html`, `stats.html` e `top_prestazioni.html`.
- **Statistiche giocatore** — `roster/stats/<idpl>.json`: dati anagrafici e statistiche del singolo giocatore/staff (l'`idpl` deve corrispondere a quello in `brewers_roster.json`). Usato da `roster_details.html` e `staff_details.html`.
- **Chi è in rosa e chi è membro storico** lo decide l'Excel sul branch `roster-source`. Il workflow `publish-roster.yml` riscrive da lì `roster/multiseason/identities.json`, `roster.json` e `categories.json`: una correzione fatta solo in questi file dura fino alla pubblicazione successiva.
- **Identità del roster** — `roster/multiseason/identities.json`: chi è chi. `sportsPlayerId` collega una persona ai dati di Brewers Hub e l'importatore da Excel non lo compila. Se manca, il sito usa da solo il giocatore che Brewers Hub pubblica con lo stesso `profileSlug`, che nei dati sportivi viene da una tabella di corrispondenze approvata. Non lo fa se quell'ID è già di un'altra persona, se i dati si contraddicono o se la persona è dello staff, e non guarda mai la somiglianza dei nomi. Non serve alcun passaggio in più; se l'ID è scritto nel file, vale quello.
- **Partite** — `partite/Stagione_AAAA_AA/<data>_<AVVERSARIO>_BREWERS.json`: tabellino statistiche della singola partita (una riga per giocatore: tiri, rimbalzi, assist, punti, ecc.). Per aggiungere una partita basta creare un nuovo file JSON in questo formato dentro la cartella della stagione corretta.
- **Calendario/eventi** — `partite/calendario.json` (partite in programma) e `partite/eventi.json` (altri eventi del club), usati da `calendario.html`, `index.html`, `stats.html`, `top_prestazioni.html`.
- **Articoli/news** — `articoli_per_news/<data>_<titolo>.json`: contenuto di un articolo (`title`, `short_description`, `body`, ecc.), con eventuale immagine associata in `articoli_per_news/images/`. Per pubblicare una news basta aggiungere un nuovo file JSON (+ immagine) qui.
- **Manifest** — `partite/manifest.json` e `articoli_per_news/manifest.json`: elenchi "piatti" generati automaticamente a partire dal contenuto delle cartelle `partite/` e `articoli_per_news/`, usati dalle pagine al posto di interrogare live le API di GitHub (che hanno un limite di 60 richieste/ora e causavano errori "rate limit exceeded"). **Non vanno modificati a mano**: vengono rigenerati da `scripts/build_manifests.py`, eseguito automaticamente dalla GitHub Action descritta sotto ad ogni push che tocca `partite/` o `articoli_per_news/`.

In sintesi: per aggiungere una partita o una news è sufficiente aggiungere il file JSON (ed eventuale immagine) nella cartella giusta e fare push su `main` — il manifest e tutte le pagine collegate si aggiornano da soli.

## Fogli di stile

- `styles.css` — stile globale condiviso.
- `CSS_StyleSheets/homepage_style*.css`, `homepage_globals*.css`, `homepage_styleguide*.css` — stili della home page (versioni desktop e `_mobile`).
- `CSS_StyleSheets/articleview_style.css`, `articleview_styleguide.css` — stili delle pagine articolo.
- `CSS_StyleSheets/BrewersFont.css` — dichiarazione del font custom (`Font/strikefighterlaser.ttf`).
- `roster/styles.css`, `articoli_per_news/styles.css` — stili specifici delle rispettive sezioni.

## Automazioni (GitHub Actions)

`.github/workflows/build-manifests.yml` esegue `scripts/build_manifests.py` e aggiorna le versioni leggere delle foto (`kit/strumenti/genera-media.mjs`) automaticamente:

- ad ogni push su `main` che modifica qualcosa dentro `partite/`, `articoli_per_news/`, `images/`, `roster/images/` o `roster/stats/` (escludendo ciò che scrive il workflow stesso, per evitare loop);
- manualmente, tramite `workflow_dispatch`;
- settimanalmente (`cron: '17 3 * * 1'`) come rete di sicurezza.

Se ci sono differenze, il workflow fa commit automatico dei manifest e delle foto leggere (`kit/media/`, da non modificare a mano). Una foto si aggiunge o si sostituisce caricando solo l'originale, anche con lo stesso nome. Questo significa che, dopo aver aggiunto una partita o un articolo, i manifest si aggiornano da soli entro pochi minuti senza bisogno di intervento manuale.

A ogni esecuzione il workflow riconcilia la build Pages con lo SHA controllato di main. PAGES_CONFIRMED indica che l'API riporta built per quello SHA; PAGES_ACCEPTED indica una richiesta accettata o una build in attesa/in corso. Il contenuto effettivamente servito va verificato. PAGES_DEFERRED indica che main è avanzato: rilanciare per rigenerare dalla nuova punta. PAGES_ERROR indica un errore persistente o uno stato non verificabile: il giro non risulta riuscito. Il recupero non necessita di un commit artificiale. Un errore di foto può lasciare pubblicabili i manifest validi, ma non garantisce che Pages li abbia già distribuiti.

I file kit/media/fonti.json e kit/media/fonti-proof.json sono entrambi generati: i rispettivi hash, insieme al percorso e al contenuto dell'originale, verificano l'associazione dei derivati. Non editarli a mano. In caso di registro incoerente si rigenera dall'originale, oppure il workflow segnala l'errore; le foto originali restano intatte.

## Ritratti dei giocatori

Le foto dei giocatori (`roster/images/new_*.jpg`) hanno tutte la stessa inquadratura: volti della stessa misura, occhi sulla stessa linea. **Gli originali non si toccano mai.** L'inquadratura è solo un riquadro, scritto in `roster/images/inquadrature.json`, che `genera-media.mjs` applica quando crea le versioni leggere. Si sposta e si ridimensiona in proporzione: nessuna deformazione, nessun ritocco.

**Foto nuova o sostituita.** Si carica l'originale in `roster/images/`. Il sito la mostra subito intera. Per allinearla alle altre, sul proprio computer (servono Node, ffmpeg e Python 3.10 o più recente):

```
node kit/strumenti/ritratti.mjs
```

Il comando misura i volti nuovi con MediaPipe, rigenera le versioni leggere e prepara una tavola prima/dopo da guardare. Avviene tutto sul computer: le foto non vengono inviate a nessuno. La prima volta scarica MediaPipe e i suoi modelli in una cartella personale, fuori dal sito. Poi basta il commit di `inquadrature.json`: le versioni leggere le rifà il workflow.

**Correzione a mano.** Si scrive in `inquadrature.json`, nella sezione `correzioni`. Nessun programma la cancella, nemmeno rimisurando:

```json
"roster/images/new_nome_cognome.jpg": {"scala": 1.05, "destra": 2, "basso": -1, "motivo": "capelli raccolti"}
```

`scala` maggiore di 1 ingrandisce il giocatore; `destra` e `basso` lo spostano, in centesimi del riquadro. `{"originale": true}` lascia la foto intera. La regola uguale per tutti è nella sezione `composizione`.

## Partite: palestra, Coppa, statistiche degli avversari

- **Nome della palestra.** In Brewers Hub la palestra di casa si chiama PalaPertini; il sito la mostra come PalaBrewers dalla stagione 2026/27, con il suo collegamento a Google Maps. Nome, mappa e stagione sono nell'elenco `PALESTRE` di `kit/kit.js`, l'unico posto da modificare. Articoli e stagioni precedenti restano come sono scritti.
- **Campionato o Coppa.** Una partita è di Coppa se la parola «coppa» compare nel girone o nella giornata pubblicati da Brewers Hub. Per le prossime gare di Coppa va quindi scritta in uno dei due campi. Tutto il resto è campionato, playoff compresi.
- **Statistiche di squadra degli avversari.** Lo scontrino confronta le due squadre quando i dati ci sono. `null` è un dato mai rilevato, `0` uno zero vero. Arrivano da due posti, e nessuno va compilato a mano:
  - **dalla stagione 2026/27** dal registratore di Brewers Hub, con l'export sportivo: il campo `opponentTeam` della partita. Sono solo totali di squadra, mai giocatori avversari. Una riga che non torna con il risultato non viene pubblicata; una insolita ma coerente sì. Se durante la partita gli avversari non sono stati seguiti (nemmeno un loro rimbalzo in tutta la gara) escono solo i tiri. Per completarla si riapre la partita nel Recorder di Brewers Hub, e il ciclo del giorno dopo aggiorna il sito;
  - **per le stagioni precedenti** da `kit/avversari.json`, ricavato dall'archivio `partite/` con `node kit/strumenti/genera-avversari.mjs`: si rilancia solo se si aggiunge o si corregge un file dell'archivio.

## Aggiornare script e stili

Il browser conserva i file del sito per dieci minuti. Perché chi sta navigando durante una pubblicazione non mescoli file vecchi e nuovi, le pagine chiedono gli script e gli stili di `kit/`, e il contratto dei dati `ServerCode/sports/contract.js`, con un numero: `?v=2.0.1`. **Quando se ne cambia uno, si aggiorna il numero in tutte le pagine `.html` e in `kit/cerca.js`** (le prove automatiche controllano che sia uguale ovunque). Per le foto non serve: `kit/media.js` lo rigenera il workflow.

Il numero non basta per chi ha già in memoria una pagina intera: per qualche minuto può ricevere un file nuovo e uno vecchio insieme. Perciò **da `kit/kit.js` non si toglie una funzione nello stesso aggiornamento che smette di usarla, e uno script di pagina non dà per scontata una funzione appena aggiunta**: la prima riga di `kit/home.js`, `kit/calendario.js` e `kit/partita.js` mostra come prevedere un ripiego.

### Il contratto dei dati sportivi

`ServerCode/sports/contract.js` è la copia esatta, byte per byte, di `Core.js` dell'esportatore: controlla ogni export prima che venga pubblicato e prima che il sito lo mostri. Se il contratto non riconosce un campo, le pagine dicono «I dati non si caricano» e non mostrano numeri. Per questo:

- **prima il sito, poi i dati.** Un contratto nuovo si pubblica prima dell'esportatore che lo usa, e si aspettano almeno dieci minuti;
- **finché l'export pubblicato contiene `opponentTeam`, non si rimette online il contratto precedente**, nemmeno tornando a una versione vecchia del sito. Prima di pubblicare qualunque ritorno: `node --test scripts/test-opponent-team.mjs scripts/test-sports-publication.mjs`. Se falliscono, quella versione non va messa online.

## Prove automatiche

```
node --test scripts/test-website.mjs scripts/test-sports-publication.mjs scripts/test-opponent-team.mjs
python -B scripts/test_import_initial_roster.py
```

Non usano la rete e non modificano i file del sito.

## Altro

- `ServerCode/queryFiles.js` — piccolo server Express (non usato in produzione su GitHub Pages) che espone un endpoint per elencare i file di una cartella per estensione; utile solo per sviluppo/debug locale.
- `Font/` — font custom usato dal sito, con relativa licenza in `Font/readme.txt`.
- `images/`, `roster/images/`, `articoli_per_news/images/` — asset grafici (loghi, foto giocatori, foto articoli, sponsor). Aggiungere immagini qui e referenziarle dal JSON/HTML pertinente.

## Fase 8 — Analytics del sito

- CP 8.1 configurato. CP 8.2–8.4 nel ramo QA. CP 8.5 riservato al rilascio dopo approvazione. CP 8.6 consultazione ed esportazione manuali dalla dashboard Umami.
- Le nuove pagine HTML includono `ServerCode/privacy-analytics.css` e lo script locale differito `ServerCode/privacy-analytics.js` nel `head`, oltre al footer condiviso. Le nuove cronache ereditano gli asset da `article_view.html`. Il tracker remoto si attiva solo dopo consenso sugli host ufficiali.
- Applicare `data-sponsor-id` al contenitore del logo e ai link dello sponsor. Usare uno slug stabile e `data-sponsor-placement` con `home`, `footer`, `sponsor` o `carousel` per il posizionamento. Un logo è contato al massimo una volta per sponsor e documento.
- `privacy-sito.html`, blocco `testo-informativa`, è la sorgente delle copie PDF e DOCX. Aggiornare la versione del consenso solo per modifiche sostanziali, dopo l’approvazione del nuovo testo. Archiviare le copie e gli aggregati separatamente dal repository pubblico.
