/* HZ Trip - Lokasi: profil, Kirim lokasi saya, terima titik My Trip, pin di peta.
   Format berkas SAMA dengan My Trip fmt 2: kolom terbaca hanya nama, NIP, waktu; data lengkap di dalam "kode" (AES-256-GCM).
   Pembaca juga menerima fmt 1 (kolom terbaca penuh). */
(function () {
  'use strict';
  var HA = window.HzApp, S = HA.S, $ = HA.$ || function (i) { return document.getElementById(i); };
  var MIME = 'application/vnd.google-earth.kml+xml', MAXN = 300, SECRET = 'mytrip-hztrip-kode-2026-a';
  var YEL = '#F5C518', BLU = '#3B82F6', RED = '#FF5B50';
  var scope = 'day', selId = null, DEV = { dev: '', seri: '' }, devP = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function openSheet(h) { HA.openSheet(h); }
  function closeSheet() { HA.closeSheet(); }
  function toast(t) { HA.toast(t); }
  function save() { HA.saveSettings(); }
  function dt(t) { var d = new Date(t); return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }

  // ---------- data titik (daftar kiriman) ----------
  function nz(m) { // titik dari versi 0.27.46 memakai depan/belakang
    if (m.pan == null) { m.pan = String(m.depan || '').split(/\s+/)[0].slice(0, 8); m.leng = String((m.depan || '') + (m.belakang ? ' ' + m.belakang : '')).slice(0, 40); m.nt = m.nt || ''; m.cat = m.cat || ''; m.blok = m.blok || ''; m.dev = m.dev || ''; m.flag = m.flag || ''; }
    return m;
  }
  function list() { if (!Array.isArray(S.settings.kiriman)) S.settings.kiriman = []; S.settings.kiriman.forEach(nz); return S.settings.kiriman; }
  function find(id) { var a = list(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function lab(m) { return String(m.nt || m.pan || '-').slice(0, 10); }
  function isReal(m) { return m.src === 'kamera' || m.src === 'gps'; }

  // ---------- kode terenkripsi (harus sama persis dengan My Trip) ----------
  var keyP = null;
  function getKey() {
    if (!keyP) keyP = crypto.subtle.digest('SHA-256', new TextEncoder().encode(SECRET)).then(function (d) { return crypto.subtle.importKey('raw', d, 'AES-GCM', false, ['encrypt', 'decrypt']); });
    return keyP;
  }
  function b64u(u8) { var s = '', i; for (i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(t) { t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; var s = atob(t), a = new Uint8Array(s.length), i; for (i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  function enc(payload) {
    return getKey().then(function (k) {
      var iv = crypto.getRandomValues(new Uint8Array(12));
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(payload))).then(function (ct) {
        var c = new Uint8Array(ct), o = new Uint8Array(12 + c.length); o.set(iv, 0); o.set(c, 12); return 'MT2.' + b64u(o);
      });
    });
  }
  function dec(kode) {
    return getKey().then(function (k) { var b = unb64u(String(kode).slice(4)); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12)); })
      .then(function (pt) { return JSON.parse(new TextDecoder().decode(pt)); });
  }

  // ---------- profil dan perangkat ----------
  function prof() {
    var p = S.settings.profil; if (!p) return null;
    if (p.pan == null && p.depan) { p.pan = String(p.depan).split(/\s+/)[0].replace(/[^A-Za-z]/g, '').slice(0, 8); p.leng = String(p.depan + (p.belakang ? ' ' + p.belakang : '')).slice(0, 40); delete p.depan; delete p.belakang; }
    return p.pan && /^[A-Za-z]{2,8}$/.test(p.pan) && p.leng && p.nip ? p : null;
  }
  function model() {
    var ua = navigator.userAgent || '', m = /Android [\d.]+; ([^;)]+)/.exec(ua), r = m ? m[1].replace(/\s*Build\/.*$/, '').trim() : '';
    return (r.length > 1 ? r : 'ponsel').slice(0, 30);
  }
  function getDev() {
    if (devP) return devP;
    devP = new Promise(function (res) {
      var P = HA.Plug;
      if (HA.native && P && P.perangkat) P.perangkat().then(function (r) { DEV.dev = String(r.dev || '').slice(0, 40); DEV.seri = String(r.seri || '').slice(0, 30); res(); }).catch(function () { res(); });
      else res();
    }).then(function () { if (!DEV.seri) DEV.seri = model(); });
    return devP;
  }
  function profSheet(done) {
    var p = prof() || S.settings.profil || {};
    openSheet('<div class="grab"></div><div class="bth"><div class="st">PROFIL PENGGUNA</div><button class="ib" id="pfX" aria-label="Tutup"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="muted" style="margin:6px 0">Tercantum di berkas lokasi dan tanda yang Anda kirim. Boleh diubah kapan saja selama masa uji.</div>' +
      '<label class="ukDt" style="display:block">Nama panggilan (2-8 huruf, tanpa spasi)<input type="text" id="pfP" maxlength="8" autocomplete="off" value="' + esc(p.pan || '') + '" style="width:100%"></label>' +
      '<label class="ukDt" style="display:block">Nama lengkap<input type="text" id="pfL" maxlength="40" autocomplete="off" value="' + esc(p.leng || '') + '" style="width:100%"></label>' +
      '<label class="ukDt" style="display:block">NIP (4 atau 6 angka)<input type="text" id="pfN" inputmode="numeric" maxlength="6" autocomplete="off" value="' + esc(p.nip || '') + '" style="width:100%"></label>' +
      '<div class="muted" id="pfM" style="margin:6px 0;color:var(--bad,#e66)"></div>' +
      '<div class="row" style="margin-top:8px;gap:8px"><button class="btn" id="pfC" style="flex:1;height:50px">Batal</button><button class="btn pri" id="pfS" style="flex:1;height:50px">Simpan</button></div>');
    $('pfX').onclick = $('pfC').onclick = function () { closeSheet(); };
    $('pfS').onclick = function () {
      var a = $('pfP').value.trim(), l = $('pfL').value.trim().replace(/\s+/g, ' '), n = $('pfN').value.replace(/\s/g, ''), msg = '';
      if (!/^[A-Za-z]{2,8}$/.test(a)) msg = 'Nama panggilan 2-8 huruf, tanpa spasi.'; else if (l.length < 2) msg = 'Nama lengkap wajib diisi (2-40 karakter).'; else if (!/^(\d{4}|\d{6})$/.test(n)) msg = 'NIP harus tepat 4 atau 6 angka.';
      if (msg) { $('pfM').textContent = msg; return; }
      S.settings.profil = { pan: a, leng: l, nip: n }; save(); closeSheet(); toast('Profil tersimpan');
      if (HA.renderSetMenu) HA.renderSetMenu();
      if (done) done();
    };
  }
  function needProf(cb) { if (prof()) { cb(); return; } profSheet(cb); }

  // ---------- nama titik berurutan <AW>.<H>.<N> ----------
  function aw(p) { p = String(p).toUpperCase(); return p.length >= 3 ? p.charAt(0) + p.charAt(2) : (p.length === 2 ? p : p + p); }
  function hari(t) { var d = new Date(t).getDay(); return d === 0 ? 7 : d; }
  function nextNo(t) { var c = S.settings.titikNo || {}; return (c[dayKey(t)] || 0) + 1; }
  function useNo(t, n) {
    var c = S.settings.titikNo || (S.settings.titikNo = {}), ks;
    c[dayKey(t)] = n; ks = Object.keys(c).sort(); while (ks.length > 14) delete c[ks.shift()];
  }

  // ---------- berkas KML (format My Trip fmt 2) ----------
  function payload(m) {
    return { v: 2, app: 'HZ Trip', id: m.id, t: m.t, lat: +(+m.lat).toFixed(6), lng: +(+m.lng).toFixed(6), acc: Math.round(m.acc || 0), sumber: m.src, nama_titik: m.nt || '', panggilan: m.pan, lengkap: m.leng, nip: m.nip, seri: m.model || '', dev: m.dev || '', catatan: String(m.cat || '').slice(0, 200), blok: String(m.blok || '').slice(0, 60), mock: m.mock ? 1 : 0 };
  }
  function kml(m) {
    return enc(payload(m)).then(function (kode) {
      var ed = [['app', 'HZ Trip'], ['jenis', 'titik'], ['fmt', '2'], ['sumber', m.src], ['id', m.id], ['t', m.t], ['nip', m.nip], ['nama_depan', m.pan], ['kode', kode]];
      return '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + esc(m.nt || m.pan) + '</name><Placemark><name>' + esc(m.nt || m.pan) + '</name><description>' + esc(m.leng + ' · NIP ' + m.nip + ' · ' + dt(m.t)) + '</description><TimeStamp><when>' + new Date(m.t).toISOString() + '</when></TimeStamp><ExtendedData>' +
        ed.map(function (x) { return '<Data name="' + x[0] + '"><value>' + esc(x[1]) + '</value></Data>'; }).join('') + '</ExtendedData><Point><coordinates>' + (+m.lng).toFixed(6) + ',' + (+m.lat).toFixed(6) + ',0</coordinates></Point></Placemark></Document></kml>\n';
    });
  }
  function fname(m, nomor) { return (nomor ? aw(m.pan) + '-' + hari(m.t) + '-' + m.nt.split('.').pop() : String(m.nt || m.pan).replace(/[^A-Za-z0-9._-]/g, '-')) + '-' + m.nip + '.kml'; }
  function base(src, lat, lng, acc, t, mock) {
    var p = prof(), now = t || Date.now();
    return { id: now + '-' + p.nip, t: now, lat: lat, lng: lng, acc: Math.round(acc || 0), own: true, src: src, pan: p.pan, leng: p.leng, nip: p.nip, model: DEV.seri, dev: DEV.dev, nt: '', cat: '', blok: '', mock: mock ? 1 : 0, flag: mock ? 'palsu' : '', status: 'belum' };
  }
  // tanda blok yang dikirim memakai format lengkap (dipanggil titik-ui.js)
  function tandaKml(t, cb, nama) {
    needProf(function () {
      getDev().then(function () {
        var m = base('peta', +t.ll[0], +t.ll[1], 0, t.ts || Date.now(), false);
        m.nt = String(nama || t.nm || m.pan).slice(0, 20); m.blok = t.bn || ''; m.cat = t.note || '';
        kml(m).then(function (text) { cb({ fn: fname(m, false), text: text }); });
      });
    });
  }

  // ---------- kirim lokasi saya ----------
  function locate(ok, fail) {
    var P = HA.Plug;
    function web() {
      if (!navigator.geolocation) { fail('GPS tidak tersedia'); return; }
      navigator.geolocation.getCurrentPosition(function (p) { ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, mock: 0 }); }, function (e) { fail(e && e.code === 1 ? 'Izin lokasi ditolak' : 'Lokasi belum didapat, coba di tempat terbuka'); }, { enableHighAccuracy: true, timeout: 25000, maximumAge: 0 });
    }
    if (HA.native && P && P.lokasiSekali) P.lokasiSekali().then(ok).catch(function (e) { fail(String(e && e.message || e || 'Lokasi belum didapat')); });
    else web();
  }
  function kirimSaya() {
    needProf(function () {
      var now = Date.now(), n = nextNo(now);
      if (n > 100) { toast('Batas 100 titik hari ini sudah tercapai'); return; }
      toast('Mencari lokasi…');
      getDev().then(function () {
        locate(function (c) {
          var m = base('gps', +c.lat, +c.lng, c.acc, Date.now(), c.mock), n2 = nextNo(m.t);
          if (n2 > 100) { toast('Batas 100 titik hari ini sudah tercapai'); return; }
          m.nt = aw(m.pan) + '.' + hari(m.t) + '.' + n2; useNo(m.t, n2);
          var a = list(); a.push(m); while (a.length > MAXN) a.shift();
          save(); draw(); kirim(m, true);
        }, toast);
      });
    });
  }
  function kirim(m, first) {
    kml(m).then(function (text) {
      var r = HA.saveFile(fname(m, m.nt && /^[A-Z]{2}\.\d\.\d+$/.test(m.nt)), HA.textB64(text), MIME);
      var ok = function () { m.status = 'terkirim'; save(); draw(); if (first) { selId = m.id; card(m); } };
      if (r && r.then) r.then(ok, function () { m.status = 'belum'; save(); draw(); toast('Belum dikirim. Buka titiknya lalu ketuk Kirim ulang.'); }); else ok();
    });
  }

  // ---------- catatan pengirim (di ponsel penerima) ----------
  function pgr() { if (!Array.isArray(S.settings.pgr)) S.settings.pgr = []; return S.settings.pgr; }
  function pg(key) { var a = pgr(), i; for (i = 0; i < a.length; i++) if (a[i].key === key) return a[i]; return null; }
  function addH(arr, v) { v = String(v == null ? '' : v); if (v && arr[arr.length - 1] !== v) arr.push(v); }
  function lastOf(arr) { return arr.length ? arr[arr.length - 1] : ''; }
  function record(m) { // dipanggil sekali saat titik diterima (bukan flag "ubah"); mengisi m.pkey dan m.warn
    var key = m.dev ? 'd:' + m.dev : 'n:' + m.nip, r = pg(key), warn = [], a = pgr(), i, x;
    if (!r) { r = { key: key, h: { p: [], l: [], n: [], s: [] } }; a.push(r); }
    if (m.dev && r.h.n.length && lastOf(r.h.n) !== m.nip) warn.push('Perangkat ini sebelumnya memakai NIP ' + lastOf(r.h.n));
    for (i = 0; i < a.length; i++) { x = a[i]; if (x !== r && x.h.n.indexOf(m.nip) >= 0) { warn.push('NIP ' + m.nip + ' sebelumnya dipakai ponsel lain (' + (lastOf(x.h.s) || '-') + ')'); break; } }
    addH(r.h.p, m.pan); addH(r.h.l, m.leng); addH(r.h.n, m.nip); addH(r.h.s, m.model);
    m.pkey = key; m.warn = warn;
  }
  function dots(r, field) { // pengirim berbeda dengan nama sama: yang tercatat kemudian diberi titik di belakang
    var a = pgr(), n = 0, i, me = lastOf(r.h[field]).toLowerCase(); if (!me) return '';
    for (i = 0; i < a.length && a[i] !== r; i++) if (lastOf(a[i].h[field]).toLowerCase() === me) n++;
    return new Array(n + 1).join('.');
  }
  function who(m) { // {nm, prev, seri}
    var r = m.pkey ? pg(m.pkey) : null;
    if (!r || m.own) return { nm: m.pan + (m.leng && m.leng !== m.pan ? ' · ' + m.leng : ''), prev: '', seri: m.model || '-' };
    var n = r.h.p.length, prev = n > 1 ? r.h.p[n - 2] + ' · ' + (r.h.l[r.h.l.length - 2] || '') : '';
    return { nm: lastOf(r.h.p) + dots(r, 'p') + ' · ' + lastOf(r.h.l), prev: prev, seri: (lastOf(r.h.s) || '-') + dots(r, 's') };
  }

  // ---------- terima berkas ----------
  function isTitik(text) { return /name="jenis"/.test(text) && /<value>titik<\/value>/.test(text) && /name="nip"/.test(text); }
  function parse(text) {
    var out = [];
    try {
      var doc = new DOMParser().parseFromString(text, 'application/xml');
      if (doc.getElementsByTagName('parsererror').length) return Promise.resolve(out);
      var pms = doc.getElementsByTagName('Placemark'), jobs = [], i;
      function one(pm) {
        var pt = pm.getElementsByTagName('Point')[0]; if (!pt) return null;
        var d = {}, ds = pm.getElementsByTagName('Data'), j;
        for (j = 0; j < ds.length; j++) { var v = ds[j].getElementsByTagName('value')[0]; d[ds[j].getAttribute('name')] = v ? v.textContent : ''; }
        if (d.jenis !== 'titik' || !d.id || !d.nip) return null;
        var ce = pt.getElementsByTagName('coordinates')[0], c = ce ? ce.textContent.trim().split(',') : [], lng = +c[0], lat = +c[1];
        if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
        var ne = pm.getElementsByTagName('name')[0], nmTxt = ne ? ne.textContent.trim() : '';
        var m = { id: String(d.id), t: +d.t || Date.now(), lat: lat, lng: lng, acc: Math.round(+d.akurasi_m || 0), own: false, src: d.sumber === 'kamera' || d.sumber === 'gps' ? d.sumber : 'peta', pan: String(d.nama_depan || '').slice(0, 20), leng: String((d.nama_depan || '') + (d.nama_belakang ? ' ' + d.nama_belakang : '')).slice(0, 40), nip: String(d.nip).slice(0, 6), model: String(d.seri_ponsel || '').slice(0, 30), dev: '', nt: String(d.kode ? nmTxt : '').slice(0, 20), cat: String(d.catatan || '').slice(0, 300), blok: String(d.blok || '').slice(0, 60), mock: 0, flag: '', tanpa: !d.kode, status: 'diterima' };
        if (!d.kode) return Promise.resolve(m);
        return dec(d.kode).then(function (p) {
          var fl = [];
          if (String(p.id) !== String(d.id) || String(p.nip) !== String(d.nip)) fl.push('ubah');
          if (Math.abs(+p.lat - lat) > 0.00001 || Math.abs(+p.lng - lng) > 0.00001) fl.push('lokasi');
          if (+p.mock === 1) fl.push('palsu');
          m.flag = fl.indexOf('ubah') >= 0 ? 'ubah' : (fl.indexOf('lokasi') >= 0 ? 'lokasi' : (fl.indexOf('palsu') >= 0 ? 'palsu' : ''));
          if (m.flag !== 'ubah') {
            m.lat = +p.lat; m.lng = +p.lng; m.acc = Math.round(+p.acc || 0); m.src = p.sumber === 'kamera' || p.sumber === 'gps' ? p.sumber : 'peta';
            m.nt = String(p.nama_titik || '').slice(0, 20); m.pan = String(p.panggilan || m.pan).slice(0, 20); m.leng = String(p.lengkap || m.leng).slice(0, 40);
            m.nip = String(p.nip).slice(0, 6); m.model = String(p.seri || '').slice(0, 30); m.dev = String(p.dev || '').slice(0, 40);
            m.cat = String(p.catatan || '').slice(0, 300); m.blok = String(p.blok || '').slice(0, 60); m.mock = +p.mock === 1 ? 1 : 0;
          }
          return m;
        }).catch(function () { m.flag = 'ubah'; return m; });
      }
      for (i = 0; i < pms.length; i++) { var j1 = one(pms[i]); if (j1) jobs.push(j1); }
      return Promise.all(jobs);
    } catch (e) { return Promise.resolve(out); }
  }
  function incoming(text) {
    parse(text).then(function (f) {
      var a = list(), added = [];
      if (!f.length) { toast('Berkas ini bukan titik lokasi My Trip'); return; }
      f.forEach(function (m) { if (!find(m.id)) { if (m.flag !== 'ubah') record(m); else { m.warn = []; } a.push(m); added.push(m); } });
      while (a.length > MAXN) a.shift();
      if (!added.length) { toast('Titik sudah ada di daftar'); return; }
      var m = added[0]; S.settings.lokOn = true; save();
      toast(added.length + ' titik diterima · NIP ' + m.nip + (m.flag ? ' · bermasalah' : ''));
      needMap(function () { selId = m.id; draw(); HA.map.setView([m.lat, m.lng], Math.max(HA.map.getZoom(), 18)); card(m); });
    }).catch(function () { toast('Gagal membaca berkas'); });
  }
  function pick() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '*/*';
    inp.onchange = function () { var f = inp.files && inp.files[0]; if (!f) return; closeSheet(); f.text().then(function (t) { if (!isTitik(t)) { toast('Berkas ini bukan titik lokasi My Trip'); return; } incoming(t); }).catch(function () { toast('Gagal membaca berkas'); }); };
    inp.click();
  }
  function needMap(cb) {
    if (S.view === 'lintasan' && HA.map) { cb(); return; }
    HA.mapKeep = true; HA.go('lintasan'); var n = 0, iv = setInterval(function () { if (HA.map || ++n > 40) { clearInterval(iv); if (HA.map) cb(); } }, 200);
  }

  // ---------- pin di peta ----------
  function color(m) { return m.own && !m.flag ? YEL : (m.flag ? RED : (isReal(m) ? RED : BLU)); }
  function pinIcon(m, sel) {
    var col = color(m), hollow = m.own && m.status === 'belum', sc = sel ? 1.35 : 1;
    var svg = '<svg width="24" height="31" viewBox="0 0 34 44" style="transform:scale(' + sc + ');transform-origin:50% 100%"><path d="M17 42C17 42 3 27 3 16a14 14 0 1 1 28 0C31 27 17 42 17 42z" fill="' + (hollow ? 'rgba(0,0,0,.35)' : col) + '" stroke="' + (hollow ? col : '#fff') + '" stroke-width="3.5"/><circle cx="17" cy="16" r="5" fill="' + (hollow ? col : '#000') + '"/>' + (m.flag ? '<circle cx="17" cy="16" r="10.5" fill="none" stroke="#fff" stroke-width="4"/>' : '') + '</svg>';
    return L.divIcon({ className: 'lkPin', iconSize: [96, 50], iconAnchor: [48, 31], html: '<div class="lkPw">' + svg + '<div class="lkLb">' + esc(lab(m)) + '</div></div>' });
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
  var FLAGTXT = { ubah: 'Data diubah (kode tidak cocok)', lokasi: 'Lokasi di berkas diubah. Yang dipakai lokasi asli dari kode.', palsu: 'Lokasi palsu terdeteksi di ponsel pengirim' };
  function sumberTxt(m) { return m.own ? (m.src === 'peta' ? 'tanda saya' : 'lokasi saya') : (isReal(m) ? 'diterima · lokasi asli' : 'diterima · titik tanda'); }
  function card(m) {
    var w = who(m), accTxt = m.src === 'peta' ? 'Ditandai di peta' : (m.acc > 0 ? 'Akurasi ±' + m.acc + ' m' : '');
    openSheet('<div class="grab"></div><div class="bth"><div class="st" style="font-size:' + (w.nm.length > 24 ? '15' : '18') + 'px">' + esc(w.nm) + '</div><button class="ib" id="lkX" aria-label="Tutup"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      (w.prev ? '<div class="muted" style="font-size:12px;opacity:.75">' + esc(w.prev) + '</div>' : '') +
      '<div class="muted" style="margin:6px 0">' + (m.nt ? '<b>' + esc(m.nt) + '</b> · ' : '') + 'NIP ' + esc(m.nip) + ' · ' + esc(w.seri) + '</div>' +
      '<div class="muted">' + (accTxt ? accTxt + ' · ' : '') + dt(m.t) + '</div>' +
      (m.flag ? '<div class="warn" style="margin-top:6px">' + esc(FLAGTXT[m.flag]) + '</div>' : '') +
      (m.warn || []).map(function (x) { return '<div class="warn" style="margin-top:6px;color:' + YEL + '">' + esc(x) + '</div>'; }).join('') +
      (m.blok ? '<div class="muted" style="margin-top:4px">Blok ' + esc(m.blok) + '</div>' : '') +
      (m.cat ? '<div class="card" style="margin-top:8px;font-weight:700;border:1px solid ' + YEL + '">' + esc(m.cat) + '</div>' : '') +
      '<div class="muted" style="margin-top:6px;font-size:12px">' + sumberTxt(m) + (m.own ? ' · ' + (m.status === 'terkirim' ? 'terkirim' : 'belum dikirim') : '') + (m.tanpa ? ' · tanpa kode' : '') + '</div>' +
      '<div class="row" style="margin-top:12px;gap:8px">' + (m.own ? '<button class="btn" id="lkK" style="flex:1;height:48px">' + (m.status === 'terkirim' ? 'Kirim lagi' : 'Kirim ulang') + '</button>' : '') +
      '<button class="btn" id="lkG" style="flex:1;height:48px">Google Maps</button></div>' +
      '<div class="row" style="margin-top:8px;gap:8px"><button class="btn danger" id="lkD" style="flex:1;height:48px">Hapus</button><button class="btn pri" id="lkT" style="flex:1;height:48px">Tutup</button></div>');
    $('lkX').onclick = $('lkT').onclick = function () { selId = null; draw(); closeSheet(); };
    if ($('lkK')) $('lkK').onclick = function () { closeSheet(); kirim(m, false); };
    $('lkG').onclick = function () { try { window.open('https://www.google.com/maps/search/?api=1&query=' + m.lat + ',' + m.lng, '_system'); } catch (e) {} };
    $('lkD').onclick = function () {
      HA.askConfirm('Hapus titik ini?', lab(m) + ' · NIP ' + m.nip + ' · ' + dt(m.t), 'Hapus', function () { S.settings.kiriman = list().filter(function (x) { return x !== m; }); selId = null; save(); draw(); closeSheet(); toast('Titik dihapus'); });
    };
  }

  // ---------- daftar Lokasi ----------
  function rows() {
    var t = dayKey(Date.now()), v = list().filter(function (m) { return scope === 'all' || dayKey(m.t) === t; }).sort(function (a, b) { return b.t - a.t; });
    if (!v.length) return '<div class="muted" style="padding:10px 2px">Tidak ada titik' + (scope === 'day' ? ' hari ini. Ketuk Semua untuk melihat seluruhnya.' : '.') + '</div>';
    return v.map(function (m) {
      var w = who(m);
      return '<button class="srow" data-id="' + esc(m.id) + '" style="width:100%"><span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:' + color(m) + ';margin-right:10px;flex:none"></span><div class="si"><b>' + esc(lab(m)) + ' <span class="muted" style="font-weight:400">' + dt(m.t) + '</span></b><small>' + esc(w.nm.split(' · ')[0]) + ' · ' + esc(m.nip) + (m.own ? ' · milik saya' : '') + (m.flag ? ' · bermasalah' : '') + '</small></div></button>';
    }).join('');
  }
  function open() {
    var p = prof();
    openSheet('<div class="grab"></div><div class="bth"><div class="st">LOKASI</div><button class="ib" id="lkX" aria-label="Tutup"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="muted" style="margin:6px 0">' + (p ? esc(p.pan + ' · ' + p.leng + ' · NIP ' + p.nip) : 'Profil belum diisi') + '</div>' +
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

  getDev();
  HA.lok = { open: open, prof: prof, profSheet: profSheet, tandaKml: tandaKml, isTitik: isTitik, incoming: incoming, kirimSaya: kirimSaya, draw: draw, _dec: dec, _enc: enc };
})();
