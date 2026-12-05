#!/usr/bin/env node
/* Быстрая проверка: каждый JS-модуль разбирается (node --check), каждый файл из index.html существует, лишних файлов нет. */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const shell = fs.readFileSync('src/index.html', 'utf8');
const refs = [...shell.matchAll(/(?:src|href)="((?:modules|styles)\/[^"]+)"/g)].map(x => x[1]);
const files = [...fs.readdirSync('src/modules').map(f => 'modules/' + f), ...fs.readdirSync('src/styles').map(f => 'styles/' + f)];
let bad = 0;
for (const r of refs) if (!fs.existsSync('src/' + r)) { console.error('нет файла:', r); bad++; }
for (const f of files) if (!refs.includes(f)) { console.error('не подключён в index.html:', f); bad++; }
for (const f of files.filter(f => f.endsWith('.js'))) {
  try { execFileSync(process.execPath, ['--check', 'src/' + f], { stdio: 'pipe' }); }
  catch (e) { console.error('синтаксис:', f, '\n', String(e.stderr).split('\n').slice(0, 4).join('\n')); bad++; }
}
console.log(bad ? 'CHECK FAIL: ' + bad : 'CHECK OK: ' + refs.length + ' модулей подключены, JS разбирается');
process.exit(bad ? 1 : 0);
