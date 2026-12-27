/* Ricerca su pagine, giocatori, partite e articoli. Tutto avviene nel browser:
   nessuna richiesta esterna e nessun termine cercato viene inviato o salvato. */
(function (g) {
  'use strict';
  const root = new URL('../', document.currentScript.src);
  const serve = [['BrewersData', 'ServerCode/site-data.js'], ['BrewersSafe', 'ServerCode/content-safety.js'], ['BrewersMedia', 'kit/media.js'], ['BrewersSportsSource', 'ServerCode/sports-source.js'], ['BrewersSports', 'ServerCode/sports/contract.js?v=2.0.1'], ['BrewersSportsSite', 'ServerCode/sports-data.js'], ['Kit', 'kit/kit.js']];
  const carica = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(src, root).href; s.onload = ok; s.onerror = no; document.head.append(s); });
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // Titolo, sottotitolo, indirizzo, icona e le altre parole con cui la gente cerca quella pagina.
  const fisse = [
    ['Calendario', 'Partite, risultati e prossimi appuntamenti', 'calendario.html', 'calendario', 'risultati gare agenda prossima partita quando si gioca dove orari campo palestra'],
    ['Statistiche', 'I recordman e i numeri di squadra', 'stats.html', 'colonne', 'classifica classifiche leader record medie numeri recordman'],
    ['Top 10', 'Le migliori prestazioni in una partita', 'top_prestazioni.html', 'colonne', 'record migliori prestazioni singole'],
    ['Roster', 'I bevitori, i mastri birrai e i fusti storici', 'roster.html', 'maglia', 'squadra giocatori staff coach allenatore'],
    ['Articoli', 'Cronache, mercato e vita di club', 'article_list.html?page=1', 'penna', 'news notizie cronache rassegna stampa'],
    ['La nostra storia', 'Dal 2011 a oggi', 'storia.html', 'penna', 'cronistoria club trofeo fondazione azzurri niguardese'],
    ['Direttivo', 'I sei soci fondatori', 'direttivo.html', 'maglia', 'presidente soci asd dirigenti tesoriere segretario'],
    ['Sponsor', 'I nostri partner', 'sponsor.html', 'condividi', 'partner collaborare sponsorizzare'],
    ['Social', 'Instagram, WhatsApp, TikTok, YouTube, LinkedIn', 'contatti.html', 'instagram', 'facebook video canale seguici'],
    ['Contattaci', 'Scrivi al club: modulo ed email', 'contattaci.html', 'busta', 'scrivici contatti messaggio tesseramento tesserarsi iscrizione iscriversi unirsi provare allenamento allenamenti orari informazioni'],
    ['Regolamento', 'Il regolamento interno', 'regolamento.html', 'penna', 'regole tesserati tesseramento quote soci'],
    ['Safeguarding', 'Tutele e segnalazioni', 'safeguarding.html', 'penna', 'segnalazioni tutela minori abusi responsabile'],
    ['Riprese fotografiche e video', 'Informativa e GDPR', 'gdpr.html', 'penna', 'privacy trattamento dei dati foto liberatoria'],
    ['Privacy del sito', 'Informativa e preferenze', 'privacy-sito.html', 'penna', 'cookie consenso']
  ].map(([t, s, u, ico, k]) => ({gruppo: 'Pagine', t, s, u, ico, k: norm(t + ' ' + s + ' ' + k)}));
  let voci = [...fisse], dlg, campo, lista, attivo = -1, pronto = false, mancano = false;

  const ico = n => `<svg aria-hidden="true"><use href="${new URL('kit/icone.svg', root).pathname}#${n}"></use></svg>`;
  function monta() {
    dlg = document.createElement('dialog'); dlg.className = 'kit-cerca'; dlg.setAttribute('aria-label', 'Cerca nel sito');
    dlg.innerHTML = `<div class="kit-cerca-riga">${ico('cerca')}<input type="search" role="combobox" aria-expanded="true" aria-controls="kit-esiti" aria-autocomplete="list" aria-label="Cerca giocatori, partite, articoli e pagine" placeholder="Giocatore, avversario, articolo…" autocomplete="off" spellcheck="false" maxlength="80"><button type="button" class="kit-cerca-chiudi" aria-label="Chiudi la ricerca">${ico('chiudi')}</button></div><div class="kit-cerca-esiti" id="kit-esiti" role="listbox" aria-label="Risultati"></div><div class="kit-cerca-piede"><span>Frecce per scegliere</span><span>Invio per aprire</span><span>Esc per chiudere</span></div>`;
    document.body.append(dlg); campo = dlg.querySelector('input'); lista = dlg.querySelector('.kit-cerca-esiti');
    dlg.querySelector('.kit-cerca-chiudi').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    campo.addEventListener('input', () => { attivo = campo.value.trim() ? 0 : -1; disegna(); });
    campo.addEventListener('keydown', e => {
      const n = lista.querySelectorAll('.kit-cerca-voce');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (n.length) { attivo = (attivo + (e.key === 'ArrowDown' ? 1 : -1) + n.length) % n.length; segna(true); } }
      if (e.key === 'Escape') { e.preventDefault(); dlg.close(); }
      if (e.key === 'Enter') { e.preventDefault(); (n[attivo] || n[0])?.click(); }
    });
  }
  function segna(scorri) { lista.querySelectorAll('.kit-cerca-voce').forEach((a, i) => { a.setAttribute('aria-selected', String(i === attivo)); if (i === attivo) { campo.setAttribute('aria-activedescendant', a.id); if (scorri) a.scrollIntoView({block: 'nearest'}); } }); }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  function evidenzia(testo, parole) { if (!parole.length) return esc(testo); const n = norm(testo); if (n.length !== testo.length) return esc(testo); const on = new Array(testo.length).fill(false); for (const p of parole) { const i = n.indexOf(p); if (i >= 0) for (let k = i; k < i + p.length; k++) on[k] = true; } let out = '', o = false; for (let i = 0; i < testo.length; i++) { if (on[i] !== o) { out += on[i] ? '<mark>' : '</mark>'; o = on[i]; } out += esc(testo[i]); } return out + (o ? '</mark>' : ''); }
  function disegna() {
    const parole = norm(campo.value).split(/\s+/).filter(Boolean), cerca = parole.length > 0;
    const trovate = cerca ? voci.map(v => ({v, p: parole.every(w => v.k.includes(w)) ? parole.reduce((s, w) => s + (norm(v.t).startsWith(w) ? 4 : norm(v.t).includes(w) ? 2 : 0), 1) : 0})).filter(x => x.p).sort((a, b) => b.p - a.p).map(x => x.v) : [...voci.filter(v => v.primo), ...fisse.slice(0, 7)];
    let html = '', id = 0; const max = {Giocatori: 7, Partite: 8, Articoli: 8, Pagine: 6, 'In evidenza': 4};
    for (const gruppo of cerca ? ['Giocatori', 'Partite', 'Articoli', 'Pagine'] : ['Partite', 'Pagine']) {
      const r = trovate.filter(v => v.gruppo === gruppo).slice(0, cerca ? max[gruppo] : 8); if (!r.length) continue;
      html += `<div class="kit-cerca-gruppo" role="presentation">${gruppo}</div>` + r.map(v => `<a class="kit-cerca-voce" role="option" id="kc-${id++}" tabindex="-1" href="${esc(new URL(v.u, root).href)}">${v.img ? `<img src="${esc(new URL(v.img, root).href)}" alt="" loading="lazy">` : `<span aria-hidden="true">${v.esito ? `<i class="${v.esito}">${v.esito.toUpperCase()}</i>` : ico(v.ico)}</span>`}<span><strong>${evidenzia(v.t, parole)}</strong><small>${esc(v.s)}</small></span><em>${esc(v.d || '')}</em></a>`).join('');
    }
    lista.innerHTML = html || `<p class="kit-cerca-gruppo" role="status">${pronto ? 'Nessun risultato. Prova con un cognome o con il nome di un avversario.' : 'Sto caricando l’archivio.'}</p>`;
    if (pronto && mancano) lista.insertAdjacentHTML('beforeend', '<p class="kit-cerca-gruppo" role="status">Una parte dell’archivio non si è caricata: qui può mancare qualcosa.</p>');
    if (cerca && attivo < 0) attivo = 0; segna(false);
  }
  async function indice() {
    for (const [nome, src] of serve) if (!g[nome]) await carica(src);
    const K = g.Kit, A = g.BrewersSportsSite;
    const passo = nuove => { voci = [...voci, ...nuove]; if (dlg.open) disegna(); };
    // Il confronto delle identità può finire anche se le statistiche restano in attesa.
    const rimuoviAmbigui = r => {
      voci = voci.filter(v => !v.persona || r.people.has(v.persona));
      if (dlg.open) disegna();
    };
    const esiti = await Promise.allSettled([
      K.roster(rimuoviAmbigui).then(r => {
        const ultima = new Map(); for (const m of [...r.memberships].sort((a, b) => a.seasonId.localeCompare(b.seasonId))) ultima.set(m.personId, m);
        for (const m of r.recognitions) if (!ultima.has(m.personId)) ultima.set(m.personId, m);
        passo([...ultima].map(([id, m]) => { const p = r.people.get(id); if (!p) return null; const staff = p.profilePage === 'staff_details.html', ruolo = m.roleId === 'coach' ? 'Coach' : m.roleId === 'assistant-coach' ? 'Assistente' : r.ruolo(p); return {gruppo: 'Giocatori', t: p.name, s: [ruolo, m.seasonId ? 'Stagione ' + A.label(m.seasonId) : 'Membro storico'].filter(Boolean).join(' · '), d: Number.isInteger(m.jerseyNumber) ? '#' + m.jerseyNumber : '', u: `${staff ? 'staff_details' : 'roster_details'}.html?giocatore=${encodeURIComponent(p.profileSlug)}`, img: p.imagePath ? K.foto(p.imagePath, 120) : null, ico: 'maglia', persona: p.personId, k: norm(`${p.name} ${ruolo} ${Number.isInteger(m.jerseyNumber) ? '#' + m.jerseyNumber + ' ' + m.jerseyNumber : ''}`)}; }).filter(Boolean));
      }),
      K.carica().then(d => {
        passo([...d.players.values()].filter(p => p.identitaAmbigua).map(p => ({
          gruppo: 'Giocatori', t: p.nomeNeiDati || p.displayName, s: 'Statistiche', u: A.playerHref(p, 'all'), ico: 'maglia', k: norm(p.nomeNeiDati || p.displayName)
        })));
        const gare = d.schedule('all').slice().sort(K.ordine).reverse(), att = d.current.currentSeasonId, prossima = gare.filter(x => K.stato(x) === 'programma' && x.seasonId === att).pop(), ultima = gare.find(x => x.result);
        // «?.»: la ricerca arriva quando la si apre, anche in una pagina aperta prima di un aggiornamento, dove kit.js è ancora quello di prima.
        passo(gare.map(x => ({gruppo: 'Partite', t: 'Brewers · ' + x.opponent, s: [K.giorno(x.date), x.venue?.name].filter(Boolean).join(' · '), d: x.result ? K.punteggio(x) : x.time || '', u: A.gameHref(x), esito: K.esito(x), ico: 'calendario', primo: x === prossima || x === ultima, k: norm(`${x.opponent} ${x.nomeNeiDati || ''} ${K.giorno(x.date)} ${x.date} ${x.venue?.name || ''} ${x.luogoNeiDati || ''} ${x.roundLabel || ''} ${K.competizione?.(x) || ''} ${A.label(x.seasonId)} ${x.result ? K.esitoTesto[K.esito(x)] : 'in programma da giocare'}${x === prossima ? ' prossima partita gara' : x === ultima ? ' ultima partita gara' : ''}`)})));
        return d;
      }),
      K.articoli(K.scheda).then(r => passo(r.map(a => ({gruppo: 'Articoli', t: a.title, s: [K.categoria(a.category), a.iso && K.giorno(a.iso)].filter(Boolean).join(' · '), u: a.link, ico: 'penna', k: norm(`${a.title} ${a.excerpt} ${K.categoria(a.category)} ${a.iso ? K.giorno(a.iso) : ''}`)}))))
    ]);
    mancano = esiti.some(e => e.status === 'rejected');
    // Alcune persone hanno nelle statistiche un nome più lungo: si mostra quello del roster, ma si trovano con entrambi.
    try {
      const r = await K.roster(); rimuoviAmbigui(r);
      const d = await K.carica(), altro = new Map();
      for (const [pid, x] of d.players) { const p = r.perGiocatore.get(pid); if (p && x.nomeNeiDati && norm(p.name) !== norm(x.nomeNeiDati)) altro.set(p.personId, x.nomeNeiDati); }
      for (const v of voci) if (altro.has(v.persona)) v.k += ' ' + norm(altro.get(v.persona));
    } catch (_) { /* bastano i nomi del roster */ }
    pronto = true; if (dlg.open) disegna();
  }
  g.BrewersCerca = {apri() { if (!dlg) { monta(); indice().catch(e => { console.error('Ricerca:', e); pronto = mancano = true; if (dlg.open) disegna(); }); } if (!dlg.open) { campo.value = ''; attivo = -1; disegna(); dlg.showModal(); campo.focus(); } }};
})(window);
