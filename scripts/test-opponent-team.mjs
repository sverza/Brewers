// Statistiche di squadra dell'avversario nell'export sportivo (campo facoltativo «opponentTeam» di games/*.json).
// Uso:  node --test scripts/test-opponent-team.mjs      Nessuna rete; legge i file del repository e non ne scrive nessuno.
// Se fallisce la prima prova, questa copia del sito NON può leggere i dati già pubblicati: non va messa online.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), leggi = f => fs.readFileSync(path.join(root, f), 'utf8'), sha = s => createHash('sha256').update(s).digest('hex'), copia = v => JSON.parse(JSON.stringify(v));
const C = vm.runInNewContext(leggi('ServerCode/sports/contract.js') + '\nBrewersSports;');
const current = JSON.parse(leggi('sports/v1/current.json')), files = {'sports/v1/current.json': leggi('sports/v1/current.json')};
for (const {path: f} of current.files) files[f] = leggi(f);
const {releaseId, generatedAt, files: indice, ...testata} = current, documenti = Object.fromEntries(indice.map(({path: f}) => { const {schemaVersion, releaseId, ...d} = JSON.parse(files[f]); return [f.split('/').slice(4).join('/'), d]; }));
const partite = current.allowedSeasonIds.flatMap(s => documenti[`seasons/${s}/schedule.json`].games).filter(x => x.result && x.boxScoreAvailable), box = (d, x) => d[`games/${x.gameId}.json`];

// Una riga di prova che torna con il risultato: triple, liberi e tiri da due ricavati dai punti. I numeri sono inventati e restano in memoria.
function riga(punti, cambi = {}) {
  const tpm = Math.floor(punti / 9), ftm = (punti - 3 * tpm) % 2 + 4, fgm = (punti - 3 * tpm - ftm) / 2 + tpm;
  const r = {pts: punti, min: null, oreb: 9, dreb: 24, ast: 8, stl: 7, blk: 0, foul: 18, to: 15, fgm, fga: fgm + 35, tpm, tpa: tpm + 14, ftm, fta: ftm + 6, ...cambi}, meno = (a, b) => a === null || b === null ? null : a - b;
  const stats = {...r, reb: r.oreb === null || r.dreb === null ? null : r.oreb + r.dreb, twoMade: meno(r.fgm, r.tpm), twoAttempted: meno(r.fga, r.tpa)};
  return {stats, coverage: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, v === null ? 'unknown' : 'known']))};
}
function pacchetto(modifica) { const documents = copia(documenti); modifica(documents); return copia(C.packageArtifact({...testata, documents}, sha, new Date(Date.parse(generatedAt) + 60000).toISOString())); }
const respinge = (modifica, codice) => assert.throws(() => C.validateArtifact(pacchetto(modifica), sha), e => C.errorCode(e) === codice, codice);
const una = partite.at(-1);

test('l’export già pubblicato è valido con il contratto di questa copia', () => {
  assert.equal(C.validateArtifact({format: 'brewers-public-sports-artifact-v1', current, files}, sha), true, 'questa copia non può leggere i dati pubblicati: non metterla online');
});
test('un export senza statistiche avversarie resta valido, come prima', () => {
  assert.equal(C.validateArtifact(pacchetto(d => partite.forEach(x => delete box(d, x).opponentTeam)), sha), true);
});
test('un export con le statistiche avversarie è valido: in casa, in trasferta, con i supplementari', () => {
  const nuovo = pacchetto(d => partite.forEach(x => { box(d, x).opponentTeam = riga(x.result.opponent); })); assert.equal(C.validateArtifact(nuovo, sha), true);
  assert(['home', 'away'].every(l => partite.some(x => x.homeAway === l))); assert(partite.some(x => box(documenti, x).periodScores?.length > 4));
});
test('dati parziali: un valore mai rilevato è null e «unknown», uno zero vero resta zero e «known»', () => {
  const senza = Object.fromEntries(['oreb', 'dreb', 'ast', 'stl', 'blk', 'foul', 'to'].map(k => [k, null]));
  assert.equal(C.validateArtifact(pacchetto(d => { box(d, una).opponentTeam = riga(una.result.opponent, senza); }), sha), true);
  assert.equal(C.validateArtifact(pacchetto(d => { box(d, una).opponentTeam = riga(una.result.opponent, {fga: null, tpa: null, fta: null}); }), sha), true);
  respinge(d => { const r = riga(una.result.opponent); r.coverage.blk = 'unknown'; box(d, una).opponentTeam = r; }, 'COVERAGE_SCHEMA');
  respinge(d => { const r = riga(una.result.opponent, senza); r.coverage.reb = 'known'; box(d, una).opponentTeam = r; }, 'COVERAGE_SCHEMA');
});
test('valori insoliti ma possibili non vengono respinti', () => {
  for (const cambi of [{oreb: 41}, {stl: 30, to: 2}, {ast: 0}, {foul: 0}, {fga: 140, tpa: 80}]) assert.equal(C.validateArtifact(pacchetto(d => { box(d, una).opponentTeam = riga(una.result.opponent, cambi); }), sha), true, JSON.stringify(cambi));
});
test('una riga che si contraddice viene respinta: punti, tiri, segnati e tentati', () => {
  respinge(d => { box(d, una).opponentTeam = riga(una.result.opponent + 1); }, 'OPPONENT_CONFLICT');
  respinge(d => { const r = riga(una.result.opponent); r.stats.ftm++; box(d, una).opponentTeam = r; }, 'OPPONENT_CONFLICT');
  respinge(d => { const r = riga(una.result.opponent); r.stats.fta = r.stats.ftm - 1; box(d, una).opponentTeam = r; }, 'OPPONENT_CONFLICT');
  respinge(d => { const r = riga(una.result.opponent); r.stats.twoAttempted = r.stats.twoMade - 1; box(d, una).opponentTeam = r; }, 'OPPONENT_CONFLICT');
  if (una.result.brewers !== una.result.opponent) respinge(d => { box(d, una).opponentTeam = riga(una.result.brewers); }, 'OPPONENT_CONFLICT'); // squadre scambiate
});
test('solo totali di squadra: nessun giocatore avversario, nessun campo privato, nessuna voce in più o in meno', () => {
  respinge(d => { box(d, una).opponentTeam = {...riga(una.result.opponent), players: []}; }, 'SCHEMA_KEYS');
  respinge(d => { box(d, una).opponentTeam = {...riga(una.result.opponent), playerId: 'x'}; }, 'SCHEMA_KEYS');
  respinge(d => { box(d, una).opponentTeam = null; }, 'SCHEMA_KEYS');
  respinge(d => { const r = riga(una.result.opponent); delete r.stats.reb; box(d, una).opponentTeam = r; }, 'METRIC_SCHEMA');
  respinge(d => { const r = riga(una.result.opponent); r.stats.plusMinus = 0; box(d, una).opponentTeam = r; }, 'SCHEMA_KEYS');
  respinge(d => { box(d, una).opponentStats = riga(una.result.opponent).stats; }, 'PRIVATE_FIELD');
});
test('totali, medie, classifiche e record si calcolano solo sui Brewers', () => {
  const nuovo = pacchetto(d => partite.forEach(x => { box(d, x).opponentTeam = riga(x.result.opponent); })), senzaId = t => { const {releaseId, ...d} = JSON.parse(t); return JSON.stringify(d); };
  for (const f of Object.keys(documenti).filter(f => !f.startsWith('games/'))) assert.equal(senzaId(nuovo.files[`sports/v1/releases/${nuovo.current.releaseId}/${f}`]), senzaId(files[`sports/v1/releases/${releaseId}/${f}`]), f);
  respinge(d => { box(d, una).opponentTeam = riga(una.result.opponent); d['all-time.json'].team.metrics.pts.total += una.result.opponent; }, 'AGGREGATE_SCHEMA');
});

// Independent RC4 regressions: the public contract must reject contradictory derived metrics
// even when all other file hashes and aggregates have been recomputed correctly.
test('la riga avversaria rispetta i derivati, i conteggi interi e il minutaggio sconosciuto', () => {
  for (const cambia of [s => s.reb++, s => s.fgm++, s => s.fga++, s => s.ast = 1.5, s => s.min = 1, s => s.oreb = null]) {
    respinge(d => { const r = riga(una.result.opponent); cambia(r.stats); r.coverage = Object.fromEntries(Object.entries(r.stats).map(([k, v]) => [k, v === null ? 'unknown' : 'known'])); box(d, una).opponentTeam = r; }, 'OPPONENT_CONFLICT');
  }
});
test('la selezione dei nuovi dati avversari inizia dalla stagione 2026/27', () => {
  const g = {season:'2025/26', source:'recorder', schemaVersion:1, players:[], opponentStats:{pts:50}};
  assert.equal(C.selectedGame(g).opponentStats, undefined);
  assert.equal(C.selectedGame({...g, season:'2026/27'}).opponentStats.pts, 50);
  assert.equal(C.selectedGame({...g, season:'2027/28'}).opponentStats.pts, 50);
});
