
/* SX_QR — компактный QR-кодер (Model 2, byte mode, ECC M, версии 1..10).
   Возвращает матрицу boolean[size][size]. Тёмный модуль = true. */
var SX_QR = (function () {
  'use strict';

  /* ── таблица блоков для уровня M: [ecPerBlock, g1blocks, g1data, g2blocks, g2data] ── */
  var RB = {
    1: [10, 1, 16, 0, 0], 2: [16, 1, 28, 0, 0], 3: [26, 1, 44, 0, 0],
    4: [18, 2, 32, 0, 0], 5: [24, 2, 43, 0, 0], 6: [16, 4, 27, 0, 0],
    7: [18, 4, 31, 0, 0], 8: [22, 2, 38, 2, 39], 9: [22, 3, 36, 2, 37],
    10: [26, 4, 43, 1, 44]
  };
  var ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
  };

  /* ── GF(256) ── */
  var EXP = new Array(512), LOG = new Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();
  function gmul(a, b) { if (!a || !b) return 0; return EXP[LOG[a] + LOG[b]]; }

  function rsGen(n) {
    var g = [1];
    for (var i = 0; i < n; i++) {
      var ng = new Array(g.length + 1).fill(0);
      for (var j = 0; j < g.length; j++) {
        ng[j] ^= g[j];
        ng[j + 1] ^= gmul(g[j], EXP[i]);
      }
      g = ng;
    }
    return g;
  }
  function rsEncode(data, ecLen) {
    var gen = rsGen(ecLen), res = new Array(ecLen).fill(0);
    for (var i = 0; i < data.length; i++) {
      var f = data[i] ^ res[0];
      res.shift(); res.push(0);
      if (f) for (var j = 0; j < gen.length - 1; j++) res[j] ^= gmul(gen[j + 1], f);
    }
    return res;
  }

  /* ── BCH для format / version info ── */
  function bch(v, poly, bits) {
    var d = v << (bits);
    var gLen = 0, t = poly; while (t) { gLen++; t >>= 1; }
    var dd = d;
    while (true) {
      var l = 0, u = dd; while (u) { l++; u >>= 1; }
      if (l < gLen) break;
      dd ^= poly << (l - gLen);
    }
    return d | dd;
  }

  function utf8Bytes(str) {
    var out = [], s = unescape(encodeURIComponent(str));
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff);
    return out;
  }

  function totalData(ver) {
    var r = RB[ver];
    return r[1] * r[2] + r[3] * r[4];
  }

  function build(text) {
    var bytes = utf8Bytes(text);
    var ver = 0;
    for (var v = 1; v <= 10; v++) {
      var cc = v < 10 ? 8 : 16;
      var need = 4 + cc + bytes.length * 8;
      if (need <= totalData(v) * 8) { ver = v; break; }
    }
    if (!ver) throw new Error('QR: данные не помещаются в версию 10');

    /* ── битовый поток ── */
    var bits = [];
    function push(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); }
    push(4, 4);
    push(bytes.length, ver < 10 ? 8 : 16);
    for (var i = 0; i < bytes.length; i++) push(bytes[i], 8);
    var cap = totalData(ver) * 8;
    for (var t = 0; t < 4 && bits.length < cap; t++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    var padByte = [0xEC, 0x11], pi = 0;
    while (bits.length < cap) { push(padByte[pi++ % 2], 8); }

    var dataCW = [];
    for (var b = 0; b < bits.length; b += 8) {
      var n = 0; for (var k = 0; k < 8; k++) n = (n << 1) | bits[b + k];
      dataCW.push(n);
    }

    /* ── разбиение на блоки + RS ── */
    var r = RB[ver], ecLen = r[0];
    var blocks = [], ecBlocks = [], off = 0, bi;
    for (bi = 0; bi < r[1]; bi++) { blocks.push(dataCW.slice(off, off + r[2])); off += r[2]; }
    for (bi = 0; bi < r[3]; bi++) { blocks.push(dataCW.slice(off, off + r[4])); off += r[4]; }
    for (bi = 0; bi < blocks.length; bi++) ecBlocks.push(rsEncode(blocks[bi], ecLen));

    /* ── чередование ── */
    var final = [], maxD = Math.max(r[2], r[4] || 0), c;
    for (c = 0; c < maxD; c++) for (bi = 0; bi < blocks.length; bi++) if (c < blocks[bi].length) final.push(blocks[bi][c]);
    for (c = 0; c < ecLen; c++) for (bi = 0; bi < ecBlocks.length; bi++) final.push(ecBlocks[bi][c]);

    /* ── матрица ── */
    var size = 17 + ver * 4;
    var m = [], res = [];
    for (var y = 0; y < size; y++) { m.push(new Array(size).fill(0)); res.push(new Array(size).fill(false)); }
    function set(x, y, dark, reserve) { m[y][x] = dark ? 1 : 0; res[y][x] = true; if (reserve === false) res[y][x] = true; }

    function finder(cx, cy) {
      for (var dy = -1; dy <= 7; dy++) for (var dx = -1; dx <= 7; dx++) {
        var x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        var inR = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
        var dark = false;
        if (inR) {
          dark = (dx === 0 || dx === 6 || dy === 0 || dy === 6) ||
                 (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
        }
        set(x, y, dark);
      }
    }
    finder(0, 0); finder(size - 7, 0); finder(0, size - 7);

    for (var q = 8; q < size - 8; q++) {
      set(q, 6, q % 2 === 0);
      set(6, q, q % 2 === 0);
    }

    var ac = ALIGN[ver];
    for (var ai = 0; ai < ac.length; ai++) for (var aj = 0; aj < ac.length; aj++) {
      var ax = ac[ai], ay = ac[aj];
      if ((ax <= 8 && ay <= 8) || (ax <= 8 && ay >= size - 9) || (ax >= size - 9 && ay <= 8)) continue;
      for (var py = -2; py <= 2; py++) for (var px = -2; px <= 2; px++) {
        var dark2 = Math.max(Math.abs(px), Math.abs(py)) !== 1;
        set(ax + px, ay + py, dark2);
      }
    }

    set(8, size - 8, true);

    /* резерв под format info */
    for (var f = 0; f < 9; f++) { if (!res[f][8]) res[f][8] = true; if (!res[8][f]) res[8][f] = true; }
    for (var f2 = 0; f2 < 8; f2++) { res[8][size - 1 - f2] = true; res[size - 1 - f2][8] = true; }

    /* version info (v>=7) */
    if (ver >= 7) {
      var vinfo = bch(ver, 0x1f25, 12);
      for (var vi = 0; vi < 18; vi++) {
        var bit = ((vinfo >> vi) & 1) === 1;
        var xx = Math.floor(vi / 3), yy = vi % 3;
        set(xx, size - 11 + yy, bit);
        set(size - 11 + yy, xx, bit);
      }
    }

    /* ── укладка данных ── */
    var dirUp = true, idx = 0, bitIdx = 0;
    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (var rr = 0; rr < size; rr++) {
        var row = dirUp ? size - 1 - rr : rr;
        for (var cc2 = 0; cc2 < 2; cc2++) {
          var cx2 = col - cc2;
          if (res[row][cx2]) continue;
          var dark3 = false;
          if (idx < final.length) dark3 = ((final[idx] >> (7 - bitIdx)) & 1) === 1;
          m[row][cx2] = dark3 ? 1 : 0;
          bitIdx++; if (bitIdx === 8) { bitIdx = 0; idx++; }
        }
      }
      dirUp = !dirUp;
    }

    /* ── маски ── */
    function maskFn(k, x, y) {
      switch (k) {
        case 0: return (x + y) % 2 === 0;
        case 1: return y % 2 === 0;
        case 2: return x % 3 === 0;
        case 3: return (x + y) % 3 === 0;
        case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
        case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
        case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
        case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
      }
      return false;
    }

    function penalty(g) {
      var p = 0, i2, j2, run, cur;
      for (i2 = 0; i2 < size; i2++) {
        run = 1; cur = g[i2][0];
        for (j2 = 1; j2 < size; j2++) {
          if (g[i2][j2] === cur) run++; else { if (run >= 5) p += 3 + (run - 5); cur = g[i2][j2]; run = 1; }
        }
        if (run >= 5) p += 3 + (run - 5);
        run = 1; cur = g[0][i2];
        for (j2 = 1; j2 < size; j2++) {
          if (g[j2][i2] === cur) run++; else { if (run >= 5) p += 3 + (run - 5); cur = g[j2][i2]; run = 1; }
        }
        if (run >= 5) p += 3 + (run - 5);
      }
      for (i2 = 0; i2 < size - 1; i2++) for (j2 = 0; j2 < size - 1; j2++) {
        var s = g[i2][j2] + g[i2][j2 + 1] + g[i2 + 1][j2] + g[i2 + 1][j2 + 1];
        if (s === 0 || s === 4) p += 3;
      }
      var pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
      function match(arr, pat) {
        for (var q2 = 0; q2 < 11; q2++) if (arr[q2] !== pat[q2]) return false;
        return true;
      }
      for (i2 = 0; i2 < size; i2++) for (j2 = 0; j2 <= size - 11; j2++) {
        var rowArr = [], colArr = [];
        for (var k2 = 0; k2 < 11; k2++) { rowArr.push(g[i2][j2 + k2]); colArr.push(g[j2 + k2][i2]); }
        if (match(rowArr, pat1) || match(rowArr, pat2)) p += 40;
        if (match(colArr, pat1) || match(colArr, pat2)) p += 40;
      }
      var dark = 0;
      for (i2 = 0; i2 < size; i2++) for (j2 = 0; j2 < size; j2++) dark += g[i2][j2];
      var pct = dark * 100 / (size * size);
      p += Math.floor(Math.abs(pct - 50) / 5) * 10;
      return p;
    }

    var best = null, bestP = Infinity, bestMask = 0;
    for (var mk = 0; mk < 8; mk++) {
      var g2 = [];
      for (var yy2 = 0; yy2 < size; yy2++) g2.push(m[yy2].slice());
      for (var yy3 = 0; yy3 < size; yy3++) for (var xx3 = 0; xx3 < size; xx3++) {
        if (res[yy3][xx3]) continue;
        if (maskFn(mk, xx3, yy3)) g2[yy3][xx3] ^= 1;
      }
      /* format info для этой маски (ECC M = 00) */
      var fmt = bch((0 << 3) | mk, 0x537, 10) ^ 0x5412;
      for (var fi = 0; fi < 15; fi++) {
        var fb = ((fmt >> fi) & 1);
        /* вертикальная полоса (столбец 8) */
        if (fi < 6) g2[fi][8] = fb;
        else if (fi < 8) g2[fi + 1][8] = fb;
        else g2[size - 15 + fi][8] = fb;
        /* горизонтальная полоса (строка 8) */
        if (fi < 8) g2[8][size - 1 - fi] = fb;
        else if (fi === 8) g2[8][7] = fb;
        else g2[8][14 - fi] = fb;
      }
      g2[size - 8][8] = 1;
      var p3 = penalty(g2);
      if (p3 < bestP) { bestP = p3; best = g2; bestMask = mk; }
    }

    var out = [];
    for (var oy = 0; oy < size; oy++) {
      var row2 = [];
      for (var ox = 0; ox < size; ox++) row2.push(best[oy][ox] === 1);
      out.push(row2);
    }
    return { size: size, version: ver, mask: bestMask, matrix: out };
  }

  return { build: build };
})();



