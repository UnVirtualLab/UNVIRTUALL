#!/usr/bin/env node
/* Одноразовая нарезка монолита → src/. Логика кода не меняется: каждый inline <script>/<style>
   становится файлом, в каркасе остаётся ссылка на том же месте, с теми же атрибутами.
   Использование: node tools/split.mjs <monolith.html> [outDir=src] */
import fs from 'node:fs';
import path from 'node:path';

const [, , input, outDir = 'src'] = process.argv;
if (!input) { console.error('usage: node tools/split.mjs <monolith.html> [outDir]'); process.exit(2); }
const t = fs.readFileSync(input, 'utf8');

const TR = { а:'a',б:'b',в:'v',г:'g',ґ:'g',д:'d',е:'e',є:'ie',ё:'e',ж:'zh',з:'z',и:'i',і:'i',ї:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'iu',я:'ia' };
const slug = s => String(s).toLowerCase().replace(/[а-яёіїєґ]/g, c => TR[c] ?? '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 5).join('-').slice(0, 40);
const lineOf = p => t.slice(0, p).split('\n').length;

const blocks = [];
let i = 0;
while (i < t.length) {
  const c = t.indexOf('<!--', i), s = t.indexOf('<script', i), y = t.indexOf('<style', i);
  const cand = [c, s, y].filter(x => x >= 0);
  if (!cand.length) break;
  const p = Math.min(...cand);
  if (p === c) { const e = t.indexOf('-->', c + 4); i = e < 0 ? t.length : e + 3; continue; }
  const tag = p === s ? 'script' : 'style';
  const gt = t.indexOf('>', p);
  const attrs = t.slice(p + 1 + tag.length, gt);
  const end = t.indexOf('</' + tag + '>', gt);
  if (end < 0) throw new Error('unclosed <' + tag + '> at line ' + lineOf(p));
  i = end + tag.length + 3;
  if (tag === 'script' && /\ssrc\s*=/.test(attrs)) continue;             // внешний скрипт (CDN) остаётся как есть
  const body = t.slice(gt + 1, end);
  const id = (attrs.match(/\sid\s*=\s*["']([^"']+)["']/) || [])[1] || '';
  let note = '';
  const b = body.replace(/^\s+/, '');
  if (/^(\/\*|\/\/)/.test(b)) note = b.slice(0, 600).replace(/^(\/\*+|\/\/+)?[\s═=*\/\-─]*/, '').split('\n')[0].replace(/[\s═=*\/\-─]+$/, '').trim();
  blocks.push({ tag, attrs, id, note, start: p, end: i, body, line: lineOf(p) });
}

const used = new Set();
let out = '', pos = 0;
const manifest = [];
blocks.forEach((bl, k) => {
  const n = String(k + 1).padStart(3, '0');
  let name = slug(bl.id) || slug(bl.note) || (bl.tag === 'style' ? 'styles' : 'inline');
  let file = n + '-' + name + (bl.tag === 'script' ? '.js' : '.css');
  if (used.has(file)) throw new Error('dup ' + file);
  used.add(file);
  const rel = (bl.tag === 'script' ? 'modules/' : 'styles/') + file;
  fs.mkdirSync(path.join(outDir, path.dirname(rel)), { recursive: true });
  fs.writeFileSync(path.join(outDir, rel), bl.body);
  out += t.slice(pos, bl.start) + (bl.tag === 'script'
    ? '<script' + bl.attrs + ' src="' + rel + '"></script>'
    : '<link rel="stylesheet" href="' + rel + '"' + bl.attrs + ' data-sx-inline>');
  pos = bl.end;
  manifest.push({ order: k + 1, file: rel, tag: bl.tag, id: bl.id || null, srcLine: bl.line, bytes: Buffer.byteLength(bl.body), lines: bl.body.split('\n').length, note: bl.note.slice(0, 120) || null });
});
out += t.slice(pos);
fs.writeFileSync(path.join(outDir, 'index.html'), out);
fs.writeFileSync(path.join(outDir, 'modules.json'), JSON.stringify(manifest, null, 1) + '\n');
console.log('blocks:', blocks.length, '· scripts:', manifest.filter(m => m.tag === 'script').length, '· styles:', manifest.filter(m => m.tag === 'style').length, '· index.html:', Buffer.byteLength(out), 'B');
