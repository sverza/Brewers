/* Cronistoria: elenco delle tappe, tacche del bicchiere e livello della birra legato allo scorrimento. */
(function () {
  'use strict';
  const K = Kit, {h} = K, id = x => document.getElementById(x), nav = id('timelineNav'), host = id('milestonesContainer');
  const pulito = p => String(p || '').replace(/^(\.\.?\/)+/, ''), logo = 'images/logo_brewers_trimmed.png';
  const primaBrewers = DATA.findIndex(m => +m.year >= 2020);           // da qui la squadra si chiama Brewers
  const nuovoAnno = DATA.map((m, i) => i === 0 || DATA[i - 1].year !== m.year);
  id('lista-tappe').innerHTML = DATA.map((m, i) => `<li><a href="#m-${i}"><span>${h(m.title)}</span><i aria-hidden="true"></i><b>${h(m.year)}</b></a></li>`).join('');
  host.innerHTML = DATA.map((m, i) => {
    const etichette = (m.tags || []).map(t => `<span>${h(t)}</span>`).join('');
    const citazione = m.quoteValidated === true && m.attributionValidated === true && m.author && m.quote ? `<blockquote>${h(m.quote)}<footer>${h(m.author)}${m.role ? ', ' + h(m.role) : ''}</footer></blockquote>` : '';
    const numeri = (m.stats || []).filter(s => s && s.validated === true && Number.isFinite(s.value) && s.label).map(s => `<div><dd>${h(K.nf(s.value))}${h(s.suffix || '')}</dd><dt>${h(s.label)}</dt></div>`).join('');
    // Larghezza e altezza dichiarate: gli anni portano alla tappa giusta anche se le foto sono ancora in viaggio.
    const src = pulito(m.image), d = src && window.BrewersMedia?.misura(src), svolta = i === primaBrewers, larga = svolta || i === DATA.length - 1 || !!d && d[0] / d[1] > 1.9;
    const foto = src ? `<figure class="tappa-foto${m.imageFit === 'contain' && !larga ? ' intera' : ''}"><img src="${h(K.foto(src, larga ? 1400 : 900))}" alt="${h(m.title)}"${K.misure(src)} loading="${i < 1 ? 'eager' : 'lazy'}" decoding="async"></figure>` : `<figure class="tappa-foto solo-logo"><img src="${h(K.foto(logo, 400))}" alt=""${K.misure(logo)} loading="lazy"></figure>`;
    const era = i === 0 || DATA[i - 1].era !== m.era ? `<span class="tappa-era">${h(m.era)}</span>` : '';
    const nome = svolta ? h(m.title).replace(/Brewers/, '<span class="laser">Brewers</span>') : h(m.title);
    return `<section class="tappa ${i < primaBrewers ? 'azzurri trasferta gessato' : 'brewers'}${svolta ? ' svolta' : ''}${larga ? ' larga' : ''}${nuovoAnno[i] ? '' : ' stesso-anno'}" id="m-${i}" data-milestone="${i}"><div class="tappa-dentro"><p class="tappa-testa"><span class="${nuovoAnno[i] ? 'tappa-anno' : 'solo-lettore'}">${h(m.year)}</span>${era}</p>${foto}<div class="tappa-testo"><h2 class="titolo">${nome}</h2><div>${etichette ? `<p class="tappa-tag">${etichette}</p>` : ''}<p>${h(m.text)}</p>${citazione}${numeri ? `<dl>${numeri}</dl>` : ''}</div></div></div></section>`;
  }).join('');
  // Come su un boccale: tacca lunga con l'anno, tacche corte per le altre tappe dello stesso anno.
  nav.innerHTML = DATA.map((m, i) => `<a href="#m-${i}"${nuovoAnno[i] ? '' : ' class="corta"'} aria-label="${h(`${m.year}, ${m.title}`)}"><span>${nuovoAnno[i] ? h(m.year) : ''}</span></a>`).join('');
  const tappe = K.$$('.tappa'), voci = K.$$('a', nav), birra = id('birra'); let attiva = -1, attesa = false;
  function aggiorna() {
    attesa = false; const y = innerHeight * .55, r = tappe.map(t => t.getBoundingClientRect()), ora = Math.max(0, r.reduce((k, b, i) => b.top <= y ? i : k, 0)), b = r[ora];
    const dentro = Math.max(0, Math.min(1, (y - b.top) / b.height)), v = Math.min(1, (ora + dentro) / tappe.length); birra.style.setProperty('--livello', v.toFixed(4));
    if (ora !== attiva) { attiva = ora; voci.forEach((a, i) => { a.classList.toggle('fatta', i <= ora); if (i === ora) { a.setAttribute('aria-current', 'step'); if (nav.scrollWidth > nav.clientWidth) nav.scrollTo({left: a.offsetLeft - nav.clientWidth / 2 + a.offsetWidth / 2, behavior: 'smooth'}); } else a.removeAttribute('aria-current'); }); }
  }
  addEventListener('scroll', () => { if (!attesa) { attesa = true; requestAnimationFrame(aggiorna); } }, {passive: true}); addEventListener('resize', aggiorna); aggiorna();
  if (/^#m-\d+$/.test(location.hash)) id(location.hash.slice(1))?.scrollIntoView({behavior: 'instant'});
})();
