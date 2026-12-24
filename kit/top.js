/* Top 10 di una statistica: prestazioni in singola partita, pari merito inclusi. */
(function () {
  'use strict';
  const K = Kit, D = Dati, A = BrewersSportsSite, {h} = K, id = x => document.getElementById(x);
  const chiesto = new URLSearchParams(location.search).get('stat'), chiave = chiesto === 'asst' ? 'ast' : D.record.some(c => c[0] === chiesto) ? chiesto : 'pts', etichetta = D.record.find(c => c[0] === chiave)[1];
  const righe = {pts: [7.75, 3.95], ast: [8.5, 4.1], reb: [9.7, 5.35], stl: [9.95, 5.65], ftm: [13.1, 8.75], tpm: [14, 9.65]}[chiave];   // larghezza del titolo intero e della parola più lunga
  document.title = `Top 10 ${etichetta} · Brewers`; id('pageTitle').textContent = 'Top 10 ' + etichetta;
  id('pageTitle').style.cssText = `--em-riga:${righe[0]};--em-parola:${righe[1]}`;
  K.sport(['top25Body'], async dati => {
    let stagione = A.seasonFrom(dati); const roster = await K.roster().catch(() => null);
    function disegna() {
      const rec = stagione ? dati.records(stagione)?.[chiave] : null, max = rec?.top10[0]?.value || 1;
      K.$('.back-link').href = A.href('stats.html', {stagione});
      id('pageSub').textContent = rec ? `Le migliori prestazioni in una sola partita, ${stagione === 'all' ? A.label(stagione).toLowerCase() : 'stagione ' + A.label(stagione)}.` : 'Stagione non disponibile.';
      id('copertura').textContent = rec ? `${D.copertura(rec)}. Pari merito conservati alla decima posizione. Il numero di maglia è quello attuale del profilo.` : '';
      id('statSwitch').innerHTML = D.record.map(([k, l]) => `<a${k === chiave ? ' class="active" aria-current="page"' : ''} href="${h(A.href('top_prestazioni.html', {stat: k === 'ast' ? 'asst' : k, stagione}))}">${l}</a>`).join('');
      // Il primo posto ha la foto. A pari merito ce l'hanno tutti, se sono al massimo tre persone diverse; altrimenti nessuno.
      const primi = rec?.top10.filter(r => r.rank === 1) || [], conFoto = primi.length <= 3 && new Set(primi.map(r => r.playerId)).size === primi.length, lista = id('top25Body');
      if (conFoto && primi.length) { lista.dataset.pari = primi.length; lista.style.setProperty('--pari', primi.length); } else delete lista.dataset.pari;
      lista.innerHTML = rec?.top10.map(r => {
        const g = dati.games.get(r.gameId), p = dati.players.get(r.playerId), pari = rec.top10.filter(x => x.rank === r.rank).length > 1, n = D.numero(p), grande = conFoto && r.rank === 1;
        return `<li class="posto${grande ? ' primo' : ''}" style="--v:${(r.value / max).toFixed(3)}"><span class="posto-n">${r.rank}<span${grande ? '' : ' class="solo-lettore"'}>° posto${pari ? ' a pari merito' : ''}</span></span>${grande ? `<span class="ritratto">${K.ritratto(roster?.perGiocatore.get(r.playerId), 760)}</span>` : ''}<span class="posto-chi"><strong>${D.giocatore(dati, r.playerId, stagione, null)}</strong><span class="nota">${n != null ? `#${h(K.nf(n))}, ` : ''}contro <a href="${h(A.gameHref(g))}">${h(g.opponent)}</a>, ${K.giorno(g.date)}${g.result ? `, ${h(K.punteggio(g))}` : ''}</span></span><i class="posto-barra" aria-hidden="true"></i><b class="posto-v">${h(K.nf(r.value))}</b></li>`;
      }).join('') || '<li class="vuoto-stato">Nessuna prestazione disponibile.</li>';
    }
    K.sceltaStagione(id('season-host'), dati, stagione, s => { stagione = s; disegna(); }); disegna();
  });
})();
