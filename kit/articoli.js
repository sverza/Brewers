/* Archivio articoli: prima pagina, ricerca, filtri, pagine da dodici. */
(function () {
  'use strict';
  const K = Kit, {h} = K, id = x => document.getElementById(x), PER = 12, PRIMI = 3, q = new URLSearchParams(location.search);
  const n = Number(q.get('page')); let pagina = Number.isInteger(n) && n > 0 ? n : 1, tutti = [], pronti = false;
  let vista = 'grid'; try { vista = localStorage.getItem('viewMode') === 'list' ? 'list' : 'grid'; } catch (_) { /* memoria non disponibile: resta la griglia */ }
  const piega = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // Copertina mancante: resta il disegno della maglia, mai un'icona rotta.
  document.addEventListener('error', e => { if (e.target.matches?.('.foto img')) { e.target.closest('.foto').classList.add('senza'); e.target.remove(); } }, true);

  // Apertura: l'ultima notizia grande, con la foto nel suo formato, e le due precedenti.
  async function primaPagina() {
    const [a, ...altri] = tutti.slice(0, PRIMI), host = id('carousel-container'); if (!a || host.dataset.apre === a.link) return;
    host.dataset.apre = a.link; await K.forma(a.image);
    const riga = x => `<span class="article-riga"><time datetime="${h(x.iso)}">${K.giorno(x.iso)}</time><span>${K.categoria(x.category)}</span></span>`, alta = K.verticale(a.image);
    host.innerHTML = `<a class="apre${alta ? ' verticale' : ''}" href="${h(a.link)}"><span class="foto"><img src="${h(K.foto(a.image, alta ? 800 : 1400))}" alt="${h(a.photoAlt)}" fetchpriority="high"></span><span class="apre-testo">${riga(a)}<strong class="titolo">${K.titolo(a.title)}</strong><span class="sommario">${h(a.excerpt)}</span></span></a><div class="seguono">${altri.map(x => `<a href="${h(x.link)}"><span class="foto"><img src="${h(K.foto(x.image, 640))}" alt="${h(x.photoAlt)}"></span><span>${riga(x)}<strong class="titolo-3">${K.titolo(x.title)}</strong></span></a>`).join('')}</div>`;
    K.sagoma(host);
  }
  function scelti() {
    const c = id('filter-category').value, s = id('filter-season').value, t = piega(id('cerca').value).split(/\s+/).filter(Boolean);
    return tutti.filter(a => (c === 'all' || a.category === c) && (s === 'all' || K.stagioneDi(a.iso) === s) && t.every(p => piega(`${a.title} ${a.excerpt} ${K.giorno(a.iso)}`).includes(p)));
  }
  function indirizzo() {
    const u = new URL(location.href), metti = (k, v, base) => v && v !== base ? u.searchParams.set(k, v) : u.searchParams.delete(k);
    metti('page', String(pagina), '1'); metti('categoria', id('filter-category').value, 'all'); metti('stagione', id('filter-season').value, 'all'); metti('q', id('cerca').value.trim(), ''); history.replaceState(null, '', u);
  }
  function disegna(scrivi = true) {
    const r = scelti(), tot = Math.max(1, Math.ceil(r.length / PER)); if (pronti) pagina = Math.min(pagina, tot);
    const box = id('articles'); box.className = vista === 'grid' ? 'articles-grid' : 'articles-list';
    K.$$('[data-vista]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vista === vista)));
    // Senza filtri le prime tre sono già qui sopra: non si ripetono.
    const sopra = pagina === 1 && r.length === tutti.length && r.length > PRIMI ? PRIMI : 0;
    box.innerHTML = r.slice((pagina - 1) * PER + sopra, pagina * PER).map(cartaArticolo).join('') || `<p class="vuoto-stato">${pronti ? 'Nessun articolo per questa selezione.' : 'Sto caricando gli articoli.'}</p>`; K.sagoma(box);
    id('conta').textContent = pronti ? `${r.length} ${r.length === 1 ? 'articolo' : 'articoli'}${tot > 1 ? `, pagina ${pagina} di ${tot}` : ''}.` : '';
    id('pagine').hidden = tot < 2; id('prevPage').disabled = pagina === 1; id('nextPage').disabled = pagina === tot;
    id('pageNumber').innerHTML = Array.from({length: tot}, (_, i) => `<button type="button" data-p="${i + 1}"${i + 1 === pagina ? ' aria-current="page"' : ''} aria-label="Pagina ${i + 1}">${i + 1}</button>`).join('');
    if (scrivi && pronti) indirizzo();
  }
  const vai = p => { pagina = p; disegna(); id('archivio').scrollIntoView(); };
  id('prevPage').addEventListener('click', () => vai(pagina - 1)); id('nextPage').addEventListener('click', () => vai(pagina + 1));
  id('pageNumber').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) vai(+b.dataset.p); });
  for (const f of ['filter-category', 'filter-season']) id(f).addEventListener('change', () => { pagina = 1; disegna(); });
  id('cerca').addEventListener('input', () => { pagina = 1; disegna(); });
  id('viewToggle').addEventListener('click', e => { const b = e.target.closest('[data-vista]'); if (!b) return; vista = b.dataset.vista; try { localStorage.setItem('viewMode', vista); } catch (_) { /* la vista cambia comunque */ } disegna(); });

  function stagioni() { const m = id('filter-season'), v = m.value, s = [...new Set(tutti.map(a => K.stagioneDi(a.iso)).filter(Boolean))].sort().reverse(); m.replaceChildren(new Option('Tutte', 'all'), ...s.map(x => new Option(x, x))); m.value = s.includes(v) ? v : 'all'; }
  if (['report_partita', 'mercato', 'general'].includes(q.get('categoria'))) id('filter-category').value = q.get('categoria');
  if (q.get('q')) id('cerca').value = q.get('q');
  K.articoli(mappaArticolo, r => { tutti = r; const p = primaPagina(); if (r.length > PRIMI && pagina === 1 && !location.search) disegna(false); return p; }).then(r => {
    tutti = r; pronti = true; stagioni(); if ([...id('filter-season').options].some(o => o.value === q.get('stagione'))) id('filter-season').value = q.get('stagione');
    primaPagina(); disegna(); if (pagina > 1 || ['categoria', 'stagione', 'q'].some(k => q.has(k))) id('archivio').scrollIntoView({behavior: 'instant'});
    if (!tutti.length) throw new Error('Nessun articolo leggibile');
  }).catch(e => { console.error('Articoli:', e); id('articles').innerHTML = '<p class="vuoto-stato">Gli articoli non si caricano. Controlla la connessione e ricarica la pagina.</p>'; id('carousel-container').innerHTML = ''; });
})();
