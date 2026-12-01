/* HZ Trip - Lokasi: profil (nama, NIP), Kirim lokasi saya, terima titik dari My Trip, pin di peta.
   Format berkas SAMA dengan My Trip (KML satu titik, ExtendedData jenis=titik). Tambahan: fmt, sumber (peta|kamera), blok, catatan. */
(function () {
  'use strict';
  var HA = window.HzApp, S = HA.S, $ = HA.$ || function (i) { return document.getElementById(i); };
  var MIME = 'application/vnd.google-earth.kml+xml', MAXN = 300;
  var scope = 'day', selId = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function openSheet(h) { HA.openSheet(h); }
  function closeSheet() { HA.closeSheet(); }
  function toast(t) { HA.toast(t); }
  function list() { if (!Array.isArray(S.settings.kiriman)) S.settings.kiriman = []; return S.settings.kiriman; }
  function save() { HA.saveSettings(); }
  function dt(t) { var d = new Date(t); return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function lab(m) { var w = String(m.depan || '').trim().split(/\s+/)[0] || '-'; return w.slice(0, 8); }
  function full(m) { return m.depan + (m.belakang ? ' ' + m.belakang : ''); }
  function find(id) { var a = list(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }

  // ---------- profil ----------
  function prof() { var p = S.settings.profil; return p && p.depan && p.nip ? p : null; }
  var MDL = '';
  try { if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) navigator.userAgentData.getHighEntropyValues(['model']).then(function (v) { MDL = (v && v.model) || ''; }).catch(function () {}); } catch (e) {}
  function model() {
    if (MDL && MDL.length > 1) return MDL.slice(0, 30);
    var ua = navigator.userAgent || '', m = /Android [\d.]+; ([^;)]+)/.exec(ua), r = m ? m[1].replace(/\s*Build\/.*$/, '').trim() : '';
    return (r.length > 1 ? r : 'ponsel').slice(0, 30);
  }
  function profSheet(done) {
    var p = S.settings.profil || {};
    openSheet('<div class="grab"></div><div class="bth"><div class="st">PROFIL PENGGUNA</div><button class="ib" id="pfX" aria-label="Tutup"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="muted" style="margin:6px 0">Tercantum di berkas lokasi dan tanda yang Anda kirim. Boleh diubah kapan saja selama masa uji.</div>' +
      '<label class="ukDt" style="display:block">Nama depan<input type="text" id="pfD" maxlength="20" autocomplete="off" value="' + esc(p.depan || '') + '" style="width:100%"></label>' +
      '<label class="ukDt" style="display:block">Nama belakang (boleh kosong)<input type="text" id="pfB" maxlength="20" autocomplete="off" value="' + esc(p.belakang || '') + '" style="width:100%"></label>' +
      '<label class="ukDt" style="display:block">NIP (4 atau 6 angka)<input type="text" id="pfN" inputmode="numeric" maxlength="6" autocomplete="off" value="' + esc(p.nip || '') + '" style="width:100%"></label>' +
      '<div class="muted" id="pfM" style="margin:6px 0;color:var(--bad,#e66)"></div>' +
      '<div class="row" style="margin-top:8px;gap:8px"><button class="btn" id="pfC" style="flex:1;height:50px">Batal</button><button class="btn pri" id="pfS" style="flex:1;height:50px">Simpan</button></div>');
    $('pfX').onclick = $('pfC').onclick = function () { closeSheet(); };
    $('pfS').onclick = function () {
      var d = $('pfD').value.trim().replace(/\s+/g, ' '), b = $('pfB').value.trim().replace(/\s+/g, ' '), n = $('pfN').value.replace(/\s/g, ''), msg = '';
      if (!d) msg = 'Nama depan wajib diisi.'; else if (!/^[0-9]*$/.test(n) || !/^(\d{4}|\d{6})$/.test(n)) msg = 'NIP harus tepat 4 atau 6 angka.';
      if (msg) { $('pfM').textContent = msg; return; }
      S.settings.profil = { depan: d, belakang: b, nip: n }; save(); closeSheet(); toast('Profil tersimpan');
      if (HA.renderSetMenu) HA.renderSetMenu();
      if (done) done();
    };
  }
  function needProf(cb) { if (prof()) { cb(); return; } profSheet(cb); }

  // ---------- berkas KML (format My Trip) ----------
  function fileBase(m) {
    var w = String(m.depan || '').trim().split(/\s+/)[0].replace(/[^A-Za-z]/g, '') || 'Titik', d = new Date(m.t);
    return w + '-' + p2(d.getHours()) + p2(d.getMinutes()) + '-' + p2(d.getDate()) + p2(d.getMonth() + 1) + String(d.getFullYear()).slice(2);
  }
  function placemark(m, name) {
    var ed = [['app', 'HZ Trip'], ['jenis', 'titik'], ['fmt', '1'], ['sumber', m.src || 'peta'], ['id', m.id], ['t', m.t], ['nama_depan', m.depan], ['nama_belakang', m.belakang], ['nip', m.nip], ['seri_ponsel', m.model], ['akurasi_m', m.acc || 0]];
    if (m.blok) ed.push(['blok', m.blok]); if (m.cat) ed.push(['catatan', m.cat]);
    var d = full(m) + ' · NIP ' + m.nip + (m.acc > 0 ? ' · ±' + m.acc + ' m' : '') + ' · ' + dt(m.t) + (m.blok ? ' · Blok ' + m.blok : '') + (m.cat ? ' · ' + m.cat : '');
    return '<Placemark><name>' + esc(name || lab(m)) + '</name><description>' + esc(d) + '</description><TimeStamp><when>' + new Date(m.t).toISOString() + '</when></TimeStamp><ExtendedData>' +
      ed.map(function (x) { return '<Data name="' + x[0] + '"><value>' + esc(x[1]) + '</value></Data>'; }).join('') + '</ExtendedData><Point><coordinates>' + m.lng.toFixed(6) + ',' + m.lat.toFixed(6) + ',0</coordinates></Point></Placemark>';
  }
  function kml(m, name) { return '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + esc(fileBase(m)) + '</name>' + placemark(m, name) + '</Document></kml>\n'; }
  function base(src, lat, lng, acc, t) {
    var p = prof(), now = t || Date.now();
    return { id: now + '-' + p.nip, t: now, lat: lat, lng: lng, acc: Math.round(acc || 0), own: true, src: src, depan: p.depan, belakang: p.belakang || '', nip: p.nip, model: model(), status: 'belum' };
  }
  // tanda blok yang dikirim memakai format lengkap (dipanggil titik-ui.js)
  function tandaKml(t, cb) {
    needProf(function () {
      var m = base('peta', +t.ll[0], +t.ll[1], t.acc || 0, t.ts || Date.now());
      m.id = (t.ts || Date.now()) + '-' + m.nip; if (t.bn) m.blok = t.bn; if (t.note) m.cat = t.note;
      cb({ fn: fileBase(m) + '.kml', text: kml(m, t.nm || m.depan.split(' ')[0].slice(0, 8)) });
    });
  }

  // ---------- kirim lokasi saya ----------
  function gps(ok, fail) {
    if (!navigator.geolocation) { fail('GPS tidak tersedia'); return; }
    navigator.geolocation.getCurrentPosition(function (p) { ok(p.coords); }, function (e) { fail(e && e.code === 1 ? 'Izin lokasi ditolak' : 'Lokasi belum didapat, coba di tempat terbuka'); }, { enableHighAccuracy: true, timeout: 25000, maximumAge: 0 });
  }
  function kirimSaya() {
    needProf(function () {
      toast('Mencari lokasi…');
      gps(function (c) {
        var m = base('kamera', c.latitude, c.longitude, c.accuracy);
        var a = list(); a.push(m); while (a.length > MAXN) a.shift();
        save(); draw(); kirim(m, true);
      }, toast);
    });
  }
  function kirim(m, first) {
    var r = HA.saveFile(fileBase(m) + '.kml', HA.textB64(kml(m)), MIME);
    var ok = function () { m.status = 'terkirim'; save(); draw(); if (first) { selId = m.id; card(m); } };
    if (r && r.then) r.then(ok, function () { m.status = 'belum'; save(); draw(); toast('Belum dikirim. Buka titiknya lalu ketuk Kirim ulang.'); }); else ok();
  }

  // ---------- terima berkas ----------
  function isTitik(text) { return /name="jenis"/.test(text) && /<value>titik<\/value>/.test(text) && /name="nip"/.test(text); }
  function parse(text) {
    var out = [];
    try {
      var doc = new DOMParser().parseFromString(text, 'application/xml');
      if (doc.getElementsByTagName('parsererror').length) return out;
      var pms = doc.getElementsByTagName('Placemark'), i, j;
      for (i = 0; i < pms.length; i++) {
        var pm = pms[i], pt = pm.getElementsByTagName('Point')[0]; if (!pt) continue;
        var d = {}, ds = pm.getElementsByTagName('Data');
        for (j = 0; j < ds.length; j++) { var v = ds[j].getElementsByTagName('value')[0]; d[ds[j].getAttribute('name')] = v ? v.textContent : ''; }
        if (d.jenis !== 'titik' || !d.id || !d.nip) continue;
        var ce = pt.getElementsByTagName('coordinates')[0], c = ce ? ce.textContent.trim().split(',') : [], lng = +c[0], lat = +c[1];
        if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
        out.push({ id: String(d.id), t: +d.t || Date.now(), lat: lat, lng: lng, acc: Math.round(+d.akurasi_m || 0), own: false, src: d.sumber === 'kamera' ? 'kamera' : 'peta', depan: String(d.nama_depan || '').slice(0, 20), belakang: String(d.nama_belakang || '').slice(0, 20), nip: String(d.nip).slice(0, 6), model: String(d.seri_ponsel || '').slice(0, 30), blok: String(d.blok || '').slice(0, 30), cat: String(d.catatan || '').slice(0, 200), status: 'diterima' });
      }
    } catch (e) {}
    return out;
  }
  function incoming(text) {
    var f = parse(text), a = list(), added = [];
    if (!f.length) { toast('Berkas ini bukan titik lokasi My Trip'); return; }
    f.forEach(function (m) { if (!find(m.id)) { a.push(m); added.push(m); } });
    while (a.length > MAXN) a.shift();
    if (!added.length) { toast('Titik sudah ada di daftar'); return; }
    save();
    var m = added[0]; toast(added.length + ' titik diterima · NIP ' + m.nip);
    S.settings.lokOn = true; save();
    needMap(function () { selId = m.id; draw(); HA.map.setView([m.lat, m.lng], Math.max(HA.map.getZoom(), 18)); card(m); });
  }
  function pick() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '*/*';
    inp.onchange = function () { var f = inp.files && inp.files[0]; if (!f) return; closeSheet(); f.text().then(incoming).catch(function () { toast('Gagal membaca berkas'); }); };
    inp.click();
  }
  function needMap(cb) {
    if (S.view === 'lintasan' && HA.map) { cb(); return; }
    HA.mapKeep = true; HA.go('lintasan'); var n = 0, iv = setInterval(function () { if (HA.map || ++n > 40) { clearInterval(iv); if (HA.map) cb(); } }, 200);
  }

  // ---------- pin di peta ----------
  function color(m) { return m.own ? '#F5C518' : (m.src === 'kamera' ? '#FF5B50' : '#3B82F6'); }
  function pinIcon(m, sel) {
    var col = color(m), hollow = m.status === 'belum', sc = sel ? 1.35 : 1;
    var svg = '<svg width="34" height="44" viewBox="0 0 34 44" style="transform:scale(' + sc + ');transform-origin:50% 100%"><path d="M17 42C17 42 3 27 3 16a14 14 0 1 1 28 0C31 27 17 42 17 42z" fill="' + (hollow ? 'rgba(0,0,0,.35)' : col) + '" stroke="' + (hollow ? col : '#fff') + '" stroke-width="3.5"/><circle cx="17" cy="16" r="5" fill="' + (hollow ? col : '#000') + '"/></svg>';
    return L.divIcon({ className: 'lkPin', iconSize: [96, 72], iconAnchor: [48, 44], html: '<div class="lkPw">' + svg + '<div class="lkLb">' + esc(lab(m)) + '</div></div>' });
  }
  function draw() {
    var m = HA.map; if (!m) return;
    if (HA.lokLayer) { try { m.removeLayer(HA.lokLayer); } catch (e) {} HA.lokLayer = null; }
    if (S.settings.lokOn === false || !list().length) return;
    var g = L.layerGroup(), t = dayKey(Date.now());
    list().forEach(function (x) {
      var sel = x.id === selId;
      if (scope === 'day' && dayKey(x.t) !== t && !sel) return;
      var mk = L.marker([x.lat, x.lng], { icon: pinIcon(x, sel), keyboard: false, zIndexOffset: sel ? 900 : (x.own ? 400 : 300) }).addTo(g);
      mk.on('click', function (e) { L.DomEvent.stopPropagation(e); selId = x.id; draw(); card(x); });
      if (sel && x.acc > 0) L.circle([x.lat, x.lng], { radius: x.acc, color: color(x), weight: 2, fillOpacity: 0.12, interactive: false }).addTo(g);
    });
    g.addTo(m); HA.lokLayer = g;
  }
  setInterval(function () { var m = HA.map; if (m && !m._lokHook) { m._lokHook = 1; draw(); } }, 1500);

  // ---------- kartu titik ----------
  function sumberTxt(m) { return m.own ? (m.src === 'kamera' ? 'lokasi saya' : 'tanda saya') : (m.src === 'kamera' ? 'diterima · lokasi asli (foto)' : 'diterima · titik tanda'); }
  function card(m) {
    openSheet('<div class="grab"></div><div class="bth"><div class="st">' + esc(full(m)) + '</div><button class="ib" id="lkX" aria-label="Tutup"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="muted" style="margin:6px 0">NIP ' + esc(m.nip) + ' · ' + esc(m.model || '-') + '</div>' +
      '<div class="muted">' + (m.acc > 0 ? 'Akurasi ±' + m.acc + ' m · ' : '') + dt(m.t) + '</div>' +
      (m.blok ? '<div class="muted">Blok ' + esc(m.blok) + '</div>' : '') + (m.cat ? '<div class="card" style="margin-top:6px">' + esc(m.cat) + '</div>' : '') +
      '<div class="muted" style="margin-top:4px">' + sumberTxt(m) + (m.own ? ' · ' + (m.status === 'terkirim' ? 'terkirim' : 'belum dikirim') : '') + '</div>' +
      '<div class="row" style="margin-top:12px;gap:8px">' + (m.own ? '<button class="btn" id="lkK" style="flex:1;height:48px">' + (m.status === 'terkirim' ? 'Kirim lagi' : 'Kirim ulang') + '</button>' : '') +
      '<button class="btn" id="lkG" style="flex:1;height:48px">Google Maps</button></div>' +
      '<div class="row" style="margin-top:8px;gap:8px"><button class="btn danger" id="lkD" style="flex:1;height:48px">Hapus</button><button class="btn pri" id="lkT" style="flex:1;height:48px">Tutup</button></div>');
    $('lkX').onclick = $('lkT').onclick = function () { selId = null; draw(); closeSheet(); };
    if ($('lkK')) $('lkK').onclick = function () { closeSheet(); kirim(m, false); };
    $('lkG').onclick = function () { try { window.open('https://www.google.com/maps/search/?api=1&query=' + m.lat + ',' + m.lng, '_system'); } catch (e) {} };
    $('lkD').onclick = function () {
      HA.askConfirm('Hapus titik ini?', full(m) + ' · NIP ' + m.nip + ' · ' + dt(m.t), 'Hapus', function () { S.settings.kiriman = list().filter(function (x) { return x !== m; }); selId = null; save(); draw(); closeSheet(); toast('Titik dihapus'); });
    };
  }

  // ---------- daftar Lokasi ----------
  function rows() {
    var t = dayKey(Date.now()), v = list().filter(function (m) { return scope === 'all' || dayKey(m.t) === t; }).sort(function (a, b) { return b.t - a.t; });
    if (!v.length) return '<div class="muted" style="padding:10px 2px">Tidak ada titik' + (scope === 'day' ? ' hari ini. Ketuk Semua untuk melihat seluruhnya.' : '.') + '</div>';
    return v.map(function (m) {
      return '<button class="srow" data-id="' + esc(m.id) + '" style="width:100%"><span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:' + color(m) + ';margin-right:10px;flex:none"></span><div class="si"><b>' + esc(lab(m)) + ' <span class="muted" style="font-weight:400">' + dt(m.t) + '</span></b><small>' + esc(m.nip) + (m.acc > 0 ? ' · ±' + m.acc + ' m' : '') + (m.own ? ' · milik saya' : '') + '</small></div></button>';
    }).join('');
  }
  function open() {
    var p = prof();
    openSheet('<div class="grab"></div><div class="bth"><div class="st">LOKASI</div><button class="ib" id="lkX" aria-label="Tutup"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="muted" style="margin:6px 0">' + (p ? esc(p.depan + (p.belakang ? ' ' + p.belakang : '') + ' · NIP ' + p.nip) : 'Profil belum diisi') + '</div>' +
      '<button class="btn pri" id="lkMe" style="width:100%;height:50px">Kirim lokasi saya</button>' +
      '<div class="row" style="margin-top:8px;gap:8px"><button class="btn" id="lkOpen" style="flex:1;height:46px">Buka berkas</button><button class="btn" id="lkPf" style="flex:1;height:46px">Profil</button><button class="btn' + (S.settings.lokOn === false ? '' : ' on') + '" id="lkOn" style="flex:1;height:46px">Pin ' + (S.settings.lokOn === false ? 'mati' : 'nyala') + '</button></div>' +
      '<div class="seg" id="lkSc" style="margin-top:10px"><button data-s="day">Hari ini</button><button data-s="all">Semua</button></div>' +
      '<div id="lkRows" style="margin-top:6px;max-height:42vh;overflow:auto">' + rows() + '</div>');
    $('lkX').onclick = closeSheet;
    $('lkMe').onclick = function () { closeSheet(); kirimSaya(); };
    $('lkOpen').onclick = pick;
    $('lkPf').onclick = function () { profSheet(open); };
    $('lkOn').onclick = function () { S.settings.lokOn = S.settings.lokOn === false; save(); draw(); open(); };
    function sc() { [].forEach.call($('lkSc').children, function (b) { b.classList.toggle('on', b.getAttribute('data-s') === scope); }); }
    sc();
    $('lkSc').onclick = function (e) { var b = e.target.closest && e.target.closest('button'); if (!b) return; scope = b.getAttribute('data-s'); sc(); $('lkRows').innerHTML = rows(); draw(); };
    $('lkRows').onclick = function (e) {
      var b = e.target.closest && e.target.closest('[data-id]'); if (!b) return; var m = find(b.getAttribute('data-id')); if (!m) return;
      closeSheet(); needMap(function () { selId = m.id; draw(); HA.map.setView([m.lat, m.lng], Math.max(HA.map.getZoom(), 18)); card(m); });
    };
  }

  HA.lok = { open: open, prof: prof, profSheet: profSheet, tandaKml: tandaKml, isTitik: isTitik, incoming: incoming, kirimSaya: kirimSaya, draw: draw };
})();
