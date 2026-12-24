/* Modalità ridotta e temporanea: non è un ritorno indietro. Mancano le gare che esistono solo nell'export
   ufficiale; per rinunciare alla nuova grafica si annullano i commit del redesign e i dati restano aggiornati.
   Quando ServerCode/sports-source.js dice enabled:false le pagine leggono
   l'archivio JSON precedente (partite/ e roster/) e ricevono lo stesso oggetto dati dell'export
   ufficiale. Regole delle vecchie pagine: avversario dal calendario per data, medie dalla terza
   presenza, "ha giocato" chi ha minuti o, se la gara non li riporta, almeno una statistica.
   Un avversario a zero in tutto è un dato mai registrato: il risultato resta sconosciuto. */
(function (g) {
  'use strict';
  const S = g.BrewersSafe, D = g.BrewersData;
  const TITOLI = t => String(t || '').toLowerCase().replace(/(^|[\s.'&/-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  const num = v => { if (typeof v === 'number') return Number.isFinite(v) ? v : null; const s = String(v ?? '').trim().replace(',', '.').replace(/[%+]/g, ''); return s === '' || s === '-' || !Number.isFinite(Number(s)) ? null : Number(s); };
  const tiro = v => { const m = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(String(v ?? '')); return m ? [Number(m[1]), Number(m[2])] : [null, null]; };
  const stagioneId = s => { const m = /^(\d{4})\D(\d{2})$/.exec(String(s || '')); return m ? m[1] + '-' + m[2] : null; };
  const leggi = async u => { const r = await fetch(u, {cache: 'no-store'}); if (!r.ok) throw Error('ARCHIVIO ' + r.status); return JSON.parse((await r.text()).replace(/^\uFEFF/, '')); };
  const CHIAVI = ['min', 'pts', 'reb', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'to', 'foul', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'twoMade', 'twoAttempted'];

  function valori(r, minuti) {
    const [fgm, fga] = tiro(r.fg), [tpm, tpa] = tiro(r['3pt']), [ftm, fta] = tiro(r.ft), o = num(r.oreb), d = num(r.dreb), m = num(r.min);
    return {min: minuti ? m : null, pts: num(r.pts), oreb: o, dreb: d, reb: o === null && d === null ? null : (o || 0) + (d || 0), ast: num(r.asst), stl: num(r.stl), blk: num(r.blk), to: num(r.to), foul: num(r.foul),
      fgm, fga, tpm, tpa, ftm, fta, twoMade: fgm === null || tpm === null ? null : fgm - tpm, twoAttempted: fga === null || tpa === null ? null : fga - tpa};
  }
  const attivo = r => ['pts', 'oreb', 'dreb', 'asst', 'stl', 'blk', 'foul', 'to'].some(k => (num(r[k]) || 0) > 0) || ['fg', '3pt', 'ft'].some(k => (tiro(r[k])[1] || 0) > 0);

  function referto(righe) {
    const oggetti = righe.filter(r => r && typeof r === 'object' && !Array.isArray(r)), gioc = oggetti.filter(r => typeof r.Number === 'number' && r['Player ID'] && !/brewers/i.test(r['Player ID']));
    const squadre = oggetti.filter(r => typeof r.Number !== 'number' && r['Player ID'] && !/^#/.test(r['Player ID'])), noi = squadre.find(r => /brewers/i.test(r['Player ID'])), loro = squadre.find(r => r !== noi);
    const minuti = gioc.some(r => (num(r.min) || 0) > 0), noto = loro && ((num(loro.pts) || 0) > 0 || attivo(loro));
    return {minuti, nomeAvversario: loro ? S.text(loro['Player ID']).replace(/^\s*(@|vs\b)\s*/i, '').replace(/\s+\d{1,2}\/\d{1,2}\/\d{2}\s*$/, '').trim() : '',
      punti: noi ? num(noi.pts) : null, avversario: noto ? num(loro.pts) : null, noi: noi ? valori(noi, false) : null, loro: noto ? valori(loro, false) : null,
      giocatori: gioc.map(r => ({playerId: S.text(r['Player ID']).trim(), jerseyNumber: num(r.Number) || null, played: minuti ? (num(r.min) || 0) > 0 : attivo(r), stats: valori(r, minuti)}))};
  }

  function metrica(v) { const n = v.filter(x => x !== null && x !== undefined), t = n.reduce((s, x) => s + x, 0); return {total: n.length ? t : null, average: n.length ? t / n.length : null, validGames: n.length, missingGames: v.length - n.length, complete: n.length === v.length && v.length > 0}; }
  function sintesi(liste) {
    const metrics = Object.fromEntries(CHIAVI.map(k => [k, metrica(liste.map(s => s[k]))]));
    const pct = (f, t) => metrics[f].complete && metrics[t].complete && metrics[t].total > 0 ? 100 * metrics[f].total / metrics[t].total : null;
    return {metrics, shooting: {fgPct: pct('fgm', 'fga'), tpPct: pct('tpm', 'tpa'), ftPct: pct('ftm', 'fta')}};
  }
  function graduatoria(v) { return v.filter(x => x.value > 0).sort((a, b) => b.value - a.value || a.playerId.localeCompare(b.playerId)); }
  function riassunto(gare, box) {
    const viste = gare.filter(x => box.has(x.gameId)), per = new Map();
    for (const x of viste) for (const p of box.get(x.gameId).players) if (p.played) { if (!per.has(p.playerId)) per.set(p.playerId, []); per.get(p.playerId).push(p.stats); }
    const individual = [...per].map(([playerId, l]) => ({playerId, gamesPlayed: l.length, ...sintesi(l)}));
    const leaderboards = Object.fromEntries(['pts', 'reb', 'ast', 'stl', 'blk'].map(k => [k, {
      totals: graduatoria(individual.filter(p => p.metrics[k].complete).map(p => ({playerId: p.playerId, value: p.metrics[k].total}))),
      averages: graduatoria(individual.filter(p => p.metrics[k].complete && p.gamesPlayed >= 3).map(p => ({playerId: p.playerId, value: p.metrics[k].average})))}]));
    leaderboards.games = graduatoria(individual.map(p => ({playerId: p.playerId, value: p.gamesPlayed})));
    return {individual, leaderboards, team: {gamesWithBoxScore: viste.length, gamesWithResult: gare.filter(x => x.result).length, ...sintesi(viste.map(x => box.get(x.gameId).team.stats))}};
  }
  function primati(gare, box) {
    const viste = gare.filter(x => box.has(x.gameId)), senza = gare.filter(x => x.status === 'finished' && !box.has(x.gameId)).length;
    return Object.fromEntries(['ast', 'ftm', 'pts', 'reb', 'stl', 'tpm'].map(k => {
      let note = 0, mancanti = 0; const v = [];
      for (const x of viste) for (const p of box.get(x.gameId).players) if (p.played) { if (p.stats[k] === null) mancanti++; else { note++; if (p.stats[k] > 0) v.push({gameId: x.gameId, playerId: p.playerId, value: p.stats[k], data: x.date}); } }
      v.sort((a, b) => b.value - a.value || a.data.localeCompare(b.data) || a.playerId.localeCompare(b.playerId));
      const righe = v.map(q => ({gameId: q.gameId, playerId: q.playerId, value: q.value, rank: 1 + v.filter(w => w.value > q.value).length}));
      return [k, {complete: !senza && !mancanti, gamesWithoutBoxScore: senza, knownPerformances: note, missingPerformances: mancanti, holders: righe.filter(q => q.rank === 1), top10: righe.filter(q => q.rank <= 10)}];
    }));
  }

  async function carica() {
    const [manifest, calendario, rosa] = await Promise.all([leggi(D.url('partite/manifest.json')), leggi(D.calendarUrl), leggi(D.url('roster/brewers_roster.json')).catch(() => ({}))]);
    const files = D.matchFiles(manifest).filter(f => stagioneId(f.season) && /^\d{8}/.test(f.name)), letti = new Map(); let i = 0;
    await Promise.all(Array.from({length: 6}, async () => { while (i < files.length) { const f = files[i++]; try { const r = await leggi(D.url(f.download_url)); if (Array.isArray(r)) letti.set(f, referto(r)); } catch (e) { console.warn('Archivio partite:', f.name, e.message); } } }));
    const nomi = new Map([...(rosa.staff || []), ...(rosa.players || []), ...(rosa.honorary_members || [])].filter(p => p?.idpl).map((p, _, tutti) => [p.idpl, tutti.some(q => q.idpl === p.idpl && q.name !== p.name) ? '' : p.name]));   // due nomi per un codice: nessuno dei due
    const giorno = f => `${f.name.slice(0, 4)}-${f.name.slice(4, 6)}-${f.name.slice(6, 8)}`, perData = new Map(files.map(f => [giorno(f), f])), usati = new Set(), box = new Map(), games = new Map();
    const oggi = new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Rome'}), stagioneDi = iso => { const [y, m] = iso.split('-').map(Number), a = m >= 7 ? y : y - 1; return a + '-' + String(a + 1).slice(-2); };
    function aggiungi(id, dati, r) {
      games.set(id, Object.freeze({gameId: id, status: dati.result || dati.date < oggi ? 'finished' : 'scheduled', boxScoreAvailable: Boolean(r), homeAway: null, roundLabel: null, competitionGroup: null, time: null, venue: null, result: null, ...dati}));
      if (r) box.set(id, {gameId: id, periodScores: null, players: r.giocatori, team: {stats: {...Object.fromEntries(CHIAVI.map(k => [k, null])), ...(r.noi || {})}}, opponentTeam: r.loro ? {stats: r.loro} : null});
    }
    for (const m of Array.isArray(calendario) ? calendario : []) {
      const casa = S.text(m?.['Squadra Casa']).trim(), fuori = S.text(m?.['Squadra Trasferta']).trim(), inCasa = casa.toUpperCase() === 'BREWERS', date = /^\d{4}-\d{2}-\d{2}/.exec(String(m?.Data || ''))?.[0];
      if (!date || (!inCasa && fuori.toUpperCase() !== 'BREWERS')) continue;
      const f = perData.get(date), r = letti.get(f), a = num(m['Punteggio Casa']), b = num(m['Punteggio Trasferta']), via = S.text(m.Indirizzo);
      if (f) usati.add(f);
      aggiungi(f ? f.name.replace(/\.json$/i, '') : 'calendario-' + date, {date, seasonId: stagioneDi(date), opponent: Kit.avversario(TITOLI(inCasa ? fuori : casa)), homeAway: inCasa ? 'home' : 'away', roundLabel: S.text(m.Turno) || null, time: /^\d{2}:\d{2}/.exec(String(m.Ora || '').replace(/!/g, '1'))?.[0] || null,
        venue: {name: S.text(m.Luogo) || null, mapsUrl: via ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(via) : null}, result: a === null || b === null ? null : inCasa ? {brewers: a, opponent: b} : {brewers: b, opponent: a}}, r);
    }
    for (const f of files) {
      const r = letti.get(f); if (!r || usati.has(f)) continue;
      aggiungi(f.name.replace(/\.json$/i, ''), {date: giorno(f), seasonId: stagioneId(f.season), opponent: Kit.avversario(r.nomeAvversario || TITOLI(f.name.replace(/\.json$/i, '').replace(/^\d{8}[_-]?/, '').replace(/_?brewers/ig, '').replace(/_/g, ' ').trim()) || 'Avversario sconosciuto'), status: 'finished',
        result: r.punti === null || r.avversario === null ? null : {brewers: r.punti, opponent: r.avversario}}, r);
    }
    const stagioni = [...new Set([...games.values()].map(x => x.seasonId))].sort(), maglie = new Map(), players = new Map();
    for (const b of box.values()) for (const p of b.players) { if (!maglie.has(p.playerId)) maglie.set(p.playerId, new Map()); if (p.jerseyNumber && p.played) { const n = maglie.get(p.playerId); n.set(p.jerseyNumber, (n.get(p.jerseyNumber) || 0) + 1); } }
    for (const [id, n] of maglie) players.set(id, Object.freeze({playerId: id, profileSlug: id, displayName: nomi.get(id) || TITOLI(id.replace(/_/g, ' ')), imageUrl: null, jerseyNumber: [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null}));
    const elenco = s => s === 'all' ? [...games.values()] : [...games.values()].filter(x => x.seasonId === s), memo = new Map();
    const una = (tipo, s, fn) => { if (s !== 'all' && !stagioni.includes(s)) return null; const k = tipo + s; if (!memo.has(k)) memo.set(k, fn(elenco(s), box)); return memo.get(k); };
    return Object.freeze({ripiego: true, current: {releaseId: 'archivio', currentSeasonId: stagioni.at(-1), allowedSeasonIds: stagioni, completeness: 'partial'}, docs: {}, players, games,
      schedule: elenco, summary: s => una('s', s, riassunto), records: s => una('r', s, primati), box: id => box.get(id) || null, player: slug => players.get(slug) || null,
      match: slug => { const c = String(slug || '').replace(/^partite\//, '').replace(/\.json$/i, '').split('/').pop(), x = games.get(c); return x && (x.result || box.has(c)) ? x : null; }});
  }
  let attesa = null;
  g.BrewersRipiego = Object.freeze({load: () => attesa ||= carica().catch(e => { attesa = null; throw e; })});
})(window);
