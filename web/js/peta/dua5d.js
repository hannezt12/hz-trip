/* HZ Trip - Laman 2.5D (v0.27.40): diorama kartun pastel di kanvas. Warna blok menurut umur tanam, bendera kategori,
   papan tanda titik (tambah/ubah/hapus), jalan outline, lereng/semak/pohon di sisi lebung, jalan bantu dan drainase cekung, arah pandang, Kirim PNG.
   Satu rutin gambar (paint) dipakai layar dan PNG supaya hasilnya sama persis. */
(function () {
  'use strict';
  var HA = window.HzApp;
  if (!HA || !HA.ok) return;
  var S = HA.S;
  function esc(t) { return HA.esc(String(t)); }
  var FONT = "'Fredoka',system-ui,sans-serif";

  // ---------- warna umur ----------
  var SOIL = '#B08A62', SAND = '#E3D6B8', LEAF = '#7A7340', G0 = [185, 224, 140], G1 = [47, 107, 46];
  function lerp(a, b, t) { return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]; }
  function ageInfo(b) {
    var has = b.tn && /^\d{4}-\d{2}$/.test(b.tn), cy = b.cy ? String(b.cy).slice(0, 7) : '';
    if (has && cy && b.tn < cy) has = false; // tanam lama sebelum tebang selesai = belum ditanam ulang
    if (!has) return { col: cy ? SOIL : SAND, rows: false, h: cy ? 1.2 : 1.6 };
    var m = HA.lyb.umurM(b); if (m < 0) return { col: SAND, rows: false, h: 1.6 };
    if (m <= 2) return { col: SOIL, rows: true, h: 2 };
    if (m >= 13) return { col: LEAF, rows: false, h: 9 };
    var c = lerp(G0, G1, (m - 3) / 9); return { col: 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')', rows: false, h: 2.6 + 5.6 * (m - 3) / 9 };
  }
  function shade(css, k) { var m = /rgb\((\d+),(\d+),(\d+)\)/.exec(css), r, g, b; if (m) { r = +m[1]; g = +m[2]; b = +m[3]; } else { var n = parseInt(css.slice(1), 16); r = n >> 16; g = (n >> 8) & 255; b = n & 255; } return 'rgb(' + Math.max(0, Math.min(255, Math.round(r * k))) + ',' + Math.max(0, Math.min(255, Math.round(g * k))) + ',' + Math.max(0, Math.min(255, Math.round(b * k))) + ')'; }

  // ---------- util geometri ----------
  function inPoly(px, py, q) { var ins = false, i, j; for (i = 0, j = q.length - 1; i < q.length; j = i++) { if ((q[i][1] > py) !== (q[j][1] > py) && px < (q[j][0] - q[i][0]) * (py - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) ins = !ins; } return ins; }
  function spansAt(q, x) { // y-perpotongan garis vertikal x
    var ys = [], i, j, a, b; for (i = 0, j = q.length - 1; i < q.length; j = i++) { a = q[i]; b = q[j]; if ((a[0] > x) !== (b[0] > x)) ys.push(a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0])); }
    ys.sort(function (m, n) { return m - n; }); var best = null, k; for (k = 0; k + 1 < ys.length; k += 2) { if (!best || ys[k + 1] - ys[k] > best[1] - best[0]) best = [ys[k], ys[k + 1]]; } return best;
  }
  function edgeDist(px, py, q) { var m = 1e18, i, j, a, b, dx, dy, t, ex, ey; for (i = 0, j = q.length - 1; i < q.length; j = i++) { a = q[j]; b = q[i]; dx = b[0] - a[0]; dy = b[1] - a[1]; t = ((px - a[0]) * dx + (py - a[1]) * dy) / ((dx * dx + dy * dy) || 1); t = Math.max(0, Math.min(1, t)); ex = a[0] + dx * t - px; ey = a[1] + dy * t - py; m = Math.min(m, ex * ex + ey * ey); } return Math.sqrt(m); }
  function hash(a, b) { var h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); }
  function vnoise(x, y) { var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf); var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf; }
  function roundRing(q, r) { // poligon membulat (koordinat dunia), 4 titik per sudut
    var n = q.length, out = [], i, p0, p1, p2, d1, d2, rr, ax, ay, bx, by, t, u;
    for (i = 0; i < n; i++) {
      p0 = q[(i + n - 1) % n]; p1 = q[i]; p2 = q[(i + 1) % n];
      d1 = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) || 1; d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1; rr = Math.min(r, d1 / 2, d2 / 2);
      ax = p1[0] + (p0[0] - p1[0]) * rr / d1; ay = p1[1] + (p0[1] - p1[1]) * rr / d1; bx = p1[0] + (p2[0] - p1[0]) * rr / d2; by = p1[1] + (p2[1] - p1[1]) * rr / d2;
      for (t = 0; t <= 4; t++) { u = t / 4; out.push([(1 - u) * (1 - u) * ax + 2 * u * (1 - u) * p1[0] + u * u * bx, (1 - u) * (1 - u) * ay + 2 * u * (1 - u) * p1[1] + u * u * by]); }
    }
    return out;
  }
  function rpath(c, p, r) {
    var n = p.length, i, p0, p1, p2, d1, d2, rr, ax, ay, bx, by; c.beginPath();
    for (i = 0; i < n; i++) {
      p0 = p[(i + n - 1) % n]; p1 = p[i]; p2 = p[(i + 1) % n];
      d1 = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) || 1; d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1; rr = Math.min(r, d1 / 2, d2 / 2);
      ax = p1[0] + (p0[0] - p1[0]) * rr / d1; ay = p1[1] + (p0[1] - p1[1]) * rr / d1; bx = p1[0] + (p2[0] - p1[0]) * rr / d2; by = p1[1] + (p2[1] - p1[1]) * rr / d2;
      if (i) c.lineTo(ax, ay); else c.moveTo(ax, ay); c.quadraticCurveTo(p1[0], p1[1], bx, by);
    }
    c.closePath();
  }

  // sprite pohon (digambar sekali)
  var TREES = null;
  var BUSH = null;
  function bushSprites() {
    if (BUSH) return BUSH; BUSH = [];
    [['#5E7A34', '#7E9A44', '#A9C06A'], ['#6B7F3A', '#8FA64E', '#B8CB78'], ['#56703A', '#75924A', '#9FBA66']].forEach(function (cl) {
      var cv = document.createElement('canvas'); cv.width = cv.height = 32; var x = cv.getContext('2d');
      x.fillStyle = 'rgba(60,45,20,.25)'; x.beginPath(); x.ellipse(18, 21, 12, 7, 0, 0, 7); x.fill();
      x.fillStyle = cl[0]; x.beginPath(); x.arc(13, 17, 10, 0, 7); x.arc(21, 18, 8, 0, 7); x.fill();
      x.fillStyle = cl[1]; x.beginPath(); x.arc(13, 14, 7, 0, 7); x.arc(20, 15, 5, 0, 7); x.fill();
      x.fillStyle = cl[2]; x.beginPath(); x.arc(10, 11, 3.4, 0, 7); x.fill();
      BUSH.push(cv);
    });
    return BUSH;
  }
  function treeSprites() {
    if (TREES) return TREES; TREES = [];
    [['#2F6B2E', '#4C8F3A', '#7FBF5A'], ['#3E7F35', '#62A646', '#98D070'], ['#2A5E34', '#44843F', '#6DB056']].forEach(function (cl) {
      var cv = document.createElement('canvas'); cv.width = cv.height = 48; var x = cv.getContext('2d');
      x.fillStyle = 'rgba(60,45,20,.28)'; x.beginPath(); x.ellipse(27, 31, 17, 12, 0, 0, 7); x.fill();
      x.fillStyle = cl[0]; x.beginPath(); x.arc(22, 24, 17, 0, 7); x.fill();
      x.fillStyle = cl[1]; x.beginPath(); x.arc(20, 21, 13, 0, 7); x.fill();
      x.fillStyle = cl[2]; x.beginPath(); x.arc(16, 16, 7, 0, 7); x.fill();
      TREES.push(cv);
    });
    return TREES;
  }

  // ikon agama di atap (cakram berwarna dengan lambang putih)
  var ICS = null;
  function ibIcons() {
    if (ICS) return ICS; ICS = {};
    function mk(col, fn) { var cv = document.createElement('canvas'); cv.width = cv.height = 64; var x = cv.getContext('2d'); x.fillStyle = col; x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 3; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.lineCap = 'round'; fn(x); return cv; }
    ICS.masjid = mk('#2E9B68', function (x) { x.beginPath(); x.arc(30, 32, 14, .75, 5.5); x.arc(35, 32, 11, 5.2, 1.05, true); x.closePath(); x.fill(); var cx = 41, cy = 25; x.beginPath(); for (var k = 0; k < 10; k++) { var r = k % 2 ? 2.2 : 5, an = -Math.PI / 2 + k * Math.PI / 5; x.lineTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r); } x.closePath(); x.fill(); });
    ICS.gereja = mk('#3F6FB5', function (x) { x.lineWidth = 6; x.beginPath(); x.moveTo(32, 13); x.lineTo(32, 51); x.moveTo(21, 25); x.lineTo(43, 25); x.stroke(); });
    ICS.pura = mk('#D98A2B', function (x) { var k; for (k = 0; k < 8; k++) { var an = k * Math.PI / 4; x.beginPath(); x.ellipse(32 + Math.cos(an) * 12, 32 + Math.sin(an) * 12, 7, 3.5, an, 0, 7); x.fill(); } x.beginPath(); x.arc(32, 32, 5, 0, 7); x.fill(); });
    ICS.vihara = mk('#C8493B', function (x) { x.lineWidth = 3.5; x.beginPath(); x.arc(32, 32, 15, 0, 7); x.stroke(); x.lineWidth = 2.5; for (var k = 0; k < 8; k++) { var an = k * Math.PI / 4; x.beginPath(); x.moveTo(32, 32); x.lineTo(32 + Math.cos(an) * 15, 32 + Math.sin(an) * 15); x.stroke(); } x.beginPath(); x.arc(32, 32, 4, 0, 7); x.fill(); });
    ICS.umum = mk('#6B7A8F', function (x) { x.beginPath(); for (var k = 0; k < 8; k++) { var r = k % 2 ? 5 : 17, an = -Math.PI / 2 + k * Math.PI / 4; x.lineTo(32 + Math.cos(an) * r, 32 + Math.sin(an) * r); } x.closePath(); x.fill(); });
    return ICS;
  }
  // sprite tempat ibadah (kartun tegak, digambar sekali)
  var IBS = null;
  function ibSprites() {
    if (IBS) return IBS; IBS = {};
    function mk(fn) { var cv = document.createElement('canvas'); cv.width = cv.height = 64; var x = cv.getContext('2d'); x.fillStyle = 'rgba(60,45,20,.28)'; x.beginPath(); x.ellipse(32, 57, 24, 5, 0, 0, 7); x.fill(); x.lineJoin = 'round'; fn(x); return cv; }
    function box(x, X, Y, W, Hh, col) { x.fillStyle = col; x.strokeStyle = 'rgba(70,50,30,.45)'; x.lineWidth = 1.4; x.beginPath(); x.rect(X, Y, W, Hh); x.fill(); x.stroke(); }
    IBS.masjid = mk(function (x) {
      box(x, 8, 34, 34, 22, '#F3EBD3'); x.fillStyle = '#8FB8A0'; x.beginPath(); x.moveTo(26, 56); x.lineTo(26, 46); x.arc(30, 46, 4, Math.PI, 0); x.lineTo(34, 56); x.fill();
      x.fillStyle = '#3E9D6B'; x.beginPath(); x.arc(25, 34, 13, Math.PI, 0); x.fill(); x.strokeStyle = 'rgba(40,80,50,.6)'; x.lineWidth = 1.4; x.stroke();
      x.strokeStyle = '#D9B64A'; x.lineWidth = 2; x.beginPath(); x.moveTo(25, 21); x.lineTo(25, 15); x.stroke(); x.fillStyle = '#D9B64A'; x.beginPath(); x.arc(25, 14, 2, 0, 7); x.fill();
      box(x, 46, 16, 8, 40, '#F3EBD3'); x.fillStyle = '#3E9D6B'; x.beginPath(); x.moveTo(44, 16); x.lineTo(50, 5); x.lineTo(56, 16); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#8FB8A0'; x.fillRect(48.5, 26, 3, 5); x.fillRect(48.5, 38, 3, 5);
    });
    IBS.gereja = mk(function (x) {
      box(x, 10, 32, 34, 24, '#F3EBD3'); x.fillStyle = '#B5544A'; x.strokeStyle = 'rgba(70,40,30,.5)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(6, 33); x.lineTo(27, 16); x.lineTo(48, 33); x.closePath(); x.fill(); x.stroke();
      box(x, 40, 22, 12, 34, '#F3EBD3'); x.fillStyle = '#B5544A'; x.beginPath(); x.moveTo(38, 22); x.lineTo(46, 8); x.lineTo(54, 22); x.closePath(); x.fill(); x.stroke();
      x.strokeStyle = '#7A5C3C'; x.lineWidth = 2; x.beginPath(); x.moveTo(46, 8); x.lineTo(46, 1); x.moveTo(43, 4); x.lineTo(49, 4); x.stroke();
      x.fillStyle = '#7FA6C9'; x.beginPath(); x.arc(27, 42, 4, Math.PI, 0); x.lineTo(31, 50); x.lineTo(23, 50); x.fill();
    });
    IBS.pura = mk(function (x) {
      box(x, 14, 46, 36, 10, '#8A837B'); [[18, 28, 38], [11, 18, 52], [20, 8, 24]].forEach(function (r, i) { }); 
      var tiers = [[16, 36, 32, 46], [20, 28, 24, 36], [24, 20, 16, 28], [28, 12, 8, 20]];
      tiers.forEach(function (t, i) { x.fillStyle = i % 2 ? '#6D6762' : '#3E3A36'; x.strokeStyle = 'rgba(30,25,20,.5)'; x.lineWidth = 1.2; var w = 34 - i * 6, y = 44 - i * 9; x.beginPath(); x.moveTo(32 - w / 2 - 3, y + 2); x.lineTo(32 + w / 2 + 3, y + 2); x.lineTo(32 + w / 2 - 2, y - 9); x.lineTo(32 - w / 2 + 2, y - 9); x.closePath(); x.fill(); x.stroke(); });
      x.fillStyle = '#E3B13A'; x.beginPath(); x.moveTo(32, 3); x.lineTo(35, 11); x.lineTo(29, 11); x.closePath(); x.fill();
    });
    IBS.vihara = mk(function (x) {
      box(x, 10, 34, 44, 22, '#C8493B'); x.fillStyle = '#E3B13A'; x.strokeStyle = 'rgba(90,60,20,.5)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(3, 36); x.quadraticCurveTo(14, 36, 20, 22); x.lineTo(44, 22); x.quadraticCurveTo(50, 36, 61, 36); x.lineTo(54, 38); x.lineTo(10, 38); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#E3B13A'; x.beginPath(); x.moveTo(24, 22); x.quadraticCurveTo(28, 12, 32, 9); x.quadraticCurveTo(36, 12, 40, 22); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#7A3A2E'; x.fillRect(27, 44, 10, 12); x.fillStyle = '#F3EBD3'; x.fillRect(14, 42, 6, 6); x.fillRect(44, 42, 6, 6);
    });
    IBS.umum = mk(function (x) {
      box(x, 10, 34, 44, 22, '#F3EBD3'); x.fillStyle = '#C9694A'; x.strokeStyle = 'rgba(80,40,30,.5)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(5, 36); x.lineTo(32, 14); x.lineTo(59, 36); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#7A5C3C'; x.fillRect(28, 44, 8, 12); x.fillStyle = '#7FA6C9'; x.fillRect(15, 41, 7, 7); x.fillRect(42, 41, 7, 7);
      x.strokeStyle = '#7A5C3C'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(32, 14); x.lineTo(32, 4); x.stroke(); x.fillStyle = '#4CAF7A'; x.beginPath(); x.moveTo(32, 4); x.lineTo(42, 7); x.lineTo(32, 10); x.closePath(); x.fill();
    });
    return IBS;
  }

  function open(m) {
    if (!HA.lyb || !HA.masterMembers) return;
    var mem = HA.masterMembers(m), list = mem.in.concat(mem.man, mem.pend);
    if (!list.length) { HA.toast('Belum ada blok Terkonfirmasi di master ini'); return; }
    var old = document.getElementById('d5Ed'); if (old) old.remove();
    // ---- geometri datar ----
    var la0 = 0, n0 = 0; list.forEach(function (b) { b.pts.forEach(function (p) { la0 += p[0]; n0++; }); }); la0 /= n0;
    var kx = Math.cos(la0 * Math.PI / 180);
    function toXY(p) { return [p[1] * kx * 111320, -p[0] * 110540]; }
    function toLL(x, y) { return [-y / 110540, x / (kx * 111320)]; }
    var BX0 = 1e18, BX1 = -1e18, BY0 = 1e18, BY1 = -1e18;
    var G = list.map(function (b) {
      var q = b.pts.map(toXY), x0 = 1e18, x1 = -1e18, y0 = 1e18, y1 = -1e18;
      q.forEach(function (v) { x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); });
      BX0 = Math.min(BX0, x0); BX1 = Math.max(BX1, x1); BY0 = Math.min(BY0, y0); BY1 = Math.max(BY1, y1);
      var cx = (x0 + x1) / 2, sp = spansAt(q, cx) || [y0, y1], a = window.HzBlok && HzBlok.areaHa ? HzBlok.areaHa(b.pts) : 0;
      var age = ageInfo(b), fl = [], seen = {};
      try { (HA.BT && HA.BT.itemsOf ? HA.BT.itemsOf(b) : []).forEach(function (it) { if (HA.tandaNoCat(it)) return; var k = it.cat; if (seen[k]) return; seen[k] = 1; var ci = HA.tandaCatInfo(it); fl.push({ col: ci.col, name: ci.name }); }); } catch (e) {}
      fl.sort(function (u, v) { return u.name < v.name ? -1 : 1; });
      return { b: b, q: q, x0: x0, x1: x1, y0: y0, y1: y1, cx: cx, ya: sp[0], yb: sp[1], col: age.col, rows: age.rows, h: age.h, dir: +b.dir || 0, rs: +b.sp || +S.settings.rowSp || 1.5, nm: String(b.name == null ? '' : b.name).replace(/\s+/g, '').slice(0, 6), ar: a < 10 ? a.toFixed(1) : String(Math.round(a)), fl: fl };
    });
    G.sort(function (a, b) { return (a.y0 + a.y1) - (b.y0 + b.y1); });
    G.forEach(function (g) { g.rq = roundRing(g.q, Math.max(2.5, Math.min(18, Math.min(g.x1 - g.x0, g.y1 - g.y0) * .2))); });
    var LK = (HA.lakesList ? HA.lakesList() : []).map(function (l) { var q = (l.pts || []).map(toXY); return { q: q, nm: l.name || '', rv: l.kind === 'river' }; }).filter(function (l) { return l.q.length > 2; });
    LK.forEach(function (l) { l.x0 = 1e18; l.x1 = -1e18; l.y0 = 1e18; l.y1 = -1e18; l.q.forEach(function (p) { l.x0 = Math.min(l.x0, p[0]); l.x1 = Math.max(l.x1, p[0]); l.y0 = Math.min(l.y0, p[1]); l.y1 = Math.max(l.y1, p[1]); }); });
    var LN = []; (HA.linesList ? HA.linesList() : []).forEach(function (ln) { var q = (ln.pts || []).map(toXY); if (q.length > 1 && q.some(function (p) { return p[0] > BX0 - 80 && p[0] < BX1 + 80 && p[1] > BY0 - 80 && p[1] < BY1 + 80; })) LN.push({ q: q, t: ln.type, w: +ln.w || 2 }); });
    var MX0 = BX0, MX1 = BX1, MY0 = BY0, MY1 = BY1; // batas master (blok saja)
    // danau/sungai dekat blok ikut masuk batas laman (dalam 300 m)
    LK = LK.filter(function (l) { return l.x1 > BX0 - 300 && l.x0 < BX1 + 300 && l.y1 > BY0 - 300 && l.y0 < BY1 + 300; });
    LK.forEach(function (l) { BX0 = Math.min(BX0, l.x0); BX1 = Math.max(BX1, l.x1); BY0 = Math.min(BY0, l.y0); BY1 = Math.max(BY1, l.y1); });
    // ---- indeks blok dan lebung ----
    var CSZ = 60, cells = {};
    G.forEach(function (g, gi) { for (var cx = Math.floor(g.x0 / CSZ); cx <= Math.floor(g.x1 / CSZ); cx++) for (var cy = Math.floor(g.y0 / CSZ); cy <= Math.floor(g.y1 / CSZ); cy++) { var k = cx + '_' + cy; (cells[k] || (cells[k] = [])).push(gi); } });
    function blockAt(px, py) { var a = cells[Math.floor(px / CSZ) + '_' + Math.floor(py / CSZ)]; if (!a) return -1; for (var j = 0; j < a.length; j++) { var g = G[a[j]]; if (px >= g.x0 && px <= g.x1 && py >= g.y0 && py <= g.y1 && inPoly(px, py, g.q)) return a[j]; } return -1; }
    function lakeAt(px, py) { for (var j = 0; j < LK.length; j++) { var L0 = LK[j]; if (px < L0.x0 || px > L0.x1 || py < L0.y0 || py > L0.y1) continue; if (inPoly(px, py, L0.q)) return j; } return -1; }
    function lakeNear(px, py, pad) { for (var j = 0; j < LK.length; j++) { var L0 = LK[j]; if (px < L0.x0 - pad || px > L0.x1 + pad || py < L0.y0 - pad || py > L0.y1 + pad) continue; if (inPoly(px, py, L0.q) || edgeDist(px, py, L0.q) < pad) return true; } return false; }
    // titik-titik untuk "Pas layar" (kotak tiap blok dan lebung)
    var FITP = []; G.forEach(function (g) { FITP.push([g.x0, g.y0], [g.x1, g.y0], [g.x0, g.y1], [g.x1, g.y1]); }); LK.forEach(function (l) { FITP.push([l.x0, l.y0], [l.x1, l.y0], [l.x0, l.y1], [l.x1, l.y1]); });
    // ---- garis (jalan bantu, drainase): bagian di dalam blok menempel di blok (cekung), selebihnya di tanah ----
    var LNG = [];
    LN.forEach(function (ln) {
      var q = ln.q, wm = ln.t === 'drain' ? Math.max(2.4, ln.w * 2.2) : (ln.w >= 6 ? ln.w : Math.max(3, ln.w * 2)), run = null, i, k, a, b, len, nn, p0, p1, gi;
      function flush() { if (run && run.pts.length > 1) { run.x0 = 1e18; run.x1 = -1e18; run.y0 = 1e18; run.y1 = -1e18; run.pts.forEach(function (p) { run.x0 = Math.min(run.x0, p[0]); run.x1 = Math.max(run.x1, p[0]); run.y0 = Math.min(run.y0, p[1]); run.y1 = Math.max(run.y1, p[1]); }); if (run.gi >= 0) (G[run.gi].ln || (G[run.gi].ln = [])).push(run); else LNG.push(run); } run = null; }
      for (i = 0; i + 1 < q.length; i++) {
        a = q[i]; b = q[i + 1]; len = Math.hypot(b[0] - a[0], b[1] - a[1]); nn = Math.max(1, Math.ceil(len / 10));
        for (k = 0; k < nn; k++) {
          p0 = [a[0] + (b[0] - a[0]) * k / nn, a[1] + (b[1] - a[1]) * k / nn]; p1 = [a[0] + (b[0] - a[0]) * (k + 1) / nn, a[1] + (b[1] - a[1]) * (k + 1) / nn];
          gi = blockAt((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
          if (!run || run.gi !== gi) { flush(); run = { t: ln.t, wm: wm, gi: gi, pts: [p0] }; }
          run.pts.push(p1);
        }
      }
      flush();
    });
    // ---- lebung: semak 2-3 m, lereng = sisa tanah sampai jalan blok (6 m), jalan di celah antar lebung (<= 15 m) ----
    var SL = [], ROADL = [], ITM = [], SBN = 0;
    function smoothRun(pts) { var r, i, o; for (r = 0; r < 2; r++) { o = pts.map(function (p) { return p.slice(); }); for (i = 1; i + 1 < pts.length; i++) { o[i][0] = (pts[i - 1][0] + pts[i][0] + pts[i + 1][0]) / 3; o[i][1] = (pts[i - 1][1] + pts[i][1] + pts[i + 1][1]) / 3; } pts = o; } return pts; }
    LK.forEach(function (l) {
      var q = l.q, n = q.length, per = 0, i, k, S = [], a, b, len, st;
      for (i = 0; i < n; i++) per += Math.hypot(q[(i + 1) % n][0] - q[i][0], q[(i + 1) % n][1] - q[i][1]);
      var step = Math.max(4, Math.min(14, per / 1400));
      for (i = 0; i < n; i++) { a = q[i]; b = q[(i + 1) % n]; len = Math.hypot(b[0] - a[0], b[1] - a[1]); st = Math.max(1, Math.round(len / step)); for (k = 0; k < st; k++) S.push({ x: a[0] + (b[0] - a[0]) * k / st, y: a[1] + (b[1] - a[1]) * k / st }); }
      var m = S.length; if (m < 3) return;
      var raw = [], rd = [];
      for (i = 0; i < m; i++) {
        var pa = S[(i + m - 1) % m], pb = S[(i + 1) % m], tx = pb.x - pa.x, ty = pb.y - pa.y, tl = Math.hypot(tx, ty) || 1, nx = ty / tl, ny = -tx / tl, hit = 0, kind = 0, d, hx, hy, lim = 1e9, road = 0, g;
        if (inPoly(S[i].x + nx * 1.5, S[i].y + ny * 1.5, q)) { nx = -nx; ny = -ny; }
        S[i].nx = nx; S[i].ny = ny; S[i].tx = tx / tl; S[i].ty = ty / tl;
        for (d = 1.5; d <= 60; d += 2) { hx = S[i].x + nx * d; hy = S[i].y + ny * d; if (blockAt(hx, hy) >= 0) { kind = 1; hit = d; break; } if (lakeAt(hx, hy) >= 0) { kind = 2; hit = d; break; } }
        g = hit - 1;
        if (kind === 1 && g <= 50) lim = Math.max(0, g - 6);
        else if (kind === 2 && g <= 50) { if (g <= 15) { lim = Math.max(0, (g - 6) / 2); road = g; } else lim = Math.max(0, g / 2 - .5); }
        raw.push(lim >= 1e8 ? 13 : lim); rd.push(road);
      }
      for (i = 0; i < m; i++) { var s2 = 0, j2; for (j2 = -3; j2 <= 3; j2++) s2 += raw[(i + j2 + m) % m]; S[i].o = Math.min(raw[i], s2 / 7); if (S[i].o < .6) S[i].o = 0; S[i].sm = Math.min(2.8, S[i].o); }
      // jalan di celah antar lebung
      var run = null, sg = 0;
      for (i = 0; i <= m; i++) {
        var ii = i % m;
        if (i < m && rd[ii]) { var s3 = S[ii]; if (!run) { run = { pts: [], g: 0 }; } run.pts.push([s3.x + s3.nx * rd[ii] / 2, s3.y + s3.ny * rd[ii] / 2]); run.g += rd[ii]; }
        else if (run) { if (run.pts.length > 1) { var pp = smoothRun(run.pts), rr = { pts: pp, w: Math.max(3, Math.min(6, run.g / run.pts.length - 2)), x0: 1e18, x1: -1e18, y0: 1e18, y1: -1e18 }; pp.forEach(function (p) { rr.x0 = Math.min(rr.x0, p[0]); rr.x1 = Math.max(rr.x1, p[0]); rr.y0 = Math.min(rr.y0, p[1]); rr.y1 = Math.max(rr.y1, p[1]); }); ROADL.push(rr); } run = null; }
      }
      SL.push({ l: l, S: S });
      // semak (di tepi) dan pohon (di lereng) hanya di sisi lebung
      for (i = 0; i < m; i++) {
        var s4 = S[i], o = s4.o, v = vnoise(s4.x / 25, s4.y / 25), bx, by;
        if (SBN < 9000 && o > .8 && v > (l.rv ? .34 : .44)) {
          var dd = .6 + hash(i, s4.x) * Math.max(.2, Math.min(2.6, o - .8)), jt = (hash(s4.y, i) - .5) * step; bx = s4.x + s4.nx * dd + s4.tx * jt; by = s4.y + s4.ny * dd + s4.ty * jt;
          if (lakeAt(bx, by) < 0 && blockAt(bx, by) < 0) { ITM.push({ x: bx, y: by, r: 2 + hash(by, bx) * 2.2, v: Math.floor(hash(bx, 3) * 3), o: hash(bx, by), b: 1 }); SBN++; }
          if (v > .66 && o > 1.6) { bx = s4.x + s4.nx * (dd * .6 + .3) - s4.tx * jt; by = s4.y + s4.ny * (dd * .6 + .3) - s4.ty * jt; if (lakeAt(bx, by) < 0 && blockAt(bx, by) < 0) { ITM.push({ x: bx, y: by, r: 1.8 + hash(bx, by) * 1.6, v: Math.floor(hash(by, 5) * 3), o: hash(by, bx), b: 1 }); SBN++; } }
        }
        if (SBN < 9000 && o - s4.sm >= 5 && hash(i, s4.y) < (v > .5 ? .22 : .08)) {
          var dt = s4.sm + 2 + hash(s4.x, i) * (o - s4.sm - 4); bx = s4.x + s4.nx * dt; by = s4.y + s4.ny * dt;
          if (lakeAt(bx, by) < 0 && blockAt(bx, by) < 0) { ITM.push({ x: bx, y: by, r: 3.2 + hash(bx, by) * 2.6, v: Math.floor(hash(by, 7) * 3), o: hash(by, bx), b: 0 }); SBN++; }
        }
      }
    });
    // ---- di luar master: semak ringan dan blok kebun sebelah (hanya ilustrasi) ----
    var DB = [];
    (function () {
      var DC = 40, M2 = 640, gx0 = MX0 - M2, gy0 = MY0 - M2, gw = Math.ceil((MX1 - MX0 + 2 * M2) / DC) + 1, gh = Math.ceil((MY1 - MY0 + 2 * M2) / DC) + 1, i, j, D;
      if (gw * gh > 450000 || !G.length) return;
      D = new Float32Array(gw * gh); for (i = 0; i < D.length; i++) D[i] = 1e9;
      G.forEach(function (g) { var r = g.q, k, a, b, len, st, t, cx, cy; for (k = 0; k < r.length; k++) { a = r[k]; b = r[(k + 1) % r.length]; len = Math.hypot(b[0] - a[0], b[1] - a[1]); st = Math.max(1, Math.ceil(len / 20)); for (t = 0; t < st; t++) { cx = Math.floor((a[0] + (b[0] - a[0]) * t / st - gx0) / DC); cy = Math.floor((a[1] + (b[1] - a[1]) * t / st - gy0) / DC); if (cx >= 0 && cy >= 0 && cx < gw && cy < gh) D[cy * gw + cx] = 0; } } });
      function at(x, y) { return D[y * gw + x]; }
      for (j = 0; j < gh; j++) for (i = 0; i < gw; i++) { var v = at(i, j); if (i > 0) v = Math.min(v, at(i - 1, j) + 1); if (j > 0) { v = Math.min(v, at(i, j - 1) + 1); if (i > 0) v = Math.min(v, at(i - 1, j - 1) + 1.414); if (i < gw - 1) v = Math.min(v, at(i + 1, j - 1) + 1.414); } D[j * gw + i] = v; }
      for (j = gh - 1; j >= 0; j--) for (i = gw - 1; i >= 0; i--) { var w2 = at(i, j); if (i < gw - 1) w2 = Math.min(w2, at(i + 1, j) + 1); if (j < gh - 1) { w2 = Math.min(w2, at(i, j + 1) + 1); if (i < gw - 1) w2 = Math.min(w2, at(i + 1, j + 1) + 1.414); if (i > 0) w2 = Math.min(w2, at(i - 1, j + 1) + 1.414); } D[j * gw + i] = w2; }
      function dm(px, py) { var cx = Math.floor((px - gx0) / DC), cy = Math.floor((py - gy0) / DC); if (cx < 0 || cy < 0 || cx >= gw || cy >= gh) return 9999; return D[cy * gw + cx] * DC; }
      // sumbu utama kebun menentukan arah petak ilustrasi
      var mxm = 0, mym = 0, sxx = 0, syy = 0, sxy = 0;
      G.forEach(function (g) { mxm += g.cx; mym += (g.y0 + g.y1) / 2; }); mxm /= G.length; mym /= G.length;
      G.forEach(function (g) { var dx = g.cx - mxm, dy = (g.y0 + g.y1) / 2 - mym; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; });
      var al = G.length > 3 ? .5 * Math.atan2(2 * sxy, sxx - syy) : 0, ca = Math.cos(al), sa = Math.sin(al), TW = 180, TH = 300, u0 = 1e18, u1 = -1e18, v0 = 1e18, v1 = -1e18, cn = [[MX0 - 540, MY0 - 540], [MX1 + 540, MY0 - 540], [MX0 - 540, MY1 + 540], [MX1 + 540, MY1 + 540]];
      cn.forEach(function (p) { var u = (p[0] - mxm) * ca + (p[1] - mym) * sa, v = -(p[0] - mxm) * sa + (p[1] - mym) * ca; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); });
      var cols = ['#DDDDB6', '#D4DCAA', '#E1D8B2', '#D0DAB2', '#DBD9AE'], ti, tj, occ = {};
      for (ti = Math.floor(u0 / TW); ti <= Math.ceil(u1 / TW) && DB.length < 420; ti++) for (tj = Math.floor(v0 / TH); tj <= Math.ceil(v1 / TH) && DB.length < 420; tj++) {
        if (hash(ti * 1.7 + 3, tj * 2.3 + 5) > .64) continue;
        var uc = (ti + .5) * TW + (hash(ti, tj) - .5) * 24, vc = (tj + .5) * TH + (hash(tj, ti) - .5) * 24, hw = (TW - 22) / 2 * (.8 + .2 * hash(ti + 9, tj)), hh2 = (TH - 22) / 2 * (.8 + .2 * hash(ti, tj + 9)), co = [[-hw, -hh2], [hw, -hh2], [hw, hh2], [-hw, hh2]], q2 = [], ok = true, k;
        for (k = 0; k < 4; k++) { var uu = uc + co[k][0], vv = vc + co[k][1]; q2.push([mxm + uu * ca - vv * sa, mym + uu * sa + vv * ca]); }
        var wc = [mxm + uc * ca - vc * sa, mym + uc * sa + vc * ca], dc = dm(wc[0], wc[1]);
        if (dc < 150 || dc > 560) continue;
        for (k = 0; k < 4 && ok; k++) { if (dm(q2[k][0], q2[k][1]) < 110 || lakeNear(q2[k][0], q2[k][1], 30)) ok = false; }
        if (!ok || lakeNear(wc[0], wc[1], 30) || blockAt(wc[0], wc[1]) >= 0) continue;
        var x0 = 1e18, x1 = -1e18, y0 = 1e18, y1 = -1e18; q2.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
        var db = { dec: true, q: q2, x0: x0, x1: x1, y0: y0, y1: y1, cx: (x0 + x1) / 2, col: cols[Math.floor(hash(ti, tj + 4) * cols.length)], rows: false, h: 1.4, dir: 0, nm: '', ar: '', fl: [] };
        db.rq = roundRing(q2, 14); DB.push(db);
        for (var ox = Math.floor(x0 / 24); ox <= Math.floor(x1 / 24); ox++) for (var oy = Math.floor(y0 / 24); oy <= Math.floor(y1 / 24); oy++) if (inPoly(ox * 24 + 12, oy * 24 + 12, q2)) occ[ox + '_' + oy] = 1;
      }
      var cntB = 0, gx, gy;
      for (gx = MX0 - 520; gx < MX1 + 520 && cntB < 2200; gx += 20) for (gy = MY0 - 520; gy < MY1 + 520 && cntB < 2200; gy += 20) {
        var px = gx + (hash(gx, gy) - .5) * 18, py = gy + (hash(gy, gx) - .5) * 18, dd2 = dm(px, py);
        if (dd2 < 95 || dd2 > 540) continue; if (vnoise(px / 40, py / 40) < .6 || hash(px, py + 2) > .55) continue;
        if (occ[Math.floor(px / 24) + '_' + Math.floor(py / 24)] || lakeNear(px, py, 36) || blockAt(px, py) >= 0) continue;
        ITM.push({ x: px, y: py, r: 2.4 + hash(py, px) * 2.2, v: Math.floor(hash(px, 4) * 3), o: hash(px, py + 6), b: 2 }); cntB++;
      }
    })();
    // ---- objek: perumahan, kantor, lapangan, tempat ibadah, jembatan (gaya 2.5D per jenis) ----
    var OGR = [], BR = [];
    (function () {
      var ob = HA.obj; if (!ob) return; var OBX = [];
      var HC = [['#F1E6C8', '#C9694A'], ['#EADFBE', '#B85C3E'], ['#F4EBD3', '#D4893F'], ['#E3DCC8', '#8D8F96'], ['#F0E2C0', '#A9503C'], ['#EFE7D2', '#C98A4A']], total = 0;
      function pca(q) {
        var mx = 0, my = 0, sxx = 0, syy = 0, sxy = 0, i, u0 = 1e18, u1 = -1e18, v0 = 1e18, v1 = -1e18;
        q.forEach(function (p) { mx += p[0]; my += p[1]; }); mx /= q.length; my /= q.length;
        q.forEach(function (p) { var dx = p[0] - mx, dy = p[1] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; });
        var al = .5 * Math.atan2(2 * sxy, sxx - syy), ca = Math.cos(al), sa = Math.sin(al);
        q.forEach(function (p) { var u = (p[0] - mx) * ca + (p[1] - my) * sa, v = -(p[0] - mx) * sa + (p[1] - my) * ca; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); });
        return { al: al, ca: ca, sa: sa, mx: mx, my: my, u0: u0, u1: u1, v0: v0, v1: v1 };
      }
      function bbx(q) { var x0 = 1e18, x1 = -1e18, y0 = 1e18, y1 = -1e18; q.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); return { x0: x0, x1: x1, y0: y0, y1: y1 }; }
      function wd(o, u, v) { return [o.mx + u * o.ca - v * o.sa, o.my + u * o.sa + v * o.ca]; }
      function allIn(q, pts) { return pts.every(function (p) { return inPoly(p[0], p[1], q); }); }
      function lakeHit(x, y) { return lakeAt(x, y) >= 0; }
      ob.objs().forEach(function (o) {
        var j = ob.jBy(o.j); if (!j || !o.pts || !o.pts.length) return; var g = ob.gaya(j); if (!g) return;
        var q = o.pts.map(toXY), bb2 = bbx(q); if (bb2.x1 < BX0 - 300 || bb2.x0 > BX1 + 300 || bb2.y1 < BY0 - 300 || bb2.y0 > BY1 + 300) return;
        var nm = String(o.note || '').split('\n')[0].trim().slice(0, 12); var xm = g === 'lapangan' ? 70 : 32; OBX.push([bb2.x0 - xm, bb2.x1 + xm, bb2.y0 - xm, bb2.y1 + xm]);
        if (o.t === 'pg' && q.length > 2) {
          var pc = pca(q), rec = { q: q, x0: bb2.x0, x1: bb2.x1, y0: bb2.y0, y1: bb2.y1, ob: pc };
          function fitBox(f0, sq) { // kotak pas di dalam poligon menurut sumbu utama
            var cu = (pc.u0 + pc.u1) / 2, cv2 = (pc.v0 + pc.v1) / 2, f = f0, hl, hw, c0, ok = false;
            for (; f >= .35; f -= .07) { hl = (pc.u1 - pc.u0) / 2 * f; hw = (pc.v1 - pc.v0) / 2 * f; if (sq) hl = hw = Math.min(hl, hw); c0 = [wd(pc, cu - hl, cv2 - hw), wd(pc, cu + hl, cv2 - hw), wd(pc, cu + hl, cv2 + hw), wd(pc, cu - hl, cv2 + hw)]; if (allIn(q, c0)) { ok = true; break; } }
            if (!ok) { hl = Math.max(2, (pc.u1 - pc.u0) / 4); hw = Math.max(2, (pc.v1 - pc.v0) / 4); if (sq) hl = hw = Math.min(hl, hw); }
            return { hl: Math.max(1.5, hl), hw: Math.max(1.5, hw), c: wd(pc, cu, cv2) };
          }
          if (g === 'lapangan') { rec.k = 'field'; OGR.push(rec); }
          else if (g === 'rumah') { // satu atap segitiga sama sisi sepanjang sumbu utama (poligon panjang = perumahan satu baris)
            var fr = fitBox(.92, false), rh0 = Math.min(9, fr.hw * 1.732);
            ITM.push({ b: 4, x: fr.c[0], y: fr.c[1], a: pc.al, hl: fr.hl, hw: fr.hw, wh: 1.3, rh: rh0, wc: '#F3E7C9', rc: '#EE8A34', o: 0 });
          } else if (g === 'kantor') { // ±4 lantai
            rec.k = 'yard'; OGR.push(rec); var fk = fitBox(.84, false);
            ITM.push({ b: 5, x: fk.c[0], y: fk.c[1], a: pc.al, hl: fk.hl, hw: fk.hw, wh: 21, rh: 0, wc: '#EEF1F3', rc: '#86AFCF', nm: nm || String(j.name).slice(0, 12), o: 0 });
          } else if (g === 'ibadah') { // ±2 lantai, ikon agama di atap
            rec.k = 'yard'; OGR.push(rec); var fi = fitBox(.84, true);
            ITM.push({ b: 5, x: fi.c[0], y: fi.c[1], a: pc.al, hl: fi.hl, hw: fi.hw, wh: 7, rh: 0, wc: '#F5EFDD', rc: '#D9CFAE', ib: ob.ib(o, j), nm: '', o: 0 });
          } else if (g === 'tower') { // segi empat mengerucut, 3 lantai
            var ft = fitBox(.9, true);
            ITM.push({ b: 4, x: ft.c[0], y: ft.c[1], a: pc.al, hl: ft.hl, hw: ft.hw, wh: 21, rh: 4, tp: .55, hip: true, wc: '#FF4B1F', rc: '#FFD60A', o: 0 });
          } else if (g === 'pabrik') { // ±3 lantai dengan cerobong dan asap
            rec.k = 'yard'; OGR.push(rec); var fp = fitBox(.84, false), ch = Math.max(2, Math.min(fp.hl, fp.hw) * .16), cx0 = fp.hl * .55, cy0 = -fp.hw * .5, ca3 = Math.cos(pc.al), sa3 = Math.sin(pc.al);
            ITM.push({ b: 5, x: fp.c[0], y: fp.c[1], a: pc.al, hl: fp.hl, hw: fp.hw, wh: 35, rh: 0, wc: '#E4DED2', rc: '#9AA3AB', nm: nm, o: 0 });
            ITM.push({ b: 4, x: fp.c[0] + cx0 * ca3 - cy0 * sa3, y: fp.c[1] + cx0 * sa3 + cy0 * ca3, a: pc.al, hl: ch, hw: ch, wh: 52, rh: 0, tp: .8, wc: '#B5533C', rc: '#6E3A2A', smoke: true, o: 0 });
          }
        } else if (o.t === 'pt' && g === 'ibadah') {
          ITM.push({ b: 3, x: q[0][0], y: q[0][1], ib: ob.ib(o, j), r: 9, o: 0 });
        } else if (g === 'jembatan') {
          var pts = q;
          if (o.t === 'pt') { // titik: arahkan melintasi lebung terdekat
            var best = null, bd = 80; SL.forEach(function (sl) { sl.S.forEach(function (s5) { var dd = Math.hypot(s5.x - q[0][0], s5.y - q[0][1]); if (dd < bd) { bd = dd; best = s5; } }); });
            if (!best) return; var nx = best.nx, ny = best.ny, a1 = 0, b1 = 0, d2;
            for (d2 = 0; d2 < 90; d2 += 1) { if (lakeAt(q[0][0] + nx * d2, q[0][1] + ny * d2) < 0 && d2 > 0) break; a1 = d2; }
            for (d2 = 0; d2 < 90; d2 += 1) { if (lakeAt(q[0][0] - nx * d2, q[0][1] - ny * d2) < 0 && d2 > 0) break; b1 = d2; }
            if (a1 + b1 < 3) { a1 = 8; b1 = 8; }
            pts = [[q[0][0] - nx * (b1 + 3), q[0][1] - ny * (b1 + 3)], [q[0][0] + nx * (a1 + 3), q[0][1] + ny * (a1 + 3)]];
          } else if (pts.length < 2) return;
          var bq = bbx(pts); BR.push({ q: pts, x0: bq.x0 - 8, x1: bq.x1 + 8, y0: bq.y0 - 8, y1: bq.y1 + 8 });
        }
      });
      // tidak ada semak hiasan di atas atau dekat objek buatan
      if (OBX.length) ITM = ITM.filter(function (t) { if (t.b !== 2) return true; return !OBX.some(function (r) { return t.x >= r[0] && t.x <= r[1] && t.y >= r[2] && t.y <= r[3]; }); });
    })();
    // ---- papan tanda titik ----
    function signs() {
      var out = [], bb = [BX0 - 150, BX1 + 150, BY0 - 150, BY1 + 150];
      HA.tandaData().items.forEach(function (it) { if (it.t !== 'pt' || !it.name) return; var p = toXY(it.pts[0]); if (p[0] < bb[0] || p[0] > bb[1] || p[1] < bb[2] || p[1] > bb[3]) return; var ci = HA.tandaCatInfo(it); out.push({ it: it, x: p[0], y: p[1], nm: String(it.name).slice(0, 8), col: ci.nocat ? '#bdb59d' : ci.col }); });
      return out;
    }
    var SG = signs();
    // ---- elemen ----
    var el = document.createElement('div'); el.id = 'd5Ed'; el.className = 'd5Ed';
    el.innerHTML = '<div class="d5h"><b class="d5t">2.5D · ' + esc(m.name) + '</b><button class="ib d5x" id="d5Bk" aria-label="Tutup"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="d5c" id="d5C"><canvas id="d5Cv"></canvas><button class="d5cmp" id="d5Cmp" aria-label="Arah pandang"><svg width="34" height="34" viewBox="0 0 34 34"><g id="d5CmpA"><circle cx="17" cy="17" r="15" fill="#FFF8E6" stroke="#7A5C3C" stroke-width="1.6"/><path d="M17 5l5 12h-10z" fill="#C2574B"/><path d="M17 29l-5-12h10z" fill="#B9B08F"/><text x="17" y="15.6" text-anchor="middle" font-size="7" font-weight="700" fill="#fff" font-family="sans-serif">U</text></g></svg><span id="d5CmpT">Selatan</span></button><div class="d5hint" id="d5Hint" style="display:none">Ketuk peta untuk menaruh papan</div></div>' +
      '<div class="d5b"><button class="btn" id="d5Add">+ Papan</button><button class="btn" id="d5Tilt">Tegak</button><button class="btn" id="d5Fit">Pas layar</button><button class="btn pri" id="d5Send">Kirim PNG</button></div>' +
      '<div class="d5q" id="d5Q" style="display:none"></div>';
    document.body.appendChild(el);
    var $e = function (id) { return el.querySelector('#' + id); }, cv = $e('d5Cv'), C = $e('d5C'), ctx = cv.getContext('2d'), DPR = window.devicePixelRatio || 1;
    var t0 = S.settings && S.settings.d5tilt, r0 = S.settings && +S.settings.d5rot, V = { s: 1, cx: 0, cy: 0, f: 1, phi: t0 === true ? 35 : (+t0 === 35 || +t0 === 55 ? +t0 : 0), rot: (r0 === 45 || r0 === -45) ? r0 : 0 };
    var addMode = false, fast = false, fastT = 0, raf = 0, FK = 1.7, ROAD = '#E7D5AE', ALL = G.concat(DB), sortRot = null;
    // ---------- kamera perspektif (rot = arah pandang: 0 selatan, 45 barat daya, -45 tenggara) ----------
    function cam(W, H, s, phi, cx, cy, rot) {
      var ph = phi * Math.PI / 180, sp = Math.sin(ph), cp = Math.cos(ph), th = (rot || 0) * Math.PI / 180, cr = Math.cos(th), sr = Math.sin(th), F = FK * Math.max(W, H) / s, px0 = W / 2, py0 = H * .56;
      return {
        sp: sp, cp: cp, F: F, px0: px0, py0: py0,
        P: function (x, y, h) { var dx = x - cx, dy = y - cy, u = dx * cr + dy * sr, d = dx * sr - dy * cr, v = d * cp + h * sp, z = d * sp - h * cp, den = F + z; if (den < F * .15) den = F * .15; var f = F / den; return [px0 + s * u * f, py0 - s * v * f, f]; },
        U: function (sx, sy) { var mm = (py0 - sy) / s, den = F * cp - mm * sp; if (den <= F * .03) return null; var d = mm * F / den, f = F / (F + d * sp), u = (sx - px0) / (s * f); return [cx + u * cr + d * sr, cy + u * sr - d * cr]; }
      };
    }
    function curCam() { return cam(C.clientWidth, C.clientHeight, V.s, V.phi, V.cx, V.cy, V.rot); }
    function fit() {
      var w = C.clientWidth, h = C.clientHeight, cp = Math.cos(V.phi * Math.PI / 180), th = V.rot * Math.PI / 180, cr = Math.cos(th), sr = Math.sin(th), bcx = (BX0 + BX1) / 2, bcy = (BY0 + BY1) / 2, u0 = 1e18, u1 = -1e18, d0 = 1e18, d1 = -1e18;
      FITP.forEach(function (p) { var dx = p[0] - bcx, dy = p[1] - bcy, u = dx * cr + dy * sr, d = dx * sr - dy * cr; u0 = Math.min(u0, u); u1 = Math.max(u1, u); d0 = Math.min(d0, d); d1 = Math.max(d1, d); });
      if (u1 <= u0) { u0 = -50; u1 = 50; d0 = -50; d1 = 50; }
      var s = Math.min((w - 16) / Math.max(1, u1 - u0), (h - 16) / Math.max(1, (d1 - d0) * cp)); if (V.phi > 0) s *= V.phi > 40 ? .7 : .8;
      var cu = (u0 + u1) / 2, cd = (d0 + d1) / 2; V.f = s; V.s = s; V.cx = bcx + cu * cr + cd * sr; V.cy = bcy + cu * sr - cd * cr;
    }
    function clampV() { var mx = Math.min((BX1 - BX0) * .25, 320), my = Math.min((BY1 - BY0) * .25, 320); V.cx = Math.max(BX0 - mx, Math.min(BX1 + mx, V.cx)); V.cy = Math.max(BY0 - my, Math.min(BY1 + my, V.cy)); }
    function size() { var w = C.clientWidth, h = C.clientHeight; cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
    // urutan gambar jauh -> dekat menurut arah pandang
    function ensureSort(rot) {
      if (sortRot === rot) return; sortRot = rot; var th = rot * Math.PI / 180, cr = Math.cos(th), sr = Math.sin(th);
      ALL.forEach(function (g) { g.kk = (g.y0 + g.y1) / 2 * cr - g.cx * sr; }); ALL.sort(function (a, b) { return a.kk - b.kk; });
      ITM.forEach(function (t) { t.kk = t.y * cr - t.x * sr; }); ITM.sort(function (a, b) { return a.kk - b.kk; });
    }

    // ---------- rutin gambar (layar dan PNG) ----------
    function paint(c, W, H, s, phi, rot, cxw, cyw, dpr, quick) {
      ensureSort(rot);
      var K = cam(W, H, s, phi, cxw, cyw, rot), P = K.P, sp = K.sp, i, j, t, d, p, g;
      c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#EAEBCB'; c.fillRect(0, 0, W * dpr, H * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.lineJoin = 'round'; c.lineCap = 'round';
      // kotak dunia yang terlihat
      var cs = [K.U(0, 0), K.U(W, 0), K.U(0, H), K.U(W, H)], wx0 = 1e18, wx1 = -1e18, wy0 = 1e18, wy1 = -1e18, mg = 60 / s;
      cs.forEach(function (q) { if (!q) q = [cxw, cyw - 6 * K.F]; wx0 = Math.min(wx0, q[0]); wx1 = Math.max(wx1, q[0]); wy0 = Math.min(wy0, q[1]); wy1 = Math.max(wy1, q[1]); });
      wx0 -= mg; wx1 += mg; wy0 -= mg * 1.5; wy1 += mg * 1.5;
      function seen(x0, x1, y0, y1) { return x1 >= wx0 && x0 <= wx1 && y1 >= wy0 && y0 <= wy1; }
      function chunk(pts, closed, wm, add, color, ox, oy) { // goresan lebar (meter dunia) mengikuti perspektif per potongan
        var n = pts.length, step = 6, a, b, k, fm, last = closed ? n : n - 1, x, y; c.strokeStyle = color; ox = ox || 0; oy = oy || 0;
        for (a = 0; a < last; a += step) { c.beginPath(); c.moveTo(pts[a][0] + ox, pts[a][1] + oy); fm = 0; for (k = 1; k <= step && a + k <= last; k++) { b = pts[(a + k) % n]; c.lineTo(b[0] + ox, b[1] + oy); fm += b[2]; } fm /= Math.max(1, Math.min(step, last - a)); c.lineWidth = Math.max(1, wm * s * fm + add); c.stroke(); }
      }
      function groove(pts, wm, floor) { // cekungan lembut (Neumorphic)
        if (quick) { chunk(pts, false, wm, 0, floor); return; }
        chunk(pts, false, wm, 2.4, '#FBFAEA', 1.2, 1.4); chunk(pts, false, wm, 2.4, '#A99E7C', -1.1, -1.3); chunk(pts, false, wm, 0, floor); chunk(pts, false, wm * .62, 0, 'rgba(60,50,30,.13)', -.9, -1);
      }
      function rp(arr) { c.beginPath(); for (var k = 0; k < arr.length; k++) { if (k) c.lineTo(arr[k][0], arr[k][1]); else c.moveTo(arr[k][0], arr[k][1]); } c.closePath(); }
      // lebung: lereng (sisa tanah) timbul, semak 3 m, air cekung
      SL.forEach(function (o) {
        var l = o.l; if (!seen(l.x0 - 70, l.x1 + 70, l.y0 - 70, l.y1 + 70)) return;
        var S = o.S, m = S.length, out = new Array(m), ed = new Array(m), k, sm, fm = 0;
        for (k = 0; k < m; k++) { sm = S[k]; out[k] = P(sm.x + sm.nx * sm.o, sm.y + sm.ny * sm.o, 0); ed[k] = P(sm.x, sm.y, 0); fm += ed[k][2]; } fm /= m;
        if (!quick) {
          c.save(); c.shadowColor = 'rgba(80,100,50,.55)'; c.shadowBlur = 9 * dpr; c.shadowOffsetX = 3 * dpr; c.shadowOffsetY = 4 * dpr; c.fillStyle = '#DCE4AE'; rp(out); c.fill(); c.restore();
          c.save(); c.shadowColor = 'rgba(255,255,240,.9)'; c.shadowBlur = 9 * dpr; c.shadowOffsetX = -3 * dpr; c.shadowOffsetY = -3 * dpr; c.fillStyle = '#DCE4AE'; rp(out); c.fill(); c.restore();
        } else { c.fillStyle = '#DCE4AE'; rp(out); c.fill(); }
        c.strokeStyle = '#C9D597'; c.lineWidth = Math.max(1, 1.1 * s * fm); rp(out); c.stroke();
        if (!quick) { // garis lereng di tengah lereng yang cukup lebar
          c.strokeStyle = 'rgba(150,168,98,.55)'; c.lineWidth = Math.max(1, .9 * s * fm); var on = false;
          for (k = 0; k <= m; k++) { sm = S[k % m]; if (k < m && sm.o - sm.sm >= 6) { var mp = P(sm.x + sm.nx * (sm.sm + (sm.o - sm.sm) * .5), sm.y + sm.ny * (sm.sm + (sm.o - sm.sm) * .5), 0); if (!on) { c.beginPath(); c.moveTo(mp[0], mp[1]); on = true; } else c.lineTo(mp[0], mp[1]); } else if (on) { c.stroke(); on = false; } }
        }
        chunk(ed, true, 5.6, 0, '#A3B375');
        c.strokeStyle = '#D9F0FA'; c.lineWidth = Math.max(2, Math.min(10, 1.8 * s * fm)); rp(ed); c.stroke(); c.fillStyle = '#A9D9F1'; rp(ed); c.fill();
        if (!quick) { // air cekung: bayangan dalam gelap di atas-kiri, cahaya di bawah-kanan
          c.save(); rp(ed); c.clip(); c.strokeStyle = '#A9D9F1'; c.lineWidth = Math.max(5, 7 * s * fm + 3);
          c.shadowColor = 'rgba(30,70,100,.6)'; c.shadowBlur = 12 * dpr; c.shadowOffsetX = 5 * dpr; c.shadowOffsetY = 6 * dpr; rp(ed); c.stroke();
          c.shadowColor = 'rgba(235,250,255,.85)'; c.shadowOffsetX = -4 * dpr; c.shadowOffsetY = -5 * dpr; rp(ed); c.stroke(); c.restore();
        }
      });
      // jalan di celah antar lebung (6 m)
      ROADL.forEach(function (r) { if (!seen(r.x0 - 10, r.x1 + 10, r.y0 - 10, r.y1 + 10)) return; chunk(r.pts.map(function (q) { return P(q[0], q[1], 0); }), false, r.w, 0, ROAD); });
      // halaman perumahan/kantor dan lapangan
      OGR.forEach(function (r) {
        if (!seen(r.x0, r.x1, r.y0, r.y1)) return;
        var fld = r.k === 'field', pts = r.q.map(function (q) { return P(q[0], q[1], fld ? .3 : .1); }), fm = 0; pts.forEach(function (q) { fm += q[2]; }); fm /= pts.length;
        c.fillStyle = fld ? '#9ECB6E' : '#E8E0BE'; rp(pts); c.fill();
        if (fld) {
          var ob2 = r.ob, k2, W2 = Math.ceil((ob2.v1 - ob2.v0) / 6); c.save(); rp(pts); c.clip(); c.fillStyle = '#ABD67C';
          for (k2 = 0; k2 < W2; k2 += 2) { var qd = [[ob2.u0 - 5, ob2.v0 + k2 * 6], [ob2.u1 + 5, ob2.v0 + k2 * 6], [ob2.u1 + 5, ob2.v0 + (k2 + 1) * 6], [ob2.u0 - 5, ob2.v0 + (k2 + 1) * 6]].map(function (z) { var w = [ob2.mx + z[0] * ob2.ca - z[1] * ob2.sa, ob2.my + z[0] * ob2.sa + z[1] * ob2.ca]; return P(w[0], w[1], .3); }); rp(qd); c.fill(); }
          c.restore();
          c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = Math.max(1.2, .9 * s * fm); rp(pts); c.stroke();
          var wU = ob2.u1 - ob2.u0, wV = ob2.v1 - ob2.v0, long = wU >= wV, ln2 = long ? [[(ob2.u0 + ob2.u1) / 2, ob2.v0], [(ob2.u0 + ob2.u1) / 2, ob2.v1]] : [[ob2.u0, (ob2.v0 + ob2.v1) / 2], [ob2.u1, (ob2.v0 + ob2.v1) / 2]];
          function W3(z) { var w = [ob2.mx + z[0] * ob2.ca - z[1] * ob2.sa, ob2.my + z[0] * ob2.sa + z[1] * ob2.ca]; return P(w[0], w[1], .3); }
          var pa = W3(ln2[0]), pb = W3(ln2[1]); c.beginPath(); c.moveTo(pa[0], pa[1]); c.lineTo(pb[0], pb[1]); c.stroke();
          var rr = Math.min(wU, wV) * .17, cu2 = (ob2.u0 + ob2.u1) / 2, cv3 = (ob2.v0 + ob2.v1) / 2; c.beginPath();
          for (k2 = 0; k2 <= 28; k2++) { var an = k2 / 28 * 6.2832, pp = W3([cu2 + Math.cos(an) * rr, cv3 + Math.sin(an) * rr]); if (k2) c.lineTo(pp[0], pp[1]); else c.moveTo(pp[0], pp[1]); } c.stroke();
        } else { c.strokeStyle = '#D6CAA0'; c.lineWidth = Math.max(1, .9 * s * fm); rp(pts); c.stroke(); }
      });
      // blok: proyeksi cincin dasar dan atap (termasuk blok ilustrasi di luar master)
      var vis = [], pxw;
      ALL.forEach(function (g) {
        if (!seen(g.x0, g.x1, g.y0, g.y1)) return;
        var cc = P((g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2, 0); pxw = (g.x1 - g.x0) * s * cc[2]; g.fc = cc[2]; g.px = pxw;
        var ring = pxw < 18 ? g.q : g.rq, hh = g.h * (phi > 0 ? 1 : .5), B = new Array(ring.length), T = new Array(ring.length), k, a, b2;
        for (k = 0; k < ring.length; k++) { a = P(ring[k][0], ring[k][1], 0); b2 = P(ring[k][0], ring[k][1], hh); B[k] = a; T[k] = b2; }
        g.B = B; g.T = T; g.hh = hh; g.lift = T[0][1] - B[0][1]; vis.push(g);
      });
      function path(arr, ofx, ofy) { c.beginPath(); for (var k = 0; k < arr.length; k++) { if (k) c.lineTo(arr[k][0] + ofx, arr[k][1] + ofy); else c.moveTo(arr[k][0] + ofx, arr[k][1] + ofy); } c.closePath(); }
      // jalan outline 6 m menempel di blok (satu warna, tanpa garis tepi; antar blok menyatu)
      c.strokeStyle = ROAD; vis.forEach(function (g) { c.lineWidth = Math.max(2.2, 12 * s * g.fc); path(g.B, 0, 0); c.stroke(); });
      // jalan dan drainase di luar blok
      LNG.forEach(function (r) {
        if (!seen(r.x0 - 10, r.x1 + 10, r.y0 - 10, r.y1 + 10)) return; var pts = r.pts.map(function (q) { return P(q[0], q[1], 0); });
        if (r.t === 'drain') groove(pts, r.wm, '#A9D9F1'); else if (r.wm >= 6) chunk(pts, false, r.wm, 0, ROAD); else groove(pts, r.wm, '#DCCB9F');
      });
      // jembatan: dek kayu, pagar, dan bayangan di atas lebung/drainase
      BR.forEach(function (br) {
        if (!seen(br.x0, br.x1, br.y0, br.y1)) return;
        var q = br.q.slice(), n0 = q.length, hd = 1.1, WD = 6.4, i2;
        var d0 = [q[1][0] - q[0][0], q[1][1] - q[0][1]], l0 = Math.hypot(d0[0], d0[1]) || 1; q[0] = [q[0][0] - d0[0] / l0 * 2, q[0][1] - d0[1] / l0 * 2];
        var d1 = [q[n0 - 1][0] - q[n0 - 2][0], q[n0 - 1][1] - q[n0 - 2][1]], l1 = Math.hypot(d1[0], d1[1]) || 1; q[n0 - 1] = [q[n0 - 1][0] + d1[0] / l1 * 2, q[n0 - 1][1] + d1[1] / l1 * 2];
        for (i2 = 0; i2 + 1 < q.length; i2++) {
          var a = q[i2], b = q[i2 + 1], dx = b[0] - a[0], dy = b[1] - a[1], ln = Math.hypot(dx, dy) || 1, nx = -dy / ln * WD / 2, ny = dx / ln * WD / 2, hh = WD * .0 + hd;
          var L0 = [a[0] + nx, a[1] + ny], L1 = [b[0] + nx, b[1] + ny], R0 = [a[0] - nx, a[1] - ny], R1 = [b[0] - nx, b[1] - ny];
          function quad(p0, p1, p2, p3, h, col, st) { var z = [P(p0[0], p0[1], h), P(p1[0], p1[1], h), P(p2[0], p2[1], h), P(p3[0], p3[1], h)]; rp(z); c.fillStyle = col; c.fill(); if (st) { c.strokeStyle = st; c.lineWidth = 1; c.stroke(); } }
          if (!quick) { c.save(); c.translate(2, 3); quad(L0, L1, R1, R0, 0, 'rgba(30,70,100,.28)'); c.restore(); }
          var mL = P((L0[0] + L1[0]) / 2, (L0[1] + L1[1]) / 2, hd), mR = P((R0[0] + R1[0]) / 2, (R0[1] + R1[1]) / 2, hd), farL = mL[2] < mR[2];
          function rail(A, B2) { // pagar: tiang dan palang
            var ra = P(A[0], A[1], hd), rb = P(B2[0], B2[1], hd + 1.2), k, steps = Math.max(1, Math.round(ln / 3.2));
            c.strokeStyle = '#8A6844'; c.lineWidth = Math.max(1, .45 * s * ra[2]);
            for (k = 0; k <= steps; k++) { var px = A[0] + (B2[0] - A[0]) * k / steps, py = A[1] + (B2[1] - A[1]) * k / steps, f0 = P(px, py, hd), f1 = P(px, py, hd + 1.2); c.beginPath(); c.moveTo(f0[0], f0[1]); c.lineTo(f1[0], f1[1]); c.stroke(); }
            var t0 = P(A[0], A[1], hd + 1.2), t1 = P(B2[0], B2[1], hd + 1.2); c.lineWidth = Math.max(1.2, .6 * s * ra[2]); c.strokeStyle = '#6B4F33'; c.beginPath(); c.moveTo(t0[0], t0[1]); c.lineTo(t1[0], t1[1]); c.stroke(); void rb;
          }
          if (farL) rail(L0, L1); else rail(R0, R1);
          quad(L0, L1, R1, R0, hd, '#CDA574', '#9B7545');
          if (!quick) { c.strokeStyle = 'rgba(120,85,45,.55)'; c.lineWidth = Math.max(.8, .3 * s * mL[2]); var pn = Math.max(1, Math.round(ln / 1.8), 1), k3; for (k3 = 1; k3 < pn; k3++) { var tx = k3 / pn, p0 = P(L0[0] + (L1[0] - L0[0]) * tx, L0[1] + (L1[1] - L0[1]) * tx, hd), p1 = P(R0[0] + (R1[0] - R0[0]) * tx, R0[1] + (R1[1] - R0[1]) * tx, hd); c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); } }
          if (farL) rail(R0, R1); else rail(L0, L1);
        }
      });
      if (!quick) { c.fillStyle = 'rgba(80,60,30,.26)'; vis.forEach(function (g) { var o = Math.max(1.5, Math.min(7, 1.8 * s * g.fc)); path(g.B, o * .8, o * 1.1); c.fill(); }); }
      // semak dan pohon (hanya di sisi lebung) digambar urut jauh-dekat bersama blok
      var cnt = 0; for (i = 0; i < ITM.length; i++) { t = ITM[i]; if (t.x >= wx0 && t.x <= wx1 && t.y >= wy0 && t.y <= wy1) cnt++; }
      var frac = Math.min(1, (quick ? 700 : 3000) / Math.max(1, cnt)), sprites = treeSprites(), bush = bushSprites(), ti = 0;
      function drawBox(t) {
        var ca = Math.cos(t.a), sa2 = Math.sin(t.a), hl = t.hl, hw = t.hw, wh = t.wh, rh = t.rh, cc = P(t.x, t.y, wh), szpx = Math.max(hl, hw) * 2 * s * cc[2], k, i2;
        if (cc[0] < -80 - szpx || cc[1] < -120 - szpx || cc[0] > W + 80 + szpx || cc[1] > H + 80 + szpx || szpx < 2) return;
        if (szpx < 6) { c.fillStyle = t.rc; c.fillRect(cc[0] - szpx * .45, cc[1] - szpx * .4, szpx * .9, szpx * .7); return; }
        var cs2 = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(function (z) { return [t.x + z[0] * ca - z[1] * sa2, t.y + z[0] * sa2 + z[1] * ca]; }), B = cs2.map(function (z) { return P(z[0], z[1], 0); }), tp = t.tp || 1, T = cs2.map(function (z) { return P(t.x + (z[0] - t.x) * tp, t.y + (z[1] - t.y) * tp, wh); }), faces = [], LT = [-.6, -.8];
        function lit(nx, ny, bonus) { var l = Math.hypot(nx, ny) || 1; return .64 + .36 * Math.max(0, (nx * LT[0] + ny * LT[1]) / l) + (bonus || 0); }
        function nrm(i3) { var a = cs2[i3], b = cs2[(i3 + 1) % 4], ex = b[0] - a[0], ey = b[1] - a[1]; return [ey, -ex]; }
        function face(pts, col, nx, ny, bonus) { var z = 0; pts.forEach(function (q) { z += 1 / q[2]; }); faces.push({ pts: pts, col: shade(col, Math.min(1.08, lit(nx, ny, bonus))), z: z / pts.length }); }
        for (i2 = 0; i2 < 4; i2++) { var nn = nrm(i2); face([B[i2], B[(i2 + 1) % 4], T[(i2 + 1) % 4], T[i2]], t.wc, nn[0], nn[1], 0); }
        if (rh > 0 && t.hip) { // atap limas
          var ap = P(t.x, t.y, wh + rh); for (i2 = 0; i2 < 4; i2++) { var nh = nrm(i2); face([T[i2], T[(i2 + 1) % 4], ap], t.rc, nh[0], nh[1], .1); }
          face([T[0], T[1], T[2], T[3]], t.rc, LT[0], LT[1], 0);
        } else if (rh > 0) {
          var ra = P(t.x - ca * hl, t.y - sa2 * hl, wh + rh), rb = P(t.x + ca * hl, t.y + sa2 * hl, wh + rh), n0 = nrm(0), n2 = nrm(2), n1 = nrm(1), n3 = nrm(3);
          face([T[3], T[0], ra], t.wc, n3[0], n3[1], 0); face([T[1], T[2], rb], t.wc, n1[0], n1[1], 0);
          face([T[0], T[1], rb, ra], t.rc, n0[0], n0[1], .12); face([T[2], T[3], ra, rb], t.rc, n2[0], n2[1], .12);
        } else face([T[0], T[1], T[2], T[3]], t.rc, LT[0], LT[1], .25);
        faces.sort(function (u, v) { return v.z - u.z; });
        c.lineJoin = 'round'; faces.forEach(function (f2) { c.beginPath(); f2.pts.forEach(function (q, i3) { if (i3) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); c.closePath(); c.fillStyle = f2.col; c.fill(); if (szpx > 14) { c.strokeStyle = 'rgba(60,40,20,.32)'; c.lineWidth = .9; c.stroke(); } });
        if (t.ib && !quick && szpx > 16) { var ic = ibIcons()[t.ib] || ibIcons().umum, dz = Math.min(64, szpx * .55); c.drawImage(ic, cc[0] - dz / 2, cc[1] - dz / 2, dz, dz); }
        if (t.smoke && !quick) { var pk = [[0, 4, 1.2], [1.8, 11, 1.7], [4, 19, 2.3]]; pk.forEach(function (u2, n2) { var sp2 = P(t.x + u2[0], t.y - u2[0] * .4, wh + u2[1]), rr2 = Math.max(2.5, 2.6 * u2[2] * s * sp2[2]); c.fillStyle = 'rgba(240,240,240,' + (.85 - n2 * .18) + ')'; c.strokeStyle = 'rgba(150,150,150,.35)'; c.lineWidth = 1; c.beginPath(); c.arc(sp2[0], sp2[1], rr2, 0, 7); c.fill(); c.stroke(); }); }
        if (t.nm && !quick && szpx > 44) {
          var f3 = Math.max(8, Math.min(17, szpx * .17)); c.font = '600 ' + f3 + 'px ' + FONT; var tw = c.measureText(t.nm).width, mw = szpx * .92; if (tw > mw) { f3 *= mw / tw; c.font = '600 ' + f3 + 'px ' + FONT; }
          c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = Math.max(2, f3 * .22); c.strokeStyle = 'rgba(255,255,255,.92)'; c.fillStyle = '#3B4A57'; c.strokeText(t.nm, cc[0], cc[1]); c.fillText(t.nm, cc[0], cc[1]);
        }
        void k;
      }
      function drawItem(t) {
        var mr = t.hl ? Math.max(t.hl, t.hw) + 4 : 0;
        if (t.o > frac || t.x < wx0 - mr || t.x > wx1 + mr || t.y < wy0 - mr || t.y > wy1 + mr) return;
        if (t.b === 4 || t.b === 5) { drawBox(t); return; }
        if (t.b === 3) { p = P(t.x, t.y, 0); d = Math.max(14, Math.min(84, 20 * s * p[2])); if (p[0] < -d || p[1] < -d * 2 || p[0] > W + d || p[1] > H + d) return; c.drawImage(ibSprites()[t.ib] || ibSprites().umum, p[0] - d / 2, p[1] - d * .9, d, d); return; }
        p = P(t.x, t.y, 0); d = Math.max(3, Math.min(t.b ? 16 : 28, t.r * 2 * s * p[2])); if (p[0] < -d || p[1] < -d * 2 || p[0] > W + d || p[1] > H + d) return;
        if (t.b === 2) { c.globalAlpha = .7; c.drawImage(bush[t.v], p[0] - d / 2, p[1] - d * (.5 + .3 * sp), d, d); c.globalAlpha = 1; return; }
        c.drawImage(t.b ? bush[t.v] : sprites[t.v], p[0] - d / 2, p[1] - d * (.5 + .3 * sp), d, d);
      }
      vis.forEach(function (g) {
        while (ti < ITM.length && ITM[ti].kk < g.kk) drawItem(ITM[ti++]);
        var B = g.B, T = g.T, lift = g.lift, steps = Math.min(8, Math.ceil(Math.abs(lift) / 2));
        if (steps > 0 && Math.abs(lift) > .6) { // dinding: lapisan antara dasar dan atap
          c.fillStyle = shade(g.col, .62);
          for (j = 0; j <= steps; j++) { var u = j / steps; c.beginPath(); for (var k = 0; k < B.length; k++) { var x = B[k][0] + (T[k][0] - B[k][0]) * u, y = B[k][1] + (T[k][1] - B[k][1]) * u; if (k) c.lineTo(x, y); else c.moveTo(x, y); } c.closePath(); c.fill(); }
        }
        path(T, 0, 0); c.fillStyle = g.col; c.fill();
        if (g.px < 7) return;
        c.save(); path(T, 0, 0); c.clip();
        if (!quick && g.rows) { // larikan jarang: 1 garis tiap 25 lajur (jarak lajur blok x 25), lurus di dunia
          var spW = 25 * (g.rs || 1.5), rd = Math.hypot(g.x1 - g.x0, g.y1 - g.y0) / 2, kn = Math.min(120, Math.ceil(rd / spW)), dr = g.dir * Math.PI / 180, vx = Math.cos(dr), vy = -Math.sin(dr), ux = -vy, uy = vx, mx = g.cx, my = (g.y0 + g.y1) / 2;
          c.strokeStyle = 'rgba(150,195,110,.7)'; c.lineWidth = Math.max(1.8, Math.min(5, 1.1 * s * g.fc)); c.beginPath();
          for (j = -kn; j <= kn; j++) { var ox = mx + ux * j * spW, oy = my + uy * j * spW, p1 = P(ox - vx * rd, oy - vy * rd, g.h), p2 = P(ox + vx * rd, oy + vy * rd, g.h); c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); }
          c.stroke();
        }
        if (g.ln) g.ln.forEach(function (r) { // jalan bantu dan drainase di atas blok, cekung
          var pts = r.pts.map(function (q) { return P(q[0], q[1], g.hh); });
          groove(pts, r.wm, r.t === 'drain' ? '#A9D9F1' : (r.wm >= 6 ? ROAD : '#DCCB9F'));
        });
        if (!quick) { var bv = Math.max(3, Math.min(6, g.px * .06)); c.lineWidth = bv; path(T, bv * .5, bv * .5); c.strokeStyle = 'rgba(255,255,255,.55)'; c.stroke(); path(T, -bv * .5, -bv * .5); c.strokeStyle = 'rgba(70,50,20,.3)'; c.stroke(); }
        c.restore();
      });
      while (ti < ITM.length) drawItem(ITM[ti++]);
      // kabut tipis di kejauhan
      if (phi > 0) { var hz = c.createLinearGradient(0, 0, 0, K.py0 * 1.05); hz.addColorStop(0, 'rgba(234,235,203,' + (.78 * sp) + ')'); hz.addColorStop(1, 'rgba(234,235,203,0)'); c.fillStyle = hz; c.fillRect(0, 0, W, K.py0 * 1.05); }
      if (quick) return;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      vis.forEach(function (g) {
        if (g.dec) return;
        var a1 = P(g.cx, g.ya, g.hh), a2 = P(g.cx, g.yb, g.hh), span = Math.abs(a2[1] - a1[1]), fsc = Math.max(.7, Math.min(1.35, g.fc)), bw = g.px, cx = a1[0], f, hasFl;
        if (rot) { a1 = P(g.cx, (g.y0 + g.y1) / 2, g.hh); cx = a1[0]; span = Math.max(24, Math.min(bw * .8, Math.max(g.x1 - g.x0, g.y1 - g.y0) * s * g.fc * K.cp * .6)); a1 = [cx, a1[1] - span / 2]; }
        f = Math.min(15 * fsc, bw * .8 / 4.4, span / 3.2); hasFl = g.fl.length && span >= 46 && bw >= 30;
        if (hasFl) {
          var fh = Math.max(9, Math.min(22, bw * .2)), fw = fh * .95, n = g.fl.length, avail = bw * .78, step = Math.max(fw * .5, Math.min(fw, (avail - fw) / Math.max(1, n - 1))), cn = Math.min(n, Math.max(1, Math.floor((avail - fw) / (fw * .5)) + 1)), x0 = cx - step * (cn - 1) / 2, by = a1[1] + span * .36;
          for (j = 0; j < cn; j++) {
            var fx = x0 + j * step; c.fillStyle = 'rgba(70,50,20,.3)'; c.beginPath(); c.ellipse(fx + 1.5, by + 1, fw * .3, fh * .1, 0, 0, 7); c.fill();
            c.strokeStyle = '#7A5C3C'; c.lineWidth = Math.max(1.4, fh * .1); c.beginPath(); c.moveTo(fx, by); c.lineTo(fx, by - fh); c.stroke();
            c.fillStyle = g.fl[j].col; c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(fx, by - fh); c.quadraticCurveTo(fx + fw * .55, by - fh * 1.05, fx + fw, by - fh * .78); c.quadraticCurveTo(fx + fw * .6, by - fh * .6, fx, by - fh * .5); c.closePath(); c.fill(); c.stroke();
          }
        }
        if (f >= 6.5 && g.nm) {
          var yc = a1[1] + span * (hasFl ? .68 : .5);
          c.font = '600 ' + f + 'px ' + FONT; c.lineWidth = Math.max(2, f * .22); c.strokeStyle = 'rgba(255,255,255,.9)'; c.fillStyle = '#4A3B2A';
          c.strokeText(g.nm, cx, yc - f * .55); c.fillText(g.nm, cx, yc - f * .55);
          c.font = '600 ' + (f * .8) + 'px ' + FONT; c.strokeText(g.ar, cx, yc + f * .5); c.fillText(g.ar, cx, yc + f * .5);
        }
      });
      c.font = '600 12px ' + FONT; c.fillStyle = '#5B93B3'; LK.forEach(function (l) { if (!l.nm) return; var q = l.q, a = 0, b = 0; q.forEach(function (v) { a += v[0]; b += v[1]; }); a /= q.length; b /= q.length; var pp = P(a, b, 0); if (pp[0] > 0 && pp[0] < W && pp[1] > 0 && pp[1] < H) c.fillText(l.nm, pp[0], pp[1]); });
      SG.forEach(function (sg) {
        var pp = P(sg.x, sg.y, 0), px2 = pp[0], py2 = pp[1]; sg.hb = null; if (px2 < -40 || py2 < -50 || px2 > W + 40 || py2 > H + 20) return;
        var k2 = Math.max(.75, Math.min(1.3, pp[2])), fs = 11 * k2, bh = 18 * k2, ph = 14 * k2; c.font = '600 ' + fs + 'px ' + FONT; var bw = Math.max(34 * k2, c.measureText(sg.nm).width + 14 * k2); sg.hb = [px2 - bw / 2, py2 - ph - bh, bw, bh + ph];
        c.fillStyle = 'rgba(70,50,20,.3)'; c.beginPath(); c.ellipse(px2 + 2, py2 + 1, 5 * k2, 2 * k2, 0, 0, 7); c.fill();
        c.fillStyle = '#7A5C3C'; c.fillRect(px2 - 1.5 * k2, py2 - ph, 3 * k2, ph);
        rpath(c, [[px2 - bw / 2, py2 - ph - bh], [px2 + bw / 2, py2 - ph - bh], [px2 + bw / 2, py2 - ph], [px2 - bw / 2, py2 - ph]], 5 * k2); c.fillStyle = '#FFF8E6'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
        c.fillStyle = sg.col; c.fillRect(px2 - bw / 2 + 4 * k2, py2 - ph - bh + 2.5 * k2, bw - 8 * k2, 3 * k2);
        c.fillStyle = '#4A3B2A'; c.fillText(sg.nm, px2, py2 - ph - bh / 2 + 2 * k2);
      });
    }
    function draw() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; paint(ctx, C.clientWidth, C.clientHeight, V.s, V.phi, V.rot, V.cx, V.cy, DPR, fast); }); }
    function moving() { fast = true; clearTimeout(fastT); fastT = setTimeout(function () { fast = false; draw(); }, 140); draw(); }

    // ---------- gestur ----------
    var Pt = {}, tapT = 0, tapXY = null, pinch = null;
    function pn() { return Object.keys(Pt).length; }
    function rel(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function shiftBy(a, b) { if (a && b) { V.cx += a[0] - b[0]; V.cy += a[1] - b[1]; clampV(); } }
    cv.addEventListener('pointerdown', function (e) {
      try { cv.setPointerCapture(e.pointerId); } catch (er) {}
      var r = rel(e); Pt[e.pointerId] = { x: r[0], y: r[1] };
      if (pn() === 1) { tapT = Date.now(); tapXY = { x: r[0], y: r[1], m: 0 }; }
      else { tapXY = null; var k = Object.keys(Pt), a = Pt[k[0]], b = Pt[k[1]]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: V.s }; }
    });
    cv.addEventListener('pointermove', function (e) {
      var p = Pt[e.pointerId]; if (!p) return; var r = rel(e);
      if (pn() === 1) { if (tapXY) tapXY.m += Math.abs(r[0] - p.x) + Math.abs(r[1] - p.y); var K = curCam(); shiftBy(K.U(p.x, p.y), K.U(r[0], r[1])); p.x = r[0]; p.y = r[1]; moving(); }
      else if (pn() === 2 && pinch) {
        p.x = r[0]; p.y = r[1]; var k = Object.keys(Pt), a = Pt[k[0]], b = Pt[k[1]], d = Math.hypot(a.x - b.x, a.y - b.y) || 1; zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.s * d / pinch.d);
      }
    });
    function zoomAt(mx, my, ns) { ns = Math.max(V.f * .6, Math.min(V.f * 80, ns)); var A = curCam().U(mx, my); V.s = ns; var B = curCam().U(mx, my); shiftBy(A, B); moving(); }
    function up(e) {
      var had = Pt[e.pointerId]; delete Pt[e.pointerId]; if (!had) return; if (pn() < 2) pinch = null;
      if (pn() === 0 && tapXY && tapXY.m < 10 && Date.now() - tapT < 450 && e.type === 'pointerup') tap(tapXY.x, tapXY.y);
      if (pn() === 1) tapXY = null;
    }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function (e) { e.preventDefault(); var r = rel(e); zoomAt(r[0], r[1], V.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2)); }, { passive: false });

    // ---------- ketuk: tambah papan / ubah papan ----------
    function q(html) { var b = $e('d5Q'); b.innerHTML = html; b.style.display = 'flex'; return b; }
    function qClose() { $e('d5Q').style.display = 'none'; $e('d5Q').innerHTML = ''; }
    function refreshSigns() { SG = signs(); draw(); if (HA.KM && HA.KM.sync) HA.KM.sync(); }
    function tap(sx, sy) {
      var i, sg;
      for (i = SG.length - 1; i >= 0; i--) { sg = SG[i]; if (sg.hb && sx >= sg.hb[0] && sx <= sg.hb[0] + sg.hb[2] && sy >= sg.hb[1] && sy <= sg.hb[1] + sg.hb[3]) { editSign(sg); return; } }
      if (addMode) { var w = curCam().U(sx, sy); if (w) newSign(toLL(w[0], w[1])); }
    }
    function nameForm(title, val, onOk, onDel) {
      var b = q('<div class="d5qc"><div class="d5qt">' + esc(title) + '</div><input type="text" id="d5Nm" maxlength="8" placeholder="Nama (maks 8 huruf)" value="' + esc(val) + '"><div class="d5qr">' + (onDel ? '<button class="btn danger" id="d5Dl">Hapus</button>' : '') + '<button class="btn" id="d5Cn">Batal</button><button class="btn pri" id="d5Ok">Simpan</button></div></div>');
      var inp = b.querySelector('#d5Nm'); setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 60);
      b.querySelector('#d5Cn').onclick = qClose;
      b.querySelector('#d5Ok').onclick = function () { var v = inp.value.replace(/\s+/g, ' ').trim().slice(0, 8); if (!v) { HA.toast('Isi nama papan'); return; } qClose(); onOk(v); };
      if (onDel) b.querySelector('#d5Dl').onclick = function () { qClose(); onDel(); };
    }
    function newSign(ll) {
      nameForm('PAPAN BARU', '', function (v) {
        var br = HA.tandaBrush ? HA.tandaBrush() : {}, it = { id: HA.tandaNewId(), t: 'pt', pts: [ll], cat: br.cat, col: br.col, name: v, note: '', ts: Date.now() };
        HA.tandaAdd(it); HA.tandaSave(); refreshSigns(); HA.toast('Papan ' + v + ' ditambahkan');
      });
    }
    function editSign(sg) {
      nameForm('UBAH PAPAN', sg.nm, function (v) { sg.it.name = v; sg.it.mod = Date.now(); HA.tandaSave(); refreshSigns(); }, function () {
        var items = HA.tandaData().items, k = items.indexOf(sg.it); if (k >= 0) items.splice(k, 1); HA.tandaSave(); refreshSigns(); HA.toast('Papan dihapus');
      });
    }
    $e('d5Add').onclick = function () { addMode = !addMode; this.classList.toggle('pri', addMode); $e('d5Hint').style.display = addMode ? 'block' : 'none'; };
    function tiltUi() { var b = $e('d5Tilt'); b.textContent = V.phi ? V.phi + '°' : 'Tegak'; b.classList.toggle('pri', V.phi > 0); }
    $e('d5Tilt').onclick = function () { V.phi = V.phi === 0 ? 35 : (V.phi === 35 ? 55 : 0); fit(); tiltUi(); try { S.settings.d5tilt = V.phi; HA.saveSettings(); } catch (e) {} draw(); };
    function rotUi() { var th = V.rot; $e('d5CmpA').setAttribute('transform', 'rotate(' + (-th) + ' 17 17)'); $e('d5CmpT').textContent = th === 45 ? 'Barat daya' : (th === -45 ? 'Tenggara' : 'Selatan'); }
    $e('d5Cmp').onclick = function () { V.rot = V.rot === 0 ? 45 : (V.rot === 45 ? -45 : 0); fit(); rotUi(); try { S.settings.d5rot = V.rot; HA.saveSettings(); } catch (e) {} draw(); };
    $e('d5Fit').onclick = function () { fit(); draw(); };
    $e('d5Bk').onclick = function () { el.remove(); window.removeEventListener('resize', onRs); };
    // ---------- Kirim PNG: tangkapan layar seukuran yang terbuka ----------
    $e('d5Send').onclick = function () {
      var b = this; b.disabled = true;
      (document.fonts && document.fonts.load ? document.fonts.load('600 14px Fredoka') : Promise.resolve()).catch(function () {}).then(function () {
        var W = C.clientWidth, H = C.clientHeight, oc = document.createElement('canvas'); oc.width = Math.round(W * DPR); oc.height = Math.round(H * DPR);
        paint(oc.getContext('2d'), W, H, V.s, V.phi, V.rot, V.cx, V.cy, DPR, false);
        var d = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; }, nm = '2.5D_' + String(m.name).replace(/[^\w\-]+/g, '_') + '_' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '_' + p2(d.getHours()) + p2(d.getMinutes()) + '.png';
        var url = oc.toDataURL('image/png'); b.disabled = false; HA.saveFile(nm, url.split(',')[1], 'image/png');
      });
    };
    function onRs() { size(); clampV(); draw(); }
    window.addEventListener('resize', onRs);
    size(); fit(); tiltUi(); rotUi(); draw();
    if (document.fonts && document.fonts.load) document.fonts.load('600 14px Fredoka').then(draw, function () {});
    setTimeout(function () { size(); fit(); draw(); }, 80);
  }
  HA.dua5d = open;
  HA.d5Back = function () { var e = document.getElementById('d5Ed'); if (!e) return false; var q = e.querySelector('#d5Q'); if (q && q.style.display !== 'none') { q.style.display = 'none'; q.innerHTML = ''; return true; } e.querySelector('#d5Bk').click(); return true; };
})();
