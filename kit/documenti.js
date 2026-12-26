/* Documenti: avanzamento della lettura, punto corrente nell'indice e PDF sempre a portata. */
(function () {
  'use strict';
  const barra = document.querySelector('.scroll-progress'), fab = document.querySelector('.fab-download'), voci = [...document.querySelectorAll('.toc-link')], pezzi = voci.map(a => document.querySelector(a.getAttribute('href')));
  const indice = document.querySelector('.toc-wrap'), fine = document.querySelector('.final-cta'); let attesa = false, prima = scrollY, sale = false;
  function aggiorna() {
    attesa = false; const d = document.documentElement, p = d.scrollTop / Math.max(1, d.scrollHeight - d.clientHeight);
    if (barra) barra.style.transform = `scaleX(${p.toFixed(4)})`; if (Math.abs(scrollY - prima) > 6) { sale = scrollY < prima; prima = scrollY; }
    // Il PDF resta a portata mentre si legge: mai sopra l'indice né accanto al pulsante finale; sul telefono torna quando si risale.
    if (fab) fab.classList.toggle('show', (!indice || indice.getBoundingClientRect().bottom < 0) && !(fine && fine.getBoundingClientRect().top < innerHeight) && (innerWidth > 760 || sale));
    let ora = -1; pezzi.forEach((e, i) => { if (e && e.getBoundingClientRect().top < innerHeight * .35) ora = i; }); voci.forEach((a, i) => i === ora ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  }
  addEventListener('scroll', () => { if (!attesa) { attesa = true; requestAnimationFrame(aggiorna); } }, {passive: true}); aggiorna();
})();
