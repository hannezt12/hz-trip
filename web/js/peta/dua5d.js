/* HZ Trip - Laman 2.5D (v0.27.37): diorama kartun pastel di kanvas. Warna blok menurut umur tanam, bendera kategori,
   papan tanda titik (tambah/ubah/hapus), pohon di lahan kosong, jalan/drainase/danau melebar, Kirim PNG.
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
    if (!has) return { col: cy ? SOIL : SAND, rows: false };
    var m = HA.lyb.umurM(b); if (m < 0) return { col: SAND, rows: false };
    if (m <= 2) return { col: SOIL, rows: true };
    if (m >= 13) return { col: LEAF, rows: false };
    var c = lerp(G0, G1, (m - 3) / 9); return { col: 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')', rows: false };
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
      return { b: b, q: q, x0: x0, x1: x1, y0: y0, y1: y1, cx: cx, ya: sp[0], yb: sp[1], col: age.col, rows: age.rows, dir: +b.dir || 0, nm: String(b.name == null ? '' : b.name).replace(/\s+/g, '').slice(0, 6), ar: a < 10 ? a.toFixed(1) : String(Math.round(a)), fl: fl };
    });
    G.sort(function (a, b) { return (a.y0 + a.y1) - (b.y0 + b.y1); });
    var LK = (HA.lakesList ? HA.lakesList() : []).map(function (l) { var q = (l.pts || []).map(toXY); return { q: q, nm: l.name || '', rv: l.kind === 'river' }; }).filter(function (l) { return l.q.length > 2; });
    LK.forEach(function (l) { l.x0 = 1e18; l.x1 = -1e18; l.y0 = 1e18; l.y1 = -1e18; l.q.forEach(function (p) { l.x0 = Math.min(l.x0, p[0]); l.x1 = Math.max(l.x1, p[0]); l.y0 = Math.min(l.y0, p[1]); l.y1 = Math.max(l.y1, p[1]); }); });
    var LN = []; (HA.linesList ? HA.linesList() : []).forEach(function (ln) { var q = (ln.pts || []).map(toXY); if (q.length > 1 && q.some(function (p) { return p[0] > BX0 - 80 && p[0] < BX1 + 80 && p[1] > BY0 - 80 && p[1] < BY1 + 80; })) LN.push({ q: q, t: ln.type, w: +ln.w || 2 }); });
    // danau/sungai dekat blok ikut masuk batas laman (dalam 300 m)
    LK = LK.filter(function (l) { return l.x1 > BX0 - 300 && l.x0 < BX1 + 300 && l.y1 > BY0 - 300 && l.y0 < BY1 + 300; });
    LK.forEach(function (l) { BX0 = Math.min(BX0, l.x0); BX1 = Math.max(BX1, l.x1); BY0 = Math.min(BY0, l.y0); BY1 = Math.max(BY1, l.y1); });
    // ---- pohon di lahan kosong (tetap, dihitung sekali) ----
    var TR = [], SB = [];
    (function () {
      var M = 120, X0 = BX0 - M, X1 = BX1 + M, Y0 = BY0 - M, Y1 = BY1 + M, sp = Math.max(9, Math.sqrt((X1 - X0) * (Y1 - Y0) / 50000)), CS = 60, cells = {}, i, x, y;
      G.forEach(function (g, gi) { for (var cx = Math.floor(g.x0 / CS); cx <= Math.floor(g.x1 / CS); cx++) for (var cy = Math.floor(g.y0 / CS); cy <= Math.floor(g.y1 / CS); cy++) { var k = cx + '_' + cy; (cells[k] || (cells[k] = [])).push(gi); } });
      function inBlock(px, py) { var a = cells[Math.floor(px / CS) + '_' + Math.floor(py / CS)]; if (!a) return false; for (var j = 0; j < a.length; j++) { var g = G[a[j]]; if (px >= g.x0 && px <= g.x1 && py >= g.y0 && py <= g.y1 && inPoly(px, py, g.q)) return true; } return false; }
      function inLake(px, py, pad) { pad = pad || 0; for (var j = 0; j < LK.length; j++) { var L0 = LK[j]; if (px < L0.x0 - pad || px > L0.x1 + pad || py < L0.y0 - pad || py > L0.y1 + pad) continue; if (inPoly(px, py, L0.q)) return true; if (pad && edgeDist(px, py, L0.q) < pad) return true; } return false; }
      for (x = X0; x < X1; x += sp) for (y = Y0; y < Y1; y += sp) {
        var px = x + (hash(x, y) - .5) * sp * .9, py = y + (hash(y, x) - .5) * sp * .9, nz = vnoise(px / 70, py / 70) * .7 + vnoise(px / 23, py / 23) * .3;
        if (nz < .5 + hash(px, py) * .12) continue; if (inBlock(px, py) || inLake(px, py, 40)) continue;
        TR.push({ x: px, y: py, r: 3.5 + hash(py, px) * 3, v: Math.floor(hash(px + 1, py + 3) * 3), o: hash(px, py + 9) });
      }
      TR.sort(function (a, b) { return a.o - b.o; });
      // semak rawa di sekitar danau dan sungai
      var cnt = 0;
      LK.forEach(function (l) {
        var q = l.q, bw = l.rv ? 26 : 36, i2, k2;
        for (i2 = 0; i2 < q.length && cnt < 9000; i2++) {
          var a = q[i2], b2 = q[(i2 + 1) % q.length], len = Math.hypot(b2[0] - a[0], b2[1] - a[1]) || 1, nx = -(b2[1] - a[1]) / len, ny = (b2[0] - a[0]) / len, st = Math.max(1, Math.floor(len / 4));
          for (k2 = 0; k2 < st && cnt < 9000; k2++) {
            var u = (k2 + hash(i2, k2)) / st, bxp = a[0] + (b2[0] - a[0]) * u, byp = a[1] + (b2[1] - a[1]) * u, off = (3 + hash(k2, i2) * bw * 1.05) * (inPoly(bxp + nx, byp + ny, q) ? -1 : 1), sx2 = bxp + nx * off, sy2 = byp + ny * off;
            if (vnoise(sx2 / 25, sy2 / 25) < (l.rv ? .38 : .5)) continue; if (inLake(sx2, sy2, 0) || inBlock(sx2, sy2)) continue;
            SB.push({ x: sx2, y: sy2, r: 2.6 + hash(sy2, sx2) * 2.8, v: Math.floor(hash(sx2, 3) * 3), o: hash(sx2, sy2) }); cnt++;
          }
        }
      });
      SB.sort(function (a, b) { return a.o - b.o; });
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
      '<div class="d5c" id="d5C"><canvas id="d5Cv"></canvas><div class="d5hint" id="d5Hint" style="display:none">Ketuk peta untuk menaruh papan</div></div>' +
      '<div class="d5b"><button class="btn" id="d5Add">+ Papan</button><button class="btn" id="d5Tilt">Miring</button><button class="btn" id="d5Fit">Pas layar</button><button class="btn pri" id="d5Send">Kirim PNG</button></div>' +
      '<div class="d5q" id="d5Q" style="display:none"></div>';
    document.body.appendChild(el);
    var $e = function (id) { return el.querySelector('#' + id); }, cv = $e('d5Cv'), C = $e('d5C'), ctx = cv.getContext('2d'), DPR = window.devicePixelRatio || 1;
    var V = { s: 1, tx: 0, ty: 0, f: 1, k: (S.settings && S.settings.d5tilt) ? .6 : 1 }, addMode = false, fast = false, fastT = 0, raf = 0;
    function fit() { var w = C.clientWidth, h = C.clientHeight, s = Math.min((w - 16) / Math.max(1, BX1 - BX0), (h - 16) / Math.max(1, (BY1 - BY0) * V.k)); V.f = s; V.s = s; V.tx = (w - (BX1 - BX0) * s) / 2 - BX0 * s; V.ty = (h - (BY1 - BY0) * s * V.k) / 2 - BY0 * s * V.k; }
    function clampV() {
      var w = C.clientWidth, h = C.clientHeight, M = 0.25, mw = (BX1 - BX0) * V.s, mh = (BY1 - BY0) * V.s * V.k, a, lo, hi;
      lo = (1 - M) * w - mw; hi = M * w; a = BX0 * V.s + V.tx; a = lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, a)); V.tx = a - BX0 * V.s;
      lo = (1 - M) * h - mh; hi = M * h; a = BY0 * V.s * V.k + V.ty; a = lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, a)); V.ty = a - BY0 * V.s * V.k;
    }
    function size() { var w = C.clientWidth, h = C.clientHeight; cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }

    // ---------- rutin gambar (layar dan PNG) ----------
    function paint(c, W, H, s, tx, ty, k, dpr, quick) {
      c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#EAEBCB'; c.fillRect(0, 0, W * dpr, H * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.lineJoin = 'round'; c.lineCap = 'round';
      function X(x) { return x * s + tx; } function Yg(y) { return y * s + ty; } function Yp(y) { return y * s * k + ty; }
      function gnd() { c.save(); c.translate(0, ty); c.scale(1, k); c.translate(0, -ty); } // bidang tanah (miring)
      var sprites = treeSprites(), bush = bushSprites(), i, t, d, px, py, drawn;
      // tepi sungai/danau: rawa semak, lereng dengan 2 garis kontur kartun, lalu air
      gnd();
      LK.forEach(function (l) {
        var b = Math.max(6, Math.min(64, (l.rv ? 26 : 36) * s));
        function path() { c.beginPath(); l.q.forEach(function (p, j) { if (j) c.lineTo(X(p[0]), Yg(p[1])); else c.moveTo(X(p[0]), Yg(p[1])); }); c.closePath(); }
        path(); c.strokeStyle = '#C5CF92'; c.lineWidth = 2 * b; c.stroke();
        c.strokeStyle = '#A3B375'; c.lineWidth = 2 * b * .64; c.stroke(); c.strokeStyle = '#DCE4AE'; c.lineWidth = 2 * b * .64 - 2.6; c.stroke();
        c.strokeStyle = '#A3B375'; c.lineWidth = 2 * b * .34; c.stroke(); c.strokeStyle = '#E8EDC4'; c.lineWidth = 2 * b * .34 - 2.6; c.stroke();
        c.strokeStyle = '#D9F0FA'; c.lineWidth = Math.max(4, Math.min(12, s * 5)); c.stroke(); c.fillStyle = '#A9D9F1'; c.fill();
      });
      LN.forEach(function (l) {
        var wp = Math.max(l.t === 'drain' ? 5 : 4, Math.min(40, l.w * s * (l.t === 'drain' ? 2.6 : 2))); c.beginPath(); l.q.forEach(function (p, j) { if (j) c.lineTo(X(p[0]), Yg(p[1])); else c.moveTo(X(p[0]), Yg(p[1])); });
        c.strokeStyle = l.t === 'drain' ? '#D9F0FA' : '#CDB88C'; c.lineWidth = wp + 3; c.stroke(); c.strokeStyle = l.t === 'drain' ? '#A9D9F1' : '#E9D8B0'; c.lineWidth = wp; c.stroke();
      });
      c.restore();
      // semak dan pohon (tegak, di layar)
      drawn = 0; for (i = 0; i < SB.length && drawn < (quick ? 300 : 1800); i++) { t = SB[i]; px = X(t.x); py = Yp(t.y); d = Math.max(5, Math.min(16, t.r * 2 * s)); if (px < -d || py < -d || px > W + d || py > H + d) continue; c.drawImage(bush[t.v], px - d / 2, py - d / 2, d, d); drawn++; }
      drawn = 0; for (i = 0; i < TR.length && drawn < (quick ? 700 : 2600); i++) { t = TR[i]; px = X(t.x); py = Yp(t.y); d = Math.max(5, Math.min(24, t.r * 2 * s)); if (px < -d || py < -d || px > W + d || py > H + d) continue; c.drawImage(sprites[t.v], px - d / 2, py - d / 2, d, d); drawn++; }
      // blok
      var vis = [], th = Math.max(2, Math.min(7, s * 1.2)) * (k < 1 ? 1.5 : 1), roadW = Math.max(3, Math.min(14, s * 5));
      G.forEach(function (g) {
        var sx0 = X(g.x0), sx1 = X(g.x1), sy0 = Yp(g.y0), sy1 = Yp(g.y1); if (sx1 < -10 || sy1 + th < -10 || sx0 > W + 10 || sy0 > H + 10) return;
        g.sp = g.q.map(function (p) { return [X(p[0]), Yg(p[1])]; }); g.bw = sx1 - sx0; g.bh = (sy1 - sy0) / k; g.r = Math.max(2.5, Math.min(18, Math.min(g.bw, g.bh) * .28)); vis.push(g);
      });
      gnd();
      c.strokeStyle = '#E7D5AE'; c.lineWidth = roadW; vis.forEach(function (g) { rpath(c, g.sp, g.r); c.stroke(); });
      c.fillStyle = 'rgba(80,60,30,.26)'; vis.forEach(function (g) { c.save(); c.translate(th * .8, (th * 1.7) / k); rpath(c, g.sp, g.r); c.fill(); c.restore(); });
      vis.forEach(function (g) {
        c.save(); c.translate(0, th / k); rpath(c, g.sp, g.r); c.fillStyle = shade(g.col, .68); c.fill(); c.restore(); // sisi tebal blok
        rpath(c, g.sp, g.r); c.fillStyle = g.col; c.fill();
        if (quick || g.bw < 7) return;
        c.save(); rpath(c, g.sp, g.r); c.clip();
        if (g.rows) {
          var a = (g.dir || 0) * Math.PI / 180, dx = Math.cos(a), dy = -Math.sin(a), nx = -dy, ny = dx, cxs = g.sp[0][0], cys = g.sp[0][1], L = g.bw + g.bh, sp = Math.max(4, Math.min(9, s * 2.2)), j; c.strokeStyle = 'rgba(150,195,110,.65)'; c.lineWidth = Math.max(2, sp * .5); c.beginPath();
          for (j = -L / sp; j < L / sp; j++) { c.moveTo(cxs + nx * j * sp - dx * L, cys + ny * j * sp - dy * L); c.lineTo(cxs + nx * j * sp + dx * L, cys + ny * j * sp + dy * L); } c.stroke();
        }
        var bv = Math.max(3, Math.min(6, g.r * .45)); c.lineWidth = bv; c.translate(bv * .5, bv * .5); rpath(c, g.sp, g.r); c.strokeStyle = 'rgba(255,255,255,.55)'; c.stroke();
        c.translate(-bv, -bv); rpath(c, g.sp, g.r); c.strokeStyle = 'rgba(70,50,20,.3)'; c.stroke(); c.restore();
      });
      c.restore();
      if (quick) return;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      vis.forEach(function (g) {
        var spanPx = (g.yb - g.ya) * s * k, cx = X(g.cx), f = Math.min(15, g.bw * .8 / 4.4, spanPx / 3.2), hasFl = g.fl.length && spanPx >= 46 && g.bw >= 30, top = Yp(g.ya);
        if (hasFl) {
          var fh = Math.max(9, Math.min(20, g.bw * .2)), fw = fh * .95, n = g.fl.length, avail = g.bw * .78, step = Math.max(fw * .5, Math.min(fw, (avail - fw) / Math.max(1, n - 1))), cnt = Math.min(n, Math.max(1, Math.floor((avail - fw) / (fw * .5)) + 1)), x0 = cx - step * (cnt - 1) / 2, by = top + spanPx * .36, j;
          for (j = 0; j < cnt; j++) {
            var fx = x0 + j * step; c.fillStyle = 'rgba(70,50,20,.3)'; c.beginPath(); c.ellipse(fx + 1.5, by + 1, fw * .3, fh * .1, 0, 0, 7); c.fill();
            c.strokeStyle = '#7A5C3C'; c.lineWidth = Math.max(1.4, fh * .1); c.beginPath(); c.moveTo(fx, by); c.lineTo(fx, by - fh); c.stroke();
            c.fillStyle = g.fl[j].col; c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(fx, by - fh); c.quadraticCurveTo(fx + fw * .55, by - fh * 1.05, fx + fw, by - fh * .78); c.quadraticCurveTo(fx + fw * .6, by - fh * .6, fx, by - fh * .5); c.closePath(); c.fill(); c.stroke();
          }
        }
        if (f >= 6.5 && g.nm) {
          var yc = top + spanPx * (hasFl ? .68 : .5);
          c.font = '600 ' + f + 'px ' + FONT; c.lineWidth = Math.max(2, f * .22); c.strokeStyle = 'rgba(255,255,255,.9)'; c.fillStyle = '#4A3B2A';
          c.strokeText(g.nm, cx, yc - f * .55); c.fillText(g.nm, cx, yc - f * .55);
          c.font = '600 ' + (f * .8) + 'px ' + FONT; c.strokeText(g.ar, cx, yc + f * .5); c.fillText(g.ar, cx, yc + f * .5);
        }
      });
      c.font = '600 12px ' + FONT; c.fillStyle = '#5B93B3'; LK.forEach(function (l) { if (!l.nm) return; var q = l.q, a = 0, b = 0; q.forEach(function (p) { a += p[0]; b += p[1]; }); a /= q.length; b /= q.length; if (X(a) > 0 && X(a) < W && Yp(b) > 0 && Yp(b) < H) c.fillText(l.nm, X(a), Yp(b)); });
      SG.forEach(function (sg) {
        var px2 = X(sg.x), py2 = Yp(sg.y); if (px2 < -40 || py2 < -50 || px2 > W + 40 || py2 > H + 20) return;
        var fs = 11, bh = 18, ph = 14; c.font = '600 ' + fs + 'px ' + FONT; var bw = Math.max(34, c.measureText(sg.nm).width + 14); sg.hb = [px2 - bw / 2, py2 - ph - bh, bw, bh + ph];
        c.fillStyle = 'rgba(70,50,20,.3)'; c.beginPath(); c.ellipse(px2 + 2, py2 + 1, 5, 2, 0, 0, 7); c.fill();
        c.fillStyle = '#7A5C3C'; c.fillRect(px2 - 1.5, py2 - ph, 3, ph);
        rpath(c, [[px2 - bw / 2, py2 - ph - bh], [px2 + bw / 2, py2 - ph - bh], [px2 + bw / 2, py2 - ph], [px2 - bw / 2, py2 - ph]], 5); c.fillStyle = '#FFF8E6'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
        c.fillStyle = sg.col; c.fillRect(px2 - bw / 2 + 4, py2 - ph - bh + 2.5, bw - 8, 3);
        c.fillStyle = '#4A3B2A'; c.fillText(sg.nm, px2, py2 - ph - bh / 2 + 2);
      });
    }
    function draw() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; paint(ctx, C.clientWidth, C.clientHeight, V.s, V.tx, V.ty, V.k, DPR, fast); }); }
    function moving() { fast = true; clearTimeout(fastT); fastT = setTimeout(function () { fast = false; draw(); }, 140); draw(); }

    // ---------- gestur ----------
    var P = {}, tapT = 0, tapXY = null, pinch = null;
    function pn() { return Object.keys(P).length; }
    cv.addEventListener('pointerdown', function (e) {
      try { cv.setPointerCapture(e.pointerId); } catch (er) {}
      P[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (pn() === 1) { tapT = Date.now(); var r = cv.getBoundingClientRect(); tapXY = { x: e.clientX - r.left, y: e.clientY - r.top, m: 0 }; }
      else { tapXY = null; var k = Object.keys(P), a = P[k[0]], b = P[k[1]]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: V.s }; }
    });
    cv.addEventListener('pointermove', function (e) {
      var p = P[e.pointerId]; if (!p) return; var dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (pn() === 1) { if (tapXY) { tapXY.m += Math.abs(dx) + Math.abs(dy); } V.tx += dx; V.ty += dy; p.x = e.clientX; p.y = e.clientY; clampV(); moving(); }
      else if (pn() === 2 && pinch) {
        p.x = e.clientX; p.y = e.clientY; var k = Object.keys(P), a = P[k[0]], b = P[k[1]], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, r = cv.getBoundingClientRect(), mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
        zoomAt(mx, my, pinch.s * d / pinch.d);
      }
    });
    function zoomAt(mx, my, ns) { ns = Math.max(V.f * 0.8, Math.min(V.f * 80, ns)); var wx = (mx - V.tx) / V.s, wy = (my - V.ty) / (V.s * V.k); V.s = ns; V.tx = mx - wx * ns; V.ty = my - wy * ns * V.k; clampV(); moving(); }
    function up(e) {
      var had = P[e.pointerId]; delete P[e.pointerId]; if (!had) return; if (pn() < 2) pinch = null;
      if (pn() === 0 && tapXY && tapXY.m < 10 && Date.now() - tapT < 450 && e.type === 'pointerup') tap(tapXY.x, tapXY.y);
      if (pn() === 1) { var k = Object.keys(P)[0]; tapXY = null; }
    }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function (e) { e.preventDefault(); var r = cv.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, V.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2)); }, { passive: false });

    // ---------- ketuk: tambah papan / ubah papan ----------
    function q(html) { var b = $e('d5Q'); b.innerHTML = html; b.style.display = 'flex'; return b; }
    function qClose() { $e('d5Q').style.display = 'none'; $e('d5Q').innerHTML = ''; }
    function refreshSigns() { SG = signs(); draw(); if (HA.KM && HA.KM.sync) HA.KM.sync(); }
    function tap(sx, sy) {
      var i, sg;
      for (i = SG.length - 1; i >= 0; i--) { sg = SG[i]; if (sg.hb && sx >= sg.hb[0] && sx <= sg.hb[0] + sg.hb[2] && sy >= sg.hb[1] && sy <= sg.hb[1] + sg.hb[3]) { editSign(sg); return; } }
      if (addMode) { var wx = (sx - V.tx) / V.s, wy = (sy - V.ty) / (V.s * V.k); newSign(toLL(wx, wy)); }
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
    function tiltUi() { $e('d5Tilt').classList.toggle('pri', V.k < 1); }
    $e('d5Tilt').onclick = function () {
      var cy = C.clientHeight / 2, wy = (cy - V.ty) / (V.s * V.k); V.k = V.k < 1 ? 1 : .6; V.ty = cy - wy * V.s * V.k; clampV(); tiltUi(); try { S.settings.d5tilt = V.k < 1; HA.saveSettings(); } catch (e) {} draw();
    };
    $e('d5Fit').onclick = function () { fit(); clampV(); draw(); };
    $e('d5Bk').onclick = function () { el.remove(); window.removeEventListener('resize', onRs); };
    // ---------- Kirim PNG: tangkapan layar seukuran yang terbuka ----------
    $e('d5Send').onclick = function () {
      var b = this; b.disabled = true;
      (document.fonts && document.fonts.load ? document.fonts.load('600 14px Fredoka') : Promise.resolve()).catch(function () {}).then(function () {
        var W = C.clientWidth, H = C.clientHeight, oc = document.createElement('canvas'); oc.width = Math.round(W * DPR); oc.height = Math.round(H * DPR);
        paint(oc.getContext('2d'), W, H, V.s, V.tx, V.ty, V.k, DPR, false);
        var d = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; }, nm = '2.5D_' + String(m.name).replace(/[^\w\-]+/g, '_') + '_' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '_' + p2(d.getHours()) + p2(d.getMinutes()) + '.png';
        var url = oc.toDataURL('image/png'); b.disabled = false; HA.saveFile(nm, url.split(',')[1], 'image/png');
      });
    };
    function onRs() { size(); clampV(); draw(); }
    window.addEventListener('resize', onRs);
    size(); fit(); tiltUi(); draw();
    if (document.fonts && document.fonts.load) document.fonts.load('600 14px Fredoka').then(draw, function () {});
    setTimeout(function () { size(); fit(); draw(); }, 80);
  }
  HA.dua5d = open;
  HA.d5Back = function () { var e = document.getElementById('d5Ed'); if (!e) return false; var q = e.querySelector('#d5Q'); if (q && q.style.display !== 'none') { q.style.display = 'none'; q.innerHTML = ''; return true; } e.querySelector('#d5Bk').click(); return true; };
})();
