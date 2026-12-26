/* Tabelle e grafici sportivi condivisi. Totali, medie, coperture e classifiche
   arrivano dall'export statico: qui non si ricalcola nulla che l'export già fornisca. */
(function (g) {
  'use strict';
  const K = g.Kit, A = g.BrewersSportsSite, h = K.h;
  const campi = [['pts', 'PTS', 'Punti'], ['reb', 'REB', 'Rimbalzi'], ['ast', 'AST', 'Assist'], ['stl', 'REC', 'Recuperi'], ['blk', 'STO', 'Stoppate'], ['min', 'MIN', 'Minuti'], ['to', 'PER', 'Palle perse'], ['foul', 'FAL', 'Falli']];
  const record = [['pts', 'Punti'], ['ast', 'Assist'], ['reb', 'Rimbalzi'], ['stl', 'Recuperi'], ['ftm', 'Liberi segnati'], ['tpm', 'Triple segnate']];
  const numero = p => p?.currentJerseyNumber ?? p?.jerseyNumber ?? null;
  const giocatore = (dati, id, stagione, n) => { const p = dati.players.get(id), m = n === undefined ? numero(p) : n; return p ? `<a href="${h(A.playerHref(p, stagione))}">${h(p.displayName)}${m != null ? `<span class="maglia">#${h(K.nf(m))}</span>` : ''}</a>` : '—'; };
  function cella(metrica, modo) {
    if (!metrica || metrica.validGames === 0) return '—';
    const t = h(K.nf(modo === 'avg' ? metrica.average : metrica.total));
    if (metrica.complete) return t;
    const nota = `${metrica.validGames} gare con dati, ${metrica.missingGames} senza dati`;
    return `<button type="button" class="parziale" title="${nota}" data-copertura="${nota}" aria-label="${t}, dato parziale: ${nota}">${t}*</button>`;
  }
  // Dato parziale: basta un tocco (o Invio) per leggere quante partite mancano.
  let bolla = null;
  const chiudi = () => { bolla?.remove(); bolla = null; };
  document.addEventListener('click', e => {
    const b = e.target.closest?.('.parziale'), stessa = b && bolla?.di === b; chiudi(); if (!b || stessa) return;
    bolla = document.createElement('p'); bolla.className = 'bolla'; bolla.textContent = b.dataset.copertura; bolla.di = b; document.body.append(bolla);
    const r = b.getBoundingClientRect(), w = bolla.offsetWidth;
    bolla.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + scrollX + 'px'; bolla.style.top = r.bottom + scrollY + 6 + 'px';
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') chiudi(); });
  document.addEventListener('scroll', e => { if (e.target !== document) chiudi(); }, true);
  const pct = v => v === null || v === undefined ? '—' : h(K.nf(v)) + '%';

  function ordinabile({colonne, righe, valore, contenuto, chiave, attr, etichetta, vuoto, evidenzia}) {
    const wrap = document.createElement('div'); wrap.className = 'lista-tab'; wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', etichetta);
    const tab = document.createElement('table'); tab.className = 'tab'; wrap.append(tab); let verso = -1;
    function disegna() {
      const r = [...righe].sort((a, b) => { const x = valore(a, chiave), y = valore(b, chiave); return x == null ? (y == null ? 0 : 1) : y == null ? -1 : verso * (typeof x === 'string' ? x.localeCompare(y, 'it') : x - y); });
      const max = Object.fromEntries(colonne.map(([k]) => [k, evidenzia && righe.length > 2 ? Math.max(...righe.map(q => { const v = valore(q, k); return typeof v === 'number' ? v : -Infinity; })) : null]));
      tab.innerHTML = `<thead><tr>${colonne.map(([k, t, lungo]) => `<th scope="col" aria-sort="${chiave === k ? (verso === 1 ? 'ascending' : 'descending') : 'none'}"><button type="button" ${attr}="${k}"${lungo ? ` title="${h(lungo)}"` : ''}>${t}</button></th>`).join('')}</tr></thead><tbody>${r.map(q => `<tr>${colonne.map(([k], i) => i === 0 && (k === 'player' || k === 'name') ? `<th scope="row">${contenuto(q, k)}</th>` : `<td${max[k] > 0 && valore(q, k) === max[k] && evidenzia.includes(k) ? ' class="in-testa"' : ''}>${contenuto(q, k)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${colonne.length}">${vuoto}</td></tr>`}</tbody>`;
    }
    tab.addEventListener('click', e => {
      const b = e.target.closest(`[${attr}]`); if (!b) return;
      const k = b.getAttribute(attr); verso = chiave === k ? -verso : k === 'player' || k === 'name' ? 1 : -1; chiave = k; disegna(); tab.querySelector(`[${attr}="${k}"]`).focus();
    });
    disegna(); return wrap;
  }

  function tabellaStagione(dati, righe, modo, stagione, squadra = false) {
    const colonne = [...(squadra ? [] : [['player', 'Giocatore']]), ...campi.slice(0, 5), ...(squadra ? [] : [['games', 'Gare', 'Partite giocate']]), ...campi.slice(5), ['fgPct', 'FG%', 'Percentuale dal campo'], ['tpPct', '3PT%', 'Percentuale da tre'], ['ftPct', 'FT%', 'Percentuale ai liberi']];
    return ordinabile({colonne, righe, chiave: 'pts', attr: 'data-sort', etichetta: squadra ? 'Statistiche Brewers' : 'Statistiche individuali; scorrimento orizzontale', vuoto: 'Nessuna statistica disponibile per questa stagione.', evidenzia: ['pts', 'reb', 'ast', 'stl', 'blk', 'min', 'games'],
      valore: (r, k) => k === 'games' ? r.gamesPlayed : k === 'player' ? dati.players.get(r.playerId)?.displayName || '' : k.endsWith('Pct') ? r.shooting[k] : r.metrics[k]?.[modo === 'avg' ? 'average' : 'total'],
      contenuto: (r, k) => k === 'player' ? giocatore(dati, r.playerId, stagione) : k === 'games' ? r.gamesPlayed : k.endsWith('Pct') ? pct(r.shooting[k]) : cella(r.metrics[k], modo)});
  }

  const colonneDettaglio = [['pts', 'PTS', 'Punti'], ['reb', 'REB', 'Rimbalzi'], ['ast', 'AST', 'Assist'], ['min', 'MIN', 'Minuti'], ['twoPair', '2P R/T', 'Tiri da due realizzati/tentati'], ['twoPct', '2P%'], ['threePair', '3P R/T', 'Triple realizzate/tentate'], ['threePct', '3P%'], ['ftPair', 'TL R/T', 'Tiri liberi realizzati/tentati'], ['ftPct', 'TL%'], ['oreb', 'RO', 'Rimbalzi offensivi'], ['dreb', 'RD', 'Rimbalzi difensivi'], ['stl', 'REC', 'Recuperi'], ['to', 'PER', 'Palle perse'], ['blk', 'STO', 'Stoppate'], ['foul', 'FAL', 'Falli'], ['fgPair', 'TC R/T', 'Tiri dal campo realizzati/tentati'], ['fgPct', 'TC%']];
  const tiri = {twoPair: ['twoMade', 'twoAttempted'], twoPct: ['twoMade', 'twoAttempted'], threePair: ['tpm', 'tpa'], threePct: ['tpm', 'tpa'], ftPair: ['ftm', 'fta'], ftPct: ['ftm', 'fta'], fgPair: ['fgm', 'fga'], fgPct: ['fgm', 'fga']};
  function tabellaDettaglio(dati, righe, stagione, {box = false, modo = 'total', nomi = true, etichetta = 'Tabellino dettagliato Brewers; scorrimento orizzontale'} = {}) {
    const grezzo = (r, k) => box ? r.stats[k] : r.metrics[k]?.[modo === 'avg' ? 'average' : 'total'];
    const perc = (r, k) => { const [f, t] = tiri[k]; if (!box && (!r.metrics[f]?.complete || !r.metrics[t]?.complete)) return null; const m = box ? r.stats[f] : r.metrics[f]?.total, a = box ? r.stats[t] : r.metrics[t]?.total; return m == null || a == null || a === 0 ? null : 100 * m / a; };
    return ordinabile({colonne: [...(nomi ? [['name', 'Giocatore']] : []), ...colonneDettaglio.slice(0, 4), ...(!box && nomi ? [['games', 'Gare', 'Partite giocate']] : []), ...colonneDettaglio.slice(4)], righe, chiave: 'pts', attr: 'data-detail-sort', etichetta, vuoto: 'Nessuna statistica disponibile.', evidenzia: box ? ['pts', 'reb', 'ast', 'stl', 'blk', 'min'] : null,
      valore: (r, k) => k === 'name' ? dati.players.get(r.playerId)?.displayName || '' : k === 'games' ? r.gamesPlayed : k.endsWith('Pct') ? perc(r, k) : grezzo(r, tiri[k]?.[0] || k),
      contenuto: (r, k) => {
        if (k === 'name') return giocatore(dati, r.playerId, stagione, box ? (r.jerseyNumber ?? dati.players.get(r.playerId)?.jerseyNumber ?? null) : undefined);
        if (k === 'games') return h(K.nf(r.gamesPlayed));
        if (k.endsWith('Pct')) return pct(perc(r, k));
        if (tiri[k]) return tiri[k].map(f => box ? h(K.nf(grezzo(r, f))) : cella(r.metrics[f], modo)).join(' / ');
        return box ? h(K.nf(grezzo(r, k))) : cella(r.metrics[k], modo);
      }});
  }
  // Chi è primo in qualcosa compare una volta sola, con tutto ciò in cui è primo. gruppi: [[etichetta, valore, [playerId, …]], …]
  function vette(dati, gruppi, volto, stagione, livello = 2) {
    const persone = new Map();
    for (const [nome, v, chi] of gruppi) for (const pid of chi) persone.set(pid, [...(persone.get(pid) || []), [nome, v]]);
    return [...persone].map(([pid, primi]) => `<article class="vetta" style="--n:${primi.length}"><span class="ritratto">${volto(pid, primi.length > 1 ? 760 : 480)}</span><h${livello}>${giocatore(dati, pid, stagione, null)}</h${livello}><ul>${primi.map(([n, v]) => `<li><b>${h(K.nf(v))}</b> ${n}</li>`).join('')}</ul></article>`).join('');
  }
  // I migliori di una partita. Con più di tre a pari merito restano i nomi, senza foto: o tutti o nessuno.
  function migliori(dati, box, stagione, roster, livello = 3) {
    const gioc = box.players.filter(p => p.played), nomeDi = pid => { const g = dati.players.get(pid); return g ? `<a href="${h(A.playerHref(g, stagione))}">${h(g.displayName)}</a>` : '—'; };
    const primi = [['pts', 'punti', 'punto'], ['reb', 'rimbalzi', 'rimbalzo'], ['ast', 'assist', 'assist'], ['stl', 'recuperi', 'recupero'], ['blk', 'stoppate', 'stoppata']].map(([k, piu, uno]) => { const v = gioc.map(p => p.stats[k]).filter(q => q != null), m = v.length ? Math.max(...v) : 0; return m > 0 ? [m === 1 ? uno : piu, m, gioc.filter(p => p.stats[k] === m).map(p => p.playerId)] : null; }).filter(Boolean);
    return `<div class="vette in-riga">${vette(dati, primi.filter(q => q[2].length <= 3), (pid, w) => K.ritratto(roster?.perGiocatore.get(pid), w), stagione, livello)}</div>${primi.filter(q => q[2].length > 3).map(([n, m, chi]) => `<p class="a-pari"><b>${h(K.nf(m))}</b> ${n} per ${chi.map(nomeDi).join(', ')}.</p>`).join('')}`;
  }
  const copertura = r => r.complete ? 'Copertura completa' : `Dati parziali: ${r.knownPerformances} prestazioni note, ${r.missingPerformances} non rilevate, ${r.gamesWithoutBoxScore} gare senza referto`;

  // Il boccale: percentuale di tiro come livello di birra.
  function boccale(valore, nome, sotto) {
    const v = valore === null || valore === undefined ? null : Math.max(0, Math.min(100, valore)), y = 130 - (v || 0) * 1.12;
    return `<figure class="pinta"><svg viewBox="0 0 120 150" role="img" aria-label="${h(nome)}: ${v === null ? 'dato non disponibile' : K.nf(valore) + ' per cento'}"><defs><clipPath id="v-${h(nome).replace(/\W/g, '')}"><path d="M14 12h70l-5 122H19z"/></clipPath></defs><g clip-path="url(#v-${h(nome).replace(/\W/g, '')})"><g class="pinta-birra"><rect x="8" y="${y}" width="84" height="150" fill="#f0a51f"/><path d="M8 ${y + 2}q10-12 21-4 9-12 22-3 11-10 21 0 9-8 20 3v8H8z" fill="#fffaf0"/><g fill="#ffd27a"><circle cx="34" cy="${y + 34}" r="2"/><circle cx="58" cy="${y + 22}" r="2.6"/><circle cx="68" cy="${y + 48}" r="1.8"/><circle cx="44" cy="${y + 58}" r="2.4"/></g></g></g><path d="M12 10h74l-5 126H17z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><path d="M84 38h14q12 0 11 14l-2 36q-1 14-14 14H81" fill="none" stroke="currentColor" stroke-width="7"/></svg><figcaption><strong>${v === null ? '—' : h(K.nf(valore)) + '%'}</strong><span>${h(nome)}</span>${sotto ? `<small>${sotto}</small>` : ''}</figcaption></figure>`;
  }
  // Il segno di una partita nel calendario. La forma dice la competizione: tappo a corona a 21 denti per il campionato, rombo per la coppa. Il colore dice com'è finita.
  const corona = (() => { let d = ''; const n = 21; for (let i = 0; i < n * 2; i++) { const a = Math.PI * i / n, r = i % 2 ? 43 : 49; d += (i ? 'L' : 'M') + (50 + r * Math.sin(a)).toFixed(1) + ' ' + (50 - r * Math.cos(a)).toFixed(1); } return d + 'Z'; })();
  const tappo = (classe, coppa) => `<svg class="tappo ${classe}${coppa ? ' rombo' : ''}" viewBox="0 0 100 100" aria-hidden="true">${coppa ? '<path d="M45 4Q50-1 55 4L96 45Q101 50 96 55L55 96Q50 101 45 96L4 55Q-1 50 4 45Z"/><rect x="28" y="28" width="44" height="44" rx="4" transform="rotate(45 50 50)"/>' : `<path d="${corona}"/><circle cx="50" cy="50" r="34"/>`}</svg>`;

  g.Dati = Object.freeze({campi, record, numero, giocatore, cella, pct, tabellaStagione, tabellaDettaglio, copertura, boccale, tappo, vette, migliori});
})(window);
