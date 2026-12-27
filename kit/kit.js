/* Nucleo condiviso dal kit: formati, archivi editoriali, roster e componenti grafici.
   Solo presentazione: ogni numero sportivo arriva dall'export statico già validato. */
(function (g) {
  'use strict';
  const S = g.BrewersSafe, h = S.escape, sorgente = document.currentScript, root = new URL('../', sorgente.src);
  const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const memo = {};
  const once = (key, fn) => memo[key] ||= fn().catch(e => { memo[key] = null; throw e; });

  /* ---------- date e numeri ---------- */
  const data = iso => new Date(iso + 'T12:00:00');
  const giorno = (iso, o = {day: 'numeric', month: 'long', year: 'numeric'}) => { const d = data(iso); return isNaN(d) ? '' : d.toLocaleDateString('it-IT', o); };
  const breve = iso => giorno(iso, {day: 'numeric', month: 'short'}).replace('.', '');
  const nf = v => v === null || v === undefined ? '—' : Number(v).toLocaleString('it-IT', {maximumFractionDigits: 1, useGrouping: 'always'});   // 2.025 minuti, non "2025" che sembra un anno
  const pagina = (p, q) => { const u = new URL(p, root); for (const [k, v] of Object.entries(q || {})) if (v !== null && v !== undefined) u.searchParams.set(k, v); return u.pathname + u.search; };
  const foto = (p, w) => g.BrewersMedia ? g.BrewersMedia.foto(p, w) : p;
  const icona = n => `<svg class="icona" aria-hidden="true"><use href="${pagina('kit/icone.svg')}#${n}"></use></svg>`;

  /* ---------- archivio articoli ---------- */
  function dataDaFile(nome) { const m = String(nome || '').match(/^(\d{4})_?(\d{2})_?(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; }
  const stagioneDi = iso => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); return y ? (m >= 7 ? `${y}/${String(y + 1).slice(2)}` : `${y - 1}/${String(y).slice(2)}`) : ''; };
  const elencoArticoli = () => once('elenco', async () => {
    const r = await fetch(pagina('articoli_per_news/manifest.json'));
    if (!r.ok) throw new Error('Elenco articoli non disponibile');
    const files = await r.json();
    return (Array.isArray(files) ? files : []).filter(f => f && typeof f.name === 'string' && f.name.endsWith('.json') && f.name !== 'manifest.json')
      .map(f => ({name: f.name, url: g.BrewersData.url(f.download_url), slug: f.name.replace(/\.json$/i, ''), iso: dataDaFile(f.name)}))
      .sort((a, b) => b.iso.localeCompare(a.iso) || b.name.localeCompare(a.name));
  });
  async function leggiArticolo(file) { const r = await fetch(file.url); if (!r.ok) throw new Error('Articolo non disponibile'); return r.json(); }
  // Legge le schede dalla più recente. `mappa` decide quali campi conservare. Nessuna copia propria: vale la cache del browser,
  // come per la pagina dell'articolo, così una correzione si vede nello stesso momento nell'elenco e nel dettaglio.
  // `parziale` riceve prima le tre più recenti, poi le prime quindici: ciò che sta in alto non aspetta l'archivio intero.
  async function articoli(mappa, parziale) {
    const files = await elencoArticoli(), righe = new Array(files.length);
    const leggi = async n => {
      try { const j = await leggiArticolo(files[n]); righe[n] = {iso: files[n].iso || j.date || '', slug: files[n].slug, gameId: typeof j.gameId === 'string' ? j.gameId : null, video: !!S.link(j.video_url ?? j.video), ...mappa(j, files[n])}; }
      catch (_) { /* una scheda illeggibile non ferma le altre */ }
    };
    const fila = async (da, a) => { let i = da; a = Math.min(a, files.length); await Promise.all(Array.from({length: 6}, async () => { while (i < a) await leggi(i++); })); };
    let da = 0;
    if (parziale) for (const a of [3, 15]) { await fila(da, a); da = a; await Promise.race([parziale(righe.filter(Boolean)), new Promise(ok => setTimeout(ok, 1200))]); }
    await fila(da, files.length);
    return righe.filter(Boolean);
  }
  const scheda = (j, file) => ({
    title: S.text(j.title), excerpt: S.text(j.short_description), category: S.text(j.category) || 'general',
    image: 'articoli_per_news/images/' + S.text(j.img_name), photoAlt: typeof j.photo_alt === 'string' ? j.photo_alt : '',
    link: 'article_view.html?articolo=' + encodeURIComponent(file.slug)
  });
  const categoria = c => c === 'report_partita' ? 'Report' : c === 'mercato' ? 'Mercato' : 'Generale';

  /* ---------- roster ---------- */
  // Un solo registro per tutti i consumatori. Una collisione su una chiave rende
  // incerta l'intera identità, anche quando le altre chiavi sembrano univoche.
  const univoci = (righe, chiavi) => {
    const m = new Map();
    for (const p of righe) for (const k of new Set(chiavi(p).filter(Boolean))) m.set(k, m.has(k) ? null : p);
    return m;
  };
  const registroLegacy = pub => univoci([...(pub?.players || []), ...(pub?.honorary_members || []), ...(pub?.staff || [])], p => [p?.idpl]);
  // Associazioni editoriali storiche già approvate, assenti dagli alias BH.
  const collegati = new Map([['alessandro_camaiti', 'p_a9151c40413f4be656eff864'], ['giovanni_grasso', 'p_c0b63ad808bb3ecf151e1986'], ['matteo_kushoro', 'p_61313ed169d65b5d5e247051'], ['edoardo_vanetti', 'p_b404347cbaa2aa607c5cf5a5']]);
  const pausa = (ms, esito = null) => new Promise(ok => setTimeout(ok, ms, esito));
  // I file del roster. Un errore momentaneo si ritenta una volta; un file che non esiste no.
  const fonti = () => once('fonti', async () => {
    const chiedi = async p => { const r = await fetch(pagina(p), {signal: AbortSignal.timeout?.(30000)}); if (!r.ok) throw Object.assign(new Error('Roster non disponibile'), {stato: r.status}); return r.json(); };
    const leggi = p => chiedi(p).catch(async e => { if (e.stato === 404) throw e; await pausa(300); return chiedi(p); });
    const [ids, rs, cat, pub] = await Promise.all([leggi('roster/multiseason/identities.json'), leggi('roster/multiseason/roster.json'), leggi('roster/multiseason/categories.json'), leggi('roster/brewers_roster.json').catch(() => null)]);
    if ([ids, rs, cat].some(d => d.schemaVersion !== 1)) throw new Error('Versione Roster non supportata');
    return {ids, rs, cat, pub};
  });
  // Chi non ha ancora sportsPlayerId riceve quello del giocatore che Brewers Hub dichiara con lo stesso profileSlug. Lo slug in quei dati viene
  // da una tabella di corrispondenze approvata, non dal nome: è un legame scritto, non una somiglianza. Vale solo in memoria e passa poi per
  // tutti i controlli qui sotto: se quell'ID è già di un altro, o qualcosa non torna, restano esclusi entrambi. Per lo staff non si deduce nulla.
  const conId = (p, dati) => {
    if (p?.sportsPlayerId || !p?.profileSlug || p.profilePage === 'staff_details.html') return p;
    const g = dati.player(p.profileSlug) || dati.players.get(collegati.get(p.profileSlug));
    return g && g.playerId !== p.profileSlug && (!g.profileSlug || g.profileSlug === p.profileSlug) ? {...p, sportsPlayerId: g.playerId} : p;
  };
  // Il registro delle persone. `dati` sono i giocatori sportivi con cui confrontarlo, null se non sono (ancora) disponibili.
  let avviso = '';
  function componi({ids, rs, cat, pub}, dati) {
    const persone = dati ? ids.people.map(p => conId(p, dati)) : ids.people;
    const chiaviDi = p => [p?.personId, p?.profileSlug, p?.sportsPlayerId];
    const chiavi = univoci(persone, chiaviDi), legacy = registroLegacy(pub), bloccati = new Set();
    const certa = p => p?.personId && p?.profileSlug && chiaviDi(p).filter(Boolean).every(k => chiavi.get(k) === p);
    const blocca = p => chiaviDi(p).filter(Boolean).forEach(k => bloccati.add(k));
    for (const p of persone) {
      if (!certa(p)) { blocca(p); continue; }
      // Il riferimento BH, se disponibile, deve essere coerente in entrambe le direzioni.
      if (dati) {
        const sport = dati.players.get(p.sportsPlayerId), daSlug = dati.player(p.profileSlug) || dati.players.get(collegati.get(p.profileSlug)), daId = dati.player(p.personId) || dati.players.get(collegati.get(p.personId));
        // Uno dello staff senza ID, il cui slug compare fra i giocatori: potrebbe essere la stessa persona o no. La scheda dello staff resta,
        // il giocatore tiene il nome dei dati sportivi, e nessuno dei due prende qualcosa dall'altro.
        if (!p.sportsPlayerId && p.profilePage === 'staff_details.html' && [daSlug, daId].every(g => !g || !chiavi.has(g.playerId))) { for (const g of [daSlug, daId]) if (g) bloccati.add(g.playerId); continue; }
        if ((daSlug && daSlug.playerId !== p.sportsPlayerId) || (daId && daId.playerId !== p.sportsPlayerId) || (sport && p.profilePage === 'staff_details.html') ||
            (sport?.profileSlug && sport.profileSlug !== p.profileSlug) ||
            (sport && collegati.has(p.profileSlug) && collegati.get(p.profileSlug) !== sport.playerId) ||
            (sport && [...collegati].some(([slug, id]) => id === sport.playerId && slug !== p.profileSlug))) {
          blocca(p); if (daSlug) bloccati.add(daSlug.playerId); if (daId) bloccati.add(daId.playerId); if (sport) bloccati.add(sport.playerId);
        }
      }
    }
    // Propaga l'ambiguità fra tutte le chiavi della stessa persona.
    let precedenti;
    do {
      precedenti = bloccati.size;
      for (const p of persone) if (chiaviDi(p).some(k => k && bloccati.has(k))) blocca(p);
    } while (bloccati.size !== precedenti);
    const people = new Map(persone.filter(p => certa(p) && !chiaviDi(p).some(k => k && bloccati.has(k))).map(p => [p.personId, p]));
    const indice = new Map([...chiavi].filter(([, p]) => p && people.get(p.personId) === p)); const perGiocatore = dati || !A()?.enabled ? indice : new Map();
    const nota = r => people.has(r.personId);
    const testo = [...bloccati].sort().join(', '); if (testo && testo !== avviso) console.warn('Roster, identità ambigue ignorate:', avviso = testo);
    return {people, sportVerificato: !!dati, seasons: rs.seasons, memberships: rs.memberships.filter(nota), recognitions: (rs.recognitions || []).filter(nota), categories: cat.categories, currentSeasonId: cat.currentSeasonId,
      ambiguo: k => bloccati.has(k), ruolo: p => {
        if (!p || people.get(p.personId) !== p || [p.profileSlug, p.personId].some(k => legacy.has(k) && !legacy.get(k))) return '';
        const ruoli = [...new Set([legacy.get(p.profileSlug)?.role, legacy.get(p.personId)?.role].filter(Boolean))]; return ruoli.length === 1 ? ruoli[0] : '';
      },
      perGiocatore, daSlug: k => { const p = indice.get(k); return p?.profileSlug === k ? p : undefined; }};
  }
  // Il roster per chi non mostra numeri. Aspetta il confronto con i nomi dei dati sportivi (tre file piccoli, non tutta la pubblicazione), ma
  // non più di 1,2 secondi dopo l'arrivo dei propri file: poi si mostra da solo, come quando i dati sportivi non ci sono. Se il confronto
  // arriva più tardi e trova qualcuno di incerto, `cambiato` riceve il registro corretto.
  const verificato = () => once('verificato', async () => { const nomi = A().identities ? A().identities() : A().load(); nomi.catch(() => {}); const f = await fonti(); return componi(f, await nomi); });
  const roster = async cambiato => {
    if (!A()?.enabled) return once('roster', async () => componi(await fonti(), null));
    const v = verificato().catch(() => null), f = await fonti(), certo = await Promise.race([v, pausa(1200)]); if (certo) return certo;
    const r = componi(f, null), chi = x => [...x.people.keys()].join();
    if (cambiato) pausa(0).then(() => v).then(x => { if (x && chi(x) !== chi(r)) cambiato(x); }).catch(e => console.error('Roster:', e));
    return r;
  };
  // Per le pagine con le statistiche: il roster dà nomi e foto, ma i numeri non lo aspettano più di due secondi e mezzo dopo essere arrivati.
  const rosterSubito = () => once('rosterSubito', async () => {
    const f = fonti(); f.catch(() => {}); if (!A().enabled) return roster().catch(() => null);
    const d = await A().load().catch(() => null); return Promise.race([(d ? f.then(x => componi(x, d)) : roster()).catch(() => null), pausa(2500)]);
  });
  // E se arriva dopo: lo stesso registro, appena c'è, confrontato con gli stessi dati già in pagina.
  const rosterTardivo = async d => { const r = componi(await fonti(), d); conNomi(d, r); return r; };
  // Le due (o più) grandezze già pronte di una foto: sceglie il browser.
  const taglie = (p, sizes) => { const v = g.BrewersMedia?.versioni(p) || []; return v.length > 1 ? ` srcset="${v.map(([w, f]) => `${h(f)} ${w}w`).join(', ')}" sizes="${sizes}"` : ''; };
  // I titoli della redazione aprono spesso con un'emoji: resta, ma non più grande delle lettere.
  const titolo = t => h(t).replace(/^((?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0f\u{1f3fb}-\u{1f3ff}])+)\s*/u, '<span class="emoji">$1</span> ');
  // larghezza e altezza vere della foto, così il posto è già riservato quando arriva
  const misure = p => { const d = g.BrewersMedia?.misura(p); return d ? ` width="${d[0]}" height="${d[1]}"` : ''; };
  const ritratto = (person, w = 360, alt = '') => person?.imagePath
    ? `<img src="${h(foto(person.imagePath, w))}" alt="${h(alt)}"${misure(person.imagePath)} loading="lazy" decoding="async">`
    : `<img class="segnaposto" src="${h(foto('images/logo_brewers_trimmed.png', 200))}" alt="${h(alt)}" loading="lazy">`;

  /* ---------- game recap pubblicati ---------- */
  // L'unico controllo dei recap: lo usano home, pagina della partita e articolo (ServerCode/game-recap.js).
  // Un video assegnato a due partite non si mostra in nessuna delle due; l'altra piattaforma, se è valida, resta.
  const recap = () => once('recap', async () => {
    const valid = {youtube: /^https:\/\/www\.youtube\.com\/shorts\/[A-Za-z0-9_-]{11}$/, tiktok: /^https:\/\/www\.tiktok\.com\/@brewersbasketballmilano\/video\/[1-9][0-9]{14,21}$/};
    const testo = (v, max) => typeof v === 'string' && v.length <= max ? v.trim() : '';
    // Una risposta mancata si richiede una volta, dopo una pausa. Se non arriva nemmeno la seconda non si ricorda "nessun recap": è un errore.
    const leggi = async () => { const r = await fetch(pagina('recaps/manifest.json'), {redirect: 'error', signal: AbortSignal.timeout?.(12000)}); if (r.status === 404) return {}; if (!r.ok) throw Error('Recap non disponibili'); return r.json(); };
    const {schemaVersion, recaps} = await leggi().catch(async () => { await new Promise(ok => setTimeout(ok, 1500)); return leggi(); }); if (schemaVersion !== 1 || !recaps || typeof recaps !== 'object') return [];
    const doppio = (gameId, k, url) => Object.entries(recaps).some(([altra, x]) => altra !== gameId && x?.[k]?.url === url);
    return Object.entries(recaps).filter(([id, x]) => /^g_[a-f0-9]{24}$/.test(id) && x).map(([gameId, x]) => {
      const link = Object.entries(valid).filter(([k, re]) => x[k]?.status === 'published' && re.test(x[k].url || '') && !doppio(gameId, k, x[k].url)).map(([k]) => [k, x[k].url]);
      const cover = x.cover && new RegExp(`^recaps/covers/${gameId}-[a-f0-9]{16}\\.webp$`).test(x.cover.file || '') && Array.isArray(x.cover.urls) && link.every(([, u]) => x.cover.urls.includes(u)) ? x.cover.file : null;
      return {gameId, title: testo(x.title, 120), description: testo(x.description, 240), link, cover};
    }).filter(x => x.link.length);
  });
  // Una copertina che non si carica sparisce: restano il titolo e il pulsante, non un riquadro rotto.
  const copertineRecap = host => $$('img[src*="recaps/covers/"]', host).forEach(i => i.addEventListener('error', () => i.remove(), {once: true}));

  /* ---------- partite ---------- */
  const A = () => g.BrewersSportsSite;
  const esito = x => !x.result ? null : x.result.brewers > x.result.opponent ? 'v' : x.result.brewers < x.result.opponent ? 'p' : 'n';
  const esitoTesto = {v: 'Vittoria', p: 'Sconfitta', n: 'Pareggio'};
  const esitoSegno = x => { const e = esito(x); return e ? `<span class="esito ${e}" title="${esitoTesto[e]}"><span aria-hidden="true">${e.toUpperCase()}</span><span class="solo-lettore">${esitoTesto[e]}</span></span>` : ''; };
  const ordine = (a, b) => a.date.localeCompare(b.date) || (a.time || '24:00').localeCompare(b.time || '24:00') || a.gameId.localeCompare(b.gameId);
  const dove = x => x.homeAway === 'home' ? 'In casa' : x.homeAway === 'away' ? 'In trasferta' : '';
  const turno = x => !x.roundLabel ? '' : /^\d+$/.test(x.roundLabel) ? x.roundLabel + 'ª giornata' : x.roundLabel;
  // Campionato o Coppa lo dicono i due campi ufficiali della partita, competizione e turno: conta la parola «coppa». I playoff sono campionato,
  // anche quando le cronache li chiamano National Cup. Se mancano tutti e due i campi (archivio di ripiego) non si tira a indovinare.
  const competizione = x => { const t = [x.competitionGroup, x.roundLabel].filter(Boolean).join(' '); return !t ? '' : /\bcoppa\b/i.test(t) ? 'Coppa' : 'Campionato'; };
  const coppa = x => competizione(x) === 'Coppa';
  // Un bilancio per competizione: una sconfitta in Coppa non è una sconfitta in Campionato.
  const perCompetizione = gare => ['Campionato', 'Coppa', ''].map(nome => ({nome, gare: gare.filter(x => competizione(x) === nome)})).filter(c => c.gare.length);
  const punteggio = x => x.result ? `${x.result.brewers}–${x.result.opponent}` : '';
  const inizio = x => {                       // istante di gioco nel fuso di Milano, valido da qualunque fuso
    if (!x.time || !/^\d{2}:\d{2}$/.test(x.time)) return null;
    const utc = Date.parse(`${x.date}T${x.time}:00Z`), p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Rome', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'}).formatToParts(utc).map(q => [q.type, q.value]));
    return utc - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - utc);
  };
  // Una gara passata può non avere ancora (o non avere mai avuto) un risultato: non è più "in programma".
  const passata = x => { const t = inizio(x); return t ? Date.now() > t + 2.5 * 36e5 : x.date < new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Rome'}); };
  const stato = x => x.result ? 'giocata' : x.status === 'finished' || passata(x) ? 'senza' : 'programma';
  const statoTesto = x => ({giocata: punteggio(x), programma: 'In programma', senza: x.status === 'finished' ? 'Risultato non registrato' : 'Risultato in arrivo'})[stato(x)];
  // Quanto manca, contato in giorni di calendario a Milano: la sera della partita non si legge "mancano 0 giorni".
  const oggi = () => new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Rome'});
  const iniziata = x => { const t = inizio(x); return !!t && Date.now() >= t; };
  function attesa(x) {
    if (iniziata(x)) return 'In attesa del risultato';
    const n = Math.round((Date.parse(x.date + 'T12:00:00Z') - Date.parse(oggi() + 'T12:00:00Z')) / 864e5);
    return n <= 0 ? (x.time >= '17:00' ? 'Si gioca stasera' : 'Si gioca oggi') : n === 1 ? 'Si gioca domani' : `Mancano ${n} giorni`;
  }
  const quando = (x, o = {weekday: 'long', day: 'numeric', month: 'long'}) => { const t = [giorno(x.date, o), x.time ? 'ore ' + x.time : 'orario da definire'].join(', '); return t.charAt(0).toUpperCase() + t.slice(1); };
  const bilancio = gare => { const c = {v: 0, p: 0, n: 0}; for (const x of gare) { const e = esito(x); if (e) c[e]++; } return c; };
  const bilancioTesto = c => [[c.v, 'vinta', 'vinte'], [c.p, 'persa', 'perse'], [c.n, 'pareggiata', 'pareggiate']].filter(([n]) => n).map(([n, uno, piu]) => `${n} ${n === 1 ? uno : piu}`).join(', ');
  // «8 vinte, 1 persa in campionato», «1 persa in coppa»: la competizione si dice quando senza potrebbe nascere un dubbio.
  const bilanci = gare => perCompetizione(gare).map(({nome, gare: r}, _, tutte) => bilancioTesto(bilancio(r)) + (nome && (tutte.length > 1 || nome === 'Coppa') ? ' in ' + nome.toLowerCase() : ''));
  // I numeri della maglia ridisegnati da quelli veri: tratto costante, angoli esterni tondi, interni vivi.
  // Il carattere del lettering ha un 9 che si legge S, quindi vale solo per le parole.
  const CIFRE = ['M15 15H85V125H15Z', 'M12 15H51M51 0V140', 'M0 15H85V70H15V140M0 125H100', 'M0 15H85V125H0M22 70H85', 'M15 0V103M0 88H100M70 0V140', 'M100 15H0M15 0V70H85V125H0', 'M100 15H15V125H85V70H15', 'M0 15H85V140', 'M15 15H85V125H15ZM15 70H85', 'M85 70H15V15H85V125H0'];
  const maglia = n => { let x = 0; const d = [...String(n)].map(c => { const t = `<path transform="translate(${x})" d="${CIFRE[c] || ''}"/>`; x += c === '1' ? 80 : 114; return t; }).join(''); return `<svg class="cifre" viewBox="-17 0 ${x + 6} 140" aria-hidden="true"><g transform="skewX(-7)">${d}</g></svg><span class="solo-lettore">${h(n)}</span>`; };
  // Nomi lunghi in colonne strette: si va a capo dove andrebbe a capo l'italiano, mai a metà sillaba.
  const sillabe = s => h(s).replace(/\p{L}{8,}/gu, p => p.replace(/([aeiou])([bcdfglmnprstvz])(?=[aeiou])/gi, '$1\u00AD$2').replace(/([bcdfglmnprstvz])(?=\1)/gi, '$1\u00AD').replace(/^(.{1,2})\u00AD/, '$1').replace(/\u00AD(.{1,2})$/, '$1'));
  // Una partita disegnata come l'orlo della maglia: ogni colonna è un quarto, l'altezza è il
  // punteggio progressivo dei Brewers, la tacca bianca quello degli avversari.
  function colonnePartita(x, box, max) {
    if (!x.result) return '';
    const per = box?.periodScores?.length ? box.periodScores : null; let b = 0, o = 0;
    const passi = per ? per.map(q => ({n: q.period <= 4 ? 'Q' + q.period : 'OT' + (q.period - 4), b: b += q.brewers, o: o += q.opponent})) : [{n: 'Finale', b: x.result.brewers, o: x.result.opponent}];
    return passi.map((q, i) => `<i class="cp${i % 2 ? ' ciano' : ''}${i === passi.length - 1 ? ' fine' : ''}" style="--b:${(q.b / max).toFixed(4)};--o:${(q.o / max).toFixed(4)};--n:${i}"><b></b><u></u></i>`).join('');
  }
  // L'orario di fine non è pubblicato: due ore sono una durata indicativa, e la nota dell'evento lo dice.
  function ics(partite) {
    const esc = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n'), z = n => String(n).padStart(2, '0');
    const t = new Date(), stamp = `${t.getUTCFullYear()}${z(t.getUTCMonth() + 1)}${z(t.getUTCDate())}T${z(t.getUTCHours())}${z(t.getUTCMinutes())}00Z`;
    const righe = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Brewers Basket ASD//Calendario//IT', 'CALSCALE:GREGORIAN'];
    for (const x of partite) {
      const ms = inizio(x), ora = t => { const d = new Date(t); return `${d.getUTCFullYear()}${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}T${z(d.getUTCHours())}${z(d.getUTCMinutes())}00Z`; };
      righe.push('BEGIN:VEVENT', `UID:${x.gameId}@brewersbasketball.it`, `DTSTAMP:${stamp}`,
        ...(ms ? [`DTSTART:${ora(ms)}`, `DTEND:${ora(ms + 72e5)}`] : [`DTSTART;VALUE=DATE:${x.date.replace(/-/g, '')}`]),
        `SUMMARY:${esc('Brewers · ' + x.opponent)}`);
      if (x.venue?.name) righe.push(`LOCATION:${esc(x.venue.name)}`);
      righe.push(`DESCRIPTION:${esc([turno(x), x.competitionGroup, ms && 'Fine indicativa', x.venue?.mapsUrl && 'Mappa: ' + x.venue.mapsUrl].filter(Boolean).join(' · '))}`);
      righe.push('END:VEVENT');
    }
    return righe.concat('END:VCALENDAR', '').join('\r\n');
  }
  function scaricaIcs(partite, nome) {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([ics(partite)], {type: 'text/calendar;charset=utf-8'}));
    a.href = url; a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // La fascia ambra con la prossima partita, uguale in home e nel calendario. Senza gare in programma mostra l'ultima giocata.
  const campo = x => x.venue?.name || (stato(x) === 'programma' ? 'Campo da definire' : 'Campo non registrato');
  function fasciaProssima(sez, x, ultima) {
    if (!x && !ultima) { sez.hidden = true; return; }
    const y = x || ultima, luogo = [campo(y), dove(y), turno(y), y.competitionGroup].filter(Boolean).join(' · ');
    sez.hidden = false; const firma = [y.gameId, x ? attesa(x) : punteggio(y)].join('|'); if (sez.dataset.firma === firma) return;
    sez.dataset.firma = firma; sez.classList.toggle('ultima', !x);
    sez.innerHTML = `<div><h2 id="prossima-titolo">${x ? 'Prossima partita' : 'Ultima partita'}</h2><a class="prossima-avversario" href="${h(A().gameHref(y))}">${h(y.opponent)}</a></div>
      <p class="prossima-info"><strong>${h(x ? attesa(x) : punteggio(y))}</strong>${h(quando(y))}<br>${h(luogo)}</p>
      <div class="prossima-azioni">${x && !iniziata(x) ? `<button type="button" class="bottone" id="in-agenda">${icona('calendario')}Metti in agenda</button>` : ''}${y.venue?.mapsUrl && x ? `<a class="bottone vuoto" href="${S.linkAttr(y.venue.mapsUrl)}" target="_blank" rel="noopener noreferrer">${icona('luogo')}Mappa</a>` : ''}</div>`;
    sez.querySelector('#in-agenda')?.addEventListener('click', () => scaricaIcs([x], `brewers-${x.date}.ics`));
  }

  /* ---------- caricamento dei dati sportivi ---------- */
  // Nei tabellini di una volta l'avversario è scritto "@Peacox" o "VS Fortitudo": il segno dice solo dove si giocava, e il campo ha già il suo dato.
  // La stessa Speranza compare nei dati con cinque nomi diversi. La società ha stabilito che la Junior è una squadra a sé e tutte le altre sono la Senior.
  const avversario = nome => { const n = nome.replace(/^\s*(@|vs\b\.?)\s*/i, '') || nome, m = /^(?:u\.?\s?s\.?\s+)?(?:pio\s+xi\s+)?speranza(?:\s+(junior|senior))?$/i.exec(n.trim()); return m ? 'Speranza ' + (/junior/i.test(m[1]) ? 'Junior' : 'Senior') : n; };
  // Le palestre che sul sito hanno un nome pubblico diverso da quello scritto in Brewers Hub, in un posto solo: una riga ciascuna, con il nome da
  // mostrare, la mappa, la prima stagione in cui vale e il nome da riconoscere nei dati. Tutte le altre, e le stagioni precedenti, restano come sono.
  const PALESTRE = Object.freeze([
    {nome: 'PalaBrewers', mappa: 'https://maps.app.goo.gl/939WWCAd5C2aFDgE9', dallaStagione: '2026-27', neiDati: /\bpala[\s-]*(pertini|brewers)\b/i}
  ]);
  const luogo = (v, stagione) => { const p = v?.name && PALESTRE.find(p => stagione >= p.dallaStagione && p.neiDati.test(v.name)); return p ? {name: p.nome, mapsUrl: p.mappa} : v; };
  const pulito = x => {
    if (typeof x.opponent === 'string') { x.nomeNeiDati = x.opponent; x.opponent = avversario(x.opponent); }
    const v = luogo(x.venue, x.seasonId); if (v !== x.venue) { x.luogoNeiDati = x.venue.name; x.venue = v; }
    return x;
  };
  // Alcuni giocatori hanno nelle statistiche il nome anagrafico completo: si mostra quello del roster. Il legame è l'identificativo scritto
  // in identities.json, mai la somiglianza, e vale solo se è di una persona sola e non contraddice i dati sportivi. In ogni altro caso, o se
  // il roster non si carica, resta il nome delle statistiche: i numeri non dipendono da questo.
  const conNomi = (d, r) => { for (const [id, p] of d.players) {
    p.nomeNeiDati ??= p.displayName;
    const q = r?.perGiocatore.get(id);
    p.identitaAmbigua = !!(r?.ambiguo(id) || r?.ambiguo(p.profileSlug));
    if (q && r.sportVerificato && !p.identitaAmbigua) p.displayName = q.name || p.displayName;
  } return d; };
  // enabled:false in sports-source.js è una riduzione temporanea: si leggono i soli file storici di partite/ e roster/, quindi
  // le gare che esistono soltanto nell'export ufficiale non ci sono. Per tornare alla grafica precedente si annulla il commit, non si usa questo.
  // Con enabled:true c'è un solo lettore, sports-data.js: scarica l'intera pubblicazione e la convalida con contract.js
  // (impronte, riferimenti, totali, primati). O è tutta valida, o non si mostra nessun numero.
  const carica = () => A().enabled ? once('sport', async () => { const [d, r] = await Promise.all([A().load(), rosterSubito()]); d.games.forEach(pulito); return conNomi(d, r); }) : once('ripiego', async () => {
    if (!g.BrewersRipiego) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = pagina('kit/ripiego.js'); s.onload = ok; s.onerror = no; document.head.append(s); });
    return g.BrewersRipiego.load();
  });
  const gara = id => carica().then(d => ({x: d.games.get(id) || null, box: d.box(id), players: d.players}));
  async function sport(obiettivi, fn) {
    try {
      const dati = await carica();
      document.body.dataset.sportsState = 'ready'; document.body.dataset.release = dati.current.releaseId;
      fonte(A().preview ? (A().previewLabel || 'Anteprima locale · Dati sportivi QA dimostrativi, non risultati ufficiali') : null);
      await fn(dati);
    } catch (err) {
      console.error('Dati sportivi:', err); document.body.dataset.sportsState = 'error';
      const [primo, ...altri] = obiettivi.map(id => document.getElementById(id)).filter(Boolean), casa = primo?.closest('section');
      for (const e of altri) { if (e.dataset.firma) continue; /* già riempito con dati validi */ const sua = e.closest('section'); (sua && sua !== casa ? sua : e).hidden = true; }
      if (!primo) return;
      const qui = location.pathname.endsWith('calendario.html'); primo.classList.remove('carica'); primo.hidden = false;
      primo.innerHTML = ''; const t = document.querySelector('h1') ? 'h2' : 'h1';   // la pagina ha sempre un titolo
      primo.innerHTML = `<div class="vuoto-stato" role="alert"><${t} class="titolo-2">I dati non si caricano</${t}><p>Risultati e statistiche non rispondono in questo momento. Riprova tra poco.</p><p><button type="button" class="bottone" data-riprova>Riprova</button> <a class="rimando" style="margin-left:1rem" href="${qui ? './article_list.html?page=1' : './calendario.html'}">${qui ? 'Vai agli articoli' : 'Vai al calendario'}</a></p></div>`;
      primo.querySelector('[data-riprova]').addEventListener('click', () => location.reload());
    }
  }
  function fonte(testo) {
    let n = document.getElementById('bh-source');
    if (!testo) { if (n) n.hidden = true; return; }
    if (!n) { n = document.createElement('p'); n.id = 'bh-source'; n.setAttribute('role', 'status'); n.style.cssText = 'margin:0;padding:.7rem 1rem;text-align:center;background:#f0a51f;color:#14100f;font-weight:700'; (document.getElementById('header-container') || document.body.firstChild).after(n); }
    n.hidden = false; n.textContent = testo;
  }
  function sceltaStagione(host, dati, stagione, cambia, {all = true} = {}) {
    const lab = document.createElement('label'), menu = document.createElement('select');
    lab.className = 'campo-scelta'; lab.append('Stagione', menu); menu.id = 'sports-season';
    for (const v of [...dati.current.allowedSeasonIds.slice().reverse(), ...(all ? ['all'] : [])]) menu.append(new Option(A().label(v), v, false, v === stagione));
    if (!stagione) menu.append(new Option('Stagione non disponibile', '', true, true));
    // I dati di tutte le stagioni sono già qui e convalidati: menu, indirizzo e numeri cambiano nello stesso istante.
    menu.addEventListener('change', () => {
      cambia(menu.value); const u = new URL(location.href); u.searchParams.set('stagione', menu.value); history.replaceState(null, '', u);
    });
    host.replaceChildren(lab); return menu;
  }

  /* ---------- foto ---------- */
  // Una foto verticale in un riquadro largo si allinea in alto: i volti restano dentro. Se la forma è già nota
  // lo spazio è giusto prima ancora che la foto arrivi; altrimenti (foto appena pubblicate) si decide al caricamento.
  const viste = {}, misuraDi = p => g.BrewersMedia?.misura(p) || viste[p] || null;
  const alta = d => !!d && d[1] > d[0] * 1.08, verticale = p => alta(misuraDi(p));
  // Le copertine appena pubblicate non sono nell'elenco: per conoscerne la forma bastano i primi byte del file.
  const forma = p => misuraDi(p) ? Promise.resolve(misuraDi(p)) : new Promise(ok => { const i = new Image(), via = performance.now(); i.onerror = () => ok(null); i.src = foto(p); (function guarda() { if (i.naturalWidth) ok(viste[p] = [i.naturalWidth, i.naturalHeight]); else if (performance.now() - via > 3000) ok(null); else setTimeout(guarda, 16); })(); });
  const sagoma = root => $$('.foto > img', root).forEach(i => { const d = misuraDi(i.getAttribute('src')); if (d) { i.width = d[0]; i.height = d[1]; i.classList.toggle('alta', alta(d)); const f = g.BrewersMedia?.fuoco(i.getAttribute('src')); if (f != null) i.style.setProperty('--fuoco', f + '%'); } });
  document.addEventListener('load', e => { const i = e.target; if (i.tagName === 'IMG' && i.parentElement?.classList.contains('foto')) i.classList.toggle('alta', alta([i.naturalWidth, i.naturalHeight])); }, true);

  g.Kit = Object.freeze({$, $$, h, root, data, giorno, breve, nf, pagina, foto, icona, dataDaFile, stagioneDi, elencoArticoli, leggiArticolo, articoli, scheda, categoria, roster, rosterSubito, rosterTardivo, registroLegacy, collegati, ritratto, recap, copertineRecap, esito, esitoTesto, esitoSegno, ordine, dove, turno, punteggio, inizio, stato, statoTesto, attesa, iniziata, quando, bilancio, bilancioTesto, bilanci, competizione, coppa, perCompetizione, colonnePartita, maglia, sillabe, ics, scaricaIcs, fasciaProssima, carica, avversario, luogo, gara, sport, fonte, sceltaStagione, misure, forma, verticale, sagoma, taglie, titolo, campo});
  // Le pagine fatte di dati (<script src="kit/kit.js" data-dati>) li chiedono subito, mentre il resto si carica.
  if (sorgente.dataset.dati !== undefined) carica().catch(() => {});
})(window);
