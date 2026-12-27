// Genera le versioni leggere (WebP) delle foto originali usate dal kit. Gli originali non vengono mai toccati.
// Uso:  node kit/strumenti/genera-media.mjs             aggiorna solo ciò che è cambiato (ffmpeg serve solo se c'è una foto da convertire)
//       node kit/strumenti/genera-media.mjs --verifica  non scrive nulla: esce con 1 se qualcosa non è aggiornato
// Esce con 3 se ha fatto tutto, ma una pagina HTML cita una foto che non c'è più: va corretta la pagina.
// Nome di una versione leggera:  <nome leggibile>-<larghezza>-<identità>-<impronta>.webp
//   identità  = percorso esatto dell'originale. Due foto con nomi simili ("foto à.jpg", "foto-a.jpg", "Foto-A.png") restano distinte.
//   impronta  = contenuto dell'originale e ricetta (taglia, ritaglio, qualità). Se la foto cambia, anche a parità di nome, la vecchia
//               versione non corrisponde più a nulla: se ne crea una nuova, e se la conversione non riesce la pagina usa l'originale.
// Le date dei file non contano. Senza cambiamenti nessun file viene riscritto.
// kit/media/fonti.json ricorda l'impronta di ogni versione creata: una versione rovinata o messa a mano non passa per buona.
// Ricorda anche le foto che ffmpeg non sa leggere: finché il file non cambia non ci riprova e non fa installare nulla.
// Nel sito pubblicato lo esegue da solo .github/workflows/build-manifests.yml: "da convertire" e "da misurare", nelle risposte di
// --verifica, gli dicono se serve installare ffmpeg.
// Le copertine della stagione in corso restano fuori: le utility le pubblicano già leggere e con l'impronta nel nome. Unica
// eccezione: le vecchie copertine con una cornice piatta incorporata, di cui si ricava il solo riquadro della foto.
// I ritratti dei giocatori hanno tutti la stessa inquadratura: vedi ritratti.mjs e roster/images/inquadrature.json.
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {cpus} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {inflateSync} from 'node:zlib';
import {DATI as INQUADRATURE, filtro, inquadra, leggi as leggiInquadrature, ritratti} from './ritratti.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), verifica = process.argv.includes('--verifica');
const FROZEN_BEFORE = '20261001', FONTI = path.join(root, 'kit/media/fonti.json'), PROVE = path.join(root, 'kit/media/fonti-proof.json');
const sha = b => createHash('sha256').update(b).digest('hex'), memo = {}, unix = t => t.replace(/\r\n/g, '\n');
// Git può cambiare i fine riga dei file di testo tra Windows e Linux: un SVG è lo stesso in entrambi i casi.
const impronta = src => memo[src] ||= sha(/\.svg$/i.test(src) ? unix(readFileSync(path.join(root, src), 'utf8')) : readFileSync(path.join(root, src)));
// Ciò che si sa già di ogni originale: impronta h, misure d, ritaglio c. Vale solo finché l'impronta è la stessa.
// A derived hash only has meaning together with its source path, source
// fingerprint and generation metadata. An edited or incomplete record must
// be regenerated, not treated as an authoritative hash of an arbitrary WebP.
const legame = (src, f) => sha(JSON.stringify([src, f.h, f.d || null, f.c || null, f.x || null, Object.entries(f.v || {}).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)]));
const registro = existsSync(FONTI) ? JSON.parse(readFileSync(FONTI, 'utf8')) : {};
const prove = existsSync(PROVE) ? JSON.parse(readFileSync(PROVE, 'utf8')) : {};
const confinata = src => typeof src === 'string' && !src.startsWith('/') && !src.includes('\\') && !src.includes(':') && !src.split('/').some(s => !s || s === '.' || s === '..');
const prima = Object.create(null);
for (const [src, f] of Object.entries(registro)) {
  if (confinata(src) && f && /^[a-f0-9]{64}$/.test(f.h) && prove[src] === legame(src, f)
      && Object.entries(f.v || {}).every(([nome, hash]) => /^[a-z0-9-]+\.webp$/.test(nome) && /^[a-f0-9]{64}$/.test(hash))) {
    prima[src] = f;
  } else console.log('::warning::Registro foto non verificabile, rigenero dall’originale: ' + src);
}
const noto = src => prima[src]?.h === impronta(src) ? prima[src] : null;
// Larghezza e altezza scritte nel file (JPEG, PNG, WebP), senza bisogno di ffmpeg; null se non è un'immagine leggibile.
function dimensioni(b) {
  let v = null;
  try {
    if (b[0] === 0xff && b[1] === 0xd8) { for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) break; const m = b[i + 1]; if (m === 0xff) { i++; continue; } if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { v = [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; break; } i += 2 + b.readUInt16BE(i + 2); } }
    else if (b.toString('latin1', 1, 4) === 'PNG') v = [b.readUInt32BE(16), b.readUInt32BE(20)];
    else if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' && b.readUInt32LE(4) + 8 <= b.length) {
      const k = b.toString('latin1', 12, 16); v = k === 'VP8X' ? [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1] : k === 'VP8 ' ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : k === 'VP8L' ? [(b.readUInt32LE(21) & 0x3fff) + 1, (b.readUInt32LE(21) >>> 14 & 0x3fff) + 1] : null; }
  } catch { return null; }
  return v?.every(x => x > 0) ? v : null;
}
const misura = f => existsSync(path.join(root, f)) ? dimensioni(readFileSync(path.join(root, f))) : null;
// Una cartella rimasta senza foto non esiste più, per Git.
const elenca = (d, o) => existsSync(path.join(root, d)) ? readdirSync(path.join(root, d), o).map(f => f.replace(/\\/g, '/')) : [];
// Foto che non si possono convertire: sorgente -> motivo. Valgono finché il file resta lo stesso.
const illeggibili = new Map(), daAnalizzare = new Set();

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

// Se una conversione non riesce, la colpa è della foto solo se il convertitore funziona: altrimenti si riproverà la prossima volta.
let sano; const convertitoreSano = () => sano ??= spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=16x16', '-frames:v', '1', '-c:v', 'libwebp', '-f', 'webp', '-'], {maxBuffer: 1 << 22}).status === 0;
const motivo = s => s.replaceAll(root, '').replace(/\s+/g, ' ').trim().slice(0, 160) || 'conversione non riuscita', discoPieno = s => /no space left/i.test(s);

// Riquadro interno di una copertina con cornice a tinta unita, o null.
function cornice(src) {
  const gia = noto(src); if (gia?.d) return gia.c || null;
  const file = path.join(root, src), dim = misura(src); if (!dim || prima[src]?.x && noto(src)) return null; const [w, h] = dim;
  const esito = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {maxBuffer: 1 << 28}), d = esito.stdout;
  if (!d || d.length < w * h * 3) { if (esito.status > 0 && convertitoreSano()) illeggibili.set(src, motivo(String(esito.stderr))); else daAnalizzare.add(src); return null; }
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
const identita = src => sha(src).slice(0, 8), nomeLeggero = (src, group, w, ricetta) => `kit/media/${group}/${clean(path.basename(src).replace(/\.[^.]+$/, ''))}-${w}-${identita(src)}-${sha(impronta(src) + '|' + ricetta).slice(0, 10)}.webp`;
const qualita = w => w <= 640 ? '74' : '78';
const add = (src, group, sizes, extra = {}) => {
  if (!confinata(src)) throw Error('Percorso foto non valido: ' + src);
  if (!existsSync(path.join(root, src)) || jobs.has(src)) return;
  let icc = null; try { icc = profilo(src); } catch { /* intestazione rovinata: lo dirà la conversione */ }
  if (icc === 'non RGB') { nonRgb.push(src); illeggibili.set(src, 'quadricromia'); icc = null; }   // resta la foto originale
  jobs.set(src, sizes.map(w => ({w, icc, out: nomeLeggero(src, group, w, [w, qualita(w), !!extra.alpha, Object.values(extra.ritaglio || {}), ...(icc ? ['profilo'] : [])].join('|')), ...extra})));
};

// Ritratti dei giocatori, comunque si chiamino i file. Una foto non ancora misurata resta intera, come le altre foto.
const daMisurare = []; let inquadrature = null;
try { inquadrature = leggiInquadrature(root); } catch (e) { console.log(`::error::${INQUADRATURE} non è leggibile, le foto restano com’erano: ${motivo(e.message)}`); process.exit(2); }
for (const src of ritratti(root)) {
  const {riquadro, avviso} = confinata(src) ? inquadra(inquadrature, src, impronta(src), misura(src)) : {};
  if (avviso) daMisurare.push(`${src} ${avviso}`);
  add(src, 'roster', [360, 760], {alpha: /png$/i.test(src), ...(riquadro ? {ritaglio: riquadro} : {})});
}
// foto delle biografie: gli originali arrivano a 12 MB l'uno
for (const f of elenca('roster/stats')) {
  if (!f.endsWith('.json')) continue;
  const j = JSON.parse(readFileSync(path.join(root, 'roster/stats', f), 'utf8').replace(/^\uFEFF/, ''));
  if (typeof j.immagine === 'string') add(j.immagine.replace(/^(\.{0,2}\/)+/, ''), 'bio', [800, 1600]);
}
add('images/new_bg_sfondo_26.png', 'foto', [900, 1500], {alpha: true});
add('images/new_bg_sfondo.png', 'foto', [900, 1800], {alpha: true});
for (const f of elenca('images/storia')) if (/\.(jpe?g|png|webp)$/i.test(f)) add('images/storia/' + f, 'storia', [800, 1600]);
for (const f of ['DSC08187', 'DSC08298', 'DSC08708', 'DSC08720', 'DSC08875', 'DSC08944', 'DSC08947'])
  add(`images/list_picture/${f}.jpg`, 'foto', [800, 1800]);
add('images/logo_brewers_trimmed.png', 'foto', [160, 520], {alpha: true});
add('images/sporting_pub.jpg', 'foto', [800, 1600]);
add('images/sponsor/omnisport_photo/vale_logo-modified.png', 'sponsor', [486], {alpha: true});
for (const f of elenca('images/sponsor', {recursive: true}))
  if (/\.(jpe?g|png)$/i.test(f) && statSync(path.join(root, 'images/sponsor', f)).size > 100000) add('images/sponsor/' + f, 'sponsor', [900, 1600], {alpha: /png$/i.test(f)});
  else if (/\.(jpe?g|png|webp)$/i.test(f)) soloMisura.push('images/sponsor/' + f);   // già leggere: basta conoscerne la forma
const news = path.join(root, 'articoli_per_news');
for (const f of elenca('articoli_per_news')) {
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
  let err = ''; p.stderr.on('data', d => err += d); p.on('error', no); p.on('close', c => c === 0 ? ok() : no(Object.assign(new Error(err.slice(0, 300) || 'conversione interrotta'), {uscita: c})));
});
// Ogni versione leggera appartiene a un solo originale. Se due identità coincidessero ci si ferma: mai una foto al posto di un'altra.
const padrone = new Map(); for (const src of [...jobs.keys(), ...soloMisura]) { const k = identita(src), altro = padrone.get(k); if (altro && altro !== src) { console.log(`::error::Due foto con la stessa identità, rinominarne una: ${altro} e ${src}`); process.exit(2); } padrone.set(k, src); }
for (const src of [...jobs.keys(), ...soloMisura]) if (!/\.svg$/i.test(src) && !illeggibili.has(src)) { if (!misura(src)) illeggibili.set(src, 'il file non è un’immagine JPEG, PNG o WebP leggibile'); else if (noto(src)?.x) illeggibili.set(src, prima[src].x); }
const esiste = f => existsSync(path.join(root, f)), improntaFile = f => sha(readFileSync(path.join(root, f)));
const tutte = [...jobs].flatMap(([src, list]) => list.map(x => ({src, ...x}))), saltate = [];
// Una versione è buona solo se è quella che questo programma ha creato, byte per byte.
const registrate = Object.create(null); for (const [src, f] of Object.entries(prima)) for (const [nome, v] of Object.entries(f.v || {})) {
  if (Object.hasOwn(registrate, nome)) registrate[nome] = null; else registrate[nome] = {src, v};
}
const buona = x => !illeggibili.has(x.src) && !!noto(x.src) && esiste(x.out) && registrate[path.basename(x.out)]?.src === x.src && registrate[path.basename(x.out)]?.v === improntaFile(x.out), buone = new Set(tutte.filter(buona).map(x => x.out));
const rovinate = tutte.filter(x => esiste(x.out) && !buone.has(x.out) && !illeggibili.has(x.src)).map(x => x.out), daFare = tutte.filter(x => !buone.has(x.out) && !x.aMano && !illeggibili.has(x.src));
let i = 0;
if (!verifica) await Promise.all(Array.from({length: Math.max(2, cpus().length - 2)}, async () => {
  while (i < daFare.length) {
    const {src, w, out, alpha, icc, ritaglio: c} = daFare[i++], abs = path.join(root, out), bozza = abs + '.tmp';
    mkdirSync(path.dirname(abs), {recursive: true});   // si scrive a parte e si rinomina: un file a metà non passa mai per buono
    await run(['-i', path.join(root, src), '-frames:v', '1', '-vf', `${c ? filtro(c, misura(src)) : ''}scale='min(${w},iw)':-2:flags=lanczos,format=${alpha ? 'yuva420p' : 'yuv420p'}`,
      '-c:v', 'libwebp', '-quality', qualita(w), '-compression_level', '6', '-f', 'webp', bozza]).then(() => { if (icc) writeFileSync(bozza, conProfilo(readFileSync(bozza), icc)); if (!dimensioni(readFileSync(bozza))) throw Error('il convertitore ha prodotto un file non valido'); renameSync(bozza, abs); buone.add(out); registrate[path.basename(out)] = {src, v: improntaFile(out)}; })
      .catch(e => { rmSync(bozza, {force: true}); if (e.uscita > 0 && !discoPieno(e.message) && convertitoreSano()) illeggibili.set(src, motivo(e.message)); else saltate.push(`${src} (${w}): ${motivo(e.message)}`); });
  }
}));

// L'elenco per le pagine: solo versioni integre e che corrispondono all'originale di adesso. Una foto rimasta senza versioni tiene
// la sua identità (i): serve alle pagine che la citano direttamente per tornare all'originale giusto.
const map = {}, fonti = {};
for (const src of soloMisura.sort()) { const x = illeggibili.get(src), d = x || daAnalizzare.has(src) ? null : noto(src)?.d || misura(src); if (d) map[src] = {d}; fonti[src] = {h: impronta(src), ...(d ? {d} : {}), ...(x ? {x} : {})}; }
for (const [src, list] of [...jobs].sort(([a], [b]) => a < b ? -1 : 1)) {
  const x = illeggibili.get(src), v = x ? [] : list.filter(o => buone.has(o.out)).map(o => [o.w, o.out]), d = v.length === list.length ? misura(v.at(-1)[1]) : null, c = list[0].ritaglio;
  map[src] = v.length ? {...(d ? {d} : {}), v} : {i: identita(src)};
  const nomi = list.map(o => path.basename(o.out)).filter(n => registrate[n]?.src === src);   // anche se il file manca: tornando quello di prima, torna buono
  fonti[src] = {h: impronta(src), ...(d ? {d} : {}), ...(c ? {c} : {}), ...(x ? {x} : nomi.length ? {v: Object.fromEntries(nomi.map(n => [n, registrate[n].v]))} : {})};
}
for (const [f, y] of Object.entries(FUOCO)) { const src = 'articoli_per_news/images/' + f; if (map[src]) map[src].f = y; }

if (!verifica) mkdirSync(path.join(root, 'kit/media'), {recursive: true});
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
  // Si arriva alla stessa voce anche da una versione leggera, pure se è quella di prima di un aggiornamento: conta l'identità scritta nel nome.
  let indice = null; const identita = c => /^kit\\/media\\/.*-([0-9a-f]{8})-[0-9a-f]{10}\\.webp$/.exec(c)?.[1];
  const daLeggera = c => { indice ||= Object.fromEntries(Object.entries(mappa).map(([src, m]) => [m.i || (m.v ? identita(m.v[0][1]) : ''), src])); return indice[identita(c) || '-']; };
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
// Separate generated witness: a manually edited registry cannot attest to
// its own derived hashes. Missing or inconsistent proofs force regeneration.
scrivi('kit/media/fonti-proof.json', JSON.stringify(Object.fromEntries(Object.entries(fonti).map(([src, f]) => [src, legame(src, f)])), null, 1) + '\n');
// Le foto scritte direttamente nelle pagine seguono l'originale come le altre. L'originale si riconosce dall'identità; se nel
// frattempo è stato solo rinominato, dal suo contenuto. Un nome scritto a mano senza identità ("foto-800.webp") vale se è di una sola foto.
const attuali = new Map(tutte.map(x => [identita(x.src) + '|' + x.w, x])), perNome = new Map(); for (const x of tutte) { const n = x.out.replace(/-[0-9a-f]{8}-[0-9a-f]{10}\.webp$/, ''); perNome.set(n, [...perNome.get(n) || [], x]); }
const rinominate = new Map(); for (const [vecchio, f] of Object.entries(prima)) if (!esiste(vecchio)) { const ora = [...jobs.keys()].filter(s => !prima[s] && impronta(s) === f.h); if (ora.length === 1) rinominate.set(identita(vecchio), identita(ora[0])); }
const trova = r => { const m = /-(\d+)-([0-9a-f]{8})-[0-9a-f]{10}\.webp$/.exec(r); if (m) return attuali.get((rinominate.get(m[2]) || m[2]) + '|' + m[1]); const v = perNome.get(r.replace(/(-[0-9a-f]{10})?\.webp$/, '')) || []; return v.length === 1 ? v[0] : null; };
const orfani = [], citate = new Set();
for (const f of [...elenca('.'), ...elenca('widget').map(x => 'widget/' + x)].filter(f => f.endsWith('.html'))) {
  const t = readFileSync(path.join(root, f), 'utf8');
  scrivi(f, t.replace(/kit\/media\/[a-z]+\/[a-z0-9-]+\.webp/g, r => { const x = trova(r); if (!x) { orfani.push(`${f}: ${r}`); citate.add(r); return r; } return x.out; }));
}
const mancanti = [...new Set(daFare.filter(x => !buone.has(x.out)).map(x => x.src))];
// Versioni di originali che non ci sono più, o che sono cambiati. Quelle ancora scritte in una pagina restano, finché non si corregge la pagina.
const usate = new Set(tutte.filter(x => buone.has(x.out)).map(x => x.out)), vecchie = elenca('kit/media', {recursive: true}).map(f => 'kit/media/' + f).filter(f => f.endsWith('.webp') && !usate.has(f) && !citate.has(f) && !(verifica && rovinate.includes(f)));
if (!verifica) for (const f of vecchie) rmSync(path.join(root, f));

for (const s of saltate) console.log('::warning::Conversione non riuscita, la pagina usa l’originale: ' + s);
for (const [s, x] of illeggibili) if (!nonRgb.includes(s)) console.log(`::warning::Foto da sostituire, non si riesce a leggere: ${s} (${x})`);
for (const s of daMisurare) console.log(`::notice::Inquadratura dei ritratti: ${s}. Per ora si usa la foto intera; per allinearla: node kit/strumenti/ritratti.mjs`);
for (const s of nonRgb) console.log('::warning::Foto in quadricromia (CMYK), la pagina usa l’originale: ' + s);
for (const x of jobs.values()) if (x[0].aMano && !buone.has(x[0].out)) console.log('::warning::Versione leggera fatta a mano assente o rovinata, la pagina usa l’originale: ' + x[0].out);
for (const s of orfani) console.log(`::error::Foto senza più originale, ancora scritta in una pagina: ${s}. Togliere o cambiare la foto nella pagina`);
if (verifica) {
  const guai = [...cambiati.map(f => 'da riscrivere: ' + f), ...mancanti.map(f => 'da convertire: ' + f), ...[...daAnalizzare].map(f => 'da misurare: ' + f), ...rovinate.map(f => 'rovinata: ' + f), ...vecchie.map(f => 'da togliere: ' + f), ...orfani.map(f => 'senza originale: ' + f)];
  console.log(guai.length ? guai.join('\n') : `${Object.keys(fonti).length} originali, ${usate.size} versioni: tutto aggiornato.`); process.exit(guai.length ? 1 : 0);
}
console.log(`${jobs.size} originali, ${usate.size} versioni: ${daFare.filter(x => buone.has(x.out)).length} create, ${vecchie.length} tolte, ${cambiati.length} file riscritti${saltate.length ? `, ${saltate.length} conversioni non riuscite` : ''}.`);
if (orfani.length) process.exitCode = 3;
