#!/usr/bin/env node
/* src/modules.json → MODULES.md (каталог модулей в порядке загрузки). Описания — первая строка комментария автора (CLAIM). */
import fs from 'node:fs';
const m = JSON.parse(fs.readFileSync('src/modules.json', 'utf8'));
for (const x of m) { const s = fs.readFileSync('src/' + x.file, 'utf8'); x.bytes = Buffer.byteLength(s); x.lines = s.split('\n').length; }   // размеры — по текущим файлам
fs.writeFileSync('src/modules.json', JSON.stringify(m, null, 1) + '\n');
const kb = n => (n / 1024).toFixed(1);
const rows = m.map(x => `| ${x.order} | \`${x.file}\` | ${x.id ? '`#' + x.id + '`' : '—'} | ${x.lines} | ${kb(x.bytes)} | ${(x.note || '').replace(/\|/g, '\\|')} |`);
const tot = m.reduce((a, x) => a + x.bytes, 0);
fs.writeFileSync('MODULES.md', `# Модули Sintes Core\n\nПорядок = порядок загрузки (важен: модули — классические скрипты с общими глобальными объектами).\n` +
  `Всего: ${m.length} (${m.filter(x => x.tag === 'script').length} JS, ${m.filter(x => x.tag === 'style').length} CSS), ${kb(tot)} KB. ` +
  `Описания — первая строка комментария автора в модуле (CLAIM, не проверка).\n\n| # | файл | id | строк | KB | описание |\n|---|---|---|---|---|---|\n` + rows.join('\n') + '\n');
console.log('MODULES.md:', m.length, 'rows');
