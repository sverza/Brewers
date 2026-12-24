/* Lettura di un articolo. Il corpo passa sempre dal filtro di content-safety.js. */
(function () {
  'use strict';
  const K = Kit, S = BrewersSafe, A = BrewersSportsSite, {h} = K, id = x => document.getElementById(x), articolo = new URLSearchParams(location.search).get('articolo');
  document.addEventListener('error', e => { if (e.target.matches?.('.foto img')) { e.target.closest('.foto').classList.add('senza'); e.target.remove(); } }, true);
  const mostra = () => { id('attesa').hidden = true; id('articolo').hidden = false; };
  if (!S.isFile(articolo)) { mostra(); id('article-title').textContent = 'Nessun articolo selezionato'; id('article-body').innerHTML = '<p><a href="./article_list.html">Scegli un articolo dall’archivio</a></p>'; altri(); return; }
  // I link assoluti al nostro stesso sito diventano relativi: funzionano anche in anteprima.
  const interno = v => { const s = S.link(v); if (!s) return ''; const u = new URL(s); return /^(www\.)?brewersbasketball\.it$/.test(u.hostname) ? K.pagina(u.pathname.slice(1), Object.fromEntries(u.searchParams)) : s; };

  fetch(`articoli_per_news/${S.file(articolo)}.json`).then(r => { if (!r.ok) throw Object.assign(new Error('JSON non trovato'), {manca: r.status === 404}); return r.json(); })
    .then(async data => {
    document.body.dataset.analyticsArticle = articolo;
    const titolo = S.text(data.title), iso = K.dataDaFile(articolo) || data.date || ''; document.title = `${titolo} · Brewers Basket`;
    id('article-title').innerHTML = K.titolo(titolo); id('article-subtitle').textContent = S.text(data.short_description);
    id('articolo-riga').innerHTML = `<time datetime="${h(iso)}">${K.giorno(iso, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}</time><span>${K.categoria(data.category)}</span>`;
    const cover = id('article-image'), sezione = cover.closest('.cover'), didascalia = id('article-photo-caption'), t = v => typeof v === 'string' ? v.trim() : '';
    didascalia.textContent = [t(data.photo_caption), t(data.photo_credit) && `Foto: ${t(data.photo_credit)}`].filter(Boolean).join(' — ');
    const gara = typeof data.gameId === 'string' && /^g_[a-f0-9]{24}$/.test(data.gameId) && articolo.endsWith('-chronaca-' + data.gameId) ? data.gameId : null;
    if (gara) { sezione.classList.add('editorial-chronicle'); id('game-recap').dataset.gameId = gara; document.dispatchEvent(new Event('brewers:article-ready')); id('striscia-gara').hidden = false; }
    const foto = 'articoli_per_news/images/' + S.text(data.img_name), forma = data.img_name ? await K.forma(foto) : null;   // forma nota: lo spazio è giusto prima che la foto arrivi
    const conDidascalia = () => { cover.hidden = false; didascalia.hidden = !didascalia.textContent; sezione.classList.toggle('has-photo-caption', !didascalia.hidden); };
    if (forma) { [cover.width, cover.height] = forma; cover.style.setProperty('--rapporto', (forma[0] / forma[1]).toFixed(4)); cover.style.setProperty('--naturale', forma[0] + 'px'); sezione.classList.toggle('verticale', K.verticale(foto)); conDidascalia(); }
    cover.onload = () => { sezione.classList.toggle('verticale', cover.naturalHeight > cover.naturalWidth); conDidascalia(); };
    cover.onerror = () => { cover.hidden = true; didascalia.hidden = true; sezione.classList.remove('has-photo-caption'); };
    descriviCopertina(cover, data); cover.src = S.resource(K.foto(foto, K.verticale(foto) ? 800 : 1100));
    S.article(id('article-body'), data.body); K.$$('#article-body p').forEach(p => { if (!p.textContent.trim() && !p.children.length) p.remove(); });

    const video = S.link(data.video_url ?? data.video), scheda = id('video-card');
    if (video) { scheda.hidden = false; id('video-link').href = video; if (data.category === 'general') { K.$('h3', scheda).textContent = 'Media'; K.$('p', scheda).textContent = 'Guarda il video su YouTube'; } }
    const stats = interno(data.stats_url ?? data.stats) || (gara ? K.pagina('risultati_partite.html', {partita: gara}) : '');
    if (stats) { id('stats-card').hidden = false; id('stats-link').href = stats; }
    mostra(); condividi(titolo); lettura(); if (gara) partita(gara); altri();
  }).catch(e => {
    console.error('Errore nel caricamento dell’articolo:', e);
    mostra(); id('article-title').textContent = e.manca ? 'Articolo non trovato' : 'L’articolo non si carica'; id('article-subtitle').textContent = ''; id('article-body').innerHTML = `<p>${e.manca ? 'A questo indirizzo non c’è nessun articolo.' : 'Controlla la connessione e ricarica la pagina.'} <a href="./article_list.html">Torna all’archivio</a></p>`; altri();
  });

  // Dopo il testo, solo i dati di questa partita: il punteggio a lato e i migliori come pausa a metà lettura.
  async function partita(gameId) {
    const scheda = id('striscia-gara');
    try {
      const d = await K.gara(gameId), x = d.x; if (!x?.result) throw Error('SENZA_RISULTATO');
      const max = Math.max(x.result.brewers, x.result.opponent), e = K.esito(x), lato = (nome, punti, c) => `<span class="gs-lato ${c}"><span>${h(nome)}</span> <b>${h(punti)}</b></span>`;
      scheda.href = A.gameHref(x); scheda.classList.add(e);
      scheda.innerHTML = `${lato('Brewers', x.result.brewers, 'noi')}${lato(x.opponent, x.result.opponent, 'loro')}<span class="gs-orlo" aria-hidden="true">${K.colonnePartita(x, d.box, max)}</span><span class="gs-vai">Statistiche della partita</span>`;
      const corpo = id('article-body'), righe = [...corpo.children]; if (!d.box || righe.length < 6) return;
      const roster = await K.roster().catch(() => null), pausa = document.createElement('section'); pausa.className = 'pausa'; pausa.setAttribute('aria-label', 'Migliori in campo');
      pausa.innerHTML = `<h2 class="titolo-3">Migliori in campo</h2>${Dati.migliori(d, d.box, x.seasonId, roster)}`; righe[Math.ceil(righe.length / 2)].before(pausa);
    } catch (_) { if (!scheda.innerHTML) scheda.hidden = true; /* l'articolo resta leggibile senza i numeri */ }
  }
  function lettura() {
    const corpo = id('article-body'), livello = id('livello'), pinta = K.$('.pinta-lettura'); let attesa = false;
    const calcola = () => { attesa = false; const r = corpo.getBoundingClientRect(), v = Math.max(0, Math.min(1, (innerHeight * .75 - r.top) / Math.max(1, r.height))); livello.style.transform = `translateY(${(126 - v * 118).toFixed(1)}px)`; pinta.classList.toggle('piena', v >= 1); };
    addEventListener('scroll', () => { if (!attesa) { attesa = true; requestAnimationFrame(calcola); } }, {passive: true}); calcola();
  }
  function condividi(titolo) {
    id('condividi').hidden = false;
    id('condividi-bottone').addEventListener('click', async () => {
      const url = location.href, stato = id('condividi-stato');
      try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({title: titolo, url}); else { await navigator.clipboard.writeText(url); stato.textContent = 'Link copiato.'; } }
      catch (e) { if (e.name !== 'AbortError') stato.textContent = 'Copia il link dalla barra degli indirizzi.'; }
    });
  }
  async function altri() {
    try {
      const file = await K.elencoArticoli(), i = file.findIndex(f => f.slug === articolo), scelti = i < 0 ? file.slice(0, 3) : [file[i - 1], file[i + 1], file[i + 2], file[i - 2], file[i + 3]].filter(Boolean).slice(0, 3);
      const schede = (await Promise.all(scelti.map(async f => { try { return {...K.scheda(await K.leggiArticolo(f), f), iso: f.iso}; } catch (_) { return null; } }))).filter(Boolean); if (!schede.length) return;
      id('altri-griglia').innerHTML = schede.map(a => `<a href="${h(a.link)}"><span class="foto"><img src="${h(K.foto(a.image, 640))}" alt="${h(a.photoAlt)}" loading="lazy"></span><span class="article-riga"><time datetime="${h(a.iso)}">${K.giorno(a.iso)}</time><span>${K.categoria(a.category)}</span></span><strong class="titolo-3">${K.titolo(a.title)}</strong></a>`).join(''); K.sagoma(id('altri-griglia')); id('altri').hidden = false;
    } catch (_) { /* suggerimenti facoltativi */ }
  }
})();
