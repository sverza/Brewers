/* Calendario: elenco per mese, griglia con i tappi e dettaglio della gara. */
(function () {
  'use strict';
  // Nei minuti dopo una pubblicazione il browser può avere ancora il kit.js di prima: se una funzione nuova manca, vale il bilancio unico di allora.
  const K = {coppa: () => false, perCompetizione: gare => gare.length ? [{nome: '', gare}] : [], ...Kit}, D = Dati, A = BrewersSportsSite, {h} = K, id = x => document.getElementById(x);
  let dati, stagione, gare = [], filtro = 'tutte', mese = null;
  const maiusc = s => s.charAt(0).toUpperCase() + s.slice(1);
  const classe = x => K.esito(x) || (K.stato(x) === 'programma' ? 'f' : 'n'), segno = x => D.tappo(classe(x), K.coppa(x));

  // Sotto i 760 px le barrette dei quarti non si vedono e quindi non si disegnano.
  const larga = matchMedia('(min-width: 761px)');
  const orlo = (x, max) => larga.matches ? K.colonnePartita(x, dati.box(x.gameId), max) : '';
  larga.addEventListener('change', () => { if (dati) elenco(); });
  const scala = () => Math.max(60, ...gare.filter(x => x.result).flatMap(x => [x.result.brewers, x.result.opponent]));
  function riga(x, max) {
    const luogo = [x.venue?.name || (K.stato(x) === 'programma' && 'Campo da definire'), K.dove(x).toLowerCase()].filter(Boolean).join(', '), turno = [K.turno(x), x.competitionGroup].filter(Boolean).join(' · '), s = K.stato(x);
    return `<li><a class="partita ${classe(x)}" id="r-${h(x.gameId)}" href="${h(A.gameHref(x))}">
      <span class="partita-giorno"><b>${K.data(x.date).getDate()}</b><span>${K.giorno(x.date, {weekday: 'short'})}</span></span>
      <span class="partita-chi"><strong>${h(x.opponent)}</strong><span class="partita-dove">${h(luogo)}</span>${turno ? `<span class="partita-dove">${K.coppa(x) ? D.tappo('s', true) : ''}${h(turno)}</span>` : ''}</span>
      <span class="partita-orlo" aria-hidden="true">${orlo(x, max)}</span>
      <span class="partita-fine">${x.result ? `<b>${h(K.punteggio(x))}</b>${K.esitoSegno(x)}` : s === 'senza' ? `<small>${h(K.statoTesto(x))}</small>` : `<b>${h(x.time || '')}</b>${x.time ? '' : '<small>Orario da definire</small>'}`}</span></a></li>`;
  }
  // Prima ciò che deve ancora succedere, in ordine di data; poi le giocate, dalla più recente.
  function elenco() {
    const host = id('distinta'), future = gare.filter(x => K.stato(x) === 'programma'), giocate = gare.filter(x => K.stato(x) !== 'programma').reverse();
    const max = scala();
    const gruppo = (nome, righe) => {
      if (!righe.length) return ''; const mesi = new Map();
      for (const x of righe) { const k = x.date.slice(0, 7); if (!mesi.has(k)) mesi.set(k, []); mesi.get(k).push(x); }
      return `<section><h2 class="titolo-2">${nome}</h2>${[...mesi].map(([k, r]) => `<h3 class="mese-nome">${h(maiusc(K.giorno(k + '-01', {month: 'long', year: 'numeric'})))}</h3><ul class="partite">${r.map(x => riga(x, max)).join('')}</ul>`).join('')}</section>`;
    };
    host.innerHTML = (filtro === 'giocate' ? '' : gruppo('Da giocare', future)) + (filtro === 'future' ? '' : gruppo('Giocate', giocate))
      || `<p class="vuoto-stato">${!stagione ? 'Stagione non disponibile.' : filtro === 'future' ? 'Nessuna partita in programma in questa stagione.' : 'Nessuna partita disponibile per questa selezione.'}</p>`;
  }
  function apertura() {
    const giocate = gare.filter(x => x.result), future = gare.filter(x => K.stato(x) === 'programma'), gruppi = K.perCompetizione(gare);
    id('legenda').innerHTML = [['v', 'Vittoria'], ['p', 'Sconfitta'], ['f', 'Da giocare'], ['n', giocate.some(x => K.esito(x) === 'n') ? 'Pareggio o senza risultato' : 'Senza risultato']].filter(([c]) => gare.some(x => classe(x) === c)).map(([c, t]) => `<span>${D.tappo(c)}${t}</span>`).join('')
      + (gare.some(K.coppa) ? `<i></i><span>${D.tappo('s')}Campionato</span><span>${D.tappo('s', true)}Coppa</span>` : '');
    // Una riga per competizione. Senza indicazioni ufficiali (archivio di ripiego) resta il totale.
    id('bilancio').innerHTML = gruppi.map(({nome, gare: g}) => {
      const stati = s => g.filter(x => K.stato(x) === s).length, f = stati('programma'), senza = stati('senza');
      const conto = [...K.bilancioTesto(K.bilancio(g)).split(', '), f && `${f} da giocare`, senza && `${senza} senza risultato`].filter(Boolean).map(t => `<span class="unito">${t}</span>`).join(', ');
      return `<span>${nome ? `${D.tappo('s', nome === 'Coppa')}<b>${nome}</b> ` : gruppi.length > 1 ? '<b>Altre partite</b> ' : ''}<span>${conto}</span></span>`;
    }).join(' ');
    // Ogni tappo è una partita e porta alla sua pagina. Per tastiera e lettori di schermo c'è l'elenco qui sotto.
    id('vassoio').innerHTML = gare.map((x, i) => `<a href="${h(A.gameHref(x))}" tabindex="-1" style="--i:${i};--r:${(i * 47) % 40 - 20}deg" title="${h(`${K.breve(x.date)}, ${x.opponent}${x.result ? ' ' + K.punteggio(x) : ''}${K.coppa(x) ? ', Coppa' : ''}`)}">${segno(x)}</a>`).join('');
    if (stagione === dati.current.currentSeasonId) K.fasciaProssima(id('prossima'), future[0], giocate[giocate.length - 1]); else id('prossima').hidden = true;
  }
  function griglia() {
    const [y, m] = mese.split('-').map(Number), primo = new Date(y, m - 1, 1), vuoti = (primo.getDay() + 6) % 7, n = new Date(y, m, 0).getDate(), t = new Date(), oggi = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    id('month-label').textContent = maiusc(primo.toLocaleDateString('it-IT', {month: 'long', year: 'numeric'}));
    let html = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'].map(d => `<span class="dow">${d}</span>`).join('') + '<span></span>'.repeat(vuoti);
    for (let d = 1; d <= n; d++) {
      const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, g = gare.filter(x => x.date === iso);
      html += g.length ? `<button type="button" class="giorno ha" data-iso="${iso}" aria-label="${h(`${d}: ${g.map(x => `Brewers, ${x.opponent}${x.result ? ', ' + K.punteggio(x) : ''}${K.coppa(x) ? ', Coppa' : ''}`).join('; ')}`)}">${segno(g[0])}<span>${d}</span></button>` : `<span class="giorno${iso === oggi ? ' oggi' : ''}">${d}</span>`;
    }
    id('calendar').innerHTML = html;
    const chiavi = gare.map(x => x.date.slice(0, 7)); id('prev-month').disabled = !chiavi.length || mese <= chiavi[0]; id('next-month').disabled = !chiavi.length || mese >= chiavi.at(-1);
  }
  function sposta(d) { const [y, m] = mese.split('-').map(Number), n = new Date(y, m - 1 + d, 1); mese = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`; griglia(); }
  function dettaglio(lista, scelta) {
    const x = lista.find(q => q.gameId === scelta) || lista[0]; if (!x) return;
    document.dispatchEvent(new Event('brewers:calendar-detail'));
    id('detail-empty').hidden = true; const c = id('detail-content'); c.hidden = false;
    c.innerHTML = `${lista.length > 1 ? `<select id="scelta-gara" aria-label="Partita della giornata">${lista.map(q => `<option value="${h(q.gameId)}"${q === x ? ' selected' : ''}>${h(q.opponent)}</option>`).join('')}</select>` : ''}<h3 class="titolo-2">${h(x.opponent)}</h3>
      <dl class="voci"><div><dt>Data</dt><dd>${K.giorno(x.date, {weekday: 'long', day: 'numeric', month: 'long'})}</dd></div><div><dt>Ora</dt><dd>${h(x.time || 'Non disponibile')}</dd></div><div><dt>Luogo</dt><dd>${h(x.venue?.name || 'Non disponibile')}</dd></div>${K.dove(x) ? `<div><dt>Campo</dt><dd>${K.dove(x)}</dd></div>` : ''}${x.roundLabel ? `<div><dt>Turno</dt><dd>${h(K.turno(x))}</dd></div>` : ''}${x.competitionGroup ? `<div><dt>${K.coppa(x) ? 'Competizione' : 'Girone'}</dt><dd>${h(x.competitionGroup)}</dd></div>` : ''}<div class="tot"><dt>Risultato</dt><dd>${h(K.statoTesto(x))}</dd></div></dl>
      <p class="azioni"><a class="bottone" href="${h(A.gameHref(x))}">${x.boxScoreAvailable ? 'Statistiche' : 'Dettagli partita'}</a>${x.venue?.mapsUrl ? `<a class="bottone vuoto" href="${BrewersSafe.linkAttr(x.venue.mapsUrl)}" target="_blank" rel="noopener noreferrer">Mappa</a>` : ''}${K.stato(x) === 'programma' && !K.iniziata(x) ? '<button type="button" class="bottone vuoto" id="ics-una">In agenda</button>' : ''}</p>`;
    id('scelta-gara')?.addEventListener('change', e => dettaglio(lista, e.target.value));
    id('ics-una')?.addEventListener('click', () => K.scaricaIcs([x], `brewers-${x.date}.ics`));
    K.$$('.partita.scelta-ora').forEach(r => r.classList.remove('scelta-ora')); id('r-' + x.gameId)?.classList.add('scelta-ora');
  }
  function prepara(d, s) { dati = d; stagione = s; gare = d.schedule(s).slice().sort(K.ordine); }
  function disegna() {
    prepara(dati, stagione);
    const fuoco = gare.find(x => K.stato(x) === 'programma') || gare.at(-1); mese = (fuoco?.date || new Date().toISOString()).slice(0, 7);
    id('scarica-ics').classList.remove('attesa'); id('scarica-ics').hidden = !gare.some(x => K.stato(x) === 'programma');
    id('detail-empty').hidden = false; id('detail-content').hidden = true;
    apertura(); elenco(); griglia();
  }
  id('filtro').addEventListener('click', e => { const b = e.target.closest('[data-filtro]'); if (!b) return; filtro = b.dataset.filtro; K.$$('button', id('filtro')).forEach(x => x.setAttribute('aria-pressed', String(x === b))); elenco(); });
  id('prev-month').addEventListener('click', () => sposta(-1)); id('next-month').addEventListener('click', () => sposta(1));
  id('calendar').addEventListener('click', e => { const b = e.target.closest('[data-iso]'); if (!b) return; K.$$('.giorno.ha', id('calendar')).forEach(x => x.setAttribute('aria-pressed', String(x === b))); dettaglio(gare.filter(x => x.date === b.dataset.iso)); });
  id('scarica-ics').addEventListener('click', () => K.scaricaIcs(gare.filter(x => K.stato(x) === 'programma'), 'brewers-calendario.ics'));

  K.sport(['distinta', 'prossima'], d => {
    prepara(d, A.seasonFrom(d)); disegna();
    K.sceltaStagione(id('season-host'), d, stagione, s => { stagione = s; disegna(); });
  });
})();
