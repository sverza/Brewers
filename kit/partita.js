/* Pagina partita: tabellone, andamento, conto, tabellino, cronaca e precedenti. */
(function () {
  'use strict';
  const K = Kit, D = Dati, A = BrewersSportsSite, {h} = K, id = x => document.getElementById(x);
  const slug = new URLSearchParams(location.search).get('partita');
  const corpo = id('corpo-partita'), testa = id('tabellone');
  const periodo = n => n <= 4 ? 'Q' + n : 'OT' + (n - 4);
  const per100 = (f, t) => f == null || t == null || t === 0 ? null : 100 * f / t;

  // Tabellone: le due squadre una sotto l'altra con il loro punteggio; accanto i parziali, o una foto quando i parziali non ci sono.
  function tabellone({noi, loro = '', punti, avversario, esito, righe, fianco = ''}) {
    const lato = (c, nome, p) => `<span class="lato ${c}${esito === (c === 'noi' ? 'v' : 'p') ? ' vince' : ''}"><span class="lato-nome">${h(nome)}</span>${p == null ? '' : ` <span class="lato-punti">${h(p)}</span>`}</span>`;
    testa.classList.toggle('senza-punti', punti == null);
    testa.innerHTML = `<div class="campo tabellone-campo"><div><h1 id="titolo-partita">${lato('noi', noi, punti)}${loro ? ' ' + lato('loro', loro, avversario) : ''}</h1><p class="tabellone-righe">${righe.filter(Boolean).map(r => `<span>${h(r)}</span>`).join('')}</p></div>${fianco}</div>`;
  }
  // Il cerchio della squadra per le gare da giocare o vinte; un compagno rialzato da terra per quelle perse.
  const fotoSquadra = esito => { const f = `images/list_picture/${esito === 'p' ? 'DSC08720' : 'DSC08187'}.jpg`; return `<span class="foto tabellone-foto"><img src="${h(K.foto(f, 800))}"${K.taglie(f, '(max-width: 900px) 100vw, 50vw')}${K.misure(f)} alt=""></span>`; };

  // Lo stesso disegno dell'orlo in home, ingrandito: colonna = punti Brewers a fine quarto, riga bianca = avversari.
  function andamento(x, box) {
    if (!box?.periodScores?.length) return '';
    let b = 0, o = 0; const max = Math.max(x.result.brewers, x.result.opponent), passi = box.periodScores.map(q => ({n: periodo(q.period), b: b += q.brewers, o: o += q.opponent}));
    return `<figure class="andamento"><div class="passi" role="img" aria-label="${h('Punteggio a fine quarto: ' + passi.map(q => `${q.n} ${q.b}–${q.o}`).join(', '))}">${passi.map((q, i) => `<div class="passo${i === passi.length - 1 && K.esito(x) === 'v' ? ' vinto' : ''}" style="--b:${(q.b / max).toFixed(4)};--o:${(q.o / max).toFixed(4)}"><i class="passo-b"></i><i class="passo-o"></i><span class="passo-s">${q.b}–${q.o}</span><span class="passo-n">${q.n}</span></div>`).join('')}</div><figcaption><span class="noi">Punti Brewers a fine quarto</span><span class="loro">Punti avversari</span></figcaption></figure>`;
  }

  function conto(x, box) {
    const s = box?.team.stats, loro = box?.opponentTeam?.stats, pz = box?.periodScores;   // i numeri avversari esistono solo nell'archivio di ripiego
    const tiro = (q, f, t) => q[f] == null || q[t] == null ? '—' : `${q[f]}/${q[t]}${per100(q[f], q[t]) === null ? '' : `  ${K.nf(per100(q[f], q[t]))}%`}`;
    const r = (n, v) => `<div><dt>${n}</dt><dd>${v(s)}</dd>${loro ? `<dd>${v(loro)}</dd>` : ''}</div>`, voce = k => q => K.nf(q[k]);
    return `<article class="conto${loro ? ' doppio' : ''}" aria-labelledby="conto-titolo"><h2 id="conto-titolo">Il conto</h2><p>Brewers Basket ASD<br>${h(K.campo(x))}<br>${K.giorno(x.date, {day: '2-digit', month: '2-digit', year: 'numeric'})}${x.time ? ' ore ' + h(x.time) : ''}</p>
      ${pz ? `<table><thead><tr><th scope="col">Parziali</th>${pz.map(q => `<th scope="col">${periodo(q.period)}</th>`).join('')}<th scope="col">Tot</th></tr></thead><tbody>${[['Brewers', 'brewers'], [x.opponent, 'opponent']].map(([n, k]) => `<tr><th scope="row">${h(n)}</th>${pz.map(q => `<td>${h(K.nf(q[k]))}</td>`).join('')}<td>${h(K.nf(x.result?.[k]))}</td></tr>`).join('')}</tbody></table>` : '<p>Parziali non disponibili per questa partita.</p>'}
      ${s ? `<dl>${loro ? `<div class="conto-squadre"><dt><span class="solo-lettore">Voce</span></dt><dd>Brewers</dd><dd>${h(x.opponent)}</dd></div>` : ''}${r('Tiri da due', q => tiro(q, 'twoMade', 'twoAttempted'))}${r('Triple', q => tiro(q, 'tpm', 'tpa'))}${r('Tiri liberi', q => tiro(q, 'ftm', 'fta'))}${r('Rimbalzi', voce('reb'))}${r('Assist', voce('ast'))}${r('Recuperi', voce('stl'))}${r('Stoppate', voce('blk'))}${r('Palle perse', voce('to'))}${r('Falli', voce('foul'))}<div class="conto-tot"><dt>${loro ? 'Totale' : 'Totale Brewers'}</dt><dd>${h(K.nf(x.result?.brewers ?? s.pts))}</dd>${loro ? `<dd>${h(K.nf(x.result?.opponent))}</dd>` : ''}</div></dl><p class="conto-piede">— dato non rilevato${loro ? '' : '<br>Statistiche dei soli Brewers'}</p>` : ''}</article>`;
  }

  async function racconto(x, dati) {
    const host = id('racconto'); if (!host) return;
    // Cronaca e recap arrivano da file diversi: ognuno si mostra appena c'è, senza aspettare l'altro. L'ordine resta quello: prima la cronaca.
    const campo = document.createElement('div'); campo.className = 'campo';
    const mostra = (dove, html) => { campo.insertAdjacentHTML(dove, html); if (host.hidden) { host.replaceChildren(campo); host.hidden = false; } K.sagoma(host); };
    const conRecap = K.recap().catch(() => []).then(tutti => { const rec = tutti.find(q => q.gameId === x.gameId); if (rec) { mostra('beforeend', `<div class="recap-riga" id="game-recap">${rec.cover ? `<img src="${h(K.pagina(rec.cover))}" alt="" width="360" height="640" loading="lazy">` : ''}<div><h3 class="titolo-3">${h(rec.title || 'Brewers Game Recap')}</h3><p class="nota">${h(rec.description)}</p>${rec.link.map(([k, u]) => `<a class="bottone" data-recap-platform="${k}" href="${h(u)}" target="_blank" rel="noopener noreferrer">${K.icona(k)}Guarda su ${k === 'youtube' ? 'YouTube Shorts' : 'TikTok'}</a>`).join(' ')}</div></div>`); K.copertineRecap(campo); } });
    // Associazione esplicita: la cronaca porta il gameId nel nome del file. Solo l'archivio di ripiego, che non ha gameId, la cerca per data come faceva il sito prima.
    const file = (await K.elencoArticoli().catch(() => [])).find(f => dati.ripiego ? f.name.startsWith(x.date.replaceAll('-', '')) : f.slug.endsWith('-chronaca-' + x.gameId));
    if (file) try {
      const j = await K.leggiArticolo(file), s = K.scheda(j, file);
      const cronaca = `<a class="cronaca-scheda" href="${h(K.pagina('article_view.html', {articolo: file.slug}))}"><span class="foto"><img src="${h(K.foto(s.image, 900))}" alt="${h(s.photoAlt || '')}" loading="lazy"></span><span><strong class="titolo-2">${K.titolo(s.title)}</strong><span class="sommario">${h(s.excerpt)}</span><span class="rimando">Leggi la cronaca</span></span></a>`;
      const v = BrewersSafe.link(j.video_url ?? j.video);
      mostra('afterbegin', cronaca + (v ? `<p id="video-section"><a class="bottone vuoto" href="${h(v)}" target="_blank" rel="noopener noreferrer">${K.icona('youtube')}Guarda il video della partita</a></p>` : ''));
    } catch (_) { /* la partita resta leggibile anche senza cronaca */ }
    await conRecap;
  }

  // Stessa squadra anche quando la sigla davanti al nome c'è una volta sì e una no ("U.S. Kennedy", "Kennedy").
  const squadra = s => String(s).toLowerCase().replace(/^((a\.?s\.?d|a\.?s|u\.?s|g\.?s)\.?\s+)+/, '').trim();
  function precedenti(x, dati, classe = '') {
    const r = dati.schedule('all').filter(g => squadra(g.opponent) === squadra(x.opponent) && g.gameId !== x.gameId && g.result).sort(K.ordine).reverse();
    if (!r.length) return '';
    return `<section class="sezione ${classe}"><div class="campo contro"><div><h2 class="titolo">Contro ${h(x.opponent)}</h2><p class="contro-bilancio">${K.bilancioTesto(K.bilancio(r))}</p><p class="nota">${r.length === 1 ? 'Un’altra partita' : `Altre ${r.length} partite`} in archivio, oltre a questa.</p></div><ul class="precedenti">${r.map(g => `<li><a href="${h(A.gameHref(g))}"><span>${K.giorno(g.date)}</span><strong>${h(K.punteggio(g))}</strong>${K.esitoSegno(g)}<span>${h([K.turno(g), g.competitionGroup].filter(Boolean).join(' · ') || A.label(g.seasonId))}</span></a></li>`).join('')}</ul></div></section>`;
  }
  function vicine(x, dati) {
    const r = dati.schedule(x.seasonId).slice().sort(K.ordine), i = r.findIndex(g => g.gameId === x.gameId), voce = (g, t, c) => g ? `<a class="${c}" href="${h(A.gameHref(g))}"><span>${t}, <span class="unito">${K.breve(g.date)}</span></span><strong>${h(g.opponent)}${g.result ? ` <span class="unito">${h(K.punteggio(g))}</span>` : ''}</strong></a>` : '<span></span>';
    return `<nav class="vicine fascia" aria-label="Altre partite della stagione"><div class="campo">${voce(r[i - 1], 'Partita precedente', 'prima')}<a class="tutte" href="${h(A.href('calendario.html', {stagione: x.seasonId}))}">Calendario</a>${voce(r[i + 1], 'Partita successiva', 'dopo')}</div></nav>`;
  }

  async function ufficiale(x, dati) {
    document.body.dataset.analyticsMatch = 'detail';
    document.title = `Brewers ${x.result ? K.punteggio(x) + ' ' : '· '}${x.opponent} · Brewers Basket`;
    const box = dati.box(x.gameId), s = K.stato(x), giorno = K.giorno(x.date, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}), maiusc = t => t.charAt(0).toUpperCase() + t.slice(1);
    tabellone({noi: 'Brewers', loro: x.opponent, punti: x.result?.brewers ?? box?.team.stats.pts, avversario: x.result?.opponent, esito: K.esito(x), fianco: andamento(x, box) || fotoSquadra(K.esito(x)), righe: [
      !x.result && box ? `Partita d’archivio, ${giorno}. Punteggio avversario non registrato` : x.result ? `Finale, ${giorno}${x.time ? ', ore ' + x.time : ''}` : `${maiusc(giorno)}${x.time ? ', ore ' + x.time : ', orario da definire'}`,
      [K.campo(x), K.dove(x).toLowerCase()].filter(Boolean).join(', '), [K.turno(x), x.competitionGroup].filter(Boolean).join(' · ')]});
    const mappa = x.venue?.mapsUrl ? `<a class="bottone vuoto" href="${BrewersSafe.linkAttr(x.venue.mapsUrl)}" target="_blank" rel="noopener noreferrer">${K.icona('luogo')}Mappa</a>` : '';
    if (box) {
      const roster = await K.rosterSubito();
      corpo.innerHTML = `<section class="sezione nera banco-partita"><div class="campo"><div>${conto(x, box)}</div><div><h2 class="titolo">Migliori in campo</h2>${D.migliori(dati, box, x.seasonId, roster)}</div></div></section>
        <section class="racconto sezione" id="racconto" hidden></section>
        <section class="sezione trasferta"><div class="campo"><div class="testata-sezione"><h2 class="titolo">Statistiche della partita</h2></div><div id="players-stats"></div><p class="nota" style="margin-top:1rem">R/T: realizzati e tentati. RO e RD: rimbalzi offensivi e difensivi. REC: recuperi. PER: palle perse. STO: stoppate. FAL: falli. Il trattino indica un dato non rilevato.</p></div></section>${precedenti(x, dati)}${vicine(x, dati)}`;
      id('players-stats').append(D.tabellaDettaglio(dati, box.players.filter(p => p.played), x.seasonId, {box: true}));
    } else {
      const prossima = dati.schedule(dati.current.currentSeasonId).slice().sort(K.ordine).find(g => K.stato(g) === 'programma')?.gameId === x.gameId;
      corpo.innerHTML = `<section class="prossima${prossima ? '' : ' ultima'}" aria-label="In breve"><h2 class="attesa-titolo">${s === 'programma' ? h(K.attesa(x)) : x.result ? 'Statistiche non disponibili per questa partita' : h(K.statoTesto(x))}</h2><div class="prossima-azioni">${s === 'programma' && !K.iniziata(x) ? `<button type="button" class="bottone" id="ics">${K.icona('calendario')}Metti in agenda</button>` : ''}${mappa}</div></section><section class="racconto sezione" id="racconto" hidden></section>${precedenti(x, dati)}${vicine(x, dati)}`;
      id('ics')?.addEventListener('click', () => K.scaricaIcs([x], `brewers-${x.date}.ics`));
    }
    await racconto(x, dati);
  }

  /* Partite d'archivio: si legge solo l'URL esatto del manifest. Il punteggio è contesto
     editoriale e non entra mai nelle statistiche ufficiali. */
  async function archivio() {
    let data8 = String(slug).split('/').pop().match(/^(\d{8})/)?.[1], casa = 'Partita d’archivio', ospite = '', a = null, b = null;
    try {
      const file = await BrewersData.resolveMatch(slug), r = await fetch(file.download_url); if (!r.ok) throw Error('ARCHIVE_UNAVAILABLE');
      const righe = await r.json(); if (!Array.isArray(righe)) throw Error('ARCHIVE_FORMAT');
      const squadre = righe.filter(q => q && typeof q === 'object' && !Array.isArray(q) && typeof q.Number !== 'number'), noi = squadre.find(q => String(q['Player ID'] || '').toLowerCase().includes('brewers')) || squadre[0], loro = squadre.find(q => q !== noi);
      const punti = q => q && ((typeof q.pts === 'number') || (typeof q.pts === 'string' && q.pts.trim() !== '')) && Number.isFinite(Number(q.pts)) && Number(q.pts) >= 0 ? Number(q.pts) : null;
      if (noi) casa = BrewersSafe.text(noi['Player ID']); if (loro) ospite = BrewersSafe.text(loro['Player ID']); a = punti(noi); b = punti(loro);
      if (b === 0 && !['oreb', 'dreb', 'asst', 'stl', 'blk', 'to', 'foul'].some(k => Number(loro[k]) > 0) && !['fg', '3pt', 'ft'].some(k => /-\s*[1-9]/.test(String(loro[k] ?? '')))) b = null;
      ospite = ospite.replace(/^\s*(@|vs\b)\s*/i, '');
      data8 = righe.flatMap(o => Object.values(o || {}).map(v => String(v || '').match(/(20\d{6})/)?.[1])).find(Boolean) || data8;
    } catch (_) { /* resta il percorso editoriale, senza indovinare il punteggio */ }
    const noti = a !== null && b !== null, iso = data8 ? `${data8.slice(0, 4)}-${data8.slice(4, 6)}-${data8.slice(6, 8)}` : '';
    tabellone({noi: casa, loro: ospite, punti: a, avversario: b, esito: noti ? (a > b ? 'v' : a < b ? 'p' : 'n') : null, fianco: fotoSquadra(noti && a < b ? 'p' : ''), righe: [`${noti ? 'Finale, ' : ''}partita d’archivio${iso ? ', ' + K.giorno(iso) : ''}`, a !== null && b === null && 'Punteggio avversario non registrato']});
    corpo.innerHTML = '<section class="racconto sezione" id="racconto" hidden></section><section class="sezione"><div class="campo"><p class="nota">Statistiche ufficiali non disponibili per questa partita.</p><p class="azioni"><a class="bottone" href="./calendario.html">Torna al calendario</a></p></div></section>';
    if (!iso) return;
    const file = (await K.elencoArticoli().catch(() => [])).filter(f => f.name.startsWith(data8))[0]; if (!file) return;
    try {
      const j = await K.leggiArticolo(file), s = K.scheda(j, file), v = BrewersSafe.link(j.video_url ?? j.video), host = id('racconto');
      host.innerHTML = `<div class="campo"><a class="cronaca-scheda" href="${h(K.pagina('article_view.html', {articolo: file.slug}))}"><span class="foto"><img src="${h(K.foto(s.image, 900))}" alt="" loading="lazy"></span><span><strong class="titolo-2">${K.titolo(s.title)}</strong><span class="sommario">${h(s.excerpt)}</span><span class="rimando">Leggi la cronaca</span></span></a>${v ? `<p id="video-section"><a class="bottone vuoto" href="${h(v)}" target="_blank" rel="noopener noreferrer">${K.icona('youtube')}Guarda il video della partita</a></p>` : ''}</div>`;
      host.hidden = false; K.sagoma(host);
    } catch (_) { /* nessuna cronaca disponibile */ }
  }

  if (!slug) {
    tabellone({noi: 'Nessuna partita', loro: 'selezionata', righe: ['Scegli una gara dal calendario.'], fianco: fotoSquadra()});
    corpo.innerHTML = '<section class="sezione"><div class="campo"><a class="bottone" href="./calendario.html">Vai al calendario</a></div></section>';
  } else K.recap().catch(() => {}), K.sport(['tabellone'], async dati => { const x = dati.match(slug); if (x) await ufficiale(x, dati); else await archivio(); });
})();
