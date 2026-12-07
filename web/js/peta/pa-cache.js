/* HZ Trip - cache peta otomatis berdasarkan pusat aktivitas (PA), v0.27.61
   PA tetap (maks 3): dari titik mulai/berhenti trip dan kunjungan zoom 60 hari; diganti bila 2 bulan tidak dipakai.
   PA sementara (maks 10): dibuat saat peta di-zoom 16 ke atas bertahan sekitar 6 detik; 1 minggu tidak dibuka = kedaluwarsa.
   Satu PA = blok 3x3 sel (sel = kepingan zoom 14, sekitar 1 layar) zoom 7 sampai 17; PA berdekatan digabung (maks 6x6 sel).
   Koridor antar PA dan koridor puncak saat terbang (zoom 8-14). Kepingan zoom 11 ke bawah tidak dibuang oleh pembersihan cache. */
(function () {
  'use strict';
  var HA = window.HzApp;
  if (!HA || !HA.ok) return;
  var S = HA.S, T = HA.T, Plug = HA.Plug;
  var CZ = 14, ZMIN = 7, MAXT = 3, MAXS = 10, CAPN = 6, WEEK = 7 * 864e5, SCD = 60, KEY = 'hzPa';
  var st = load();
  function load() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.v === 1) return o; } catch (e) {}
    return { v: 1, tt: [], ss: [], zl: {}, dd: {}, calc: 0, pairs: {} };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }

  // ---------- geometri sel (kepingan zoom 14) ----------
  function tileOf(lat, lng, z) {
    var n = Math.pow(2, z), s = Math.sin(lat * Math.PI / 180);
    var x = Math.floor((lng + 180) / 360 * n), y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n);
    return [Math.max(0, Math.min(n - 1, x)), Math.max(0, Math.min(n - 1, y))];
  }
  function cellLL(x, y) {
    var n = Math.pow(2, CZ);
    return [Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / n))) * 180 / Math.PI, (x + 0.5) / n * 360 - 180];
  }
  function ck(x, y) { return x + ',' + y; }
  function pk(s) { var a = s.split(','); return [+a[0], +a[1]]; }
  function block(x, y) { var o = [], i, j; for (i = -1; i <= 1; i++) for (j = -1; j <= 1; j++) o.push(ck(x + i, y + j)); return o; }
  function union(a, b) { var m = {}, o = []; a.concat(b).forEach(function (c) { if (!m[c]) { m[c] = 1; o.push(c); } }); return o; }
  function fits(cells) {
    var x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
    cells.forEach(function (c) { var p = pk(c); if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; });
    return x1 - x0 + 1 <= CAPN && y1 - y0 + 1 <= CAPN;
  }
  function today() { return T.ymd(Date.now()); }
  function ago(n) { return T.ymd(Date.now() - n * 864e5); }
  function allPa() { return st.tt.concat(st.ss); }
  function paOf(k) { var a = allPa(), i; for (i = 0; i < a.length; i++) if (a[i].cells.indexOf(k) >= 0) return a[i]; return null; }
  // PA yang berdekatan: ada sel PA dengan jarak <= 3 sel dari titik (blok bersentuhan atau selisih kurang dari satu layar)
  function nearPa(x, y) {
    var a = allPa(), i, j;
    for (i = 0; i < a.length; i++) for (j = 0; j < a[i].cells.length; j++) { var p = pk(a[i].cells[j]); if (Math.max(Math.abs(p[0] - x), Math.abs(p[1] - y)) <= 3) return a[i]; }
    return null;
  }
  function recent(t) { return Date.now() - t < WEEK; }
  function usesOf(pa) { return (pa.u || []).filter(recent).length; }

  // ---------- unduh kepingan di latar belakang ----------
  function mode() { return S.settings.mapMode === 'sat' ? 'sat' : 'osm'; }
  function zmaxOf(m) { return m === 'sat' ? Math.min(17, S.settings.satNative || 17) : 17; }
  function url(m, z, x, y) { return HA.TILES[m][0].replace('{z}', z).replace('{x}', x).replace('{y}', y); }
  var Q = [], QH = [], inQ = {}, running = 0, fails = 0, pauseUntil = 0, pend = {}, doneN = 0;
  function enqueue(urls, high, tag) {
    urls.forEach(function (u) {
      if (inQ[u]) return; inQ[u] = 1;
      var it = { u: u, tag: tag || '' };
      if (tag) pend[tag] = (pend[tag] || 0) + 1;
      (high ? QH : Q).push(it);
    });
    pump();
  }
  function pump() {
    if (!window.fetch || (typeof navigator.onLine === 'boolean' && !navigator.onLine) || Date.now() < pauseUntil) return;
    while (running < (QH.length ? 4 : 2) && (QH.length || Q.length)) run(QH.length ? QH.shift() : Q.shift());
  }
  function run(it) {
    running++;
    HA.TC.has(it.u).then(function (h) {
      if (h) return;
      return fetch(it.u, { mode: 'cors' }).then(function (r) { if (!r.ok) throw new Error('x'); return r.blob(); }).then(function (b) { HA.TC.put(it.u, b); fails = 0; doneN++; });
    }).catch(function () { if (++fails >= 5) { pauseUntil = Date.now() + 300000; fails = 0; setTimeout(pump, 300500); } })
      .then(function () {
        running--; delete inQ[it.u];
        if (it.tag && --pend[it.tag] <= 0) { delete pend[it.tag]; tagDone(it.tag); }
        setTimeout(pump, QH.length ? 0 : 40);
      });
  }
  function tagDone(tag) {
    var p = tag.split('|'), pa = allPa().filter(function (a) { return a.id === p[0]; })[0];
    if (pa && pa.fails !== 1) { pa.fin = pa.fin || {}; pa.fin[p[1]] = Date.now(); save(); }
  }
  function tilesOf(cells, m) {
    var zmax = zmaxOf(m), seen = {}, out = [], z;
    for (z = ZMIN; z <= zmax; z++) cells.forEach(function (c) {
      var p = pk(c), x0, x1, y0, y1, x, y, d;
      if (z <= CZ) { d = CZ - z; x0 = x1 = p[0] >> d; y0 = y1 = p[1] >> d; }
      else { d = z - CZ; var n = 1 << d; x0 = p[0] * n; x1 = x0 + n - 1; y0 = p[1] * n; y1 = y0 + n - 1; }
      for (x = x0; x <= x1; x++) for (y = y0; y <= y1; y++) { var k = z + '/' + x + '/' + y; if (!seen[k]) { seen[k] = 1; out.push(url(m, z, x, y)); } }
    });
    return out;
  }
  function ensure(pa) {
    var m = mode();
    pa.fin = pa.fin || {};
    if (pend[pa.id + '|' + m]) return;
    if (pa.fin[m] && Date.now() - pa.fin[m] < WEEK) return;
    enqueue(tilesOf(pa.cells, m), false, pa.id + '|' + m);
  }
  // koridor antar PA (zoom 9-13) disiapkan sekali per pasangan
  function corridorTiles(a, b, z0, z1, m) {
    var seen = {}, out = [], dkm = Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 111 * Math.cos(a[0] * Math.PI / 180)), z, i;
    for (z = z0; z <= z1; z++) {
      var tileKm = 40075 * Math.cos(a[0] * Math.PI / 180) / Math.pow(2, z), steps = Math.max(1, Math.ceil(dkm / (tileKm * 0.5)));
      if (steps > 400) steps = 400;
      for (i = 0; i <= steps; i++) {
        var f = i / steps, t = tileOf(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, z), dx, dy, w = z >= 11 ? 1 : 0, n = Math.pow(2, z);
        for (dx = -w; dx <= w; dx++) for (dy = -w; dy <= w; dy++) {
          var x = t[0] + dx, y = t[1] + dy; if (x < 0 || y < 0 || x >= n || y >= n) continue;
          var k = z + '/' + x + '/' + y; if (!seen[k]) { seen[k] = 1; out.push(url(m, z, x, y)); }
        }
      }
    }
    return out.slice(0, 700);
  }
  function pairs() {
    var a = allPa(), m = mode(), i, j;
    for (i = 0; i < a.length; i++) {
      var ci = pk(a[i].cells[Math.floor(a[i].cells.length / 2)]), best = null, bd = 1e9;
      for (j = 0; j < a.length; j++) {
        if (i === j) continue;
        var cj = pk(a[j].cells[Math.floor(a[j].cells.length / 2)]), d = Math.hypot(ci[0] - cj[0], ci[1] - cj[1]);
        if (d < bd) { bd = d; best = a[j]; }
      }
      if (!best || bd < 4) continue;
      var key = [a[i].id, best.id].sort().join('~') + '|' + m;
      if (st.pairs[key]) continue; st.pairs[key] = Date.now();
      var p = pk(best.cells[Math.floor(best.cells.length / 2)]);
      enqueue(corridorTiles(cellLL(ci[0], ci[1]), cellLL(p[0], p[1]), 9, 13, m), false);
    }
    var keys = Object.keys(st.pairs), alive = {};
    a.forEach(function (x) { alive[x.id] = 1; });
    keys.forEach(function (k) { var ids = k.split('|')[0].split('~'); if (!alive[ids[0]] || !alive[ids[1]]) delete st.pairs[k]; });
  }
  function ensureAll() { allPa().forEach(ensure); pairs(); save(); }

  // koridor puncak saat terbang (zoom 8-14), prioritas tinggi
  function fly(from, to) {
    var dkm = Math.hypot((from[0] - to[0]) * 111, (from[1] - to[1]) * 111 * Math.cos(from[0] * Math.PI / 180));
    if (dkm < 3) return;
    enqueue(corridorTiles(from, to, 8, 14, mode()).slice(0, 300), true);
  }

  // ---------- kunjungan zoom -> PA sementara ----------
  function touch(pa) {
    var now = Date.now();
    pa.u = (pa.u || []).filter(recent);
    if (!pa.last || now - pa.last > 1800000 || !pa.u.length) pa.u.push(now);
    pa.last = now;
  }
  function visit(x, y) {
    var k = ck(x, y), d = today(), a = st.zl[k] || (st.zl[k] = []);
    if (a.indexOf(d) < 0) a.push(d);
    var pa = paOf(k);
    if (pa) { touch(pa); save(); return; }
    var near = nearPa(x, y), bl = block(x, y);
    if (near && fits(union(near.cells, bl))) { near.cells = union(near.cells, bl); near.fin = {}; touch(near); ensure(near); }
    else {
      var np = { id: 's' + Date.now(), cells: bl, t: Date.now(), last: Date.now(), u: [Date.now()], fin: {} };
      st.ss.push(np);
      while (st.ss.length > MAXS) {
        var now = Date.now(), c = st.ss.filter(function (p) { return p !== np; });
        c.sort(function (p, q) {
          var ep = now - (p.last || 0) > WEEK ? 0 : 1, eq = now - (q.last || 0) > WEEK ? 0 : 1;
          return ep - eq || usesOf(p) - usesOf(q) || (p.last || 0) - (q.last || 0);
        });
        st.ss.splice(st.ss.indexOf(c[0]), 1);
      }
      ensure(np);
    }
    pairs(); save();
  }
  var dw = { k: '', n: 0, done: false }, lastMode = mode();
  setInterval(function () {
    var m = HA.map; if (!m || S.view !== 'lintasan' || document.hidden) { dw.k = ''; return; }
    if (lastMode !== mode()) { lastMode = mode(); ensureAll(); }
    if (m.getZoom() < 16) { dw.k = ''; return; }
    var c = m.getCenter(), t = tileOf(c.lat, c.lng, CZ), k = ck(t[0], t[1]);
    if (dw.k !== k) { dw.k = k; dw.n = 0; dw.done = false; return; }
    if (++dw.n >= 2 && !dw.done) { dw.done = true; visit(t[0], t[1]); }
  }, 3000);

  // ---------- PA tetap: dihitung ulang seminggu sekali dari riwayat 60 hari ----------
  var calcBusy = false;
  function calcTetap() {
    if (calcBusy) return; calcBusy = true;
    var from = ago(SCD);
    Plug.listDays().then(function (r) {
      var days = (r.days || []).filter(function (d) { return d >= from; }), td = today();
      Object.keys(st.dd).forEach(function (d) { if (d < from) delete st.dd[d]; });
      var todo = days.filter(function (d) { return !st.dd[d] || d === td; }), i = 0;
      function step() {
        if (i >= todo.length) { finishTetap(); return; }
        if (S.mode === 'rekam' || document.hidden) { setTimeout(step, 5000); return; }
        var d = todo[i++];
        Plug.readDay({ date: d }).then(function (rr) {
          var res = HA.detectDay(d, rr.text), pts = res.points || [], seen = {}, cells = [];
          (res.trips || []).forEach(function (t) {
            [pts[t.i0], pts[t.i1]].forEach(function (p) {
              if (!p || !isFinite(p.lat) || !isFinite(p.lng)) return;
              var tl = tileOf(+p.lat, +p.lng, CZ), k = ck(tl[0], tl[1]); if (!seen[k]) { seen[k] = 1; cells.push(k); }
            });
          });
          st.dd[d] = cells;
        }).catch(function () {}).then(function () { setTimeout(step, 600); });
      }
      step();
    }).catch(function () { calcBusy = false; });
  }
  function finishTetap() {
    var from = ago(SCD), cnt = {};
    Object.keys(st.dd).forEach(function (d) { if (d >= from) st.dd[d].forEach(function (c) { cnt[c] = (cnt[c] || 0) + 1; }); });
    Object.keys(st.zl).forEach(function (c) {
      st.zl[c] = st.zl[c].filter(function (d) { return d >= from; });
      if (!st.zl[c].length) delete st.zl[c]; else cnt[c] = (cnt[c] || 0) + st.zl[c].length;
    });
    // PA tetap yang 2 bulan tidak dipakai (skor 0) dilepas; yang masih dipakai tetap bertahan
    st.tt = st.tt.filter(function (pa) { return pa.cells.some(function (c) { return cnt[c] > 0; }); });
    var cand = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; });
    cand.forEach(function (c) {
      if (st.tt.some(function (pa) { return pa.cells.indexOf(c) >= 0; })) return;
      var p = pk(c), near = null;
      st.tt.forEach(function (pa) { if (!near && pa.cells.some(function (q) { var v = pk(q); return Math.max(Math.abs(v[0] - p[0]), Math.abs(v[1] - p[1])) <= 3; })) near = pa; });
      var bl = block(p[0], p[1]);
      if (near) { var u = union(near.cells, bl); if (fits(u)) { near.cells = u; near.fin = {}; } return; }
      if (st.tt.length < MAXT) st.tt.push({ id: 't' + Date.now() + st.tt.length, cells: bl, t: Date.now(), last: Date.now(), u: [], fin: {} });
    });
    // PA sementara yang seluruh selnya sudah tercakup PA tetap dihapus
    var ts = {}; st.tt.forEach(function (pa) { pa.cells.forEach(function (c) { ts[c] = 1; }); });
    st.ss = st.ss.filter(function (pa) { return !pa.cells.every(function (c) { return ts[c]; }); });
    st.calc = Date.now(); calcBusy = false; save(); ensureAll();
  }

  // pemicu: setelah aplikasi berjalan beberapa saat, lalu tiap 6 jam
  function tick() { if (!navigator.onLine) return; if (Date.now() - st.calc > WEEK) calcTetap(); else ensureAll(); }
  setTimeout(tick, 25000);
  setInterval(tick, 6 * 3600000);

  HA.PA = {
    state: function () { return st; }, visit: visit, fly: fly, calc: calcTetap, ensureAll: ensureAll,
    cellOf: function (lat, lng) { var t = tileOf(lat, lng, CZ); return ck(t[0], t[1]); },
    info: function () { return { tetap: st.tt.length, sementara: st.ss.length, unduh: doneN, antre: Q.length + QH.length }; },
    reset: function () { st = { v: 1, tt: [], ss: [], zl: {}, dd: {}, calc: 0, pairs: {} }; save(); }
  };
})();
