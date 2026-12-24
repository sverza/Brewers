/* Recap nella pagina dell'articolo. Quali link siano validi lo decide Kit.recap(), la stessa regola di home e pagina della partita. */
(() => {
  const section = document.getElementById('game-recap');
  if (!section) return;

  async function load() {
    const gameId = section.dataset.gameId;
    if (!/^g_[a-f0-9]{24}$/.test(gameId || '')) return;
    try {
      const recap = (await Kit.recap()).find(item => item.gameId === gameId);
      if (!recap) return;
      for (const [platform, url] of recap.link) {
        const link = section.querySelector(`a[data-recap-platform="${platform}"]`);
        link.href = url;
        link.hidden = false;
      }
      const title = section.querySelector('#recap-title');
      title.textContent = recap.title;
      title.hidden = !recap.title;
      if (recap.description) section.querySelector('#recap-description').textContent = recap.description;
      if (recap.cover) {
        const image = section.querySelector('img');
        image.addEventListener('error', () => { image.hidden = true; }, { once: true });
        image.hidden = false;
        image.src = recap.cover;
      }
      section.hidden = false;
    } catch { /* A missing or unreadable recap leaves the article usable. */ }
  }

  if (section.dataset.gameId) load();
  else document.addEventListener('brewers:article-ready', load, { once: true });
})();
