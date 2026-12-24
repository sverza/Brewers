(function () {
      // Un solo avvio, anche se la pagina include già questo script.
      if (window.__brewersHeader) return;
      window.__brewersHeader = true;
      var root = new URL('../', document.currentScript.src);

      // The shared footer is injected asynchronously; update its year once it arrives.
      function updateFooterYear() {
        var year = document.querySelector('[data-footer-year]');
        if (!year) return false;
        year.textContent = String(new Date().getFullYear());
        return true;
      }
      if (!updateFooterYear()) {
        var footerObserver = new MutationObserver(function(){
          if (updateFooterYear()) footerObserver.disconnect();
        });
        footerObserver.observe(document.documentElement, {childList:true, subtree:true});
      }

      var bindMobileMenu = document.currentScript && document.currentScript.dataset.bindMobileMenu === 'true';
      function initMenuAccessibility() {
        var menu = document.getElementById('brewers-menu');
        if (!menu || menu.dataset.accessibilityBound === '1') return;
        menu.dataset.accessibilityBound = '1';
        var icons = ['menu-icon', 'menu-icon-fixed'].map(function(id){ return document.getElementById(id); }).filter(Boolean);
        var overlay = document.getElementById('menu-overlay');
        var fixed = document.getElementById('menu-icon-fixed');
        function syncExpanded(){
          var open = menu.classList.contains('open');
          icons.forEach(function(icon){ icon.setAttribute('aria-expanded', String(open)); });
          document.documentElement.style.overflow = open ? 'hidden' : '';
          // A menu aperto la pagina coperta non si raggiunge: né con il tasto Tab né con un lettore di schermo.
          document.querySelectorAll('main, .salta, #footer-container, .barra-dito, .brewers-logo-link, .testata-cerca, #menu-icon').forEach(function(e){ e.inert = open; });
        }
        function closeMenu(){
          menu.classList.remove('open');
          if (overlay) overlay.classList.remove('active');
          if (fixed) fixed.style.display = 'none';
        }
        icons.forEach(function(icon){
          icon.addEventListener('keydown', function(e){
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); icon.click(); }
          });
          // Most pages already bind their mobile menu; only missing callers opt in.
          if (bindMobileMenu) icon.addEventListener('click', function(){
            var opening = !menu.classList.contains('open');
            menu.classList.toggle('open');
            if (overlay) overlay.classList.toggle('active', opening);
            icons.forEach(function(i){ i.classList.add('bounce'); });
            setTimeout(function(){ icons.forEach(function(i){ i.classList.remove('bounce'); }); }, 500);
            if (fixed) fixed.style.display = opening ? 'block' : 'none';
            syncExpanded();
            var first = opening && menu.querySelector('a[href]');
            (first || icons[0]).focus({preventScroll:true});
          });
        });
        if (bindMobileMenu && overlay) overlay.addEventListener('click', closeMenu);
        // Il menu a tutto schermo si chiude da solo se la finestra torna larga.
        window.matchMedia('(min-width: 68.8125em)').addEventListener('change', closeMenu);
        document.addEventListener('keydown', function(e){
          if (e.key !== 'Escape') return;
          document.querySelectorAll('.brewers-dropdown.open').forEach(function(dropdown){
            dropdown.classList.remove('open');
            var toggle = dropdown.querySelector('.brewers-dropdown-toggle');
            if (toggle) { toggle.setAttribute('aria-expanded', 'false'); if (dropdown.contains(document.activeElement)) toggle.focus(); }
          });
          if (menu.classList.contains('open')) { closeMenu(); syncExpanded(); if (icons[0]) icons[0].focus(); }
        });
        new MutationObserver(syncExpanded).observe(menu, {attributes:true, attributeFilter:['class']});
        syncExpanded();
      }
      function initBrewersDropdowns() {
        var dropdowns = document.querySelectorAll('.brewers-dropdown');
        if (!dropdowns.length) return;
        dropdowns.forEach(function (dropdown) {
          var toggle = dropdown.querySelector('.brewers-dropdown-toggle');
          if (!toggle || toggle.dataset.bound === '1') return;
          toggle.dataset.bound = '1';
          toggle.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var isOpen = dropdown.classList.contains('open');
            dropdowns.forEach(function (d) {
              d.classList.remove('open');
              var t = d.querySelector('.brewers-dropdown-toggle');
              if (t) t.setAttribute('aria-expanded', 'false');
            });
            if (!isOpen) {
              dropdown.classList.add('open');
              toggle.setAttribute('aria-expanded', 'true');
            }
          });
        });
        document.addEventListener('click', function (e) {
          if (!e.target.closest('.brewers-dropdown')) {
            dropdowns.forEach(function (d) {
              d.classList.remove('open');
              var t = d.querySelector('.brewers-dropdown-toggle');
              if (t) t.setAttribute('aria-expanded', 'false');
            });
          }
        });
      }

      // Voce attiva: le pagine di dettaglio accendono la sezione a cui appartengono.
      function markCurrent() {
        var parent = {'risultati_partite.html':'calendario.html','top_prestazioni.html':'stats.html','roster_details.html':'roster.html','staff_details.html':'roster.html','article_view.html':'article_list.html'};
        var page = location.pathname.split('/').pop() || 'index.html';
        var section = parent[page] || page;
        document.querySelectorAll('.brewers-menu a, .barra-dito a').forEach(function (a) {
          if (a.origin !== location.origin) return;
          var target = a.pathname.split('/').pop() || 'index.html';
          if (target !== section) return;
          a.setAttribute('aria-current', target === page ? 'page' : 'true');
          var group = a.closest('.brewers-dropdown');
          if (group) group.querySelector('.brewers-dropdown-toggle').classList.add('qui');
        });
      }

      // Ricerca: il codice e gli archivi si caricano solo alla prima apertura.
      var searchLoading = null;
      function openSearch() {
        if (window.BrewersCerca) { window.BrewersCerca.apri(); return; }
        if (searchLoading) return;
        searchLoading = document.createElement('script');
        searchLoading.src = new URL('kit/cerca.js', root).href;
        searchLoading.onload = function(){ window.BrewersCerca.apri(); };
        searchLoading.onerror = function(){ searchLoading = null; };
        document.head.appendChild(searchLoading);
      }
      function initSearch() {
        document.querySelectorAll('[data-kit-cerca]').forEach(function (b) { b.addEventListener('click', openSearch); });
        document.addEventListener('keydown', function (e) {
          if (e.key === 'k' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); openSearch(); }
        });
      }

      function init(){ initBrewersDropdowns(); initMenuAccessibility(); markCurrent(); initSearch(); }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
    })();
