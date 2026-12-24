// Genera le versioni leggere (WebP) delle foto originali usate dal kit. Gli originali non vengono mai toccati.
// Uso:  node kit/strumenti/genera-media.mjs             aggiorna solo ciò che è cambiato (ffmpeg serve solo se c'è una foto da convertire)
//       node kit/strumenti/genera-media.mjs --verifica  non scrive nulla: esce con 1 se qualcosa non è aggiornato
// Il nome di ogni versione leggera contiene l'impronta dell'originale e della ricetta (taglia, ritaglio, qualità). Se la foto
// cambia, anche a parità di nome, la vecchia versione non corrisponde più a nulla: se ne crea una nuova, e se la conversione
// non riesce la pagina usa l'originale. Le date dei file non contano. Senza cambiamenti nessun file viene riscritto.
// Nel sito pubblicato lo esegue da solo .github/workflows/build-manifests.yml: "da convertire" e "da misurare", nelle risposte di
// --verifica, gli dicono se serve installare ffmpeg.
// Le copertine della stagione in corso restano fuori: le utility le pubblicano già leggere e con l'impronta nel nome. Unica
// eccezione: le vecchie copertine con una cornice piatta incorporata, di cui si ricava il solo riquadro della foto.
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {cpus} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {inflateSync} from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), verifica = process.argv.includes('--verifica');
const FROZEN_BEFORE = '20261001', FONTI = path.join(root, 'kit/media/fonti.json');
const sha = b => createHash('sha256').update(b).digest('hex'), memo = {}, unix = t => t.replace(/\r\n/g, '\n');
// Git può cambiare i fine riga dei file di testo tra Windows e Linux: un SVG è lo stesso in entrambi i casi.
const impronta = src => memo[src] ||= sha(/\.svg$/i.test(src) ? unix(readFileSync(path.join(root, src), 'utf8')) : readFileSync(path.join(root, src)));
// Ciò che si sa già di ogni originale: impronta h, misure d, ritaglio c. Vale solo finché l'impronta è la stessa.
const prima = existsSync(FONTI) ? JSON.parse(readFileSync(FONTI, 'utf8')) : {}, noto = src => prima[src]?.h === impronta(src) ? prima[src] : null;
const misura = f => { const v = (spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path.join(root, f)], {encoding: 'utf8'}).stdout || '').trim().split(',').slice(0, 2).map(Number); return v.length === 2 && v.every(x => x > 0) ? v : null; };

// Profilo colore dell'originale, se non è sRGB (le foto degli iPhone, per esempio, sono in Display P3). ffmpeg non lo riporta nel
// WebP e i colori risulterebbero più spenti: lo si copia così com'è. Un originale CMYK non si converte: resta la foto originale.
function profilo(src) {
  const b = readFileSync(path.join(root, src)); let icc = null;
  if (b[0] === 0xff && b[1] === 0xd8) {
    const parti = []; for (let i = 2; i + 4 < b.length && b[i] === 0xff && b[i + 1] !== 0xda; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] === 0xe2 && b.toString('latin1', i + 4, i + 15) === 'ICC_PROFILE') parti[b[i + 16]] = b.subarray(i + 18, i + 2 + b.readUInt16BE(i + 2));
    icc = Buffer.concat(parti.filter(Boolean));
  } else if (b.toString('latin1', 1, 4) === 'PNG') {
    for (let i = 8; i + 8 < b.length; i += 12 + b.readUInt32BE(i)) { const tipo = b.toString('latin1', i + 4, i + 8); if (tipo === 'IDAT') break; if (tipo === 'iCCP') { const d = b.subarray(i + 8, i + 8 + b.readUInt32BE(i)); icc = inflateSync(d.subarray(d.indexOf(0) + 2)); } }
  }
  if (!icc || icc.length < 132 || icc.toString('latin1', 16, 20) === 'GRAY') return null;
  if (icc.toString('latin1', 16, 20) !== 'RGB ') return 'non RGB';
  for (let k = 0; k < icc.readUInt32BE(128); k++) { const o = 132 + 12 * k; if (icc.toString('latin1', o, o + 4) === 'rXYZ') { const v = icc.readUInt32BE(o + 4), [x, y] = [8, 12].map(n => icc.readInt32BE(v + n) / 65536); if (Math.abs(x - .436) < .01 && Math.abs(y - .2225) < .01) return null; } }
  return icc;
}
// Aggiunge il profilo a un WebP: intestazione estesa (VP8X), poi il profilo, poi l'immagine com'era.
function conProfilo(webp, icc) {
  const pezzi = []; for (let i = 12; i + 8 <= webp.length; i += 8 + webp.readUInt32LE(i + 4) + webp.readUInt32LE(i + 4) % 2) pezzi.push([webp.toString('latin1', i, i + 4), webp.subarray(i + 8, i + 8 + webp.readUInt32LE(i + 4))]);
  let x = pezzi.find(p => p[0] === 'VP8X')?.[1]; const v = pezzi.find(p => p[0] === 'VP8 ')?.[1]; if (!x) { x = Buffer.alloc(10); x.writeUIntLE((v.readUInt16LE(6) & 0x3fff) - 1, 4, 3); x.writeUIntLE((v.readUInt16LE(8) & 0x3fff) - 1, 7, 3); }
  x = Buffer.from(x); x[0] |= 0x20; const testo = s => Buffer.from(s, 'latin1'), num = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
  const corpo = Buffer.concat([['VP8X', x], ['ICCP', icc], ...pezzi.filter(p => p[0] !== 'VP8X')].flatMap(([n, d]) => [testo(n), num(d.length), d, Buffer.alloc(d.length % 2)])); return Buffer.concat([testo('RIFF'), num(corpo.length + 4), testo('WEBP'), corpo]);
}

// Riquadro interno di una copertina con cornice a tinta unita, o null.
function cornice(src) {
  const gia = noto(src); if (gia?.d) return gia.c || null;
  const file = path.join(root, src), dim = misura(src); if (!dim) return null; const [w, h] = dim;
  const d = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {maxBuffer: 1 << 28}).stdout;
  if (!d || d.length < w * h * 3) return null;
  const diverso = (x, y) => { const o = (y * w + x) * 3; return Math.abs(d[o] - d[0]) + Math.abs(d[o + 1] - d[1]) + Math.abs(d[o + 2] - d[2]) > 40; };
  const conta = (n, f) => { let c = 0; for (let k = 0; k < n; k += 6) c += f(k); return c; };
  const xs = [], ys = []; for (let x = 0; x < w; x++) if (conta(h, y => diverso(x, y)) > 10) xs.push(x); for (let y = 0; y < h; y++) if (conta(w, x => diverso(x, y)) > 12) ys.push(y);
  if (!xs.length || !ys.length) return null; const r = {x: xs[0] + 1, y: ys[0] + 1, w: xs.at(-1) - xs[0] - 2, h: ys.at(-1) - ys[0] - 2};
  return r.w < w * .75 && r.h < h * .75 ? r : null;
}
// Copertine verticali: altezza (in %) del punto da tenere quando il riquadro è largo. Senza indicazione vale 40, a metà figura:
// per una copertina nuova che taglia le teste basta aggiungere qui il suo nome.
const FUOCO = {'202412109_VSVimodroneSport.jpg': 82, '20250110_@NewSCMonza2015.jpg': 46, '20250312_@MacherioBlacks.jpg': 63, '20250329_@FortitudoCeriano.jpg': 56, '20250414_VSPioXISperanza.jpg': 48, '20250510_VSFortitudoCeriano.jpg': 54,
  '20250517_@FortitudoCeriano.jpg': 38, '20251109_DIDO.jpeg': 58, '20260201_vsDidoSport.jpg': 57, '20260427_@A.S.Monza.jpg': 2, '20260610_VS_LaudenseBasket.jpg': 38, 'cover-g_ba9dc91c536463b66f89c14a-1416ad3787a9.webp': 2};
const jobs = new Map();               // sorgente -> [{taglia, larghezza, q}]
const soloMisura = [], nonRgb = [];
const clean = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
const nomeLeggero = (src, group, w, ricetta) => `kit/media/${group}/${clean(path.basename(src).replace(/\.[^.]+$/, ''))}-${w}-${sha(impronta(src) + '|' + ricetta).slice(0, 10)}.webp`;
const qualita = w => w <= 640 ? '74' : '78';
const add = (src, group, sizes, extra = {}) => {
  if (!existsSync(path.join(root, src)) || jobs.has(src)) return;
  const icc = profilo(src); if (icc === 'non RGB') { nonRgb.push(src); return; }
  jobs.set(src, sizes.map(w => ({w, icc, out: nomeLeggero(src, group, w, [w, qualita(w), !!extra.alpha, Object.values(extra.ritaglio || {}), ...(icc ? ['profilo'] : [])].join('|')), ...extra})));
};

for (const f of readdirSync(path.join(root, 'roster/images')))
  if (/^new_.*\.jpe?g$/i.test(f)) add('roster/images/' + f, 'roster', [360, 760]);
// una foto nuova può chiamarsi in qualsiasi modo: vale ciò che scrivono i file del roster
for (const f of ['roster/multiseason/identities.json', 'roster/brewers_roster.json'].filter(f => existsSync(path.join(root, f))))
  for (const [, src] of readFileSync(path.join(root, f), 'utf8').matchAll(/"[./]*(roster\/images\/[^"\\]+\.(?:jpe?g|png))"/gi)) add(src, 'roster', [360, 760], {alpha: /png$/i.test(src)});
// foto delle biografie: gli originali arrivano a 12 MB l'uno
for (const f of readdirSync(path.join(root, 'roster/stats'))) {
  if (!f.endsWith('.json')) continue;
  const j = JSON.parse(readFileSync(path.join(root, 'roster/stats', f), 'utf8').replace(/^\uFEFF/, ''));
  if (typeof j.immagine === 'string') add(j.immagine.replace(/^(\.{0,2}\/)+/, ''), 'bio', [800, 1600]);
}
add('images/new_bg_sfondo_26.png', 'foto', [900, 1500], {alpha: true});
add('images/new_bg_sfondo.png', 'foto', [900, 1800], {alpha: true});
for (const f of readdirSync(path.join(root, 'images/storia'))) if (/\.(jpe?g|png|webp)$/i.test(f)) add('images/storia/' + f, 'storia', [800, 1600]);
for (const f of ['DSC08187', 'DSC08298', 'DSC08708', 'DSC08720', 'DSC08875', 'DSC08944', 'DSC08947'])
  add(`images/list_picture/${f}.jpg`, 'foto', [800, 1800]);
add('images/logo_brewers_trimmed.png', 'foto', [160, 520], {alpha: true});
add('images/sporting_pub.jpg', 'foto', [800, 1600]);
add('images/sponsor/omnisport_photo/vale_logo-modified.png', 'sponsor', [486], {alpha: true});
for (const f of existsSync(path.join(root, 'images/sponsor')) ? readdirSync(path.join(root, 'images/sponsor'), {recursive: true}).map(x => x.replace(/\\/g, '/')) : [])
  if (/\.(jpe?g|png)$/i.test(f) && statSync(path.join(root, 'images/sponsor', f)).size > 100000) add('images/sponsor/' + f, 'sponsor', [900, 1600], {alpha: /png$/i.test(f)});
  else if (/\.(jpe?g|png|webp)$/i.test(f)) soloMisura.push('images/sponsor/' + f);   // già leggere: basta conoscerne la forma
const news = path.join(root, 'articoli_per_news');
for (const f of readdirSync(news)) {
  if (!f.endsWith('.json') || f === 'manifest.json') continue;
  const j = JSON.parse(readFileSync(path.join(news, f), 'utf8').replace(/^\uFEFF/, ''));
  if (f.replace(/_/g, '').slice(0, 8) >= FROZEN_BEFORE) {
    const src = 'articoli_per_news/images/' + j.img_name;
    if (/^\d{4}-\d\d-\d\d_g_[a-f0-9]{24}\.jpg$/.test(j.img_name || '') && existsSync(path.join(root, src))) { const c = cornice(src); if (c) add(src, 'copertine', [640], {ritaglio: c}); else soloMisura.push(src); }
    continue;
  }
  if (typeof j.img_name === 'string') add('articoli_per_news/images/' + j.img_name, 'copertine', [640, 1400]);
}
// Il logo di Sporting Pub è un SVG con un'immagine dentro, che ffmpeg non legge: la versione leggera è stata ricavata a mano con
// Chrome. Vale solo per questo preciso originale: se il logo cambia il nome non torna più e la pagina usa l'SVG.
if (existsSync(path.join(root, 'images/SportingPubIconSvg.svg'))) jobs.set('images/SportingPubIconSvg.svg', [{w: 512, out: nomeLeggero('images/SportingPubIconSvg.svg', 'sponsor', 512, 'a mano'), aMano: true}]);
for (const f of Object.keys(FUOCO)) { const src = 'articoli_per_news/images/' + f; if (!jobs.has(src) && !soloMisura.includes(src) && existsSync(path.join(root, src))) soloMisura.push(src); }

const run = args => new Promise((ok, no) => {
  const p = spawn('ffmpeg', ['-v', 'error', '-y', ...args], {stdio: ['ignore', 'ignore', 'pipe']});
  let err = ''; p.stderr.on('data', d => err += d); p.on('error', no); p.on('close', c => c ? no(new Error(err.slice(0, 300))) : ok());
});
const esiste = f => existsSync(path.join(root, f)), tutte = [...jobs].flatMap(([src, list]) => list.map(x => ({src, ...x}))), daFare = tutte.filter(x => !esiste(x.out) && !x.aMano), saltate = [];
let i = 0;
if (!verifica) await Promise.all(Array.from({length: Math.max(2, cpus().length - 2)}, async () => {
  while (i < daFare.length) {
    const {src, w, out, alpha, icc, ritaglio: c} = daFare[i++], abs = path.join(root, out), bozza = abs + '.tmp';
    mkdirSync(path.dirname(abs), {recursive: true});   // si scrive a parte e si rinomina: un file a metà non passa mai per buono
    await run(['-i', path.join(root, src), '-frames:v', '1', '-vf', `${c ? `crop=${c.w}:${c.h}:${c.x}:${c.y},` : ''}scale='min(${w},iw)':-2:flags=lanczos,format=${alpha ? 'yuva420p' : 'yuv420p'}`,
      '-c:v', 'libwebp', '-quality', qualita(w), '-compression_level', '6', '-f', 'webp', bozza]).then(() => { if (icc) writeFileSync(bozza, conProfilo(readFileSync(bozza), icc)); renameSync(bozza, abs); }).catch( e => { rmSync(bozza, {force: true}); saltate.push(`${src} (${w}): ${e.message.trim()}`); });
  }
}));

// L'elenco per le pagine: solo versioni che esistono e che corrispondono all'originale di adesso.
const map = {}, fonti = {};
for (const src of soloMisura.sort()) { const d = noto(src)?.d || misura(src); if (d) map[src] = {d}; fonti[src] = {h: impronta(src), ...(d ? {d} : {})}; }
for (const [src, list] of [...jobs].sort(([a], [b]) => a < b ? -1 : 1)) {
  const v = list.filter(x => esiste(x.out)).map(x => [x.w, x.out]), d = v.length === list.length ? noto(src)?.d || misura(v.at(-1)[1]) : null, c = list[0].ritaglio;
  if (v.length) map[src] = {...(d ? {d} : {}), v};
  fonti[src] = {h: impronta(src), ...(d ? {d} : {}), ...(c ? {c} : {})};
}
for (const [f, y] of Object.entries(FUOCO)) { const src = 'articoli_per_news/images/' + f; if (map[src]) map[src].f = y; }

const cambiati = [], scrivi = (f, testo) => { const abs = path.join(root, f); if (existsSync(abs) && unix(readFileSync(abs, 'utf8')) === unix(testo)) return; cambiati.push(f); if (!verifica) writeFileSync(abs, testo); };
scrivi('kit/media.js', `/* Generato da kit/strumenti/genera-media.mjs — non modificare a mano. */
(function (g) {
  'use strict';
  const mappa = ${JSON.stringify(map)};
  const chiave = p => { try { return decodeURIComponent(String(p || '')).replace(/^https?:\\/\\/[^/]+\\//, '').replace(/^(\\.{0,2}\\/)+/, ''); } catch (_) { return ''; } };
  // Restituisce la versione leggera più adatta, oppure il percorso originale.
  function foto(p, larghezza) {
    const v = mappa[chiave(p)]?.v;
    if (!v) return p;
    const t = (larghezza || 800) * Math.min(2, g.devicePixelRatio || 1);
    return (v.find(x => x[0] >= t * .8) || v[v.length - 1])[1];
  }
  // Larghezza e altezza note prima di scaricare la foto: servono a riservarle lo spazio.
  // Si arriva alla stessa voce anche da una versione leggera, pure se il nome è quello di prima di un aggiornamento.
  let indice = null; const senza = c => c.replace(/-\\d+(-[0-9a-f]{10})?\\.webp$/, '');
  const daLeggera = c => { indice ||= Object.fromEntries(Object.entries(mappa).flatMap(([src, m]) => (m.v || []).map(x => [senza(x[1]), src]))); return c.startsWith('kit/media/') ? indice[senza(c)] : undefined; };
  const voce = p => { const c = chiave(p); return mappa[c] || mappa[daLeggera(c)]; };
  const misura = p => voce(p)?.d || null;
  const fuoco = p => voce(p)?.f ?? null;   // copertine verticali: altezza del punto da tenere, in %
  const versioni = p => mappa[chiave(p)]?.v || [];
  // Se una versione leggera non arriva si passa all'originale, prima che la pagina consideri persa la foto.
  const radice = new URL('../', document.currentScript.src);
  document.addEventListener('error', e => {
    const i = e.target; if (i.tagName !== 'IMG' || i.dataset.originale) return;
    const src = daLeggera(chiave(i.currentSrc || i.src).slice(radice.pathname.length - 1)); if (!src) return;
    e.stopImmediatePropagation(); i.dataset.originale = 'sì'; i.removeAttribute('srcset'); i.src = new URL(src.split('/').map(encodeURIComponent).join('/'), radice).href;
  }, true);
  g.BrewersMedia = Object.freeze({foto, misura, versioni, fuoco});
})(window);
`);
scrivi('kit/media/fonti.json', JSON.stringify(fonti, null, 1) + '\n');
// Le foto scritte direttamente nelle pagine seguono l'originale come le altre.
const attuale = new Map(tutte.map(x => [x.out.replace(/-[0-9a-f]{10}\.webp$/, ''), x])), orfani = [];
for (const f of [...readdirSync(root), ...readdirSync(path.join(root, 'widget')).map(x => 'widget/' + x)].filter(f => f.endsWith('.html'))) {
  const t = readFileSync(path.join(root, f), 'utf8');
  scrivi(f, t.replace(/kit\/media\/[a-z]+\/[a-z0-9-]+?-\d+(?:-[0-9a-f]{10})?\.webp/g, r => { const x = attuale.get(r.replace(/(-[0-9a-f]{10})?\.webp$/, '')); if (!x) { orfani.push(`${f}: ${r}`); return r; } return x.out; }));
}
const mancanti = [...new Set(tutte.filter(x => !esiste(x.out)).map(x => x.src))];
// Versioni di originali che non ci sono più, o che sono cambiati.
const usate = new Set(tutte.map(x => x.out)), vecchie = readdirSync(path.join(root, 'kit/media'), {recursive: true}).map(f => 'kit/media/' + f.replace(/\\/g, '/')).filter(f => f.endsWith('.webp') && !usate.has(f));
if (!verifica) for (const f of vecchie) rmSync(path.join(root, f));

for (const s of saltate) console.log('::warning::Conversione non riuscita, la pagina usa l’originale: ' + s);
for (const s of nonRgb) console.log('::warning::Foto in quadricromia (CMYK), la pagina usa l’originale: ' + s);
for (const s of orfani) console.log('::warning::Foto scritta in una pagina ma senza originale: ' + s);
if (verifica) {
  const guai = [...cambiati.map(f => 'da riscrivere: ' + f), ...mancanti.map(f => 'da convertire: ' + f), ...soloMisura.filter(f => !fonti[f].d).map(f => 'da misurare: ' + f), ...vecchie.map(f => 'da togliere: ' + f), ...orfani];
  console.log(guai.length ? guai.join('\n') : `${Object.keys(fonti).length} originali, ${usate.size} versioni: tutto aggiornato.`); process.exit(guai.length ? 1 : 0);
}
console.log(`${jobs.size} originali, ${usate.size} versioni: ${daFare.length - saltate.length} create, ${vecchie.length} tolte, ${cambiati.length} file riscritti${saltate.length ? `, ${saltate.length} conversioni non riuscite` : ''}.`);
