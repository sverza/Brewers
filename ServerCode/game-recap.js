(() => {
  const section = document.getElementById('game-recap');
  if (!section) return;

  const valid = {
    youtube: /^https:\/\/www\.youtube\.com\/shorts\/[A-Za-z0-9_-]{11}$/,
    tiktok: /^https:\/\/www\.tiktok\.com\/@brewersbasketballmilano\/video\/[1-9][0-9]{14,21}$/,
  };
  const text = (value, limit) => typeof value === 'string' && value.length <= limit ? value.trim() : '';

  async function load() {
    const gameId = section.dataset.gameId;
    if (!/^g_[a-f0-9]{24}$/.test(gameId || '')) return;
    try {
      const response = await fetch('recaps/manifest.json', { redirect: 'error' });
      if (!response.ok) return;
      const { schemaVersion, recaps } = await response.json();
      const recap = schemaVersion === 1 && recaps?.[gameId];
      if (!recap) return;

      const urls = [];
      for (const [platform, pattern] of Object.entries(valid)) {
        const entry = recap[platform];
        if (entry?.status !== 'published' || typeof entry.url !== 'string' || !pattern.test(entry.url)) continue;
        if (Object.values(recaps).some(other => other !== recap && other?.[platform]?.url === entry.url)) continue;
        const link = section.querySelector(`a[data-recap-platform="${platform}"]`);
        link.href = entry.url;
        link.hidden = false;
        urls.push(entry.url);
      }
      if (!urls.length) return;

      const title = section.querySelector('#recap-title');
      title.textContent = text(recap.title, 120);
      title.hidden = !title.textContent;
      const description = text(recap.description, 240);
      if (description) section.querySelector('#recap-description').textContent = description;
      const cover = recap.cover;
      if (typeof cover?.file === 'string' && new RegExp(`^recaps/covers/${gameId}-[a-f0-9]{16}\\.webp$`).test(cover.file)
          && Array.isArray(cover.urls) && urls.every(url => cover.urls.includes(url))) {
        const image = section.querySelector('img');
        image.addEventListener('load', () => { image.hidden = false; }, { once: true });
        image.addEventListener('error', () => { image.hidden = true; }, { once: true });
        image.hidden = false;
        image.src = cover.file;
      }
      section.hidden = false;
    } catch { /* A missing or unreadable recap leaves the article usable. */ }
  }

  if (section.dataset.gameId) load();
  else document.addEventListener('brewers:article-ready', load, { once: true });
})();
