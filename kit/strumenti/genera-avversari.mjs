/* Statistiche di squadra degli avversari per lo scontrino della partita.

   Dal 2026/27 le pubblica l'export di Brewers Hub (opponentTeam). Per le stagioni precedenti stanno nell'archivio del sito
   (partite/Stagione_*): questo comando aggancia ogni tabellino d'archivio alla sua partita ufficiale e scrive kit/avversari.json.

     node kit/strumenti/genera-avversari.mjs              riscrive il file
     node kit/strumenti/genera-avversari.mjs --verifica   controlla e basta: 0 aggiornato, 1 da rigenerare

   Nessuna partita è scritta a mano. L'aggancio lo provano i numeri: stessa stagione, stesso punteggio delle due squadre, almeno 13 delle
   14 voci di squadra dei Brewers uguali a quelle ufficiali, un solo tabellino per partita e una sola partita per tabellino.

   L'archivio scrive zero anche quando il dato non è mai stato preso. Qui diventa null, e uno 0 resta uno zero vero:
   – zero punti: dell'avversario non si è rilevato niente, e la partita non entra nel file;
   – rimbalzi, assist, recuperi, stoppate, palle perse e falli tutti a zero: si sono rilevati soltanto i tiri;
   – due, tre e liberi tutti al cento per cento: si sono contati i canestri, non i tentativi. */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath, pathToFileURL} from 'node:url';

export const FILE = 'kit/avversari.json';
const VOCI = {fg: ['fgm', 'fga'], '3pt': ['tpm', 'tpa'], ft: ['ftm', 'fta']}, CONTATE = {oreb: 'oreb', dreb: 'dreb', asst: 'ast', stl: 'stl', blk: 'blk', to: 'to', foul: 'foul'};

/** La riga di una squadra nell'archivio, con i nomi dell'export. null se non è una riga di numeri. */
export function riga(r) {
  const s = {};
  for (const [k, [f, t]] of Object.entries(VOCI)) { const m = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(String(r?.[k] ?? '')); if (!m) return null; s[f] = +m[1]; s[t] = +m[2]; }
  for (const [k, n] of [['pts', 'pts'], ...Object.entries(CONTATE)]) { if (!Number.isInteger(r[k]) || r[k] < 0) return null; s[n] = r[k]; }
  return s;
}

/** Le statistiche dell'avversario con i dati mai rilevati a null. null se non ce ne sono. */
export function rilevate(s) {
  if (!s || !s.pts) return null;
  if (s.pts !== 2 * s.fgm + s.tpm + s.ftm || s.tpm > s.fgm || s.fgm > s.fga || s.tpm > s.tpa || s.ftm > s.fta) throw Error('i tiri dell’avversario non tornano con i suoi punti');
  const soloCanestri = s.fgm === s.fga && s.tpm === s.tpa && s.ftm === s.fta, soloTiri = Object.values(CONTATE).every(k => s[k] === 0), tenta = v => soloCanestri ? null : v, conta = v => soloTiri ? null : v;
  return {pts: s.pts, twoMade: s.fgm - s.tpm, twoAttempted: tenta(s.fga - s.tpa), tpm: s.tpm, tpa: tenta(s.tpa), ftm: s.ftm, fta: tenta(s.fta),
    reb: conta(s.oreb + s.dreb), oreb: conta(s.oreb), dreb: conta(s.dreb), ast: conta(s.ast), stl: conta(s.stl), blk: conta(s.blk), to: conta(s.to), foul: conta(s.foul)};
}

const leggi = f => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));

export function componi(root) {
  const {releaseId} = leggi(path.join(root, 'sports/v1/current.json')), base = path.join(root, 'sports/v1/releases', releaseId), partite = {}, senza = [];
  for (const cartella of fs.readdirSync(path.join(root, 'partite')).filter(c => /^Stagione_\d{4}_\d{2}$/.test(c)).sort()) {
    const stagione = cartella.slice(9).replace('_', '-'), calendario = path.join(base, 'seasons', stagione, 'schedule.json');
    const ufficiali = fs.existsSync(calendario) ? leggi(calendario).games.filter(x => x.result && x.boxScoreAvailable).map(x => ({x, noi: leggi(path.join(base, 'games', x.gameId + '.json')).team.stats})) : [];
    for (const nome of fs.readdirSync(path.join(root, 'partite', cartella)).filter(n => /^\d{8}.*\.json$/.test(n)).sort()) {
      const fonte = `partite/${cartella}/${nome}`, byte = fs.readFileSync(path.join(root, fonte)), tabellino = leggi(path.join(root, fonte));
      const squadre = (Array.isArray(tabellino) ? tabellino : []).filter(r => r && typeof r === 'object' && typeof r.Number !== 'number'), nostra = squadre.find(r => /brewers/i.test(r['Player ID'] || '')), noi = riga(nostra);
      let loro; try { loro = rilevate(squadre.filter(r => r !== nostra).map(riga).find(Boolean)); } catch (e) { throw Error(`${fonte}: ${e.message}`); }
      if (!loro || !noi) { senza.push(fonte); continue; }
      const uguali = q => Object.keys(noi).filter(k => noi[k] === q[k]).length, chi = ufficiali.filter(({x, noi: q}) => x.result.brewers === noi.pts && x.result.opponent === loro.pts && uguali(q) >= Object.keys(noi).length - 1);
      if (chi.length !== 1) throw Error(`${fonte}: ${chi.length ? 'più partite ufficiali possibili' : 'nessuna partita ufficiale con questi numeri'}`);
      const {x} = chi[0]; if (partite[x.gameId]) throw Error(`${fonte}: la partita è già di ${partite[x.gameId].fonte}`);
      partite[x.gameId] = {data: x.date, fonte, sha256: createHash('sha256').update(byte).digest('hex'), stats: loro};
    }
  }
  const righe = Object.entries(partite).sort(([, a], [, b]) => a.data.localeCompare(b.data)).map(([id, p]) => `  ${JSON.stringify(id)}: ${JSON.stringify(p)}`);
  return {testo: `{"schemaVersion": 1, "partite": {\n${righe.join(',\n')}\n}}\n`, partite, senza};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), dove = path.join(root, FILE), {testo, partite, senza} = componi(root);
  const stato = `${Object.keys(partite).length} partite con i dati dell’avversario, ${senza.length} tabellini d’archivio senza`;
  if (fs.existsSync(dove) && fs.readFileSync(dove, 'utf8') === testo) console.log(stato + ': tutto aggiornato');
  else if (process.argv.includes('--verifica')) { console.error(FILE + ' va rigenerato: node kit/strumenti/genera-avversari.mjs'); process.exitCode = 1; }
  else { fs.writeFileSync(dove, testo); console.log(stato + ': scritto ' + FILE); }
}
