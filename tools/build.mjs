#!/usr/bin/env node
/* Сборка src/ → один HTML-файл (для телефона, file://, Telegram, раздачи).
   Обратная операция к split: <script … src="modules/X"></script> и <link … data-sx-inline> заменяются
   содержимым файлов, атрибуты сохраняются. Внешние скрипты (CDN) не трогаются.
   node tools/build.mjs [--src src] [--out dist/<имя>.html] [--check reference.html] */
import fs from 'node:fs';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const src = arg('--src', 'src');
const shell = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const read = rel => {
  const p = path.join(src, rel);
  if (!fs.existsSync(p)) throw new Error('нет файла модуля: ' + rel);
  const s = fs.readFileSync(p, 'utf8');
  if (/<\/script/i.test(s) && rel.endsWith('.js')) throw new Error(rel + ': содержит </script — сломает инлайн-сборку');
  if (/<\/style/i.test(s) && rel.endsWith('.css')) throw new Error(rel + ': содержит </style');
  return s;
};
let n = 0;
const html = shell
  .replace(/<script([^>]*?) src="(modules\/[^"]+)"><\/script>/g, (_, a, rel) => { n++; return '<script' + a + '>' + read(rel) + '</script>'; })
  .replace(/<link rel="stylesheet" href="(styles\/[^"]+)"([^>]*?) data-sx-inline>/g, (_, rel, a) => { n++; return '<style' + a + '>' + read(rel) + '</style>'; });

const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1] || 'build';
const ver = (title.match(/(\d+\.\d+\.\d+[\w.-]*)/) || [])[1] || 'dev';
const out = arg('--out', path.join('dist', 'UNVIRTUALL-SINTES_CORE_' + ver + '.html'));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log('inlined', n, 'blocks →', out, '(' + Buffer.byteLength(html) + ' B)');

const ref = arg('--check');
if (ref) {
  const r = fs.readFileSync(ref, 'utf8');
  if (r === html) console.log('CHECK OK: сборка побайтно совпадает с', ref);
  else {
    let k = 0; while (k < r.length && r[k] === html[k]) k++;
    console.error('CHECK FAIL: первое расхождение на строке', r.slice(0, k).split('\n').length);
    process.exit(1);
  }
}
