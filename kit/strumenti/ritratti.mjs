// Inquadratura comune dei ritratti dei giocatori: volti della stessa misura, occhi sulla stessa linea, stesso formato.
// Le foto originali non si toccano. Da qui esce solo il riquadro che genera-media.mjs ritaglia per le versioni leggere:
// si sposta e si ridimensiona in proporzione, mai una deformazione o un ritocco. Chi è più alto o più robusto resta tale.
// Uso:  node kit/strumenti/ritratti.mjs                    misura le foto nuove, rigenera le versioni leggere, prepara la tavola
//       node kit/strumenti/ritratti.mjs --tavola x.html    prepara solo la tavola prima/dopo (da tenere fuori dal sito)
//       node kit/strumenti/ritratti.mjs --verifica         non scrive nulla: esce con 1 se una foto non ha misure aggiornate
// Dati, in roster/images/inquadrature.json:
//   composizione  la regola uguale per tutti. L'unità è il volto (dalla fronte al mento): larghezza e altezza del riquadro in volti,
//                 occhi = altezza della linea degli occhi, asse = quanto conta il volto (1) rispetto alla figura intera (0) nel centrare
//   correzioni    ritocchi a mano, foto per foto. Nessun programma li cancella, nemmeno rimisurando:
//                 "roster/images/new_x.jpg": {"scala": 1.05, "destra": 2, "basso": -1, "motivo": "..."}  scala > 1 ingrandisce il
//                 giocatore; destra e basso lo spostano, in centesimi del riquadro. {"originale": true} lascia la foto com'è
//   misure        le scrive misura-ritratti.py. Valgono solo per quella precisa foto: se cambia, si torna alla foto intera
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

export const DATI = 'roster/images/inquadrature.json';
const tra = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

// null se il file non c'è (si usano le foto intere); errore se c'è ma non è leggibile: meglio fermarsi che rifare tutte le foto.
export function leggi(root) {
  const f = path.join(root, DATI); if (!existsSync(f)) return null;
  const d = JSON.parse(readFileSync(f, 'utf8').replace(/^\uFEFF/, '')), c = d?.composizione;
  if (!c || !tra(c.larghezza, 1, 12) || !tra(c.altezza, 1, 16) || !tra(c.occhi, .05, .7) || !tra(c.asse, 0, 1)) throw Error('"composizione" mancante o fuori misura');
  return {composizione: c, correzioni: d.correzioni || {}, misure: d.misure || {}};
}

const valide = m => Array.isArray(m?.foto) && m.foto.length === 2 && m.foto.every(n => Number.isInteger(n) && n > 0) && tra(m.volto, 8, 1e5) && Array.isArray(m.fondale) && ['occhi', 'sagoma'].every(k => Array.isArray(m[k]) && m[k].length === 2 && m[k].every(n => tra(n, -1e5, 1e5)));
const corretta = k => (k.scala === undefined || tra(k.scala, .5, 2)) && ['destra', 'basso'].every(n => k[n] === undefined || tra(k[n], -40, 40));

// Il riquadro, in pixel dell'originale. Può uscire dalla foto solo dove il fondale è uniforme (m.fondale): lì lo si prolunga.
// In basso non esce mai, perché c'è il corpo: se il busto è corto il giocatore scende un poco, poi si stringe l'inquadratura.
export function riquadro(m, c, k = {}) {
  const [W, H] = m.foto, [ox, oy] = m.occhi, forma = c.altezza / c.larghezza, pari = n => 2 * Math.round(n / 2), DISCESA = .05;
  const linea = c.occhi + (k.basso || 0) / 100, asse = c.asse * ox + (1 - c.asse) * (m.sagoma[0] + m.sagoma[1]) / 2;
  let w = c.larghezza * m.volto / (k.scala || 1);
  w = Math.min(w, (H - oy) / (1 - Math.min(.9, linea + DISCESA)) / forma);
  const lati = m.fondale.includes('sinistra') && m.fondale.includes('destra'), alto = m.fondale.includes('alto');
  w = 4 * Math.round(w / 4); while (w > 8 && (!lati && w > W || !alto && pari(w * forma) > H)) w -= 4;
  const h = pari(w * forma); let x = pari(asse - w / 2 - (k.destra || 0) / 100 * w), y = pari(oy - linea * h);
  if (y + h > H) y = 2 * Math.floor((H - h) / 2);
  if (y < 0 && !alto) y = 0;
  if (x + w > W && !m.fondale.includes('destra')) x = 2 * Math.floor((W - w) / 2);
  if (x < 0 && !m.fondale.includes('sinistra')) x = 0;
  return {x, y, w, h};
}

// Riquadro di una foto, o la ragione per cui resta intera. impronta e dimensioni sono quelle del file di adesso.
export function inquadra(dati, src, impronta, dimensioni) {
  if (!dati) return {};
  const m = dati.misure[src], k = dati.correzioni[src];
  if (k?.originale === true) return {};
  if (!m) return {avviso: 'non è ancora misurata'};
  if (m.impronta !== impronta) return {avviso: 'è cambiata dopo la misura'};
  if (!valide(m) || String(m.foto) !== String(dimensioni)) return {avviso: 'ha misure non valide'};
  if (k && !corretta(k)) return {riquadro: riquadro(m, dati.composizione), avviso: 'ha una correzione fuori misura, che viene ignorata'};
  return {riquadro: riquadro(m, dati.composizione, k)};
}

// Filtro ffmpeg del riquadro. Dove esce dalla foto si prolunga il fondale ripetendo l'ultima riga di pixel.
export function filtro(r, [W, H]) {
  const s = Math.max(0, -r.x), a = Math.max(0, -r.y), d = Math.max(0, r.x + r.w - W), b = Math.max(0, r.y + r.h - H);
  return `${s || a || d || b ? `format=gbrp|gbrap,pad=${W + s + d}:${H + a + b}:${s}:${a},fillborders=${s}:${d}:${a}:${b}:smear,` : ''}crop=${r.w}:${r.h}:${r.x + s}:${r.y + a},`;
}

// Le foto dei giocatori usate dal sito: quelle del Media Day (new_*) e qualunque altra scritta nei file del roster.
export function ritratti(root) {
  const c = path.join(root, 'roster/images'), tutte = new Set((existsSync(c) ? readdirSync(c) : []).filter(f => /^new_.*\.jpe?g$/i.test(f)).map(f => 'roster/images/' + f));
  for (const f of ['roster/multiseason/identities.json', 'roster/brewers_roster.json'].map(f => path.join(root, f)).filter(existsSync))
    for (const [, src] of readFileSync(f, 'utf8').matchAll(/"[./]*(roster\/images\/[^"\\]+\.(?:jpe?g|png))"/gi)) if (existsSync(path.join(root, src))) tutte.add(src);
  return [...tutte].sort();
}

function tavola(root, uscita) {
  const d = leggi(root), h = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), url = f => pathToFileURL(path.join(root, f)).href, nome = s => path.basename(s).replace(/^new_|\.[^.]+$/g, '').replace(/_/g, ' ');
  const mappa = JSON.parse(/const mappa = (\{.*\});/.exec(readFileSync(path.join(root, 'kit/media.js'), 'utf8'))[1]);
  const voci = ritratti(root).map(src => {
    const m = d?.misure[src], k = d?.correzioni[src], e = inquadra(d, src, createHash('sha256').update(readFileSync(path.join(root, src))).digest('hex'), m?.foto), r = e.riquadro;
    const note = [e.avviso && 'La foto ' + e.avviso, k && 'Correzione a mano' + (k.motivo ? ': ' + k.motivo : ''), ...(m?.note || []), r && Math.abs((m.occhi[1] - r.y) / r.h - d.composizione.occhi - (k?.basso || 0) / 100) > .004 && 'Busto corto: gli occhi scendono', r && r.w < 560 && `Foto piccola: ${r.w} pixel utili`].filter(Boolean);
    return `<figure><div class="coppia"><span><img src="${h(url(src))}" alt=""></span><span><img src="${h(url(mappa[src]?.v?.at(-1)?.[1] || src))}" alt=""></span></div><figcaption>${h(nome(src))}${note.map(n => `<small>${h(n)}</small>`).join('')}</figcaption></figure>`;
  });
  writeFileSync(uscita, `<!doctype html><html lang="it"><meta charset="utf-8"><title>Ritratti: prima e dopo</title><style>body{margin:0;padding:24px;background:#0f0d0c;color:#f4f4f2;font:15px/1.4 system-ui,sans-serif}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:26px 20px}figure{margin:0}.coppia{display:grid;grid-template-columns:1fr 1fr;gap:4px}.coppia span{position:relative;display:block;aspect-ratio:2/3;overflow:hidden;background:#000}.coppia img{width:100%;height:100%;object-fit:cover;object-position:50% 0;display:block}body.guide .coppia span::after{content:"";position:absolute;inset:${(d?.composizione.occhi || .27) * 100}% 0 auto;border-top:1px solid #2fb8d8}figcaption{padding:6px 0;text-transform:capitalize}small{display:block;color:#f0a51f;text-transform:none}h1{font-size:22px;margin:0 0 4px}p{margin:0 0 22px;color:#b9b4b0}</style><body class="guide"><h1>Ritratti: a sinistra la foto originale, a destra l’inquadratura comune</h1><p>La linea azzurra è l’altezza degli occhi. <label><input type="checkbox" checked onchange="document.body.classList.toggle('guide',this.checked)"> mostra la linea</label></p><main>${voci.join('')}</main></body></html>\n`);
  console.log(`Tavola di ${voci.length} ritratti: ${uscita}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const qui = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(qui, '../..'), i = process.argv.indexOf('--tavola'), esegui = (cmd, args) => spawnSync(cmd, args, {stdio: 'inherit', cwd: root}).status;
  if (i > 0) tavola(root, path.resolve(process.argv[i + 1] || 'tavola-ritratti.html'));
  else {
    const python = ['python3', 'python', 'py'].find(p => spawnSync(p, ['-c', 'import sys; sys.exit(sys.version_info < (3, 10))']).status === 0);
    if (!python) { console.log('Per misurare i ritratti serve Python 3.10 o più recente.'); process.exit(2); }
    const misura = esegui(python, [path.join(qui, 'misura-ritratti.py'), ...process.argv.slice(2)]); if (misura !== 0 || process.argv.includes('--verifica')) process.exit(misura ?? 2);
    const foto = esegui(process.execPath, [path.join(qui, 'genera-media.mjs')]); if (foto !== 0 && foto !== 3) process.exit(foto ?? 2);
    tavola(root, path.join(tmpdir(), 'tavola-ritratti.html'));
  }
}
