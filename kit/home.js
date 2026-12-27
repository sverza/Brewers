/* Homepage: prossima gara, stagione partita per partita, leader, recap, squadra e partner. */
(function () {
  'use strict';
  // Nei minuti dopo una pubblicazione il browser può avere ancora il kit.js di prima: se una funzione nuova manca, vale il bilancio unico di allora.
  const K = {coppa: () => false, bilanci: r => r.length ? [Kit.bilancioTesto(Kit.bilancio(r))] : [], ...Kit}, {$, h} = K, A = BrewersSportsSite;
  const id = x => document.getElementById(x);
  let gare = null;

  function punteggiNews() {
    if (!gare) return;
    for (const s of K.$$('[data-gara]')) { const x = gare.get(s.dataset.gara); if (x?.result) s.innerHTML = K.esitoSegno(x) + h(K.punteggio(x)); }
  }
  document.addEventListener('kit:news', punteggiNews);

  // I parziali di una gara possono mancare o non tornare: resta la colonna finale, che viene dal calendario.
  const quarti = (dati, x) => { try { return dati.box(x.gameId); } catch (e) { console.error('Tabellino:', e); return null; } };
  function stagione(dati, tutte, giocate) {
    const host = id('orlo'), st = dati.current.currentSeasonId, future = tutte.filter(x => K.stato(x) === 'programma').length;
    // Il titolo dice il bilancio del campionato; nel grafico le gare di Coppa sono segnate.
    const [conto] = K.bilanci(giocate); id('stagione-titolo').innerHTML = `Stagione ${h(A.label(st))}${conto ? ` <span>${h(conto)}</span>` : ''}`;
    if (!tutte.length) { host.innerHTML = '<p class="vuoto-stato fascia">Il calendario della stagione non è ancora disponibile.</p>'; id('orlo-legenda').hidden = true; return; }
    const max = Math.max(...giocate.flatMap(x => [x.result.brewers, x.result.opponent]), 60);
    host.innerHTML = giocate.map((x, i) => `<a class="gara ${K.esito(x)}" href="${h(A.gameHref(x))}" aria-label="${h(`${K.giorno(x.date)}, Brewers ${K.punteggio(x)} ${x.opponent}: ${K.esitoTesto[K.esito(x)]}${K.coppa(x) ? ', Coppa' : ''}`)}" style="--g:${i};--fin:${(Math.max(x.result.brewers, x.result.opponent) / max).toFixed(4)}"><span class="gara-colonne">${K.colonnePartita(x, quarti(dati, x), max)}<span class="gara-punti">${h(K.punteggio(x))}</span></span><span class="gara-nome">${K.sillabe(x.opponent)}</span><span class="gara-quando">${K.breve(x.date)}${K.coppa(x) ? ' <b>Coppa</b>' : ''}</span></a>`).join('')
      + (future ? `<a class="gara future" href="${h(K.pagina('calendario.html', {stagione: st}))}"><span class="gara-colonne" aria-hidden="true">${'<i></i>'.repeat(future)}</span><span class="gara-nome">${future === 1 ? 'Una partita ancora da giocare' : future + ' partite ancora da giocare'}</span></a>` : '');
    host.classList.add('su');
    // si apre sull'ultima gara giocata e ci resta se la finestra cambia, finché nessuno scorre a mano
    let libera = true; for (const e of ['pointerdown', 'wheel', 'touchstart', 'keydown']) host.addEventListener(e, () => { libera = false; }, {passive: true, once: true});
    new ResizeObserver(() => { const u = host.querySelectorAll('.gara:not(.future)'), l = u[u.length - 1]; if (libera && l) host.scrollLeft = l.offsetLeft + l.offsetWidth - host.clientWidth + 40; }).observe(host);
  }

  // Stessi criteri della versione precedente: medie, almeno tre presenze, metriche complete.
  function leader(dati, sommario, roster) {
    const vie = [['pts', 'Punti'], ['reb', 'Rimbalzi'], ['ast', 'Assist'], ['stl', 'Recuperi'], ['blk', 'Stoppate'], ['min', 'Minuti']].map(([k, nome]) => ({nome,
      righe: (sommario.leaderboards[k]?.averages || sommario.individual.filter(p => p.gamesPlayed >= 3 && p.metrics[k].complete && p.metrics[k].average > 0).map(p => ({playerId: p.playerId, value: p.metrics[k].average})).sort((a, b) => b.value - a.value || a.playerId.localeCompare(b.playerId))).slice(0, 4)})).filter(v => v.righe.length);
    const host = id('banco');
    if (!vie.length) { host.innerHTML = '<p class="vuoto-stato">Servono almeno tre presenze per entrare in classifica: ancora nessuno le ha.</p>'; return; }
    const pl = i => dati.players.get(i), st = dati.current.currentSeasonId, largo = matchMedia('(min-width: 1001px)');
    const volto = i => { const persona = roster?.perGiocatore.get(i), p = pl(i); return persona ? K.ritratto(persona, 760) : !p.identitaAmbigua && p.imageUrl ? `<img src="${BrewersSafe.imageAttr(p.imageUrl)}" alt="">` : ''; };
    // Pari merito: chi divide il primo posto compare insieme, non solo il primo in ordine di archivio.
    host.innerHTML = vie.map((v, i) => {
      const primi = v.righe.filter(r => r.value === v.righe[0].value), altri = v.righe.filter(r => r.value !== v.righe[0].value).slice(0, 3), nomi = primi.map(r => pl(r.playerId).displayName).join(', ');
      return `<div class="leader-voce"><h3><button type="button" class="leader-riga" id="via-${i}" aria-expanded="${i === 0}" aria-controls="scheda-${i}"><span class="leader-cat">${v.nome}</span><span class="leader-nome">${h(nomi)}</span><span class="leader-val">${h(K.nf(v.righe[0].value))}</span></button></h3>
        <div class="leader-scheda" id="scheda-${i}" role="region" aria-labelledby="via-${i}"${i ? ' hidden' : ''}>${primi.length <= 3 ? `<div class="leader-volti">${primi.map(r => `<span class="ritratto">${volto(r.playerId)}</span>`).join('')}</div>` : ''}<p class="laser">${primi.map(r => `<a href="${h(A.playerHref(pl(r.playerId), st))}">${h(pl(r.playerId).displayName)}</a>`).join('<br>')}</p><ol class="inseguono" start="${primi.length + 1}">${altri.map(r => `<li><a href="${h(A.playerHref(pl(r.playerId), st))}">${h(pl(r.playerId).displayName)}</a><span class="num">${h(K.nf(r.value))}</span></li>`).join('')}</ol></div></div>`;
    }).join('');
    const righe = K.$$('.leader-riga', host), schede = K.$$('.leader-scheda', host);
    const apri = i => righe.forEach((r, n) => { r.setAttribute('aria-expanded', String(n === i)); schede[n].hidden = n !== i; });
    // sul telefono un secondo tocco richiude; sul grande schermo una scheda resta sempre aperta
    righe.forEach((r, i) => r.addEventListener('click', () => apri(!largo.matches && r.getAttribute('aria-expanded') === 'true' ? -1 : i)));
    largo.addEventListener('change', () => { if (largo.matches && !righe.some(r => r.getAttribute('aria-expanded') === 'true')) apri(0); });
  }

  async function bobine(dati) {
    const r = await K.recap(); if (!r.length) return;
    const righe = r.map(x => ({...x, gara: dati.games.get(x.gameId)})).sort((a, b) => (b.gara?.date || '').localeCompare(a.gara?.date || '')).slice(0, 3);
    id('bobine').innerHTML = righe.map(x => `<a class="bobina" data-recap-platform="${x.link[0][0]}" href="${h(x.link[0][1])}" target="_blank" rel="noopener noreferrer"><span class="foto">${x.cover ? `<img src="${h(K.pagina(x.cover))}" alt="" loading="lazy" width="360" height="640">` : ''}<span class="bobina-play" aria-hidden="true"></span></span><span><strong class="titolo-3">${h(x.title || 'Brewers Game Recap')}</strong><span class="nota">${h(x.gara ? `${x.gara.opponent} ${K.punteggio(x.gara)} · ${K.giorno(x.gara.date)}` : x.description)}</span><span class="solo-lettore">Guarda su ${x.link[0][0] === 'youtube' ? 'YouTube' : 'TikTok'}, si apre in una nuova scheda</span></span></a>`).join('');
    K.copertineRecap(id('bobine')); id('video').hidden = false;
  }

  function schieramento(r) {
    const st = r.currentSeasonId;
    const righe = r.memberships.filter(m => m.seasonId === st && m.categoryId === 'player').sort((a, b) => (a.jerseyNumber ?? 999) - (b.jerseyNumber ?? 999));
    id('fila').innerHTML = righe.map(m => { const p = r.people.get(m.personId); return p ? `<a href="${h(K.pagina('roster_details.html', {giocatore: p.profileSlug, stagione: st}))}"><span class="ritratto">${K.ritratto(p, 340)}</span><span class="fila-nome">${Number.isInteger(m.jerseyNumber) ? `<b>${K.maglia(m.jerseyNumber)}</b>` : ''}<span>${h(p.name)}</span></span></a>` : ''; }).join('');
    id('fila-conta').textContent = `${righe.length} ${righe.length === 1 ? 'giocatore' : 'giocatori'}, stagione ${st.replace('-', '/')}`;
  }

  id('insegne').innerHTML = Object.values(window.BrewersPartner || {}).map(p => `<a href="./sponsor.html#${h(p.id)}" data-sponsor-id="${h(p.id)}"><img src="${h(K.foto(p.logo, 512))}" alt="${h(p.name)}" loading="lazy"></a>`).join('');
  K.roster(schieramento).then(schieramento).catch(e => { console.error('Roster:', e); id('fila').innerHTML = '<p class="vuoto-stato">Roster temporaneamente non disponibile.</p>'; });
  id('orlo').innerHTML = '<div class="carica" data-testo="Sto caricando la stagione"></div>';
  const inCorso = d => d.schedule(d.current.currentSeasonId).slice().sort(K.ordine);
  const prossima = d => { const t = inCorso(d); K.fasciaProssima(id('prossima'), t.find(x => K.stato(x) === 'programma'), t.filter(x => x.result).pop()); };
  // I video non dipendono dai numeri: si chiedono subito e, se i dati sportivi non arrivano, si mostrano con la loro descrizione.
  K.recap().catch(() => {}); K.carica().catch(() => bobine({games: new Map()}).catch(() => {}));
  K.sport(['orlo', 'banco', 'prossima'], async dati => {
    gare = dati.games; punteggiNews(); prossima(dati);
    const tutte = inCorso(dati), giocate = tutte.filter(x => x.result); stagione(dati, tutte, giocate);
    bobine(dati).catch(e => console.error('Recap:', e));
    leader(dati, dati.summary(dati.current.currentSeasonId), await K.rosterSubito());
  });
})();
