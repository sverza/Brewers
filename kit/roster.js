/* Roster multistagione: stessi registri, stesse categorie, stessi URL della pagina originale. */
(function () {
  'use strict';
  const K = Kit, {h} = K, id = x => document.getElementById(x), menu = id('roster-season'), stato = id('roster-status');
  const ruoliStaff = new Map([['coach', 'Coach'], ['assistant-coach', 'Assistente']]);
  let R, ruolo = 'tutti', ruoloStaff = 'all';
  function carte(host, righe, stagione) {
    id(host).innerHTML = righe.map(r => {
      const p = R.people.get(r.personId); if (!p) throw new Error('Profilo Roster non disponibile');
      const pagina = p.profilePage === 'staff_details.html' ? 'staff_details.html' : 'roster_details.html', q = new URLSearchParams({giocatore: p.profileSlug, stagione}), parti = p.name.split(' '), eti = ruoliStaff.get(r.roleId) || R.ruolo(p);
      return `<li><a class="figura${p.imagePath ? '' : ' senza-foto'}" href="./${pagina}?${h(q.toString())}"><span class="ritratto">${K.ritratto(p, 760)}</span>${Number.isInteger(r.jerseyNumber) ? `<span class="figura-numero" aria-hidden="true">${K.maglia(r.jerseyNumber)}</span>` : ''}<span class="figura-nome"><span>${h(parti[0])}</span> <strong>${h(parti.slice(1).join(' '))}</strong></span><span class="figura-ruolo">${Number.isInteger(r.jerseyNumber) ? `<span class="solo-lettore">Numero ${r.jerseyNumber}</span>` : ''}${h(eti)}</span></a></li>`;
    }).join('');
  }
  function filtro(host, voci, attivo, cambia) {
    id(host).hidden = voci.length < 3;
    id(host).innerHTML = voci.map(([v, t]) => `<button type="button" data-v="${h(v)}" aria-pressed="${v === attivo}">${h(t)}</button>`).join('');
    id(host).onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; cambia(b.dataset.v); K.$(`[data-v="${CSS.escape(b.dataset.v)}"]`, id(host))?.focus(); };
  }
  function disegna() {
    const s = menu.value, cat = new Map(R.categories.map(c => [c.id, c])), scelta = cat.get(s), storia = scelta?.kind === 'recognition';
    const righe = R.memberships.filter(r => r.seasonId === s), nome = r => R.people.get(r.personId)?.name || '';
    const giocatori = cat.get('player')?.kind === 'membership' ? righe.filter(r => r.categoryId === 'player') : [], staff = cat.get('staff')?.kind === 'membership' ? righe.filter(r => r.categoryId === 'staff') : [], membri = storia ? R.recognitions.filter(r => r.categoryId === scelta.id) : [];
    const ruoli = [...new Set(giocatori.map(r => R.ruolo(R.people.get(r.personId))).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it')); if (!ruoli.includes(ruolo)) ruolo = 'tutti';
    const visti = giocatori.filter(r => ruolo === 'tutti' || R.ruolo(R.people.get(r.personId)) === ruolo).sort((a, b) => id('ordine').value === 'nome' ? nome(a).localeCompare(nome(b), 'it') : (a.jerseyNumber ?? 999) - (b.jerseyNumber ?? 999) || nome(a).localeCompare(nome(b), 'it'));
    carte('players-grid', visti, s); filtro('ruoli', [['tutti', 'Tutti'], ...ruoli.map(r => [r, r])], ruolo, v => { ruolo = v; disegna(); });
    const rs = [...new Set(staff.map(r => r.roleId))].filter(r => ruoliStaff.has(r)); if (!rs.includes(ruoloStaff)) ruoloStaff = 'all';
    carte('staff-grid', staff.filter(r => ruoloStaff === 'all' || r.roleId === ruoloStaff), s); filtro('staff-role-filters', [['all', 'Tutti'], ...rs.map(r => [r, ruoliStaff.get(r)])], ruoloStaff, v => { ruoloStaff = v; disegna(); });
    if (storia) id('roster-history-title').textContent = scelta.label; carte('honorary_members-grid', membri, 'all');
    id('conta-giocatori').textContent = `${visti.length} ${visti.length === 1 ? 'giocatore' : 'giocatori'}, stagione ${s.replace('-', '/')}.`;
    id('roster-players').hidden = storia || !giocatori.length; id('roster-staff').hidden = storia || !staff.length; id('roster-history').hidden = !storia || !membri.length; id('ordine-host').hidden = storia || !giocatori.length;
    stato.hidden = !!(giocatori.length || staff.length || membri.length); stato.textContent = 'Nessun nominativo disponibile per questa selezione.';
  }
  K.roster(corretto => { R = corretto; disegna(); }).then(r => {
    R = r;
    const voci = [...R.seasons].sort((a, b) => b.seasonId.localeCompare(a.seasonId)).map(({seasonId}, i) => ({id: seasonId, label: seasonId.replace('-', '/'), order: (i + 1) * 10})).concat(R.categories.filter(c => c.kind === 'recognition')).sort((a, b) => a.order - b.order);
    menu.replaceChildren(...voci.map(v => new Option(v.label, v.id)));
    const u = new URL(location.href), chiesta = u.searchParams.get('stagione'); menu.value = voci.some(v => v.id === chiesta) ? chiesta : R.currentSeasonId;
    menu.addEventListener('change', () => { u.searchParams.set('stagione', menu.value); history.replaceState(null, '', u); disegna(); }); id('ordine').addEventListener('change', disegna);
    disegna(); menu.disabled = false;
  }).catch(e => { console.error('Roster:', e); stato.hidden = false; stato.textContent = 'Roster temporaneamente non disponibile.'; });
})();
