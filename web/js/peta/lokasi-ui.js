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
  function lab(m) { return String(m.nt || m.pan || '-').slice(0, 12); }
  function labd(m) { // nama untuk tampilan: ponsel kedua orang yang sama diberi ² setelah dua huruf awal (tidak masuk berkas)
    var t = lab(m); if (m.own || !phone2(m)) return t;
    return /^[A-Za-z]{2}/.test(t) ? t.slice(0, 2) + '²' + t.slice(2) : t + '²';
  }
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
    if (p.pan && p.leng && p.nip && !p.at) { p.at = Date.now(); }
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
      '<div class="muted" style="margin:6px 0;font-size:.8125rem">Titik dari peta dan titik yang Anda teruskan membawa perkiraan lokasi Anda saat mengirim (sekitar 100 m).</div>' +
      '<div class="muted" id="pfM" style="margin:6px 0;color:var(--bad,#e66)"></div>' +
      '<div class="row" style="margin-top:8px;gap:8px"><button class="btn" id="pfC" style="flex:1;height:50px">Batal</button><button class="btn pri" id="pfS" style="flex:1;height:50px">Simpan</button></div>');
    $('pfX').onclick = $('pfC').onclick = function () { closeSheet(); };
    $('pfS').onclick = function () {
      var a = $('pfP').value.trim(), l = $('pfL').value.trim().replace(/\s+/g, ' '), n = $('pfN').value.replace(/\s/g, ''), msg = '';
      if (!/^[A-Za-z]{2,8}$/.test(a)) msg = 'Nama panggilan 2-8 huruf, tanpa spasi.'; else if (l.length < 2) msg = 'Nama lengkap wajib diisi (2-40 karakter).'; else if (!/^(\d{4}|\d{6})$/.test(n)) msg = 'NIP harus tepat 4 atau 6 angka.';
      if (msg) { $('pfM').textContent = msg; return; }
      var po = S.settings.profil || {}; S.settings.profil = { pan: a, leng: l, nip: n, at: (po.pan === a && po.leng === l && po.nip === n && po.at) ? po.at : Date.now() }; save(); closeSheet(); toast('Profil tersimpan');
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

  // ---------- perkiraan lokasi pembuat (v0.27.61): jarak km (1 desimal) dan azimut dari titik tanda menuju pembuat ----------
  function bearingDeg(la1, lo1, la2, lo2) {
    var r = Math.PI / 180, f1 = la1 * r, f2 = la2 * r, dl = (lo2 - lo1) * r;
    var y = Math.sin(dl) * Math.cos(f2), x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
    return (Math.round(Math.atan2(y, x) / r) + 360) % 360;
  }
  function distKm(la1, lo1, la2, lo2) {
    var r = Math.PI / 180, dp = (la2 - la1) * r, dl = (lo2 - lo1) * r, a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  // aturan My Trip (Balasan13): k < 100 m = 0 tanpa azimut; k 1 desimal; u 0-120 detik
  function cleanPs(x) {
    if (!x || typeof x !== 'object') return null;
    var k = +x.k, a = +x.a, u = +x.u;
    if (!isFinite(k) || k < 0 || k > 20000) return null;
    var r = { k: Math.round(k * 10) / 10, u: (isFinite(u) && u >= 0) ? Math.min(Math.round(u), 120) : 0 };
    if (r.k > 0 && isFinite(a)) r.a = ((Math.round(a) % 360) + 360) % 360;
    return r;
  }
  function calcPs(m, c) {
    var dm = distKm(m.lat, m.lng, c.lat, c.lng) * 1000, km = dm < 100 ? 0 : Math.round(dm / 100) / 10, o = { k: km, u: Math.max(0, Math.min(120, Math.round(c.u || 0))) };
    if (km > 0) o.a = bearingDeg(m.lat, m.lng, c.lat, c.lng);
    return o;
  }
  function fmtKm(k) { var p = (+k).toFixed(1).split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1]; }
  // tiga lapis: pembuat (ps), peneruskan (fw.s.ps), sumber (fw.r.ps); sumber yang sama dengan pembuat tidak ditulis dua kali
  function psLines(m) {
    var o = [];
    function ln(lbl, who, ps) { if (!ps) return; o.push(lbl + ' (' + aw(who || '') + '): ' + (ps.k > 0 ? fmtKm(ps.k) + ' km' + (ps.a != null ? ' · ' + ps.a + '°' : '') : 'di sekitar titik (kurang dari 100 m)')); }
    ln('Pembuat', m.pan, m.ps);
    if (m.fwS) ln('Peneruskan', m.fwS.pan, m.fwS.ps);
    if (m.fwR && m.fwR.nip !== m.nip) ln('Sumber', m.fwR.pan, m.fwR.ps);
    return o;
  }
  // posisi pembuat saat mengirim: dari titik GPS terbaru (maks 120 detik), bila tidak ada baru minta lokasi (maks 5 detik); gagal = kosong
  function posNow(cb) {
    var now = Date.now(), lc = HA.map && HA.map._loc, done = false;
    if (lc && lc.pos && lc.fixT && now - lc.fixT <= 120000) { cb({ lat: +lc.pos[0], lng: +lc.pos[1], u: Math.round((now - lc.fixT) / 1000) }); return; }
    if (S.mode === 'rekam' && S.live && S.live.t && now - S.live.t <= 120000 && HA.SP && HA.SP.cur) { cb({ lat: +HA.SP.cur[0], lng: +HA.SP.cur[1], u: Math.round((now - S.live.t) / 1000) }); return; }
    function fin(c) { if (done) return; done = true; cb(c); }
    setTimeout(function () { fin(null); }, 5000);
    locate(function (c) { fin(+c.mock === 1 ? null : { lat: +c.lat, lng: +c.lng, u: 0 }); }, function () { fin(null); });
  }
  // ---------- berkas KML (format My Trip fmt 2) ----------
  function payload(m, fw) {
    var x = { v: 2, app: 'HZ Trip', id: m.id, t: m.t, lat: +(+m.lat).toFixed(6), lng: +(+m.lng).toFixed(6), acc: Math.round(m.acc || 0), sumber: m.src, nama_titik: m.nt || '', panggilan: m.pan, lengkap: m.leng, nip: m.nip, seri: m.model || '', dev: m.dev || '', catatan: String(m.cat || '').slice(0, 200), blok: String(m.blok || '').slice(0, 60), mock: m.mock ? 1 : 0 };
    if (m.at) x.at = m.at;
    var cps = cleanPs(m.ps); if (cps) x.ps = cps;
    if (fw) x.fw = fw;
    return x;
  }
  function kml(m, fw) {
    return enc(payload(m, fw)).then(function (kode) {
      var ed = [['app', 'HZ Trip'], ['jenis', 'titik'], ['fmt', '2'], ['sumber', m.src], ['id', m.id], ['t', m.t], ['nip', m.nip], ['nama_depan', m.pan], ['kode', kode]];
      return '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + esc(m.nt || m.pan) + '</name><Placemark><name>' + esc(m.nt || m.pan) + '</name><description>' + esc(m.leng + ' · NIP ' + m.nip + ' · ' + dt(m.t)) + '</description><TimeStamp><when>' + new Date(m.t).toISOString() + '</when></TimeStamp><ExtendedData>' +
        ed.map(function (x) { return '<Data name="' + x[0] + '"><value>' + esc(x[1]) + '</value></Data>'; }).join('') + '</ExtendedData><Point><coordinates>' + (+m.lng).toFixed(6) + ',' + (+m.lat).toFixed(6) + ',0</coordinates></Point></Placemark></Document></kml>\n';
    });
  }
  function fname(m, nomor) { return (nomor ? aw(m.pan) + '-' + hari(m.t) + '-' + m.nt.split('.').pop() : String(m.nt || m.pan).replace(/[^A-Za-z0-9._-]/g, '-')) + '-' + m.nip + '.kml'; }
  function base(src, lat, lng, acc, t, mock) {
    var p = prof(), now = t || Date.now();
    return { id: now + '-' + p.nip, t: now, lat: lat, lng: lng, acc: Math.round(acc || 0), own: true, src: src, pan: p.pan, leng: p.leng, nip: p.nip, model: DEV.seri, dev: DEV.dev, at: p.at || 0, nt: '', cat: '', blok: '', mock: mock ? 1 : 0, flag: mock ? 'palsu' : '', status: 'belum' };
  }
  // ---------- Titik baru dari Ukur (satu titik): sumber 'peta', pin kuning, tanpa GPS ----------
  function tandaPeta(lat, lng, done) {
    needProf(function () {
      getDev().then(function () {
        var now = Date.now(), nn = nextNo(now);
        if (nn > 100) { toast('Batas 100 titik hari ini sudah tercapai. Titik baru bisa dibuat besok.'); return; }
        var b = HA.blockAt ? HA.blockAt(L.latLng(lat, lng)) : null, bk = b && b.conf ? String(b.name) : '', p = prof();
        var nm = aw(p.pan) + '.' + hari(now) + '.' + nn;
        openSheet('<div class="grab"></div><div class="st">Titik baru</div>' +
          '<div class="tbR"><span>Nama titik</span><b>' + esc(nm) + '</b></div>' +
          '<div class="tbR"><span>Tanggal dan jam</span><b class="s">' + dt(now) + '</b></div>' +
          '<div class="muted" style="margin:2px 0 8px">' + (+lat).toFixed(6) + ', ' + (+lng).toFixed(6) + (bk ? ' · Blok ' + esc(bk) : '') + '</div>' +
          '<div class="muted" style="font-size:.8125rem;margin:0 0 8px">Titik dari peta membawa perkiraan lokasi Anda saat mengirim (sekitar 100 m).</div>' +
          '<label class="ukDt" style="display:block">Catatan<textarea id="tbNote" maxlength="200" rows="3" placeholder="Instruksi atau keterangan (boleh kosong)" class="tbTa"></textarea></label>' +
          '<div class="row" style="margin-top:12px;gap:8px"><button class="btn" id="tbNo" aria-label="Batal" style="flex:1;height:50px"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button><button class="btn" id="tbOk" aria-label="Simpan" style="flex:1;height:50px"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg></button><button class="btn pri" id="tbSd" aria-label="Simpan dan kirim" style="flex:1;height:50px"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16c0-5 4-8 10-8h4"/><path d="M14 4l4 4-4 4"/></svg></button></div>');
        $('tbNo').onclick = closeSheet;
        function make(send) {
          var t = Date.now(), n2 = nextNo(t), note = String($('tbNote').value || '').trim().slice(0, 200);
          if (n2 > 100) { closeSheet(); toast('Batas 100 titik hari ini sudah tercapai. Titik baru bisa dibuat besok.'); return; }
          closeSheet();
          var m = base('peta', +(+lat).toFixed(6), +(+lng).toFixed(6), 0, t, false);
          m.nt = aw(m.pan) + '.' + hari(t) + '.' + n2; m.cat = note; m.blok = bk; m.status = send ? 'belum' : 'lokal'; useNo(t, n2);
          var a = list(); a.push(m); while (a.length > MAXN) a.shift();
          S.settings.lokOn = true; save(); scopeFor(m); draw();
          toast('Titik ' + m.nt + ' tersimpan');
          if (send) kirim(m, false);
          if (done) done(m);
        }
        $('tbOk').onclick = function () { make(false); };
        $('tbSd').onclick = function () { make(true); };
      });
    });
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
    if (m.own && m.src === 'peta') { posNow(function (c) { if (c) { m.ps = calcPs(m, c); save(); } kirim2(m, first); }); return; }
    kirim2(m, first);
  }
  function kirim2(m, first) {
    kml(m).then(function (text) {
      var r = HA.saveFile(fname(m, m.nt && /^[A-Z]{2}\.\d\.\d+$/.test(m.nt)), HA.textB64(text), MIME);
      var ok = function () { m.status = 'terkirim'; save(); draw(); if (first) select(m.id, false); };
      if (r && r.then) r.then(ok, function () { m.status = 'belum'; save(); draw(); toast('Belum dikirim. Buka titiknya lalu ketuk Kirim ulang.'); }); else ok();
    });
  }

  // ---------- catatan pengirim (di ponsel penerima, per ID ponsel) ----------
  function pgr() { if (!Array.isArray(S.settings.pgr)) S.settings.pgr = []; return S.settings.pgr; }
  function pg(key) { var a = pgr(), i; for (i = 0; i < a.length; i++) if (a[i].key === key) return a[i]; return null; }
  function addH(arr, v) { v = String(v == null ? '' : v); if (v && arr[arr.length - 1] !== v) arr.push(v); }
  function preH(arr, v) { v = String(v == null ? '' : v); if (v && arr.indexOf(v) < 0) arr.unshift(v); }
  function lastOf(arr) { return arr.length ? arr[arr.length - 1] : ''; }
  function prevOf(arr) { return arr.length > 1 ? arr[arr.length - 2] : ''; }
  function personKey(r) { return (lastOf(r.h.n) + '|' + lastOf(r.h.l)).toLowerCase(); }
  // info: { pan, leng, nip, seri, dev, at, hp, hl, hn }; kembalikan { r: catatan, warn: [...] }
  function rec(info) {
    var key = info.dev ? 'd:' + info.dev : 'n:' + info.nip, r = pg(key), warn = [], a = pgr(), i, x;
    if (!r) { r = { key: key, dev: info.dev || '', at: 0, h: { p: [], l: [], n: [], s: [] } }; a.push(r); }
    var prevN = lastOf(r.h.n);
    if (info.dev && prevN && prevN !== info.nip) warn.push('Perangkat ini sebelumnya memakai NIP ' + prevN);
    // riwayat yang dibawa pengirim (nilai lama) digabung ke catatan sendiri
    preH(r.h.p, info.hp); preH(r.h.l, info.hl); preH(r.h.n, info.hn);
    addH(r.h.p, info.pan); addH(r.h.l, info.leng); addH(r.h.n, info.nip); addH(r.h.s, info.seri);
    if (info.at) r.at = info.at;
    var same = 0;
    for (i = 0; i < a.length; i++) {
      x = a[i]; if (x === r) { same++; continue; }
      if (lastOf(x.h.n) === info.nip) {
        if (lastOf(x.h.l).toLowerCase() !== String(info.leng).toLowerCase()) { if (!warn.some(function (w) { return w.indexOf('nama lain') > 0; })) warn.push('NIP ' + info.nip + ' sebelumnya dipakai nama lain (' + lastOf(x.h.l) + ')'); }
        else same++;
      }
    }
    if (same > 2) warn.push('NIP ' + info.nip + ' dipakai lebih dari 2 ponsel');
    return { r: r, warn: warn };
  }
  function phone2(m) { // true bila ponsel PEMBUAT titik adalah ponsel ke-2 orang yang sama
    var r = m.ckey && pg(m.ckey); if (!r) return false;
    var pk = personKey(r), a = pgr(), same = a.filter(function (x) { return personKey(x) === pk; });
    if (same.length < 2) return false;
    same.sort(function (p, q) { var ap = p.at || 9e15, aq = q.at || 9e15; return ap !== aq ? ap - aq : a.indexOf(p) - a.indexOf(q); });
    return same.indexOf(r) === 1;
  }
  function personOf(x) { return (lastOf(x.h.n) + '|' + lastOf(x.h.l)).toLowerCase(); }
  function dots(r, field) { // orang BERBEDA dengan nama sama: yang tercatat kemudian diberi titik di belakangnya
    var a = pgr(), seen = {}, n = 0, i, me = lastOf(r.h[field]).toLowerCase(), mp = personOf(r); if (!me) return '';
    for (i = 0; i < a.length && a[i] !== r; i++) {
      var pk = personOf(a[i]);
      if (pk !== mp && lastOf(a[i].h[field]).toLowerCase() === me && !seen[pk]) { seen[pk] = 1; n++; }
    }
    return new Array(n + 1).join('.');
  }
  function peerView(r) { return { pg: lastOf(r.h.p) + dots(r, 'p'), pgP: prevOf(r.h.p), nl: lastOf(r.h.l), nlP: prevOf(r.h.l), nip: lastOf(r.h.n), nipP: prevOf(r.h.n), sp: (lastOf(r.h.s) || '-') + dots(r, 's'), spP: prevOf(r.h.s) }; }
  function whoView(m) { var r = m.pkey && pg(m.pkey); if (r && !m.own) return peerView(r); return { pg: m.pan, pgP: '', nl: m.leng, nlP: '', nip: m.nip, nipP: '', sp: m.model || '-', spP: '' }; }

  // ---------- terima berkas ----------
  function isTitik(text) { return /name="jenis"/.test(text) && /<value>titik<\/value>/.test(text) && /name="nip"/.test(text); }
  function fwInfo(x) {
    if (!x || typeof x !== 'object') return null;
    var o = { pan: String(x.pg || '').slice(0, 20), leng: String(x.nl || '').slice(0, 40), nip: String(x.ni || '').slice(0, 6), seri: String(x.sp || '').slice(0, 30), dev: String(x.dev || '').slice(0, 40), at: +x.at || 0, hp: String(x.hp || '').slice(0, 20), hl: String(x.hl || '').slice(0, 40), hn: String(x.hn || '').slice(0, 6) };
    var cp = cleanPs(x.ps); if (cp) o.ps = cp;
    return o;
  }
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
        var m = { id: String(d.id), t: +d.t || Date.now(), lat: lat, lng: lng, acc: Math.round(+d.akurasi_m || 0), own: false, src: d.sumber === 'kamera' || d.sumber === 'gps' ? d.sumber : 'peta', pan: String(d.nama_depan || '').slice(0, 20), leng: String((d.nama_depan || '') + (d.nama_belakang ? ' ' + d.nama_belakang : '')).slice(0, 40), nip: String(d.nip).slice(0, 6), model: String(d.seri_ponsel || '').slice(0, 30), dev: '', at: 0, nt: String(d.kode ? nmTxt : '').slice(0, 20), cat: String(d.catatan || '').slice(0, 300), blok: String(d.blok || '').slice(0, 60), mock: 0, flag: '', tanpa: !d.kode, status: 'diterima' };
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
            m.at = +p.at || 0;
            var cp = cleanPs(p.ps); if (cp) m.ps = cp;
            if (p.fw && typeof p.fw === 'object') { m.fwS = fwInfo(p.fw.s); m.fwR = fwInfo(p.fw.r); }
          }
          return m;
        }).catch(function () { m.flag = 'ubah'; return m; });
      }
      for (i = 0; i < pms.length; i++) { var j1 = one(pms[i]); if (j1) jobs.push(j1); }
      return Promise.all(jobs);
    } catch (e) { return Promise.resolve(out); }
  }
  // catat pengirim, sumber, dan pembuat titik yang baru diterima
  function note(m) {
    var cre = { pan: m.pan, leng: m.leng, nip: m.nip, seri: m.model, dev: m.dev, at: m.at };
    if (m.flag === 'ubah') { m.warn = []; return; }
    var snd = m.fwS && m.fwS.nip ? m.fwS : cre, rs = rec(snd);
    m.pkey = rs.r.key; m.warn = rs.warn; m.snip = snd.nip;
    if (m.fwR && m.fwR.nip) m.skey = rec(m.fwR).r.key;
    if (m.fwS && m.fwS.nip) { if (cre.dev) m.ckey = rec(cre).r.key; } else m.ckey = rs.r.key;
  }
  function shownDay() { return S.mapDay || S.today || dayKey(Date.now()); }
  function scopeFor(m) { if (scope === 'day' && dayKey(m.t) !== shownDay()) { scope = 'all'; } }
  function incoming(text) {
    parse(text).then(function (f) {
      var a = list(), added = [], dup = null;
      if (!f.length) { toast('Berkas ini bukan titik lokasi My Trip'); return; }
      f.forEach(function (m) { var e = find(m.id); if (e) { if (!dup) dup = e; } else { note(m); a.push(m); added.push(m); } });
      while (a.length > MAXN) a.shift();
      S.settings.lokOn = true; save();
      if (!added.length) {
        toast('Titik sudah ada di daftar');
        if (dup) needMap(function () { scopeFor(dup); select(dup.id, true); });
        return;
      }
      var m = added[0], bad = added.some(function (x) { return x.flag; });
      toast(added.length + ' titik diterima · NIP ' + (m.snip || m.nip) + (bad ? ' · ada data yang tidak cocok (pin bercincin putih)' : ''));
      needMap(function () { setTimeout(function () { scopeFor(m); select(m.id, true); }, 500); });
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

  // ---------- pin di peta (sama dengan My Trip) ----------
  function dayTypes(key) { var t = { y: 0, b: 0, r: 0 }; list().forEach(function (m) { if (dayKey(m.t) !== key) return; var c = color(m); if (c === YEL) t.y = 1; else if (c === BLU) t.b = 1; else t.r = 1; }); return t; }
  function dayMarks(key) { return list().filter(function (m) { return dayKey(m.t) === key; }); }
  function color(m) { return m.flag ? RED : (m.own ? YEL : (isReal(m) ? RED : BLU)); }
  function pinIcon(m, sel) {
    var col = color(m), hollow = m.own && m.status === 'belum', sc = sel ? 1.35 : 1;
    var ring = m.flag ? '<circle cx="17" cy="16" r="10.5" fill="none" stroke="#fff" stroke-width="3"/>' : '';
    var svg = '<svg width="24" height="31" viewBox="0 0 34 44" style="transform:scale(' + sc + ');transform-origin:50% 100%"><path d="M17 42C17 42 3 27 3 16a14 14 0 1 1 28 0C31 27 17 42 17 42z" fill="' + (hollow ? 'rgba(0,0,0,.35)' : col) + '" stroke="' + (hollow ? col : '#fff') + '" stroke-width="3.5"/>' + ring + '<circle cx="17" cy="16" r="5" fill="' + (hollow ? col : '#000') + '"/></svg>';
    return L.divIcon({ className: 'lkPin', iconSize: [96, 52], iconAnchor: [48, 30], html: '<div class="lkPw">' + svg + '<div class="lkLb">' + esc(labd(m)) + '</div></div>' });
  }
  function visible() { // titik yang lolos filter, terbaru di atas
    var t = shownDay();
    return list().filter(function (m) { return scope === 'all' || dayKey(m.t) === t; }).sort(function (a, b) { return b.t - a.t; });
  }
  function draw() {
    var m = HA.map; if (!m) return;
    if (HA.lokLayer) { try { m.removeLayer(HA.lokLayer); } catch (e) {} HA.lokLayer = null; }
    if (S.settings.lokOn === false || !list().length) return;
    var g = L.layerGroup();
    visible().slice().reverse().forEach(function (x) {
      var sel = x.id === selId;
      var mk = L.marker([x.lat, x.lng], { icon: pinIcon(x, sel), keyboard: false, zIndexOffset: sel ? 800 : (x.own ? 300 : 200) }).addTo(g);
      mk.on('click', function (e) { L.DomEvent.stopPropagation(e); select(x.id, false); });
      if (sel && x.acc > 0) L.circle([x.lat, x.lng], { radius: x.acc, color: color(x), weight: 2, fillOpacity: 0.12, interactive: false }).addTo(g);
    });
    g.addTo(m); HA.lokLayer = g;
  }
  var lastDay = null;
  setInterval(function () {
    var m = HA.map; if (!m) return;
    if (!m._lokHook) { m._lokHook = 1; draw(); m.on('click', function () { if (selId) deselect(); }); }
    if (S.mapDay !== lastDay) { lastDay = S.mapDay; draw(); ui(); }
  }, 1500);

  // ---------- kartu titik dan panel mini (melayang di atas peta, tanpa tombol X) ----------
  var FLAGTXT = { ubah: 'Data diubah (kode tidak cocok)', lokasi: 'Lokasi di berkas diubah. Yang dipakai lokasi asli dari kode.', palsu: 'Lokasi palsu terdeteksi di ponsel pengirim' };
  var ICO = {
    copy: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
    nav: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6-5.4-6-10a6 6 0 0 1 12 0c0 4.6-6 10-6 10z"/><path d="M10 11h4m-2-2l2 2-2 2"/></svg>',
    send: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16c0-5 4-8 10-8h4"/><path d="M14 4l4 4-4 4"/></svg>'
  };
  var cardEl = null, miniEl = null;
  function ensureUi() {
    var m = HA.map; if (!m) return false;
    var host = m.getContainer();
    if (!cardEl || cardEl.parentNode !== host) {
      cardEl = document.createElement('div'); cardEl.id = 'lkCard'; host.appendChild(cardEl);
      miniEl = document.createElement('div'); miniEl.id = 'lkMini'; host.appendChild(miniEl);
      [cardEl, miniEl].forEach(function (e) { L.DomEvent.disableClickPropagation(e); L.DomEvent.disableScrollPropagation(e); });
      cardEl.addEventListener('click', onCardClick);
      miniEl.addEventListener('click', onMiniClick);
    }
    return true;
  }
  function accCls(a) { return a <= 15 ? 'ag' : (a <= 50 ? 'ay' : 'ar'); }
  function o2(v) { return v ? ' <i class="o">/' + esc(v) + '</i>' : ''; }
  function idBlock(k, v, small) {
    return '<div class="lkIdb' + (small ? ' sm' : '') + '"><span class="k">' + k + '</span><div class="idt"><div class="mq"><span><b>' + esc(v.pg) + '</b>' + o2(v.pgP) + ' · ' + esc(v.nl) + o2(v.nlP) + '</span></div>' +
      '<div class="mq"><span>NIP <b>' + esc(v.nip) + '</b>' + o2(v.nipP) + '</span></div>' + (small ? '' : '<div class="mq sp"><span>' + esc(v.sp) + o2(v.spP) + '</span></div>') + '</div></div>';
  }
  function runMq() { // hanya teks yang tidak muat yang berjalan
    if (!cardEl) return;
    [].forEach.call(cardEl.querySelectorAll('.mq'), function (e) {
      var sp = e.firstChild, over = sp.scrollWidth - e.clientWidth;
      if (over > 2) { sp.classList.add('run'); sp.style.setProperty('--d', '-' + (over + 8) + 'px'); sp.style.animationDuration = (2 + over / 28) + 's'; }
    });
  }
  function statusFull(m) {
    var s = m.own ? (m.status === 'terkirim' ? 'terkirim' : (m.status === 'belum' ? 'belum dikirim' : 'tersimpan di ponsel')) : 'diterima dari NIP ' + (m.snip || m.nip);
    return s + (m.fwd ? ' · sudah diteruskan' : '');
  }
  function ll6(m) { return (+m.lat).toFixed(6) + ', ' + (+m.lng).toFixed(6); }
  var psOpen = null;
  function renderCard() {
    if (!ensureUi()) return;
    var m = selId && find(selId);
    if (!m || S.view !== 'lintasan') { cardEl.classList.remove('on'); return; }
    var h = '<div class="mch"><b>' + esc(labd(m)) + '</b><span class="tag ' + (m.src === 'peta' ? 'p' : 'k') + '">' + (m.src === 'kamera' ? 'foto kamera' : (m.src === 'gps' ? 'lokasi GPS' : 'tanda peta')) + '</span></div>';
    if (m.cat) h += '<div class="mcnote">' + esc(m.cat) + '</div>';
    if (!m.own) {
      h += idBlock('PENGIRIM', whoView(m), false);
      var se = m.skey && pg(m.skey); if (se) h += idBlock('SUMBER', peerView(se), true);
    }
    h += '<div class="mc2">' + (m.src === 'peta' ? 'Ditandai di peta' : 'Akurasi <b class="' + accCls(m.acc) + '">±' + m.acc + ' m</b>') + ' · ' + (psLines(m).length ? '<button class="psb" data-a="ps" aria-expanded="' + (psOpen === m.id) + '">' + dt(m.t) + (psOpen === m.id ? ' ▴' : ' ▾') + '</button>' : dt(m.t)) + '</div>';
    if (psOpen === m.id && psLines(m).length) h += '<div class="mc2 psd">' + psLines(m).map(function (t) { return '<div>' + esc(t) + '</div>'; }).join('') + '<small>dari titik ini menuju pengirim</small></div>';
    if (m.blok) h += '<div class="mc2">Blok ' + esc(m.blok) + '</div>';
    h += '<div class="mc2">' + esc(statusFull(m)) + '</div>';
    if (m.flag) h += '<div class="mcwarn r">' + esc(FLAGTXT[m.flag] || 'Data tidak cocok') + '</div>';
    if (m.mock && !m.flag) h += '<div class="mcwarn r">' + esc(FLAGTXT.palsu) + '</div>';
    (m.warn || []).forEach(function (x) { h += '<div class="mcwarn">' + esc(x) + '</div>'; });
    if (!m.own && m.tanpa) h += '<small class="prv">tanpa kode</small>';
    h += '<div class="mc2 xy"><span>' + ll6(m) + '</span><button class="cp" data-a="copy" aria-label="Salin koordinat">' + ICO.copy + '</button></div>';
    h += '<div class="rw"><button class="btn nav" data-a="nav">' + ICO.nav + '<span>NAVIGASI</span></button><button class="btn mp" data-a="maps" aria-label="Lihat di Google Maps">Maps</button></div>';
    h += '<div class="rw2"><button class="btn dl" data-a="del">Hapus</button><button class="btn sd" data-a="send" aria-label="' + (m.own ? (m.status !== 'terkirim' ? 'Kirim ulang' : 'Kirim lagi') : 'Teruskan titik') + '">' + ICO.send + '</button></div>';
    cardEl.innerHTML = h; cardEl.classList.add('on'); runMq();
  }
  function renderMini() {
    if (!ensureUi()) return;
    var m = selId && find(selId), v = visible(), i = m ? v.indexOf(m) : -1;
    if (!m || S.view !== 'lintasan') { miniEl.classList.remove('on'); return; }
    miniEl.innerHTML = '<button class="btn" data-a="new" aria-label="Lebih baru"' + (i <= 0 ? ' disabled' : '') + '>▲</button><button class="btn" data-a="old" aria-label="Lebih lama"' + (i < 0 || i >= v.length - 1 ? ' disabled' : '') + '>▼</button>' +
      '<div class="tx">' + esc(labd(m)) + ' ' + dt(m.t).slice(0, 8) + '<br><small>' + (i + 1) + ' dari ' + v.length + '</small></div><button class="btn" data-a="list" aria-label="Daftar titik">☰</button>';
    miniEl.classList.add('on');
  }
  function ui() { renderCard(); renderMini(); var mm = $('mapMsg'); if (mm) mm.style.visibility = cardEl && cardEl.classList.contains('on') ? 'hidden' : ''; }
  function select(id, move) {
    var m = find(id); if (!m || HA.ukurOn) return;
    if (HA.map && !HA.map._lokHook) { HA.map._lokHook = 1; HA.map.on('click', function () { if (selId) deselect(); }); }
    selId = id; draw(); ui();
    if (move && HA.map) HA.map.setView([m.lat, m.lng], Math.max(HA.map.getZoom(), 18));
  }
  function deselect() { selId = null; draw(); ui(); }
  HA.lokBack = function () { if (selId && cardEl && cardEl.classList.contains('on') && S.view === 'lintasan') { deselect(); return true; } return false; };
  function openIntent(url, fb) {
    try { window.location.href = url; } catch (e) {}
    if (fb) setTimeout(function () { if (!document.hidden) { try { window.open(fb, '_system'); } catch (e) {} } }, 1500);
  }
  function onMiniClick(e) {
    var b = e.target.closest && e.target.closest('[data-a]'); if (!b || b.disabled) return;
    var a = b.getAttribute('data-a'), m = selId && find(selId), v = visible(), i = m ? v.indexOf(m) : -1;
    if (a === 'list') { open(); return; }
    var n = a === 'new' ? v[i - 1] : v[i + 1]; if (n) select(n.id, true);
  }
  function onCardClick(e) {
    var b = e.target.closest && e.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a'), m = selId && find(selId); if (!m) return;
    var nm = lab(m), la = (+m.lat).toFixed(6), lo = (+m.lng).toFixed(6);
    if (a === 'copy') { var t = la + ', ' + lo; try { navigator.clipboard.writeText(t).then(function () { toast('Koordinat disalin: ' + t); }, function () { toast(t); }); } catch (x) { toast(t); } }
    else if (a === 'ps') { psOpen = psOpen === m.id ? null : m.id; setTimeout(renderCard, 0); }
    else if (a === 'nav') openIntent('google.navigation:q=' + la + ',' + lo + '&mode=d', 'https://www.google.com/maps/dir/?api=1&destination=' + la + ',' + lo + '&travelmode=driving');
    else if (a === 'maps') openIntent('geo:' + la + ',' + lo + '?q=' + la + ',' + lo + '(' + encodeURIComponent(nm) + ')', 'https://www.google.com/maps/search/?api=1&query=' + la + ',' + lo);
    else if (a === 'del') {
      HA.askConfirm('Hapus titik ini?', nm + ' · NIP ' + m.nip + ' · ' + dt(m.t) + '\n\nPenghapusan dicatat.', 'Hapus', function () {
        var lg = S.settings.lokDel || (S.settings.lokDel = []); lg.push({ id: m.id, t: Date.now(), nip: m.nip, nt: m.nt || m.pan }); while (lg.length > 200) lg.shift();
        S.settings.kiriman = list().filter(function (x) { return x !== m; }); selId = null; save(); draw(); ui(); toast('Titik dihapus');
      });
    }
    else if (a === 'send') { if (m.own) kirim(m, false); else teruskan(m); }
  }
  // meneruskan titik orang lain: pembuat tetap, fw.s = saya, fw.r = yang mengirim titik ini kepada saya
  function teruskan(m) {
    if (m.flag === 'ubah' || m.tanpa) { toast('Titik ini tidak bisa diteruskan (data tidak cocok)'); return; }
    needProf(function () {
      getDev().then(function () {
        var p = prof(), pe = m.pkey && pg(m.pkey), r;
        if (pe) r = { pg: lastOf(pe.h.p), nl: lastOf(pe.h.l), ni: lastOf(pe.h.n), sp: lastOf(pe.h.s), dev: pe.dev || '', at: pe.at || 0, hp: prevOf(pe.h.p), hl: prevOf(pe.h.l), hn: prevOf(pe.h.n) };
        else r = { pg: m.pan, nl: m.leng, ni: m.nip, sp: m.model || '', dev: m.dev || '', at: m.at || 0, hp: '', hl: '', hn: '' };
        var fw = { s: { pg: p.pan, nl: p.leng, ni: p.nip, sp: DEV.seri, dev: DEV.dev, at: p.at || 0 }, r: r };
        var rps = (m.fwS ? m.fwS.ps : m.ps) || null; if (rps) fw.r.ps = rps;
        toast('Meneruskan titik ikut membawa perkiraan lokasi Anda (sekitar 100 m)', 4000);
        posNow(function (c) {
        if (c) fw.s.ps = calcPs(m, c);
        kml(m, fw).then(function (text) {
          var res = HA.saveFile(fname(m, !!(m.nt && /^[A-Z]{2}\.\d\.\d+$/.test(m.nt))), HA.textB64(text), MIME);
          var ok = function () { m.fwd = true; save(); ui(); };
          if (res && res.then) res.then(ok, function () { toast('Belum diteruskan. Ketuk lagi untuk mengulang.'); }); else ok();
        });
        });
      });
    });
  }

  // ---------- daftar Lokasi ----------
  var qry = '';
  function normQ(t) { return String(t || '').toLowerCase().replace(/²/g, ''); }
  function hit(m, q) {
    if (!q) return true;
    var hay = normQ([m.nt, m.pan, m.leng, m.nip, m.cat, m.blok, (+m.lat).toFixed(6) + ' ' + (+m.lng).toFixed(6)].join(' '));
    return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function rows() {
    var q = normQ(qry).trim(), v = visible().filter(function (m) { return hit(m, q); });
    if (!v.length) return '<div class="muted" style="padding:10px 2px">Tidak ada titik' + (scope === 'day' && !q ? ' pada tanggal ini. Ketuk Semua untuk melihat seluruhnya.' : '.') + '</div>';
    return v.map(function (m) {
      var dc = m.flag ? 'f' : (m.own ? 'y' : (isReal(m) ? 'r' : 'b')), w = whoView(m);
      return '<button class="srow" data-id="' + esc(m.id) + '" style="width:100%"><span class="lkDot ' + dc + '"></span><div class="si"><b>' + esc(labd(m)) + ' <span class="muted" style="font-weight:400;float:right">' + dt(m.t) + '</span></b><small>' + esc(w.pg) + ' · ' + esc(m.nip) + ' · ' + (m.src === 'peta' ? 'peta' : '±' + m.acc + ' m') + (m.own ? ' · milik saya' : '') + '</small></div></button>';
    }).join('');
  }
  function open() {
    var p = prof();
    if (cardEl) { cardEl.classList.remove('on'); } if (miniEl) { miniEl.classList.remove('on'); } var mm0 = $('mapMsg'); if (mm0) mm0.style.visibility = '';
    openSheet('<div class="grab"></div><div class="bth"><div class="st">LOKASI</div><button class="ib" id="lkX" aria-label="Tutup"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="muted" style="margin:6px 0">' + (p ? esc(p.pan + ' · ' + p.leng + ' · NIP ' + p.nip) : 'Profil belum diisi') + '</div>' +
      '<button class="btn pri" id="lkMe" style="width:100%;height:50px">Kirim lokasi saya</button>' +
      '<div class="row" style="margin-top:8px;gap:8px"><button class="btn" id="lkOpen" style="flex:1;height:46px">Buka berkas</button><button class="btn" id="lkPf" style="flex:1;height:46px">Profil</button><button class="btn' + (S.settings.lokOn === false ? '' : ' on') + '" id="lkOn" style="flex:1;height:46px">Pin ' + (S.settings.lokOn === false ? 'mati' : 'nyala') + '</button></div>' +
      '<div class="seg" id="lkSc" style="margin-top:10px"><button data-s="day">Hari</button><button data-s="all">Semua</button></div>' +
      '<input id="lkQ" type="search" placeholder="Cari nama, NIP, blok, catatan, koordinat" autocomplete="off" value="' + esc(qry) + '" style="width:100%;height:44px;margin-top:8px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--tx);padding:0 12px;font-size:max(11px,calc(16px * var(--fs,1)))">' +
      '<div id="lkRows" style="margin-top:6px;max-height:38vh;overflow:auto">' + rows() + '</div>');
    $('lkX').onclick = function () { closeSheet(); ui(); };
    HA.onSheetClose = function () { ui(); };
    $('lkMe').onclick = function () { HA.onSheetClose = null; closeSheet(); kirimSaya(); };
    $('lkOpen').onclick = function () { HA.onSheetClose = null; pick(); };
    $('lkPf').onclick = function () { HA.onSheetClose = null; profSheet(open); };
    $('lkOn').onclick = function () { S.settings.lokOn = S.settings.lokOn === false; save(); draw(); open(); };
    function sc() { [].forEach.call($('lkSc').children, function (b) { b.classList.toggle('on', b.getAttribute('data-s') === scope); }); }
    sc();
    $('lkSc').onclick = function (e) { var b = e.target.closest && e.target.closest('button'); if (!b) return; scope = b.getAttribute('data-s'); sc(); $('lkRows').innerHTML = rows(); draw(); };
    $('lkQ').oninput = function () { qry = this.value; $('lkRows').innerHTML = rows(); };
    $('lkRows').onclick = function (e) {
      var b = e.target.closest && e.target.closest('[data-id]'); if (!b) return; var m = find(b.getAttribute('data-id')); if (!m) return;
      HA.onSheetClose = null; closeSheet(); needMap(function () { scopeFor(m); select(m.id, true); });
    };
  }

  getDev();
  HA.lok = { tandaPeta: tandaPeta, dayTypes: dayTypes, dayMarks: dayMarks, open: open, prof: prof, profSheet: profSheet, tandaKml: tandaKml, isTitik: isTitik, incoming: incoming, kirimSaya: kirimSaya, draw: draw, select: select, _dec: dec, _enc: enc };
})();
