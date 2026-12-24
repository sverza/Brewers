/* Profilo di un giocatore o di un membro dello staff. Le associazioni fra profilo editoriale
   e identità sportiva sono solo quelle esplicite: mai per somiglianza di nome. */
(function () {
  'use strict';
  const K = Kit, S = BrewersSafe, A = window.BrewersSportsSite, D = window.Dati, {h} = K, id = x => document.getElementById(x);
  const staff = document.body.hasAttribute('data-staff'), q = new URLSearchParams(location.search), chiesto = q.get('giocatore');
  const collegati = new Map([['alessandro_camaiti', 'p_a9151c40413f4be656eff864'], ['giovanni_grasso', 'p_c0b63ad808bb3ecf151e1986'], ['matteo_kushoro', 'p_61313ed169d65b5d5e247051'], ['edoardo_vanetti', 'p_b404347cbaa2aa607c5cf5a5']]);
  const registro = () => K.roster().catch(() => null);

  async function leggiBio(slug) {
    if (!slug || /^[ph]_[a-f0-9]{24}$/.test(slug) || A?.isDemoProfile(slug)) return null;
    try {
      const r = await fetch('roster/stats/' + S.file(slug) + '.json');
      if (r.ok) return await r.json();
      if (r.status !== 404) return null;
      const p = [...((await registro())?.people.values() || [])].find(x => x.profileSlug === slug);
      return p ? {nome: p.name, immagine: p.imagePath} : null;
    } catch (_) { return null; }
  }
  function mostra(p, bio, numero, ruolo) {
    // Come sul retro della maglia: cognome e, sotto, il numero. Il corpo si regola sulla parola più lunga.
    const nome = bio ? [bio.nome, bio.cognome].filter(Boolean).join(' ') : p?.displayName || 'Profilo sportivo', parti = bio?.cognome ? [bio.nome, bio.cognome] : [nome.split(' ')[0], nome.split(' ').slice(1).join(' ')];
    id('player-name').innerHTML = `<span class="nome">${h(parti[0])}</span> <span class="cognome">${h(parti[1])}</span>`; document.title = `${nome} · Brewers Basket`;
    id('player-name').style.setProperty('--em', (Math.max(...parti[1].split(' ').map(x => x.length), 6) * .8).toFixed(2));
    id('numero').innerHTML = numero != null && numero !== '' ? K.maglia(numero) : ''; id('ruolo').innerHTML = h(ruolo || '') + (numero != null && numero !== '' ? `<span class="solo-lettore">, numero ${h(numero)}</span>` : '');
    const testo = bio ? bio.bio || '' : p ? 'Profilo editoriale non disponibile.' : ''; id('player-bio').textContent = testo; id('player-bio').hidden = !testo;
    const img = bio?.immagine || p?.imageUrl || 'images/logo_brewers_trimmed.png', el = id('player-img'), pulito = String(img).replace(/^(\.\.?\/)+/, '');
    const src = S.resource(K.foto(pulito, 800)), versioni = window.BrewersMedia?.versioni(pulito) || []; if (src) { if (versioni.length > 1) { el.sizes = '(max-width: 760px) 100vw, 60vw'; el.srcset = versioni.map(([w, f]) => `${f} ${w}w`).join(', '); } else el.removeAttribute('srcset'); el.src = src; el.alt = 'Ritratto di ' + nome; el.hidden = false; el.classList.toggle('segnaposto', /logo_brewers/.test(img)); }
    const video = (Array.isArray(bio?.video) ? bio.video : []).map(v => S.link(v)).filter(Boolean);
    id('video-section').hidden = !video.length; id('video-carousel').innerHTML = video.map((v, i) => `<a class="bottone" href="${h(v)}" target="_blank" rel="noopener noreferrer">${K.icona('youtube')}Guarda ${video.length > 1 ? 'il video ' + (i + 1) : 'il video'} su YouTube</a>`).join('');
  }
  async function vicini(slug, stagione) {
    const R = await registro(); if (!R) return;
    const io = [...R.people.values()].find(p => p.profileSlug === slug), s = R.memberships.some(m => m.personId === io?.personId && m.seasonId === stagione) ? stagione : [...R.memberships].reverse().find(m => m.personId === io?.personId)?.seasonId;
    const righe = R.memberships.filter(m => m.seasonId === s && m.categoryId === (staff ? 'staff' : 'player')).sort((a, b) => (a.jerseyNumber ?? 999) - (b.jerseyNumber ?? 999)), i = righe.findIndex(m => m.personId === io?.personId);
    const voce = (m, t, c) => { const p = m && R.people.get(m.personId); return p && p !== io ? `<a class="${c}" href="${h(K.pagina(p.profilePage === 'staff_details.html' ? 'staff_details.html' : 'roster_details.html', {giocatore: p.profileSlug, stagione: s}))}"><span>${t}${Number.isInteger(m.jerseyNumber) ? ', #' + m.jerseyNumber : ''}</span><strong>${h(p.name)}</strong></a>` : '<span></span>'; };
    id('vicini').innerHTML = `<div class="campo">${i < 0 ? '<span></span>' : voce(righe[(i - 1 + righe.length) % righe.length], 'Precedente', 'prima')}<a class="tutte" href="${h(K.pagina('roster.html', s ? {stagione: s} : {}))}">Tutto il roster</a>${i < 0 ? '<span></span>' : voce(righe[(i + 1) % righe.length], 'Successivo', 'dopo')}</div>`; id('vicini').hidden = false;
    if (io) { const st = R.memberships.filter(m => m.personId === io.personId), storico = R.recognitions.some(r => r.personId === io.personId); id('fatti').innerHTML = `${st.map(m => `<a href="${h(K.pagina('roster.html', {stagione: m.seasonId}))}"><b>${h(m.seasonId.replace('-', '/'))}</b><span>${m.categoryId === 'staff' ? 'staff' : Number.isInteger(m.jerseyNumber) ? 'maglia ' + m.jerseyNumber : 'giocatore'}</span></a>`).join('')}${storico ? `<a href="${h(K.pagina('roster.html', {stagione: 'historical-member'}))}"><b>Fusti storici</b><span>membro storico</span></a>` : ''}`; }
  }

  function assente() {
    id('player-name').innerHTML = '<span class="nome">Profilo</span> <span class="cognome">non trovato</span>'; id('player-name').style.setProperty('--em', 8.2); document.title = 'Profilo non trovato · Brewers Basket';
    id('ruolo').innerHTML = 'Questa persona non è nel nostro archivio.<br><a class="bottone" href="./roster.html">Vai al roster</a>'; id('player-img').hidden = true;
    for (const x of ['stats-section', 'bh-profile-details', 'video-section']) if (id(x)) id(x).hidden = true; K.$('.profilo-bio').hidden = true; if (id('stats-grid')) id('stats-grid').textContent = ''; K.$('.profilo-testa').classList.add('vuota');
  }
  if (!chiesto) { assente(); return; }

  if (staff) {
    (async () => {
      const R = await registro(), io = R && [...R.people.values()].find(p => p.profileSlug === chiesto), bio = await leggiBio(chiesto);
      if (!bio) { assente(); return; }
      mostra(null, bio, null, io ? R.ruolo(io) : ''); await vicini(chiesto, q.get('stagione') || R?.currentSeasonId);
    })();
    return;
  }

  (async () => {
    let bio = await leggiBio(chiesto); if (bio) mostra(null, bio, null, '');
    const R = await registro(), trova = slug => R && [...R.people.values()].find(p => p.profileSlug === slug);
    let canonico = chiesto;
    await K.sport(['stats-grid'], async dati => {
      const diretto = dati.player(chiesto), esplicito = collegati.get(chiesto);
      const arch = !diretto?.profileSlug && !esplicito && !A.isDemoProfile(chiesto) && R ? [...R.people.values()].find(p => p.profileSlug === chiesto || (diretto && p.sportsPlayerId === diretto.playerId)) : null;
      const legato = dati.players.get(esplicito || arch?.sportsPlayerId), g = diretto || (!legato?.profileSlug ? legato : null);
      const editoriale = g && ([...collegati].find(([, pid]) => pid === g.playerId)?.[0] || arch?.profileSlug);
      canonico = g?.profileSlug || (editoriale && !dati.player(editoriale) ? editoriale : chiesto);
      if (canonico !== chiesto) { const u = new URL(location.href); u.searchParams.set('giocatore', canonico); history.replaceState(null, '', u); bio = await leggiBio(canonico); }
      const persona = trova(canonico); if (!g && !bio && !persona) { assente(); return; }
      const link = document.createElement('link'); link.rel = 'canonical'; link.href = A.href('roster_details.html', {giocatore: canonico}); document.head.append(link);
      const maglia = persona && R.memberships.find(m => m.personId === persona.personId && m.seasonId === R.currentSeasonId)?.jerseyNumber;
      mostra(g, bio, D.numero(g) ?? maglia ?? null, persona ? R.ruolo(persona) : ''); id('numero').hidden = !id('numero').textContent;
      let stagione = A.seasonFrom(dati), modo = 'total';
      const m = /^(20\d{2})[/-](?:20)?(\d{2})$/.exec(q.get('stagione') || ''), norm = m && m[1] + '-' + m[2];
      if (!stagione && dati.current.allowedSeasonIds.includes(norm)) stagione = norm;
      if (!q.has('stagione') && g) stagione = [...dati.current.allowedSeasonIds].reverse().find(s => dati.summary(s)?.individual.some(p => p.playerId === g.playerId && p.gamesPlayed > 0)) || stagione;
      K.sceltaStagione(id('season-host'), dati, stagione, s => { stagione = s; disegna(); });
      const riga = s => g ? dati.summary(s)?.individual.find(p => p.playerId === g.playerId) : null;

      function partite(r) {
        const host = id('partite-giocatore'); host.innerHTML = ''; if (!r?.gamesPlayed) return;
        const viste = dati.schedule(stagione).filter(x => x.result).sort(K.ordine).map(x => ({x, p: dati.box(x.gameId)?.players.find(p => p.playerId === g.playerId && p.played)})).filter(o => o.p); if (!viste.length) return;
        const max = Math.max(1, ...viste.map(o => o.p.stats.pts || 0));
        host.innerHTML = `<h3 class="titolo-2">Punti, partita per partita</h3><ol class="serie${viste.length > 24 ? ' fitta' : ''}">${viste.map(({x, p}) => { const v = p.stats.pts; return `<li><a style="--v:${((v || 0) / max).toFixed(3)}" href="${h(A.gameHref(x))}" aria-label="${h(`${x.opponent}, ${K.giorno(x.date)}: ${K.nf(v)} punti`)}"><b>${h(K.nf(v))}</b><i></i><span>${K.sillabe(x.opponent)}</span><small>${K.breve(x.date)}</small></a></li>`; }).join('')}</ol>`;
      }
      function disegna() {
        const r = stagione ? riga(stagione) : null, eti = stagione ? A.label(stagione) : 'Stagione non disponibile';
        const gare = r ? `${r.gamesPlayed} ${r.gamesPlayed === 1 ? 'gara' : 'gare'}` : '';
        id('stats-title').textContent = 'Medie ' + eti; id('games-badge').textContent = r ? gare + '.' : 'Nessuna gara in questa stagione.';
        id('cifre').innerHTML = r ? `${[['pts', 'Punti'], ['reb', 'Rimbalzi'], ['ast', 'Assist']].map(([k, n]) => `<div><dt>${n}</dt><dd>${D.cella(r.metrics[k], 'avg')}</dd></div>`).join('')}<div><dt>${r.gamesPlayed === 1 ? 'Gara' : 'Gare'}</dt><dd>${r.gamesPlayed}</dd></div><p>Medie a partita, ${h(eti)}</p>` : '';
        id('stats-grid').innerHTML = r ? ['pts', 'reb', 'ast', 'stl', 'blk', 'min', 'to', 'foul'].map(k => { const c = D.campi.find(f => f[0] === k); return `<div><dd>${D.cella(r.metrics[k], 'avg')}</dd><dt>${c[2]}</dt></div>`; }).join('') : '<p class="vuoto-stato">Nessuna statistica per questa stagione.</p>';
        partite(r);
        const out = id('bh-profile-details'), carriera = riga('all'); out.replaceChildren();
        const sez = (classe, html) => { const s = document.createElement('section'); s.className = 'sezione ' + classe; s.innerHTML = `<div class="campo">${html}</div>`; out.append(s); return s.firstChild; };
        const t = sez('nera', `<div class="testata-sezione"><h2 class="titolo">Tutti i numeri ${h(eti)}</h2><div class="scelta" role="group" aria-label="Valori mostrati">${[['total', 'Totali'], ['avg', 'Medie']].map(([v, n]) => `<button type="button" data-profile-mode="${v}" aria-pressed="${v === modo}">${n}</button>`).join('')}</div></div>${r ? `<div class="pinte">${[['Dal campo', 'fgPct', 'fgm', 'fga'], ['Da tre', 'tpPct', 'tpm', 'tpa'], ['Ai liberi', 'ftPct', 'ftm', 'fta']].map(([n, p, f, a]) => D.boccale(r.shooting[p], n, r.metrics[f]?.validGames && r.metrics[a]?.validGames ? h(`${K.nf(r.metrics[f].total)} su ${K.nf(r.metrics[a].total)}`) : '')).join('')}</div>` : ''}`);
        K.$$('[data-profile-mode]', t).forEach(b => b.addEventListener('click', () => { modo = b.dataset.profileMode; const y = scrollY; disegna(); scrollTo({top: y, behavior: 'instant'}); K.$(`[data-profile-mode=${modo}]`).focus({preventScroll: true}); }));
        t.append(D.tabellaDettaglio(dati, r ? [r] : [], stagione, {modo, nomi: false})); t.insertAdjacentHTML('beforeend', '<p class="nota">Il trattino indica un dato non rilevato. L’asterisco indica un dato parziale: tocca il numero per sapere quante partite mancano.</p>');
        const c = sez('', `<div class="carriera"><div><h2 class="titolo">Carriera</h2><p class="sommario">Dal ${h(A.label(dati.current.allowedSeasonIds[0]))}${carriera ? `: ${carriera.gamesPlayed} ${carriera.gamesPlayed === 1 ? 'presenza' : 'presenze'}` : ''}.</p></div></div>`);
        const anni = g ? dati.current.allowedSeasonIds.map(s => [s, riga(s)]).filter(([, x]) => x?.gamesPlayed) : [];
        if (anni.length) K.$('.carriera', c).insertAdjacentHTML('beforeend', `<ul class="stagioni" aria-label="Stagioni disputate">${anni.map(([s, x]) => `<li><strong>${h(A.label(s))}</strong><span><b>${x.gamesPlayed}</b> gare</span><span><b>${D.cella(x.metrics.pts, 'avg')}</b> punti</span><span><b>${D.cella(x.metrics.reb, 'avg')}</b> rimbalzi</span><span><b>${D.cella(x.metrics.ast, 'avg')}</b> assist</span>${Object.values(x.metrics).every(k => k.complete) ? '' : '<small>Alcuni dati sono parziali</small>'}</li>`).join('')}</ul>`);
        if (carriera) for (const [v, n] of [['total', 'Totali carriera'], ['avg', 'Medie carriera']]) { c.insertAdjacentHTML('beforeend', `<h3 class="titolo-3">${n}</h3>`); c.append(D.tabellaDettaglio(dati, [carriera], 'all', {nomi: false, modo: v, etichetta: n + '; scorrimento orizzontale'})); }
        else c.insertAdjacentHTML('beforeend', '<p class="vuoto-stato">Nessuna presenza registrata.</p>');
      }
      document.documentElement.style.visibility = 'visible'; disegna();
    });
    if (!id('stats-section').hidden) await vicini(canonico, q.get('stagione') || R?.currentSeasonId);
  })();
})();
