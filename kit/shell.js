/* Inserisce testata e piè di pagina condivisi, poi avvia ServerCode/brewers_header.js. */
(function () {
  'use strict';
  const root = new URL('../', document.currentScript.src);
  async function put(id, file) {
    const host = document.getElementById(id);
    if (!host) return null;
    try {
      const r = await fetch(new URL(file, root));
      if (!r.ok) throw new Error(file);
      host.innerHTML = await r.text();
      return host;
    } catch (err) { console.error('Componente non disponibile:', err); return null; }
  }
  put('header-container', 'widget/brewers_header.html').then(host => {
    if (!host) return;
    const s = document.createElement('script');
    s.src = new URL('ServerCode/brewers_header.js?v=phase1', root).href;
    s.dataset.bindMobileMenu = 'true';
    document.body.appendChild(s);
  });
  put('footer-container', 'widget/brewers_footer.html');
})();
