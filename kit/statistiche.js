/* Statistiche: classifiche, primati, percentuali, tabelle e confronto. */
(function () {
  'use strict';
  const K = Kit, D = Dati, A = BrewersSportsSite, {h} = K, id = x => document.getElementById(x);
  const nomi = {pts: 'Punti', reb: 'Rimbalzi', ast: 'Assist', stl: 'Recuperi', blk: 'Stoppate', games: 'Presenze'};
  let dati, roster, stagione, modo = 'total', a = null, b = null;
  const volto = (pid, w, alt) => K.ritratto(roster?.perGiocatore.get(pid), w, alt);
  const nome = pid => dati.players.get(pid)?.displayName || '—';

  const valori = (s, k) => (k === 'games' ? s.leaderboards.games : s.leaderboards[k][modo === 'avg' ? 'averages' : 'totals']) || [];

  // Apertura: chi guida le classifiche. A pari merito ci sono tutti.
  const vette = s => { id('vette').classList.remove('attesa'); id('chi-guida').textContent = !stagione ? '' : `${modo === 'avg' ? 'Le medie a partita' : 'I totali'} di chi guida${stagione === 'all' ? ', tutte le stagioni insieme' : ' la stagione ' + A.label(stagione)}.`; id('vette').innerHTML = s ? D.vette(dati, ['pts', 'reb', 'ast', 'stl', 'blk'].map(k => { const r = valori(s, k); return [nomi[k], r[0]?.value, r.filter(x => x.value === r[0].value).map(x => x.playerId)]; }), volto, stagione) : ''; };
  function classifiche(s) {
    id('leaders').setAttribute('aria-label', 'Classifiche · ' + (stagione ? A.label(stagione) : 'Stagione non disponibile'));
    id('mode-toggle-note').textContent = modo === 'avg' ? 'Medie: almeno 3 presenze e dati completi per tutte le partite.' : 'Entrano in classifica solo i dati completi. Quelli parziali si leggono nella tabella.';
    id('leaders-grid').innerHTML = s ? Object.keys(nomi).map(k => {
      const righe = valori(s, k).slice(0, 5), max = righe[0]?.value || 1;
      return `<article class="graduatoria"><h2>${nomi[k]}</h2><ol>${righe.map(r => `<li style="--v:${(r.value / max).toFixed(3)}"${r.value === max ? ' class="primo"' : ''}><span>${D.giocatore(dati, r.playerId, stagione, null)}</span><b>${h(K.nf(r.value))}</b><i></i></li>`).join('') || '<li class="nota">Nessun dato completo disponibile.</li>'}</ol></article>`;
    }).join('') : '<p class="vuoto-stato">Stagione non disponibile.</p>';
  }
  function primati(r) {
    id('prestazioni-stagione').textContent = !stagione ? '. Stagione non disponibile.' : stagione === 'all' ? ' di tutte le stagioni.' : ` della stagione ${A.label(stagione)}.`;
    id('record-performances').innerHTML = D.record.map(([k, etichetta]) => {
      const rec = r?.[k], primo = rec?.holders[0], gara = primo && dati.games.get(primo.gameId), chi = rec?.holders.filter((p, i, t) => t.findIndex(q => q.playerId === p.playerId) === i), piu = rec && new Set(rec.holders.map(p => p.gameId)).size > 1;
      return `<article class="primato"><strong>${primo ? h(K.nf(primo.value)) : '—'}</strong><div><h3>${etichetta}</h3><p class="primato-chi">${chi?.map(p => D.giocatore(dati, p.playerId, stagione, null)).join(', ') || 'Nessun record disponibile'}</p><p class="nota">${[piu ? 'In più partite' : gara ? `<a href="${h(A.gameHref(gara))}">${h(gara.opponent)}, ${K.giorno(gara.date)}</a>` : '', rec && !rec.complete ? h(D.copertura(rec)) : ''].filter(Boolean).join('. ')}</p><a class="rimando" href="${h(A.href('top_prestazioni.html', {stat: k === 'ast' ? 'asst' : k, stagione}))}">Top 10 ${etichetta.toLowerCase()}</a></div></article>`;
    }).join('');
  }
  function squadra(s) {
    id('nota-squadra').textContent = '';
    if (!s) { id('pinte').innerHTML = id('numeri-squadra').innerHTML = ''; return; }
    const t = s.team, m = t.metrics, tiri = (f, a2) => m[f]?.validGames && m[a2]?.validGames ? `${K.nf(m[f].total)} su ${K.nf(m[a2].total)}${m[f].complete && m[a2].complete ? '' : '*'}` : '';
    id('pinte').innerHTML = [['Dal campo', 'fgPct', 'fgm', 'fga'], ['Da tre', 'tpPct', 'tpm', 'tpa'], ['Ai liberi', 'ftPct', 'ftm', 'fta']].map(([n, p, f, q]) => D.boccale(t.shooting[p], n, h(tiri(f, q)))).join('');
    id('numeri-squadra').innerHTML = [['pts', 'Punti'], ['reb', 'Rimbalzi'], ['ast', 'Assist'], ['stl', 'Recuperi'], ['blk', 'Stoppate'], ['to', 'Palle perse'], ['foul', 'Falli'], ['min', 'Minuti']].map(([k, n]) => `<div><dt>${n}${modo === 'avg' ? ' a partita' : ''}</dt><dd>${D.cella(m[k], modo)}</dd></div>`).join('');
    id('nota-squadra').textContent = `In ${t.gamesWithBoxScore} ${t.gamesWithBoxScore === 1 ? 'partita' : 'partite'} con statistiche, su ${t.gamesWithResult} giocate.`;
  }
  function duello(s) {
    const host = id('duello'), righe = s?.individual.filter(r => r.gamesPlayed > 0) || [];
    if (righe.length < 2) { host.innerHTML = '<p class="vuoto-stato">Servono almeno due giocatori con presenze in questa stagione.</p>'; return; }
    const ordinati = [...righe].sort((x, y) => nome(x.playerId).localeCompare(nome(y.playerId), 'it')), top = s.leaderboards.pts.totals;
    if (!righe.some(r => r.playerId === a)) a = top[0]?.playerId || ordinati[0].playerId;
    if (!righe.some(r => r.playerId === b) || a === b) b = top.find(r => r.playerId !== a)?.playerId || ordinati.find(r => r.playerId !== a).playerId;
    const ra = righe.find(r => r.playerId === a), rb = righe.find(r => r.playerId === b);
    const scelta = (chi, altro, n) => `<select data-angolo="${n}" aria-label="${n === 'a' ? 'Primo' : 'Secondo'} giocatore">${ordinati.map(r => `<option value="${h(r.playerId)}"${r.playerId === chi ? ' selected' : ''}${r.playerId === altro ? ' disabled' : ''}>${h(nome(r.playerId))}</option>`).join('')}</select>`;
    const lato = (r, altro, n) => `<div class="angolo ${n}"><span class="ritratto">${volto(r.playerId, 480, nome(r.playerId))}</span>${scelta(r.playerId, altro, n)}<p class="nota">${r.gamesPlayed} ${r.gamesPlayed === 1 ? 'presenza' : 'presenze'}</p></div>`;
    const media = (r, k) => r.metrics[k]?.validGames ? r.metrics[k].average : null, voci = [['Punti', r => media(r, 'pts')], ['Rimbalzi', r => media(r, 'reb')], ['Assist', r => media(r, 'ast')], ['Recuperi', r => media(r, 'stl')], ['Stoppate', r => media(r, 'blk')], ['Minuti', r => media(r, 'min')], ['Dal campo', r => r.shooting.fgPct, '%'], ['Da tre', r => r.shooting.tpPct, '%'], ['Ai liberi', r => r.shooting.ftPct, '%']];
    host.innerHTML = `${lato(ra, b, 'a')}<table class="bilancia"><caption class="solo-lettore">Medie a partita e percentuali di ${h(nome(a))} e ${h(nome(b))}</caption><tbody>${voci.map(([n, f, u = '']) => { const x = f(ra), y = f(rb), m = Math.max(x || 0, y || 0) || 1, t = v => v == null ? '—' : h(K.nf(v)) + u; return `<tr><td class="${x > y ? 'meglio' : ''}"><i style="--v:${((x || 0) / m).toFixed(3)}"></i><b>${t(x)}</b></td><th scope="row">${n}</th><td class="${y > x ? 'meglio' : ''}"><b>${t(y)}</b><i style="--v:${((y || 0) / m).toFixed(3)}"></i></td></tr>`; }).join('')}</tbody></table>${lato(rb, a, 'b')}`;
    K.$$('select', host).forEach(m => m.addEventListener('change', e => { const n = e.target.dataset.angolo; if (n === 'a') a = e.target.value; else b = e.target.value; duello(s); K.$(`[data-angolo=${n}]`, host).focus(); }));
  }
  function disegna() {
    const s = stagione ? dati.summary(stagione) : null, host = id('tabella-individuale');
    vette(s); classifiche(s); primati(stagione ? dati.records(stagione) : null); squadra(s); duello(s);
    host.replaceChildren(); if (s) host.append(D.tabellaStagione(dati, s.individual, modo, stagione)); else host.innerHTML = '<p class="vuoto-stato">Stagione non disponibile.</p>';
    id('nota-tabella').textContent = ['Il trattino indica un dato non rilevato.', K.$('.parziale', host) && 'L’asterisco indica un dato parziale: tocca il numero per sapere quante partite mancano.'].filter(Boolean).join(' ');
  }
  document.addEventListener('click', e => {
    const q = e.target.closest('[data-mode]'); if (!q || !dati) return;
    modo = q.dataset.mode; K.$$('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.mode === modo))); disegna();
  });
  // Indice: si illumina la sezione che si sta leggendo, e sul telefono scorre da solo per tenerla in vista.
  const voci = K.$$('a', id('indice')), sezioni = voci.map(v => K.$(v.getAttribute('href')));
  function doveSono() {
    const y = innerHeight * .4, i = sezioni.findLastIndex(s => s.getBoundingClientRect().top < y);
    if (voci[i]?.hasAttribute('aria-current')) return;
    voci.forEach((v, n) => { if (n === i) v.setAttribute('aria-current', 'true'); else v.removeAttribute('aria-current'); });
    id('indice').scrollTo({left: i < 0 ? 0 : voci[i].offsetLeft - 40, behavior: 'smooth'});
  }
  let attesa = false; addEventListener('scroll', () => { if (!attesa) { attesa = true; requestAnimationFrame(() => { attesa = false; doveSono(); }); } }, {passive: true});

  K.sport(['leaders-grid', 'record-performances'], async d => {
    dati = d; stagione = A.seasonFrom(d); roster = await K.roster().catch(() => null);
    K.sceltaStagione(id('season-filter'), d, stagione, s => { stagione = s; disegna(); }); disegna();
    if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  });
})();
