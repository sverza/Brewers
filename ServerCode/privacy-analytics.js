(() => {
  'use strict';
  const hosts = ['brewersbasketball.it', 'www.brewersbasketball.it'];
  const allowed = location.protocol === 'https:' && hosts.includes(location.hostname)
    && window.top === window && !/^\/(?:test_homepage|testpage)\.html$/.test(location.pathname);
  const key = 'brewers-analytics-consent';
  const instagramKey = 'brewers-instagram-consent';
  const version = '2026-11-29-v3';
  const base = new URL('../', document.currentScript.src);
  const privacy = new URL('privacy-sito.html', base).href;
  const now = Date.now;
  let script, viewSent = false, articleTimer, dialog, returnFocus, observer, changes;
  const pending = new Map();
  const impressions = new Set();
  let observed = new WeakSet();
  const interactions = new Set();
  const slug = /^[a-z0-9_.@ -]{1,140}$/i;
  const sponsorId = /^[a-z0-9][a-z0-9_-]{0,47}$/;
  const placements = ['home', 'footer', 'sponsor', 'carousel'];
  const networks = new Map([
    ['instagram.com', 'instagram'], ['facebook.com', 'facebook'], ['tiktok.com', 'tiktok'],
    ['youtube.com', 'youtube'], ['youtu.be', 'youtube'], ['linkedin.com', 'linkedin'], ['whatsapp.com', 'whatsapp']
  ]);
  const referralHosts = new Set(['google.it', 'google.com', 'bing.com', 'duckduckgo.com', 't.co', 'l.facebook.com']);

  function expiry(time) {
    const date = new Date(time);
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + 6);
    const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    return date.setUTCDate(Math.min(day, lastDay));
  }

  function preference(storageKey = key) {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey));
      if (value?.version === version && ['yes', 'no'].includes(value.choice)
        && Number.isSafeInteger(value.at) && value.at > 0 && value.at <= now() && expiry(value.at) > now()) return value.choice;
    } catch { /* Storage unavailable, keep tracking off. */ }
    return null;
  }

  function permitted() {
    return allowed && !refusedInPage && !(navigator.globalPrivacyControl || [navigator.doNotTrack, window.doNotTrack].some(v => ['1','yes'].includes(v)))
      && preference() === 'yes';
  }

  const articlePage = /^\/article_view(?:_v2)?\.html$/.test(location.pathname);
  const recapSurface = articlePage ? 'article' : { '/': 'home', '/index.html': 'home', '/risultati_partite.html': 'detail' }[location.pathname];
  function publicPath() {
    const path = location.pathname === '/index.html' ? '/' : location.pathname;
    const article = document.body.dataset.analyticsArticle;
    return articlePage && slug.test(article || '') ? path + '?articolo=' + encodeURIComponent(article)
      : /^\/(?:[a-z0-9_-]+\.html)?$/i.test(path) ? path : '/404.html';
  }

  function safeReferrer() {
    try {
      const from = new URL(document.referrer);
      if (hosts.includes(from.hostname)) return from.origin;
      const host = from.hostname.replace(/^www\./, '');
      if (from.protocol === 'https:' && (networks.has(host) || referralHosts.has(host))) return 'https://' + host;
    } catch { /* Direct or unavailable. */ }
    return '';
  }

  function eventData(name, data) {
    if (['sponsor_impression', 'sponsor_click'].includes(name) && sponsorId.test(data?.sponsor || '')
        && placements.includes(data.placement)) return { sponsor: data.sponsor, placement: data.placement };
    if (['match_details_open', 'match_video_click'].includes(name) && ['detail', 'calendar', 'article'].includes(data?.surface)) return { surface: data.surface };
    if (name === 'season_select' && /^(?:20\d{2}-\d{2}|all)$/.test(data?.season || '')) return { season: data.season };
    if (name === 'stats_interaction' && ['sort', 'mode', 'top'].includes(data?.action)) return { action: data.action };
    if (name === 'match_recap_click' && ['article', 'detail', 'home'].includes(data?.surface) && ['youtube', 'tiktok'].includes(data?.platform)) {
      return { platform: data.platform, surface: data.surface };
    }
    if (name === 'social_click' && [...networks.values()].includes(data?.network)) return { network: data.network };
    if (name === 'document_download' && ['regolamento','riprese','safeguarding'].includes(data?.document)) return { document: data.document };
    if (name === 'contact_click' && ['email','telefono','pec'].includes(data?.channel)) return { channel: data.channel };
    return null;
  }

  window.brewersAnalyticsBeforeSend = (type, payload) => {
    if (!permitted() || type !== 'event') return false;
    const data = payload.name ? eventData(payload.name, payload.data) : null;
    if (payload.name && !data) return false;
    const url = publicPath();
    return { website: payload.website, hostname: location.hostname, screen: payload.screen,
      language: payload.language, url, title: url, referrer: safeReferrer(),
      ...(data ? { name: payload.name, data } : {}) };
  };

  function track(name, data) {
    if (!permitted() || typeof window.umami?.track !== 'function') return false;
    try {
      Promise.resolve(name ? window.umami.track(name, data) : window.umami.track()).catch(() => {});
      return true;
    } catch { return false; }
  }

  function pageview() {
    if (viewSent || !track()) return;
    viewSent = true;
    if (document.body.dataset.analyticsMatch) interaction('match_details_open', { surface: 'detail' });
  }

  function interaction(name, data) {
    const token = name + ':' + JSON.stringify(data);
    if (!interactions.has(token) && track(name, data)) interactions.add(token);
  }

  function sponsor(element) {
    const owner = element?.closest('[data-sponsor-id], [data-partner-id]');
    const value = owner?.dataset.sponsorId || owner?.dataset.partnerId;
    const placement = owner?.closest('[data-sponsor-placement]')?.dataset.sponsorPlacement
      || (owner?.closest('footer') ? 'footer' : location.pathname.endsWith('/sponsor.html') ? 'sponsor' : 'home');
    return sponsorId.test(value || '') && placements.includes(placement) ? { sponsor: value, placement } : null;
  }

  const logos = '[data-sponsor-id] img, img[data-sponsor-id], [data-partner-id] .logo-btn img';
  const foreground = () => document.visibilityState === 'visible' && document.hasFocus() && !dialog?.open;
  function clearTimers() {
    for (const timer of pending.values()) clearTimeout(timer);
    pending.clear();
  }
  function watchSponsors() {
    clearTimers();
    observer?.disconnect();
    observed = new WeakSet();
    if (!permitted() || !foreground() || !window.IntersectionObserver || !window.umami) return;
    const config = {threshold: [0, .5, 1]};
    if ('isVisible' in IntersectionObserverEntry.prototype) Object.assign(config, {trackVisibility: true, delay: 100});
    observer = new IntersectionObserver(entries => {
      for (const {target, intersectionRatio, isIntersecting, isVisible} of entries) {
        const data = sponsor(target);
        if (!data || !isIntersecting || intersectionRatio < .5 || isVisible === false || !foreground()) {
          clearTimeout(pending.get(target));
          pending.delete(target);
          continue;
        }
        if (pending.has(target) || impressions.has(data.sponsor)) continue;
        pending.set(target, setTimeout(() => {
          pending.delete(target);
          const current = sponsor(target);
          if (target.isConnected && target.complete && target.naturalWidth && foreground()
            && (target.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true}) ?? true)
            && current?.sponsor === data.sponsor && current?.placement === data.placement
            && !impressions.has(data.sponsor) && track('sponsor_impression', data)) impressions.add(data.sponsor);
        }, 1000));
      }
    }, config);
    observeLogos(document);
  }

  function observeLogos(root) {
    if (!observer || !permitted()) return;
    const images = root.matches?.(logos) ? [root] : root.querySelectorAll(logos);
    for (const image of images) {
      if (observed.has(image)) continue;
      observed.add(image);
      const activeObserver = observer;
      if (image.complete && image.naturalWidth) activeObserver.observe(image);
      else image.addEventListener('load', () => {
        if (activeObserver === observer && image.isConnected && permitted() && foreground()) activeObserver.observe(image);
      }, {once: true});
    }
  }

  function activate() {
    if (!permitted() || script) return;
    script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = 'https://cloud.umami.is/script.js';
    Object.assign(script.dataset, {websiteId: '6e72f41e-e0d5-4b7d-8ea5-47617042bf12', domains: hosts.join(','),
      autoTrack: 'false', excludeSearch: 'true', excludeHash: 'true', doNotTrack: 'true', beforeSend: 'brewersAnalyticsBeforeSend'});
    script.addEventListener('load', () => {
      if (!permitted()) return;
      if (articlePage && !document.body.dataset.analyticsArticle) articleTimer = setTimeout(pageview, 4000);
      else pageview();
      watchSponsors();
    }, {once: true});
    document.head.append(script);
  }

  function updateChoice(choice) {
    try { localStorage.setItem(key, JSON.stringify({choice, at: now(), version})); }
    catch { /* No valid opt-in if storage fails. */ }
    if (choice === 'no') {
      clearTimers(); clearTimeout(articleTimer); articleTimer = null; observer?.disconnect();
    } else { activate(); if (window.umami) { pageview(); watchSponsors(); } }
  }

  function updateInstagram() {
    const active = preference(instagramKey) === 'yes';
    const panel = document.querySelector('[data-instagram-control]');
    const revoke = dialog.querySelector('[data-instagram-revoke]');
    revoke.hidden = !active;
    dialog.querySelector('[data-instagram-state]').textContent =
      active ? 'Instagram: caricamento autorizzato.' : 'Instagram: caricamento disattivato.';
    if (!panel) return;
    const posts = document.getElementById('instagram-posts');
    panel.hidden = active;
    posts.hidden = !active;
    if (active && !posts.firstElementChild) {
      posts.append(document.getElementById('instagram-posts-template').content.cloneNode(true));
      for (const frame of posts.querySelectorAll('iframe[data-src]')) frame.src = frame.dataset.src;
    } else if (!active) {
      posts.replaceChildren();
    }
  }

  function show(settings = false) {
    if (dialog.open) dialog.close();
    returnFocus = settings ? document.activeElement : null;
    const current = preference();
    dialog.querySelector('h2').textContent = settings ? 'Preferenze privacy' : 'La tua privacy conta';
    dialog.querySelector('[data-current]').textContent = settings
      ? (current === 'yes' ? 'Scelta salvata: analisi accettata.' : current === 'no' ? 'Scelta salvata: analisi rifiutata.' : 'Nessuna scelta salvata.')
      : '';
    dialog.querySelector('[data-instagram-settings]').hidden = !settings;
    updateInstagram();
    dialog.show();
    clearTimers(); observer?.disconnect();
    if (settings) dialog.querySelector('h2').focus();
  }

  function initialise() {
    dialog = document.createElement('dialog');
    dialog.className = 'brewers-privacy';
    dialog.setAttribute('aria-labelledby', 'brewers-privacy-title');
    dialog.setAttribute('aria-describedby', 'brewers-privacy-copy');
    dialog.innerHTML = `<button type="button" class="privacy-close" aria-label="Chiudi senza monitoraggio" data-choice="no">×</button>
      <h2 id="brewers-privacy-title" tabindex="-1">La tua privacy conta</h2>
      <p id="brewers-privacy-copy">L’analisi facoltativa ci aiuta a capire come viene usato il sito. Puoi accettarla o rifiutarla e continuare a navigare.</p>
      <p data-current role="status"></p>
      <a href="${privacy}">Informativa privacy del sito</a>
      <div class="privacy-actions"><button type="button" data-choice="no">Rifiuta</button><button type="button" data-choice="yes">Accetta</button></div>
      <div data-instagram-settings hidden>
        <p data-instagram-state role="status"></p>
        <button type="button" data-instagram-revoke hidden>Revoca Instagram</button>
      </div>`;
    document.body.append(dialog);
    const revokeInstagram = dialog.querySelector('[data-instagram-revoke]');
    revokeInstagram.addEventListener('click', () => {
      try { localStorage.removeItem(instagramKey); } catch { /* Storage unavailable. */ }
      updateInstagram();
      dialog.querySelector('h2').focus();
    });
    const loadInstagram = document.querySelector('[data-instagram-load]');
    loadInstagram?.addEventListener('click', () => {
      try { localStorage.setItem(instagramKey, JSON.stringify({choice:'yes', at:now(), version})); }
      catch { /* Keep the embeds off if the preference cannot be saved. */ }
      updateInstagram();
      if (preference(instagramKey) === 'yes') document.getElementById('instagram-title').focus();
      else document.getElementById('instagram-status').textContent = 'Non è stato possibile salvare la scelta. Puoi aprire il profilo su Instagram.';
    });
    updateInstagram();
    dialog.addEventListener('click', event => {
      const choice = event.target.closest('[data-choice]')?.dataset.choice;
      if (!choice) return;
      refusedInPage = choice === 'no';
      dialog.close();
      updateChoice(choice);
      returnFocus?.focus();
    });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); dialog.querySelector('.privacy-close').click(); }
    });
    if (!document.getElementById('footer-container') && !document.querySelector('[data-privacy-preferences]')) {
      const footer = document.createElement('footer');
      footer.className = 'privacy-footer';
      footer.innerHTML = `<a href="${privacy}">Privacy del sito</a> <button type="button" data-privacy-preferences>Preferenze privacy</button>`;
      document.body.append(footer);
    }
    changes = new MutationObserver(records => {
      if (document.body.dataset.analyticsArticle && articleTimer) { clearTimeout(articleTimer); articleTimer = null; pageview(); }
      if (viewSent && document.body.dataset.analyticsMatch) interaction('match_details_open', { surface: 'detail' });
      for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1) observeLogos(node);
    });
    changes.observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['data-analytics-article', 'data-analytics-match']});
    document.addEventListener('visibilitychange', () => { watchSponsors(); updateInstagram(); });
    window.addEventListener('blur', () => { clearTimers(); observer?.disconnect(); });
    window.addEventListener('focus', watchSponsors);
    window.addEventListener('storage', e => {
      if (e.key === instagramKey || e.key === null) updateInstagram();
      if (e.key === key || e.key === null) {
        refusedInPage = preference() !== 'yes';
        activate();
        if (window.umami) pageview();
        watchSponsors();
      }
    });
    if (allowed && !preference()) show();
    activate();
  }

  let refusedInPage = false;
  document.addEventListener('click', handleClick, true);
  document.addEventListener('auxclick', event => { if (event.button === 1) handleClick(event); }, true);
  function handleClick(event) {
    const target = event.target.closest?.('a[href], button, [data-privacy-preferences]');
    if (!target) return;
    if (target.hasAttribute('data-privacy-preferences')) { event.preventDefault(); show(true); return; }
    if (!event.isTrusted || !permitted()) return;
    if (target.matches('[data-sort], [data-detail-sort]')) return interaction('stats_interaction', {action:'sort'});
    if (target.matches('[data-profile-mode], #stats-view-switch [data-mode], button[data-mode=total], button[data-mode=avg]') || target.closest('#mode-total, #mode-avg')) return interaction('stats_interaction', {action:'mode'});
    if (!(target instanceof HTMLAnchorElement)) return;
    const sponsorData = sponsor(target);
    if (sponsorData) { track('sponsor_click', sponsorData); return; }
    const url = new URL(target.href);
    const network = networks.get(url.hostname.replace(/^www\.|^m\./, ''));
    if (recapSurface && target.matches('a[data-recap-platform]')) {
      if (network && network === target.dataset.recapPlatform) {
        track('match_recap_click', {platform: network, surface: recapSurface});
      }
      return;
    }
    if (network === 'youtube' && target.closest('#video-card, #right-panel, #video-section')) {
      return track('match_video_click', {surface: articlePage ? 'article' : 'detail'});
    }
    if (network) return track('social_click', {network});
    if (url.protocol === 'mailto:' || url.protocol === 'tel:') {
      const channel = url.protocol === 'tel:' ? 'telefono' : target.href.includes('@arubapec.it') ? 'pec' : 'email';
      return track('contact_click', {channel});
    }
    if (url.origin === location.origin && url.pathname.startsWith('/documenti/') && /\.pdf$/i.test(url.pathname)) {
      const file = url.pathname.toLowerCase();
      const document = file.includes('riprese') ? 'riprese' : /safeguarding|condotta|mog/.test(file) ? 'safeguarding' : file.includes('regolamento') ? 'regolamento' : '';
      if (document) track('document_download', {document});
    }
    if (target.closest('#statSwitch')) interaction('stats_interaction', {action:'top'});
  }
  document.addEventListener('change', event => {
    if (event.isTrusted && event.target.id === 'sports-season') interaction('season_select', {season:event.target.value});
  });
  document.addEventListener('brewers:calendar-detail', () => interaction('match_details_open', {surface:'calendar'}));
  initialise();
})();
