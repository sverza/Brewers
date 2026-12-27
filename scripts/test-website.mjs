// Prove del sito che non richiedono un browser: ritratti, competizioni, palestra di casa, statistiche degli avversari.
// Uso:  node --test scripts/test-website.mjs      Nessuna rete; legge i file del repository e non ne scrive nessuno.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {FILE, componi, rilevate} from '../kit/strumenti/genera-avversari.mjs';
import {inquadra, leggi, riquadro, ritratti} from '../kit/strumenti/ritratti.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), J = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8').replace(/^\uFEFF/, ''));
const semplice = v => JSON.parse(JSON.stringify(v)), export_ = J('sports/v1/current.json'), base = 'sports/v1/releases/' + export_.releaseId;
const partite = export_.allowedSeasonIds.flatMap(s => J(`${base}/seasons/${s}/schedule.json`).games);
const K = (() => {
  const document = {currentScript: {src: 'https://www.brewersbasketball.it/kit/kit.js', dataset: {}}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => []}, c = vm.createContext({document, URL, URLSearchParams, console, setTimeout});
  c.window = c; for (const f of ['ServerCode/content-safety.js', 'kit/kit.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, {filename: f}); return c.Kit;
})();

/* ---------- ritratti ---------- */
const dati = leggi(root), senzaCorrezioni = {...dati, correzioni: {}}, misurate = Object.entries(dati.misure).filter(([s]) => fs.existsSync(path.join(root, s)));
const impronta = s => createHash('sha256').update(fs.readFileSync(path.join(root, s))).digest('hex');
test('ritratti: ogni foto usata dal sito ha una misura, presa su quella precisa foto', () => {
  for (const s of ritratti(root)) assert.equal(inquadra(senzaCorrezioni, s, impronta(s), dati.misure[s]?.foto).avviso, undefined, s);
});
test('ritratti: proporzioni uguali per tutti, testa intera, occhi sulla stessa linea', () => {
  const c = dati.composizione;
  for (const [s, m] of misurate) {
    const r = riquadro(m, c), [W, H] = m.foto; assert(Math.abs(r.h / r.w - c.altezza / c.larghezza) < .01, s + ': deformata');
    assert(r.y < m.testa && r.y + r.h > m.mento && r.y + r.h <= H, s + ': testa o busto tagliati');
    assert(Math.abs((m.occhi[1] - r.y) / r.h - c.occhi) < .055, s + ': occhi fuori linea'); assert(Math.abs(r.w / m.volto - c.larghezza) / c.larghezza < .12, s + ': volto di misura diversa');
    for (const [lato, fuori] of [['sinistra', r.x < 0], ['destra', r.x + r.w > W], ['alto', r.y < 0]]) assert(!fuori || m.fondale.includes(lato), `${s}: esce a ${lato} dove il fondale non è uniforme`);
  }
});
test('ritratti: le correzioni a mano valgono, quelle sbagliate no, una foto cambiata torna intera', () => {
  const m = {impronta: 'a', foto: [1000, 1500], volto: 200, occhi: [500, 400], testa: 280, mento: 520, sagoma: [200, 800], fondale: ['alto', 'sinistra', 'destra']}, d = k => ({composizione: dati.composizione, correzioni: k ? {x: k} : {}, misure: {x: m}}), prova = k => inquadra(d(k), 'x', 'a', [1000, 1500]);
  const r = prova().riquadro, piu = prova({scala: 1.1}).riquadro, spostata = prova({destra: 5, basso: 4}).riquadro;
  assert(Math.abs(piu.w * 1.1 - r.w) < 6); assert(Math.abs(r.x - spostata.x - .05 * r.w) < 4); assert(Math.abs(r.y - spostata.y - .04 * r.h) < 4);
  assert.deepEqual(prova({originale: true}), {}); assert.deepEqual(prova({scala: 9}).riquadro, r); assert.match(prova({scala: 9}).avviso, /fuori misura/);
  assert.deepEqual(inquadra(d(), 'x', 'b', [1000, 1500]), {avviso: 'è cambiata dopo la misura'}); assert.deepEqual(inquadra(d(), 'y', 'a', [1000, 1500]), {avviso: 'non è ancora misurata'}); assert.deepEqual(inquadra(null, 'x', 'a', [1000, 1500]), {});
});

/* ---------- competizioni ---------- */
test('competizioni: decidono i due campi ufficiali, mai il nome dell’avversario o il risultato', () => {
  for (const [x, atteso] of [[{competitionGroup: 'Coppa Arcobaleno', roundLabel: '32simi'}, 'Coppa'], [{competitionGroup: null, roundLabel: 'Trentaduesimi di coppa'}, 'Coppa'], [{competitionGroup: 'COPPA ITALIA', roundLabel: '1'}, 'Coppa'],
    [{competitionGroup: 'NBUisp Mid-West', roundLabel: '7'}, 'Campionato'], [{competitionGroup: null, roundLabel: 'Playoff gara 1'}, 'Campionato'], [{competitionGroup: null, roundLabel: 'Finale'}, 'Campionato'], [{opponent: 'Coppa Team'}, ''], [{competitionGroup: null, roundLabel: null}, '']]) assert.equal(K.competizione(x), atteso, JSON.stringify(x));
  for (const x of partite) assert.equal(K.competizione(x), /coppa/i.test(`${x.competitionGroup} ${x.roundLabel}`) ? 'Coppa' : 'Campionato', x.gameId);
});
test('competizioni: una sconfitta in Coppa non entra nel bilancio del campionato', () => {
  const g = (b, o, r) => ({roundLabel: r, result: {brewers: b, opponent: o}}), lega = [g(60, 50, '1'), g(70, 60, '2'), g(40, 50, '3'), g(50, 50, '4')], coppa = [g(30, 60, 'Ottavi di coppa')];
  assert.deepEqual(semplice(K.bilanci([...lega, ...coppa])), ['2 vinte, 1 persa, 1 pareggiata in campionato', '1 persa in coppa']); assert.deepEqual(semplice(K.bilanci(lega)), ['2 vinte, 1 persa, 1 pareggiata']);
  assert.deepEqual(semplice(K.bilanci(coppa)), ['1 persa in coppa']); assert.deepEqual(semplice(K.bilanci([g(60, 50, null)])), ['1 vinta']); assert.deepEqual(semplice(K.bilanci([])), []);
});

/* ---------- palestra di casa ---------- */
test('palestra di casa: PalaPertini diventa PalaBrewers dal 2026/27, e solo quella', () => {
  const casa = {name: 'PalaBrewers', mapsUrl: 'https://maps.app.goo.gl/939WWCAd5C2aFDgE9'};
  for (const nome of ['PalaPertini', 'Pala Pertini', 'PALAPERTINI', 'PalaPertini - Brewers Basket ASD', 'PalaPertini, Cologno Monzese', 'PalaBrewers']) for (const s of ['2026-27', '2027-28', '2031-32']) assert.deepEqual(semplice(K.luogo({name: nome, mapsUrl: 'https://maps.app.goo.gl/altro'}, s)), casa, nome);
  for (const [v, s] of [[{name: 'PalaPertini', mapsUrl: null}, '2025-26'], [{name: 'PalaGorki', mapsUrl: 'https://x.it'}, '2026-27'], [{name: 'Palestra Pertini', mapsUrl: null}, '2026-27'], [null, '2026-27'], [{name: null}, '2026-27']]) assert.equal(K.luogo(v, s), v);
});
test('palestra di casa: l’appuntamento in agenda ha nome pubblico e mappa', () => {
  const testo = K.ics([{gameId: 'g', date: '2027-01-14', time: '21:35', opponent: 'Prova', roundLabel: '10', venue: K.luogo({name: 'PalaPertini', mapsUrl: null}, '2026-27')}]);
  assert.match(testo, /\r\nLOCATION:PalaBrewers\r\n/); assert.match(testo, /Mappa: https:\/\/maps\.app\.goo\.gl\/939WWCAd5C2aFDgE9/); assert.doesNotMatch(testo, /Pertini/);
});

/* ---------- versione di script e stili ---------- */
test('pagine: chiedono gli script e gli stili di kit, e il contratto dei dati, con lo stesso numero di versione', () => {
  const numeri = new Set(); for (const f of fs.readdirSync(root).filter(f => f.endsWith('.html'))) for (const [, file, v] of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/(?:src|href)="(?:\.\/)?(kit\/[\w-]+\.(?:js|css)|ServerCode\/sports\/contract\.js)([^"]*)"/g)) { assert.match(v, /^\?v=[\w.]+$/, `${f}: ${file}`); numeri.add(v); }
  numeri.add(fs.readFileSync(path.join(root, 'kit/cerca.js'), 'utf8').match(/'ServerCode\/sports\/contract\.js([^']*)'/)[1]);
  assert.equal(numeri.size, 1, `numeri diversi: ${[...numeri].join(' ')}`);
});

test('script di pagina: le funzioni aggiunte a kit.js nella 2.0.1 hanno un ripiego, per chi ha ancora in memoria il kit.js di prima', () => {
  for (const f of fs.readdirSync(path.join(root, 'kit')).filter(f => f.endsWith('.js') && f !== 'kit.js')) {
    const testo = fs.readFileSync(path.join(root, 'kit', f), 'utf8'), ripieghi = testo.match(/const K = \{(.*?), \.\.\.Kit\}/)?.[1] || '';
    for (const nome of ['bilanci', 'perCompetizione', 'competizione', 'coppa', 'luogo']) if (new RegExp(`\\bK\\.${nome}\\b(?!\\?\\.)`).test(testo)) assert.match(ripieghi, new RegExp(`\\b${nome}: `), `kit/${f}: K.${nome}`);
  }
});

/* ---------- statistiche degli avversari ---------- */
test('avversari: il file è quello che lo strumento ricava dall’archivio, e torna con i risultati ufficiali', () => {
  assert.equal(fs.readFileSync(path.join(root, FILE), 'utf8'), componi(root).testo, `${FILE} va rigenerato: node kit/strumenti/genera-avversari.mjs`);
  for (const [id, p] of Object.entries(J(FILE).partite)) {
    const x = partite.find(g => g.gameId === id), s = p.stats; assert(x, id); assert.equal(p.data, x.date); assert.equal(s.pts, x.result.opponent, id); assert.equal(s.pts, 2 * s.twoMade + 3 * s.tpm + s.ftm, id);
    for (const [fatti, tentati] of [['twoMade', 'twoAttempted'], ['tpm', 'tpa'], ['ftm', 'fta']]) assert(s[tentati] === null || s[tentati] >= s[fatti], id); if (s.reb !== null) assert.equal(s.reb, s.oreb + s.dreb, id);
  }
});
test('avversari: mai rilevato e zero vero restano due cose diverse', () => {
  const s = {pts: 9, fgm: 4, fga: 20, tpm: 1, tpa: 8, ftm: 0, fta: 2, oreb: 4, dreb: 11, ast: 3, stl: 0, blk: 0, to: 5, foul: 7}, zero = {oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, to: 0, foul: 0};
  const tutto = rilevate(s), tiri = rilevate({...s, ...zero}), canestri = rilevate({...s, ...zero, fga: 4, tpa: 1, fta: 0});
  assert.deepEqual([tutto.blk, tutto.stl, tutto.reb, tutto.twoAttempted], [0, 0, 15, 12]); assert.deepEqual([tiri.blk, tiri.reb, tiri.foul, tiri.twoAttempted], [null, null, null, 12]); assert.deepEqual([canestri.twoMade, canestri.twoAttempted, canestri.fta, canestri.ast], [3, null, null, null]);
  assert.equal(rilevate({...s, pts: 0}), null); assert.throws(() => rilevate({...s, pts: 10}));
});
