/* HZ Trip - buat baru (blok, danau, drainase, jalan bantu), Ukur, daftar tekan-lama, satu panel terbuka */
(function () {
  'use strict';
  var HA = window.HzApp;
  if (!HA || !HA.ok) return;
  var S = HA.S;
  function $() { return HA.$.apply(this, arguments); }
  function esc() { return HA.esc.apply(this, arguments); }
  function saveSettings() { return HA.saveSettings.apply(this, arguments); }
  function toast() { return HA.toast.apply(this, arguments); }
  function go() { return HA.go.apply(this, arguments); }
  function openSheet() { return HA.openSheet.apply(this, arguments); }
  function closeSheet() { return HA.closeSheet.apply(this, arguments); }
  function askConfirm() { return HA.askConfirm.apply(this, arguments); }
  HA.drawStart = drawStart;
  HA.measureStart = measureStart;
  HA.lpList = lpList;
  HA.closeAll = closeAll;
  HA.lakeName = lakeName;
  HA.drawFlow = drawFlow;
  var DEF = { road: 3, drain: 1.5 };
  var NAMES = { master: 'Master', blok: 'Blok', lebung: 'Lebung', drain: 'Drainase', road: 'Jalan bantu', rumah: 'Rumah', lapangan: 'Lapangan', kantor: 'Kantor', ibadah: 'Tempat ibadah', tower: 'Tower', pabrik: 'Pabrik', jembatan: 'Jembatan' };

  // ---------- hanya satu panel terbuka ----------
  function closeAll(keep) {
    keep = keep || {};
    if (!keep.panel && HA.DM && HA.DM.closePanel) HA.DM.closePanel();
    if (!keep.pop && HA.closeBlockPop && HA.DM && HA.DM.pop) HA.closeBlockPop();
    if (!keep.sheet && $('sheet').classList.contains('on')) { HA.onSheetClose = null; closeSheet(); }
    if (HA.closeLinePop) HA.closeLinePop();
    if (HA.DM && HA.DM.sync) HA.DM.sync();
  }

  function brg(a, b) { var r = Math.PI / 180, f1 = a[0] * r, f2 = b[0] * r, dl = (b[1] - a[1]) * r, y = Math.sin(dl) * Math.cos(f2), x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl); return (Math.round(Math.atan2(y, x) / r) + 360) % 360; }
  function fmtLen(m) { return m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(2).replace('.', ',') + ' km'; }
  function fmtArea(m) { return m < 10000 ? Math.round(m) + ' m²' : (m / 10000).toFixed(2).replace('.', ',') + ' ha'; }
  function flat(pts, closed) {
    var R = Math.PI / 180, kx = 111320 * Math.cos(pts[0][0] * R), ky = 111320, xy = pts.map(function (p) { return [(p[1] - pts[0][1]) * kx, (p[0] - pts[0][0]) * ky]; }), len = 0, ar = 0, i;
    for (i = 0; i < xy.length - 1; i++) len += Math.hypot(xy[i + 1][0] - xy[i][0], xy[i + 1][1] - xy[i][1]);
    if (closed && xy.length > 2) { len += Math.hypot(xy[0][0] - xy[xy.length - 1][0], xy[0][1] - xy[xy.length - 1][1]); for (i = 0; i < xy.length; i++) { var p = xy[i], q = xy[(i + 1) % xy.length]; ar += p[0] * q[1] - q[0] * p[1]; } }
    return { len: len, area: Math.abs(ar) / 2 };
  }
  function bigIcon(n) { return L.divIcon({ className: '', html: '<div class="tpm"><b>' + n + '</b><div class="d"></div><div class="h"></div></div>', iconSize: [56, 80], iconAnchor: [28, 24] }); }
  function barHtml(inner) { return '<span id="nbT"></span>' + inner; }
  function mkBar(inner) {
    var bar = document.createElement('div'); bar.className = 'lkbar bot'; bar.innerHTML = barHtml(inner);
    HA.map.getContainer().appendChild(bar); L.DomEvent.disableClickPropagation(bar); return bar;
  }

  // ---------- buat baru: pilih jenis lalu gambar ----------
  function drawStart() {
    if (!HA.map || !window.HzDem) { toast('Buka peta dulu'); return; }
    if (S.view !== 'lintasan') { HA.mapKeep = true; go('lintasan'); setTimeout(drawStart, 800); return; }
    HA.pbStopForEdit(); closeAll(); HA.map._slopeOn = false;
    if (HA.map._lakeDraw) { toast('Selesaikan dulu yang sedang digambar'); return; }
    var bar = mkBar('<button type="button" data-t="blok" class="pri">Blok</button><button type="button" data-t="lebung" class="pri">Lebung</button><button type="button" data-t="drain" class="pri">Drainase</button><button type="button" data-t="road" class="pri">Jalan bantu</button><button type="button" data-t="objek" class="pri">Objek</button><button type="button" id="nbX">Batal</button>');
    $('nbT').textContent = 'Buat apa?';
    $('nbX').onclick = function () { bar.remove(); };
    bar.querySelectorAll('[data-t]').forEach(function (b) { b.onclick = function () { bar.remove(); var t = b.getAttribute('data-t'); if (t === 'objek') { if (!HA.obj || !HA.obj.pick) { toast('Objek belum siap'); return; } HA.obj.pick(function (k) { drawFlow(k, objInit(k)); }); return; } drawFlow(t); }; });
  }
  // poligon awal di tengah layar (ukuran awal dalam piksel, lalu digeser)
  function objInit(k) {
    var m = HA.map, c = m.latLngToContainerPoint(m.getCenter()), SZ = { rumah: [90, 40], lapangan: [150, 100], kantor: [110, 70], ibadah: [70, 70], tower: [50, 50], pabrik: [130, 90] };
    function ll(dx, dy) { var q = m.containerPointToLatLng(L.point(c.x + dx, c.y + dy)); return [+q.lat.toFixed(6), +q.lng.toFixed(6)]; }
    if (k === 'jembatan') return [ll(-70, 0), ll(70, 0)];
    var w = (SZ[k] || [90, 60])[0] / 2, h = (SZ[k] || [90, 60])[1] / 2;
    return [ll(-w, -h), ll(w, -h), ll(w, h), ll(-w, h)];
  }
  function drawFlow(type, init) {
    var poly = type === 'blok' || type === 'lebung' || type === 'master' || (!!NAMES[type] && ['rumah', 'lapangan', 'kantor', 'ibadah', 'tower', 'pabrik'].indexOf(type) >= 0), pts = [], redo = [], g = L.layerGroup().addTo(HA.map), pl = null, pl0 = null, mk = [], busy = false;
    function normalBar() { return '<button type="button" id="nbU">Urungkan</button><button type="button" id="nbR">Ulangi</button><button type="button" id="nbC">Batal</button>' + '<button type="button" class="pri" id="nbOk">Simpan</button>'; }
    var bar = mkBar(normalBar());
    var gg = null;
    if (type === 'master' && HA.mkGuide && HA.mkGuide.length) {
      gg = L.layerGroup().addTo(HA.map);
      HA.mkGuide.forEach(function (q) { L.polygon(q.pts, { color: q.main ? '#AAB6C0' : '#7B8794', weight: q.main ? 3 : 2, dashArray: q.main ? null : '6 5', fillOpacity: 0.05, opacity: 0.85, interactive: false }).addTo(gg); });
    }
    var pa = null, pb = null;
    function pathOf() { return poly && pts.length > 2 ? pts.concat([pts[0]]) : pts; }
    function upd() {
      g.clearLayers(); mk = []; pa = pb = null;
      if (pts.length > 1) {
        pa = L.polyline(pathOf(), { color: '#06202B', weight: 6, opacity: .55, interactive: false }).addTo(g);
        pb = L.polyline(pathOf(), { color: HA.NEON, weight: 3, interactive: false }).addTo(g);
      }
      pts.forEach(function (p, k) {
        var m = L.marker(p, { draggable: true, icon: poly ? L.divIcon({ className: '', html: '<div class="vx"></div>', iconSize: [26, 26] }) : bigIcon(k + 1), zIndexOffset: poly ? 500 : 900 }).addTo(g);
        m.on('drag', function (e) { var q = e.target.getLatLng(); pts[k] = [q.lat, q.lng]; if (pa) { pa.setLatLngs(pathOf()); pb.setLatLngs(pathOf()); } text(); });
        m.on('dragend', function () { upd(); });
        mk.push(m);
      });
      text();
      $('nbU').disabled = !pts.length; $('nbR').disabled = !redo.length;
    }
    function text() {
      var t = $('nbT'); if (!t) return;
      if (poly) {
        var s = NAMES[type] + ' · ' + pts.length + ' titik';
        if (pts.length > 2) s += ' · ' + fmtArea(flat(pts, true).area);
        t.textContent = pts.length < 3 ? s + ' · ketuk minimal 3 titik' : s + ' · geser titik bila perlu';
      } else {
        t.textContent = pts.length < 2 ? NAMES[type] + ' · ketuk ' + (pts.length ? 'titik kedua' : 'titik pertama') : NAMES[type] + ' · ' + fmtLen(flat(pts, false).len) + (pts.length === 2 ? ' · ' + brg(pts[0], pts[1]) + '°' : '') + ' · geser titik bila perlu';
      }
    }
    function end() { HA.map._lakeDraw = null; HA.map.removeLayer(g); if (gg) { HA.map.removeLayer(gg); gg = null; } HA.mkGuide = null; bar.remove(); }
    var drawTap = function (ll) {
      if (!poly && pts.length >= 2) { toast('Garis cukup 2 titik. Geser titiknya bila perlu'); return; }
      pts.push([+ll.lat.toFixed(6), +ll.lng.toFixed(6)]); redo = []; upd();
    };
    HA.map._lakeDraw = { tap: function (ll) { drawTap(ll); } };
    function bindBar() {
      $('nbU').onclick = function () { if (pts.length) { redo.push(pts.pop()); upd(); } };
      $('nbR').onclick = function () { if (redo.length) { pts.push(redo.pop()); upd(); } };
      $('nbC').onclick = end;
      $('nbOk').onclick = save;
    }
    function save() {
      if (busy) return;
      if (poly && pts.length < 3) { toast('Minimal 3 titik'); return; }
      if (!poly && (pts.length < 2 || flat(pts, false).len < 5)) { toast('Titik masih terlalu dekat, geser salah satu'); return; }
      var P = pts.map(function (p) { return [+(+p[0]).toFixed(6), +(+p[1]).toFixed(6)]; });
      if (type === 'blok') {
        var b = { id: Date.now(), src: 'manual', name: 'Blok ' + HA.nextBlockNo(), pts: P, ovId: null, dir: null, sp: null, margin: 0, conf: false, note: '' };
        HA.blocksList().push(b); S.settings.blkOn = true; saveSettings(); end(); HA.drawBlocks(); HA.openBlockPop(b); HA.openBlockEdit(b);
      } else if (type === 'master') {
        end(); HA.masterCreated(P);
      } else if (HA.obj && HA.obj.tipe[type]) {
        var why = HA.obj.canPlace(type, P); if (why) { toast(why); return; }
        end(); if (S.settings.blkOn === false) { S.settings.blkOn = true; saveSettings(); HA.drawBlocks(); } HA.obj.created(type, P);
      } else if (type === 'lebung') {
        var rv = { id: Date.now(), name: 'Lebung ' + (HA.lakesList().length + 1), pts: P, kind: 'river' };
        HA.lakesList().push(rv); S.settings.lakesOn = true; saveSettings(); end(); HA.applyLakes(); lakeName(rv);
      } else {
        HA.linesList().push({ id: 'l' + Date.now().toString(36), type: type, w: DEF[type], pts: P });
        end(); if (type === 'drain') S.settings.lakesOn = true; else S.settings.linesOn = true; HA.lineChanged(); toast(NAMES[type] + ' tersimpan. Ketuk garis untuk ubah lebar atau hapus');
      }
    };
    bindBar();
    if (init && init.length) pts = init.slice();
    upd();
  }
  // panel nama setelah simpan (danau); blok memakai panel Edit Blok
  function lakeName(lk) {
    var rv = lk.kind === 'river';
    openSheet('<div class="grab"></div><div class="bth"><div class="st">LEBUNG</div><button class="btn pri" id="lnX">Selesai</button></div>' +
      '<div class="bnm"><input type="text" id="lnN" maxlength="30" value="' + esc(lk.name) + '"></div>' +
      '<div class="h" style="margin-top:10px">KOREKSI DATA TINGGI (DEM)</div><div class="tseg" id="lnK"><button type="button" data-k="lake"' + (rv ? '' : ' class="on"') + '>Nyala</button><button type="button" data-k="river"' + (rv ? ' class="on"' : '') + '>Mati</button></div>' +
      '<div class="muted" style="margin:4px 0 8px">' + (rv ? 'Mati: lebung hanya gambar, tidak memengaruhi kontur, kemiringan, atau hitungan lain.' : 'Nyala: lebung memengaruhi kontur, kemiringan, dan arsiran (permukaan dianggap datar).') + '</div>' +
      '<button class="btn pri" id="lnE" style="width:100%;height:50px">Edit bentuk</button>');
    $('sheet').classList.add('cmp'); $('scrim').classList.remove('on');
    function keep() { lk.name = $('lnN').value.trim() || lk.name; saveSettings(); HA.applyLakes(); }
    $('lnN').onchange = keep;
    $('lnK').onclick = function (e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-k'); if (!k) return;
      keep();
      if (k === 'river') { lk.kind = 'river'; delete lk.level; saveSettings(); HA.applyLakes(); if (HA.demRedraw) HA.demRedraw(); lakeName(lk); return; }
      if (!rv) return;
      toast('Menghitung…');
      HzDem.lakeLevel(lk.pts).then(function (lv) {
        if (lv === null) { toast('Data ketinggian belum tersedia di area ini'); return; }
        delete lk.kind; lk.level = lv; saveSettings(); HA.applyLakes(); if (HA.demRedraw) HA.demRedraw(); lakeName(lk);
      }).catch(function () { toast('Gagal menghitung'); });
    };
    $('lnE').onclick = function () {
      keep(); closeSheet();
      var nav = S.view === 'lintasan' && HA.map;
      function run() {
        if (HA.DM.lakeLayer && HA.map) { HA.map.removeLayer(HA.DM.lakeLayer); HA.DM.lakeLayer = null; }
        HA.editPoly(lk.pts, true, function (res) {
          if (res) {
            lk.pts = res; delete lk.m; saveSettings();
            var fin = function () { HA.applyLakes(); if (HA.demRedraw) HA.demRedraw(); HzDem.measure(lk.pts, true).then(function (m) { lk.m = m; saveSettings(); }).catch(function () {}); lakeName(lk); };
            if (lk.kind === 'river') fin();
            else HzDem.lakeLevel(res).then(function (lv) { if (lv !== null) lk.level = lv; saveSettings(); fin(); }).catch(function () { fin(); });
          } else { if (HA.drawLakes) HA.drawLakes(); lakeName(lk); }
        });
      }
      if (nav) run(); else { HA.mapKeep = true; HA.go('lintasan'); setTimeout(function () { if (HA.map) HA.map.fitBounds(L.latLngBounds(lk.pts), { padding: [50, 50], maxZoom: 19 }); run(); }, 900); }
    };
    $('lnX').onclick = function () { keep(); closeSheet(); if (S.view === 'data') HA.renderData(); };
  }

  // ---------- Ukur: bidik + titik, hasil P/L/K di kanan atas, tutup poligon lalu Simpan ----------
  var UK_TIPS = {
    P: 'Panjang garis yang kamu ukur titik demi titik. Tutup di titik pertama untuk membentuk area.',
    L: 'Luas area. Satukan garis menjadi poligon untuk membuat blok baru atau menandai kategori. Tombol Simpan muncul setelah poligon tertutup.',
    A: 'Azimut, arah garis terakhir dihitung dari utara searah jarum jam (0° utara, 90° timur, 180° selatan, 270° barat). Singkatan: U utara, TL timur laut, T timur, TG tenggara, S selatan, BD barat daya, B barat, BL barat laut.',
    K: 'Keliling, panjang seluruh sisi poligon. Berguna untuk memperkirakan jalan atau pagar di sekeliling area.'
  };
  function ukRibu(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function ukPip(pt, poly) {
    var x = pt[1], y = pt[0], ins = false, i, j;
    for (i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][1], yi = poly[i][0], xj = poly[j][1], yj = poly[j][0];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ins = !ins;
    }
    return ins;
  }
  // titik potong ruas AB dan CD (lat,lng); null bila tidak memotong
  function ukSeg(a, b, c, d) {
    var r0 = b[0] - a[0], r1 = b[1] - a[1], s0 = d[0] - c[0], s1 = d[1] - c[1], den = r0 * s1 - r1 * s0;
    if (Math.abs(den) < 1e-14) return null;
    var t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / den, u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) return null;
    return [a[0] + t * r0, a[1] + t * r1];
  }
  function ukCross(P, Q) {
    for (var i = 0; i < P.length; i++) { var a = P[i], b = P[(i + 1) % P.length];
      for (var j = 0; j < Q.length; j++) if (ukSeg(a, b, Q[j], Q[(j + 1) % Q.length])) return true; }
    return false;
  }
  function measureStart() {
    if (!HA.map) return;
    if (S.view !== 'lintasan') { HA.mapKeep = true; go('lintasan'); setTimeout(measureStart, 800); return; }
    HA.pbStopForEdit(); closeAll();
    if (HA.map._lakeDraw) { toast('Selesaikan dulu yang sedang digambar'); return; }
    var map = HA.map, box = map.getContainer(), g = L.layerGroup().addTo(map);
    var pts = [], closed = null, tail = null; // closed: {k:'t'} ditutup di titik awal | {k:'x', j, I, n} garis menyilang
    var ms = { last: 0, rapid: 0, snap: null, ign: 0 }, tkc = null;
    function TK() { return !!(HA.titikActive && HA.titikActive()); }
    var cross = document.createElement('div'); cross.className = 'mzx'; cross.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke-linecap="butt"><path d="M24 2V17M24 31V46M2 24H17M31 24H46" stroke="#06202B" stroke-width="5"/><circle cx="24" cy="24" r="4.5" stroke="#06202B" stroke-width="5"/><path d="M24 2V17M24 31V46M2 24H17M31 24H46" stroke="#FFD84D" stroke-width="2.4"/><circle cx="24" cy="24" r="4.5" stroke="#FFD84D" stroke-width="2.4"/></g></svg>'; box.appendChild(cross);
    // bidik tepat di titik yang dipakai Leaflet (getCenter), bukan 50% CSS
    function placeCross() { map.invalidateSize(false); var z = map.getSize(); cross.style.left = Math.round(z.x / 2) + 'px'; cross.style.top = Math.round(z.y / 2) + 'px'; }
    placeCross(); map.on('resize', placeCross);
    var add = document.createElement('button'); add.type = 'button'; add.className = 'mzAdd'; add.setAttribute('aria-label', 'Tambah titik'); add.textContent = '+'; box.appendChild(add);
    L.DomEvent.disableClickPropagation(add); add.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    var card = document.createElement('div'); card.className = 'mzR';
    card.innerHTML = ['P', 'A', 'L', 'K'].map(function (k) { return '<div class="mzRow" data-k="' + k + '"><span class="mzL">' + k + '<i class="mzI" data-k="' + k + '" role="button" aria-label="Info ' + k + '">i</i></span><span class="mzV" id="mz' + k + '">–</span></div>'; }).join('');
    box.appendChild(card); L.DomEvent.disableClickPropagation(card);
    var img = document.createElement('div'); img.className = 'mzImg'; img.style.display = 'none'; box.appendChild(img); L.DomEvent.disableClickPropagation(img);
    var imgT = null, imgSeq = 0;
    // tanggal citra satelit di titik bidik: tampil selama belum ada titik, diperbarui setelah peta berhenti digeser
    function imgUpd() {
      clearTimeout(imgT); var my = ++imgSeq;
      if (!HA.imgDate) return;
      if (!img.textContent) img.textContent = 'Citra: …';
      imgT = setTimeout(function () {
        var c = map.getCenter();
        HA.imgDate(c.lat, c.lng, map.getZoom()).then(function (t) { if (my !== imgSeq || pts.length) return; img.textContent = t || 'Citra: tidak diketahui'; });
      }, 500);
    }
    var sv = document.createElement('button'); sv.type = 'button'; sv.className = 'mzSave'; sv.textContent = 'Simpan'; sv.style.display = 'none'; box.appendChild(sv); L.DomEvent.disableClickPropagation(sv);
    var tip = document.createElement('div'); tip.className = 'mzTip'; tip.style.display = 'none'; box.appendChild(tip); L.DomEvent.disableClickPropagation(tip);
    var undo = document.createElement('div'); undo.className = 'mzUndo'; undo.style.display = 'none'; box.appendChild(undo); L.DomEvent.disableClickPropagation(undo);
    var tipT = null, undoT = null;
    function hideTip() { tip.style.display = 'none'; clearTimeout(tipT); document.removeEventListener('pointerdown', onDoc, true); }
    function onDoc(e) { if (!(e.target.closest && e.target.closest('.mzI'))) hideTip(); }
    card.onclick = function (e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-k'); if (!k || !e.target.classList.contains('mzI')) return;
      var was = tip.style.display !== 'none' && tip.getAttribute('data-k') === k; hideTip(); if (was) return;
      tip.setAttribute('data-k', k); tip.textContent = UK_TIPS[k]; tip.style.display = 'block';
      tip.style.top = (card.offsetTop + card.offsetHeight + 8) + 'px';
      clearTimeout(tipT); tipT = setTimeout(hideTip, 6000); setTimeout(function () { document.addEventListener('pointerdown', onDoc, true); }, 0);
    };
    function place() {
      var mb = (HA.DM && HA.DM.ukBtn && HA.DM.ukBtn.getBoundingClientRect().width) ? HA.DM.ukBtn : ((HA.DM && HA.DM.main && HA.DM.main.getBoundingClientRect().width) ? HA.DM.main : (map._loc && map._loc.btn)), cr = box.getBoundingClientRect();
      if (mb) { var r = mb.getBoundingClientRect(); if (r.width) { add.style.left = Math.round(r.left - cr.left + (r.width - add.offsetWidth) / 2) + 'px'; add.style.top = Math.round(r.top - cr.top - add.offsetHeight - 14) + 'px'; add.style.right = 'auto'; add.style.bottom = 'auto'; return; } }
      add.style.right = '0.6rem'; add.style.bottom = '9rem'; add.style.left = 'auto'; add.style.top = 'auto';
    }
    function poly() { if (!closed) return null; return closed.k === 'x' ? [closed.I].concat(pts.slice(closed.j + 1, closed.n - 1)) : pts.slice(); }
    function nearFirst() {
      if (closed || pts.length < 3) return false;
      var a = map.latLngToContainerPoint(map.getCenter()), b = map.latLngToContainerPoint(L.latLng(pts[0][0], pts[0][1]));
      return Math.hypot(a.x - b.x, a.y - b.y) <= 24;
    }
    function upd() {
      g.clearLayers();
      var c = map.getCenter(), cp = [c.lat, c.lng], snap = nearFirst(), pl = poly(), i;
      var line = closed && closed.k === 'x' ? pts.slice(closed.j + 1, closed.n - 1) : pts;
      if (closed && closed.k === 'x') {
        var tl = pts.slice(0, closed.j + 1).concat([closed.I]); if (tl.length > 1) L.polyline(tl, { color: '#FFD84D', weight: 3, opacity: .35, dashArray: '4 8', interactive: false }).addTo(g);
        L.polyline([closed.I, pts[closed.n - 1]], { color: '#FFD84D', weight: 3, opacity: .35, dashArray: '4 8', interactive: false }).addTo(g);
      }
      if (pl) L.polygon(pl, { stroke: false, fillColor: '#FFD84D', fillOpacity: .28, interactive: false }).addTo(g);
      var main = pl ? pl.concat([pl[0]]) : pts;
      if (main.length > 1) {
        L.polyline(main, { color: '#06202B', weight: 6, opacity: .55, interactive: false }).addTo(g);
        L.polyline(main, { color: '#FFD84D', weight: 3, interactive: false }).addTo(g);
      }
      if (!closed && pts.length) L.polyline([pts[pts.length - 1], cp], { color: '#FFFFFF', weight: 2, opacity: .9, dashArray: '2 7', interactive: false }).addTo(g);
      if (!closed && pts.length >= 3) L.polyline([pts[pts.length - 1], pts[0]], { color: '#FF8A00', weight: 3, opacity: .95, dashArray: '6 8', interactive: false }).addTo(g);
      (pl || pts).forEach(function (p, k) {
        var first = !pl && k === 0 && pts.length >= 3;
        L.circleMarker(p, { radius: first && snap ? 10 : 5, color: first && snap ? '#fff' : '#06202B', weight: first && snap ? 3 : 2, fillColor: '#FFD84D', fillOpacity: 1, interactive: false }).addTo(g);
      });
      segLabels(main, !closed && pts.length ? cp : null);
      // hasil
      var len = pts.length ? flat(closed ? line : pts.concat([cp]), false).len : 0;
      $('mzP').textContent = pts.length === 1 && !closed ? pts[0][0].toFixed(5) + ', ' + pts[0][1].toFixed(5) : (pts.length ? fmtLen(len) : '–');
      if (pl && pl.length >= 3) { var f = flat(pl, true); $('mzL').textContent = ukRibu(f.area) + ' m² / ' + (f.area / 10000).toFixed(3).replace('.', ',') + ' ha'; $('mzK').textContent = fmtLen(f.len); }
      else { $('mzL').textContent = '–'; $('mzK').textContent = '–'; }
      var az = '–';
      if (!closed && pts.length) {
        var a0 = pts[pts.length - 1], dy = cp.lat !== undefined ? cp.lat - a0[0] : cp[0] - a0[0], dx = ((cp.lng !== undefined ? cp.lng : cp[1]) - a0[1]) * Math.cos(a0[0] * Math.PI / 180);
        if (Math.abs(dx) + Math.abs(dy) > 1e-9) { var b = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360; az = Math.round(b) + '° ' + ['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL'][Math.round(b / 45) % 8]; }
      }
      $('mzA').textContent = az;
      var empty = !pts.length;
      card.style.display = empty ? 'none' : ''; img.style.display = empty ? 'block' : 'none';
      if (empty) imgUpd(); else { clearTimeout(imgT); imgSeq++; img.textContent = ''; }
      sv.style.display = (!TK() && (closed || pts.length >= 1)) ? '' : 'none';
      card.classList.toggle('shut', !!closed);
      sv.style.top = (card.offsetTop + card.offsetHeight + 8) + 'px'; undo.style.top = (card.offsetTop + card.offsetHeight + 8) + 'px';
    }
    // label panjang tiap sisi (meter, 1 desimal), selalu nyala, ditaruh di tengah bagian garis yang terlihat di layar
    function segTxt(m) { return m < 1000 ? m.toFixed(1).replace('.', ',') + ' m' : (m / 1000).toFixed(2).replace('.', ',') + ' km'; }
    function clipSeg(a, b, x0, y0, x1, y1) { // Liang-Barsky; kembali [t0,t1] atau null
      var dx = b.x - a.x, dy = b.y - a.y, t0 = 0, t1 = 1, P = [-dx, dx, -dy, dy], Q = [a.x - x0, x1 - a.x, a.y - y0, y1 - a.y], k;
      for (k = 0; k < 4; k++) {
        if (P[k] === 0) { if (Q[k] < 0) return null; continue; }
        var r = Q[k] / P[k];
        if (P[k] < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
      }
      return t0 <= t1 ? [t0, t1] : null;
    }
    function segLabels(main, tail) {
      var P = main.slice(); if (tail) P = P.concat([tail]);
      var sz = map.getSize(), x0 = 18, y0 = 112, x1 = sz.x - 18, y1 = sz.y - 96, used = [];
      for (var k = 0; k < P.length - 1; k++) {
        var a = P[k], b = P[k + 1], pa = map.latLngToContainerPoint(L.latLng(a[0], a[1])), pb = map.latLngToContainerPoint(L.latLng(b[0], b[1]));
        if (Math.hypot(pa.x - pb.x, pa.y - pb.y) < 22) continue;
        var c = clipSeg(pa, pb, x0, y0, x1, y1); if (!c) continue;
        var tm = (c[0] + c[1]) / 2, q = L.point(pa.x + (pb.x - pa.x) * tm, pa.y + (pb.y - pa.y) * tm), ok = true;
        used.forEach(function (u) { if (Math.abs(u.x - q.x) < 56 && Math.abs(u.y - q.y) < 20) ok = false; });
        if (!ok) continue; used.push(q);
        var m = flat([a, b], false).len, ll = map.containerPointToLatLng(q);
        L.marker(ll, { interactive: false, keyboard: false, zIndexOffset: 700, icon: L.divIcon({ className: '', html: '<div class="ukSl">' + segTxt(m) + ' · ' + brg(a, b) + '°</div>', iconSize: [0, 0], iconAnchor: [0, 0] }) }).addTo(g);
      }
    }
    function setClosed(c) { var was = !!closed; closed = c; if (c && !was) toast('Poligon tertutup. Tekan Simpan'); }
    function addPt() {
      if (TK()) { var c0 = map.getCenter(); tkc.add([c0.lat, c0.lng]); return; }
      if (closed) { toast('Poligon sudah tertutup. Tekan Back untuk membukanya lagi'); return; }
      if (nearFirst()) { setClosed({ k: 't' }); upd(); return; }
      var c = map.getCenter(), p = [c.lat, c.lng]; pts.push(p);
      var n = pts.length;
      if (n >= 4) {
        var A = pts[n - 2], B = pts[n - 1];
        for (var j = 0; j <= n - 4; j++) { var I = ukSeg(A, B, pts[j], pts[j + 1]); if (I) { setClosed({ k: 'x', j: j, I: I, n: n }); break; } }
      }
      upd();
    }
    function popPt() {
      if (closed && closed.k === 't') { closed = null; }
      if (pts.length) pts.pop();
      if (closed && pts.length < closed.n) closed = null;
      upd();
    }
    function showUndo(snapPts) {
      undo.innerHTML = '<span>Semua titik dihapus</span><button type="button">Urung</button>'; undo.style.display = 'flex';
      undo.querySelector('button').onclick = function () { pts = snapPts.map(function (p) { return p.slice(); }); closed = null; undo.style.display = 'none'; clearTimeout(undoT); upd(); };
      clearTimeout(undoT); undoT = setTimeout(function () { undo.style.display = 'none'; }, 4000);
    }
    map.getContainer().classList.add('ukon'); HA.ukurOn = true;
    if (HA.DM && HA.DM.ukBtn) HA.DM.ukBtn.classList.add('on');
    (function () { var sh = document.querySelector('.sunAcc.open .sunHd'); if (sh) sh.click(); })();
    function end() {
      HA.ukurOn = false; HA.ukurEnd = null; if (HA.DM && HA.DM.ukBtn) HA.DM.ukBtn.classList.remove('on');
      map.getContainer().classList.remove('ukon');
      hideTip(); clearTimeout(undoT);
      map.off('move', upd); window.removeEventListener('resize', place);
      map._lakeDraw = null; HA.ukurBack = null; map.removeLayer(g); if (tkc) tkc.destroy();
      clearTimeout(imgT); imgSeq++; map.off('resize', placeCross); cross.remove(); add.remove(); card.remove(); img.remove(); sv.remove(); tip.remove(); undo.remove();
    }
    HA.ukurEnd = function () { var nt = tkc ? tkc.count() : 0; end(); toast(nt ? nt + ' tanda tersimpan' : 'Ukur selesai'); };
    // tombol Back Android: 1x hapus titik terakhir, 3x cepat (jeda <= 300 ms) hapus semua, lagi = keluar
    HA.ukurBack = function () {
      var now = Date.now();
      if (now < ms.ign) return true;
      if (TK()) { HA.ukurEnd(); return true; }
      if (now - ms.last <= 300) ms.rapid++; else { ms.rapid = 1; ms.snap = pts.map(function (p) { return p.slice(); }); }
      ms.last = now;
      if (ms.rapid >= 3) {
        ms.rapid = 0; ms.ign = now + 1000; hideTip();
        var had = ms.snap && ms.snap.length;
        pts = []; closed = null; upd();
        if (had) showUndo(ms.snap);
        return true;
      }
      if (!pts.length) { end(); return true; }
      popPt(); return true;
    };
    function ask2(title, msg, ok, fn) {
      openSheet('<div class="grab"></div><div class="st">' + esc(title) + '</div><div class="muted" style="margin:6px 0 14px">' + esc(msg) + '</div>' +
        '<div class="row"><button class="btn" id="ukNo" style="flex:1;height:50px">Batal</button><button class="btn pri" id="ukYes" style="flex:1;height:50px">' + esc(ok) + '</button></div>');
      $('ukNo').onclick = closeSheet; $('ukYes').onclick = function () { closeSheet(); fn(); };
    }
    function newBlock(P) {
      end();
      var b = { id: Date.now(), src: 'manual', name: 'Blok ' + HA.nextBlockNo(), pts: P, ovId: null, dir: null, sp: null, margin: 0, conf: false, note: '' };
      HA.blocksList().push(b); S.settings.blkOn = true; saveSettings(); HA.drawBlocks(); HA.openBlockPop(b); HA.openBlockEdit(b);
    }
    // poligon -> meter lokal (untuk pemotongan) dan kembali
    function ukProj(ref) {
      var kx = 111320 * Math.cos(ref[0] * Math.PI / 180), ky = 110540;
      return { xy: function (p) { return [(p[1] - ref[1]) * kx, (p[0] - ref[0]) * ky]; }, ll: function (q) { return [ref[0] + q[1] / ky, ref[1] + q[0] / kx]; } };
    }
    function ukArea(r) { var a = 0, i, j; for (i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); }
    // potong poligon Ukur mengikuti batas tiap blok: kembali daftar potongan {b, ring(lat,lng), area m2}
    function ukPieces(P) {
      var pr = ukProj(P[0]), sub = [P.map(pr.xy)], out = [], tot = ukArea(sub[0]);
      HA.blocksList().forEach(function (b) {
        if (!b.pts || b.pts.length < 3) return;
        var bb = [b.pts.map(pr.xy)], mp;
        try { mp = polygonClipping.intersection(sub, bb); } catch (e) { return; }
        (mp || []).forEach(function (poly) {
          var r = poly[0]; if (!r || r.length < 4) return;
          var ar = ukArea(r); if (ar < 1 || ar < tot * 0.01) return;
          var ring = r.slice(0, r.length - 1).map(pr.ll).map(function (q) { return [+q[0].toFixed(7), +q[1].toFixed(7)]; });
          out.push({ b: b, ring: ring, area: ar });
        });
      });
      return { pieces: out, total: tot };
    }
    function r6(p) { return [+(+p[0]).toFixed(6), +(+p[1]).toFixed(6)]; }
    function ink2(hex) { var h = String(hex).replace('#', ''); if (h.length !== 6) return '#fff'; var rr = parseInt(h.slice(0, 2), 16), gg = parseInt(h.slice(2, 4), 16), bb = parseInt(h.slice(4, 6), 16); return (0.299 * rr + 0.587 * gg + 0.114 * bb) > 150 ? '#111' : '#fff'; }
    function dateField(def) { return '<label class="ukDt">Tanggal<input type="date" id="ukDate" value="' + def + '" max="' + S.today + '"></label>'; }
    function dateVal(def) { var v = $('ukDate') ? $('ukDate').value : ''; return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : def; }
    // titik (1 titik) atau garis (titik tidak menyatu): boleh di dalam maupun di luar blok
    function saveOpen() {
      if (!closed && pts.length === 1 && HA.lok && HA.lok.tandaPeta) { HA.lok.tandaPeta(pts[0][0], pts[0][1], function () { pts = []; upd(); }); return; }
      var P = pts.map(r6), kind = P.length === 1 ? 'pt' : 'ln', hit = null;
      P.forEach(function (p) { if (hit) return; var b = HA.blockAt(L.latLng(p[0], p[1])); if (b && b.conf) hit = b; });
      var d = HA.tandaData(), br = HA.tandaBrush(), cat = br.cat, sb = br.sub, def = S.mapDay || S.today;
      var catRow = d.cats.map(function (c) { return '<button type="button" class="tdk' + (c.id === cat ? ' on' : '') + '" data-cat="' + c.id + '" style="background:' + c.col + ';color:' + ink2(c.col) + '">' + esc(c.name) + '</button>'; }).join('');
      openSheet('<div class="grab"></div><div class="st">Simpan sebagai tanda ' + (kind === 'pt' ? 'titik' : 'garis') + '</div><div class="muted" style="margin:4px 0 8px">' + (hit ? 'Blok: ' + esc(hit.name) : 'Di luar blok') + '. Pilih kategori:</div><div class="tdKs" id="ukCats">' + catRow + '</div>' + dateField(def) +
        '<div class="row" style="margin-top:12px"><button class="btn" id="ukNo" style="flex:1;height:50px">Batal</button><button class="btn pri" id="ukYes" style="flex:1;height:50px">Simpan</button></div>');
      $('ukCats').onclick = function (e) {
        var bt = e.target.closest && e.target.closest('button[data-cat]'); if (!bt) return;
        cat = bt.getAttribute('data-cat'); sb = (cat === br.cat) ? br.sub : null;
        Array.prototype.forEach.call($('ukCats').children, function (x) { x.classList.toggle('on', x === bt); });
      };
      $('ukNo').onclick = closeSheet;
      $('ukYes').onclick = function () {
        var dt = dateVal(def); closeSheet(); end();
        HA.tandaAdd({ id: HA.tandaNewId(), t: kind, pts: P, cat: cat, sub: sb, col: null, op: br.op, name: '', note: '', ts: Date.now(), date: dt });
        toast('Tanda ' + (kind === 'pt' ? 'titik' : 'garis') + ' tersimpan'); HA.KM && HA.KM.show(dt);
      };
    }
    function doSave() { if (closed) doSavePoly(); else if (pts.length) saveOpen(); }
    function doSavePoly() {
      var pl = poly(); if (!pl || pl.length < 3) return;
      var P = pl.map(function (p) { return [+(+p[0]).toFixed(6), +(+p[1]).toFixed(6)]; });
      if (flat(P, true).area < 1) { toast('Area terlalu kecil'); return; }
      var r = ukPieces(P), conf = r.pieces.filter(function (x) { return x.b.conf; }), skip = r.pieces.filter(function (x) { return !x.b.conf; });
      var inBlocks = r.pieces.reduce(function (a, x) { return a + x.area; }, 0);
      if (!r.pieces.length) { newBlock(P); return; }   // tidak menyentuh blok mana pun = blok baru
      var d = HA.tandaData(), br = HA.tandaBrush(), cat = br.cat, sb = br.sub;
      var fh = HA.tandaU.ha, ha = function (m2) { return fh(m2 / 10000); };
      function rows() {
        var h = conf.map(function (x) { return '<div class="ukRw"><span>' + esc(x.b.name) + '</span><b>' + ha(x.area) + ' ha</b></div>'; }).join('');
        h += skip.map(function (x) { return '<div class="ukRw mut"><span>' + esc(x.b.name) + ' · belum terkonfirmasi, dilewati</span><b>' + ha(x.area) + ' ha</b></div>'; }).join('');
        var out = Math.max(0, r.total - inBlocks);
        if (out >= 1) h += '<div class="ukRw mut"><span>Di luar blok · tidak dihitung</span><b>' + ha(out) + ' ha</b></div>';
        return h;
      }
      function ink(hex) { var h = String(hex).replace('#', ''); if (h.length !== 6) return '#fff'; var rr = parseInt(h.slice(0, 2), 16), gg = parseInt(h.slice(2, 4), 16), bb = parseInt(h.slice(4, 6), 16); return (0.299 * rr + 0.587 * gg + 0.114 * bb) > 150 ? '#111' : '#fff'; }
      var nb = {}; conf.forEach(function (x) { nb[x.b.id] = 1; });
      var nB = Object.keys(nb).length;
      var catRow = d.cats.map(function (c) { return '<button type="button" class="tdk' + (c.id === cat ? ' on' : '') + '" data-cat="' + c.id + '" style="background:' + c.col + ';color:' + ink(c.col) + '">' + esc(c.name) + '</button>'; }).join('');
      if (!conf.length) {
        openSheet('<div class="grab"></div><div class="st">Tidak bisa ditandai</div><div class="muted" style="margin:6px 0 10px">Area ini menimpa blok yang belum terkonfirmasi. Tanda kategori hanya untuk blok terkonfirmasi. Konfirmasi blok dulu di Edit Blok.</div><div id="ukRows">' + rows() + '</div><div class="row" style="margin-top:12px"><button class="btn pri" id="ukNo" style="flex:1;height:50px">Mengerti</button></div>');
        $('ukNo').onclick = closeSheet; return;
      }
      openSheet('<div class="grab"></div><div class="st">Simpan sebagai tanda kategori</div><div class="muted" style="margin:4px 0 8px">Area dipotong mengikuti batas tiap blok. Pilih kategori:</div><div class="tdKs" id="ukCats">' + catRow + '</div>' + dateField(S.mapDay || S.today) + '<div id="ukRows" style="margin-top:10px">' + rows() + '</div>' +
        '<div class="row" style="margin-top:12px"><button class="btn" id="ukNo" style="flex:1;height:50px">Batal</button><button class="btn pri" id="ukYes" style="flex:1;height:50px">Simpan ' + conf.length + ' tanda</button></div>');
      $('ukCats').onclick = function (e) {
        var bt = e.target.closest && e.target.closest('button[data-cat]'); if (!bt) return;
        cat = bt.getAttribute('data-cat'); sb = (cat === br.cat) ? br.sub : null;
        Array.prototype.forEach.call($('ukCats').children, function (x) { x.classList.toggle('on', x === bt); });
      };
      $('ukNo').onclick = closeSheet;
      $('ukYes').onclick = function () {
        var dt = dateVal(S.mapDay || S.today); closeSheet(); end();
        conf.forEach(function (x) { HA.tandaAdd({ id: HA.tandaNewId(), t: 'pg', pts: x.ring, cat: cat, sub: sb, col: null, op: br.op, name: '', note: '', ts: Date.now(), date: dt }); });
        var cn = ''; d.cats.forEach(function (c) { if (c.id === cat) cn = c.name; });
        toast(conf.length + ' tanda ' + cn + ' tersimpan di ' + nB + ' blok'); HA.KM && HA.KM.show(dt);
      };
    }
    map._lakeDraw = { tap: function () {} };
    map.on('move', upd); window.addEventListener('resize', place);
    add.onclick = addPt; sv.onclick = doSave;
    place(); setTimeout(place, 300); upd();
    tkc = HA.titikCtl ? HA.titikCtl(map, { onChange: function () { upd(); } }) : null;
    toast('Geser peta, ketuk +. Satu titik lalu Simpan = Titik baru');
  }

  // ---------- daftar biasa: ketuk = lihat, tekan lama = Edit / Hapus / Pilih banyak ----------
  // o: { items:[{id,title,sub}], empty, onTap(id), onEdit(id), actions(id)->[{label,fn,danger}], onDelete(ids), delTitle(ids), delMsg(ids), rerender() }
  var SEL = {};
  function lpList(box, key, o) {
    var sel = SEL[key] || null;
    function draw() {
      sel = SEL[key] || null;
      box.innerHTML = (sel ? '<div class="lpbar"><b>' + sel.length + ' dipilih</b><span style="flex:1"></span><button class="btn sm" id="lpAll">Semua</button>' + (o.multi || []).map(function (m, i) { return '<button class="btn sm" id="lpM' + i + '"' + (sel.length ? '' : ' disabled') + '>' + esc(m.label) + '</button>'; }).join('') + '<button class="btn sm danger" id="lpDel"' + (sel.length ? '' : ' disabled') + '>Hapus</button><button class="btn sm" id="lpDone">Selesai</button></div>' : '') +
        (o.items.length ? o.items.map(function (it) {
          var on = sel && sel.indexOf(String(it.id)) >= 0;
          return '<div class="lpi' + (on ? ' on' : '') + '" data-id="' + esc(String(it.id)) + '">' + (sel ? '<i class="lpc">' + (on ? '✓' : '') + '</i>' : '') + '<div class="nm"><b>' + esc(it.title) + '</b>' + (it.sub ? '<small>' + esc(it.sub) + '</small>' : '') + '</div></div>';
        }).join('') : '<div class="card muted">' + esc(o.empty || 'Belum ada.') + '</div>') +
        (o.items.length && !sel ? '<div class="muted" style="margin:6px 2px">Ketuk untuk melihat. Tekan lama untuk opsi.</div>' : '');
      if (sel) {
        $('lpDone').onclick = function () { SEL[key] = null; draw(); };
        $('lpAll').onclick = function () { SEL[key] = sel.length === o.items.length ? [] : o.items.map(function (x) { return String(x.id); }); draw(); };
        $('lpDel').onclick = function () { var ids = sel.slice(); delIds(ids); };
        (o.multi || []).forEach(function (m, i) { var e = $('lpM' + i); if (e) e.onclick = function () { var ids = sel.slice(); SEL[key] = null; draw(); m.fn(ids); }; });
      }
    }
    function delIds(ids) {
      askConfirm(o.delTitle ? o.delTitle(ids) : 'Hapus ' + ids.length + ' data?', o.delMsg ? o.delMsg(ids) : 'Data dihapus dari aplikasi.', 'Hapus', function () { SEL[key] = null; o.onDelete(ids); });
      var cn = $('cfNo'); if (cn && o.reopen) cn.onclick = function () { o.reopen(); };
    }
    function menu(id) {
      var it = o.items.filter(function (x) { return String(x.id) === id; })[0]; if (!it) return;
      var acts = (o.actions ? o.actions(id) : []) || [];
      openSheet('<div class="grab"></div><div class="bth"><div class="st" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(it.title) + '</div><button class="ib" id="lmX" aria-label="Tutup">'+'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'+'</button></div><div class="lmg">' +
        (o.onEdit ? '<button class="btn" id="lmE">' + esc(o.editLabel || 'Edit') + '</button>' : '') +
        acts.map(function (a, i) { return '<button class="btn' + (String(a.label).length > 16 ? ' wide' : '') + '" data-a="' + i + '">' + esc(a.label) + '</button>'; }).join('') +
        '<button class="btn danger" id="lmD">Hapus</button></div>');
      $('lmX').onclick = function () { if (o.reopen) o.reopen(); else closeSheet(); };
      if (o.onEdit) $('lmE').onclick = function () { closeSheet(); o.onEdit(id); };
      $('sheet').querySelectorAll('[data-a]').forEach(function (b) { b.onclick = function () { var a = acts[+b.getAttribute('data-a')]; closeSheet(); a.fn(id); }; });
      $('lmD').onclick = function () { if (!o.reopen) closeSheet(); delIds([id]); };
    }
    draw();
    var timer = null, fired = false, sx = 0, sy = 0;
    function clr() { if (timer) { clearTimeout(timer); timer = null; } }
    box.onpointerdown = function (e) {
      var row = e.target.closest && e.target.closest('.lpi'); if (!row) return;
      fired = false; sx = e.clientX; sy = e.clientY; clr();
      timer = setTimeout(function () { timer = null; fired = true; try { if (navigator.vibrate) navigator.vibrate(20); } catch (x) {} var id = row.getAttribute('data-id'); if (SEL[key]) { return; } menu(id); }, 480);
    };
    box.onpointermove = function (e) { if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) clr(); };
    box.onpointerup = clr; box.onpointercancel = clr; box.onpointerleave = clr;
    box.oncontextmenu = function (e) { if (e.target.closest && e.target.closest('.lpi')) e.preventDefault(); };
    box.onclick = function (e) {
      if (fired) { fired = false; return; }
      var row = e.target.closest && e.target.closest('.lpi'); if (!row) return;
      var id = row.getAttribute('data-id');
      if (SEL[key]) { var i = SEL[key].indexOf(id); if (i >= 0) SEL[key].splice(i, 1); else SEL[key].push(id); draw(); return; }
      if (o.onTap) o.onTap(id);
    };
  }
})();
