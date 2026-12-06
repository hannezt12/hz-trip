/* HZ Trip - Kalender Lintasan (v0.27.58): tanggal di judul Lintasan membuka kalender, meniru My Trip v0.3.16 */
(function () {
  'use strict';
  var HA = window.HzApp;
  if (!HA || !HA.ok) return;
  var S = HA.S, T = HA.T, $ = HA.$ || function (id) { return document.getElementById(id); };
  var HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var CAL_HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  var CAL_COL = { 1: '#2E7DD7', 2: '#12A08A', 3: '#5AA32A', 4: '#C97A0A', 5: '#D8542F', 6: '#C2306B', 0: '#7B4CC2' };
  var CAL_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="margin-left:.375rem;flex:none"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
  var calM = null, calTrips = {}, calOpen = false, seq = 0;
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function calKey(y, m, d) { return y + '-' + p2(m + 1) + '-' + p2(d); }
  function shown() { return S.mapDay || S.today; }
  function hdrDate(key) {
    var a = key.split('-'), d = new Date(+a[0], +a[1] - 1, +a[2]);
    return HARI[d.getDay()] + ' ' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2);
  }
  function dm(x) { var a = String(x || '').split('-'); return a.length === 3 ? a[2] + '/' + a[1] : ''; }
  // teks tombol tanggal: satu hari = tanggal lengkap; Kategori rentang/semua mengikuti mode
  HA.calHdr = function () {
    var e = $('hdrDate'); if (!e) return;
    var KM = HA.KM, kat = KM && KM.mode === 'kategori', t;
    if (kat && KM.all) t = 'Semua tanggal';
    else if (kat && KM.range) t = dm(KM.from) + ' – ' + dm(KM.to);
    else t = hdrDate(shown());
    e.innerHTML = '<span>' + t + '</span>' + CAL_SVG;
    e.disabled = !!(kat && KM.all);
    e.style.opacity = e.disabled ? '.5' : '';
  };
  function recording() { return S.mode === 'rekam'; }
  function calTypes(key) { return (HA.lok && HA.lok.dayTypes) ? HA.lok.dayTypes(key) : { y: 0, b: 0, r: 0 }; }
  function calRender() {
    var box = $('calBox'); if (!box || !calM) return;
    var y = calM.y, m = calM.m, first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate(), tk = S.today, sel = shown();
    var h = '<div class="calh"><b>' + BULAN[m] + ' ' + y + '</b><button class="cto" data-c="today">Hari ini</button><button data-c="prev" aria-label="Bulan sebelumnya">‹</button><button data-c="next" aria-label="Bulan berikutnya">›</button></div><div class="calg">';
    CAL_HARI.forEach(function (d) { h += '<i class="cw">' + d + '</i>'; });
    for (var i = 0; i < lead; i++) h += '<span></span>';
    for (var d = 1; d <= n; d++) {
      var k = calKey(y, m, d), wd = new Date(y, m, d).getDay(), fut = k > tk, tr = !!calTrips[k] || (k === tk && recording()), ty = fut ? { y: 0, b: 0, r: 0 } : calTypes(k);
      var sq = (ty.y ? '<i class="y"></i>' : '') + (ty.b ? '<i class="b"></i>' : '') + (ty.r ? '<i class="r"></i>' : '');
      h += '<button class="cd' + (tr ? ' tr' : '') + (k === sel ? ' sel' : '') + (k === tk ? ' td' : '') + '" data-k="' + k + '"' + (fut ? ' disabled' : '') + (tr ? ' style="--c:' + CAL_COL[wd] + '"' : '') + '><u>' + sq + '</u><span>' + d + '</span></button>';
    }
    box.innerHTML = h + '</div>';
  }
  function loadTrips() {
    var my = ++seq, y = calM.y, m = calM.m;
    if (!HA.rwMonth) return;
    HA.rwMonth(y, m).then(function (map) {
      if (my !== seq || !calOpen) return;
      if (calM.y !== y || calM.m !== m) return;
      Object.keys(map).forEach(function (k) { calTrips[k] = map[k]; });
      calRender();
    }).catch(function () {});
  }
  HA.calShow = function () {
    var sh = $('calSheet'); if (!sh) return;
    var a = shown().split('-'); calM = { y: +a[0], m: +a[1] - 1 };
    if (HA.DM && HA.DM.closePanel) HA.DM.closePanel();
    if ($('sheet').classList.contains('on')) HA.closeSheet();
    calOpen = true; calTrips = {}; sh.classList.add('on');
    calRender(); loadTrips();
  };
  function calHide() { calOpen = false; var e = $('calSheet'); if (e) e.classList.remove('on'); }
  HA.calBack = function () { if (calOpen) { calHide(); return true; } return false; };
  function pickDay(k) {
    calHide();
    if (k === shown()) return;
    S.mapDay = k; HA.mapSel = -1; HA.fitted = false;
    if (HA.lok && HA.lok.draw) { try { HA.lok.draw(); } catch (e) {} }
    if (HA.renderMap) HA.renderMap(true);
    if (HA.KM && HA.KM.mode === 'kategori' && HA.KM.sync) HA.KM.sync();
    HA.calHdr();
    var mk = (HA.lok && HA.lok.dayMarks) ? HA.lok.dayMarks(k) : [];
    var p = HA.rwMonth ? HA.rwMonth(+k.slice(0, 4), +k.slice(5, 7) - 1) : Promise.resolve({});
    p.then(function (map) {
      if (shown() !== k) return;
      var has = !!map[k] || (k === S.today && recording());
      if (!has && !mk.length) { HA.toast('Tidak ada data hari ini'); return; }
      if (!has && mk.length && HA.map && window.L) {
        setTimeout(function () { if (shown() === k) HA.map.fitBounds(window.L.latLngBounds(mk.map(function (m) { return [m.lat, m.lng]; })), { padding: [60, 60], maxZoom: 18 }); }, 350);
      }
    });
  }
  function wire() {
    var b = $('hdrDate'), sh = $('calSheet'); if (!b || !sh) return;
    sh.onclick = function (e) {
      if (e.target === sh) { calHide(); return; }
      var bt = e.target.closest && e.target.closest('button'); if (!bt || bt.disabled) return;
      var c = bt.getAttribute('data-c'), k = bt.getAttribute('data-k');
      if (k) { pickDay(k); return; }
      if (c === 'prev') { calM.m--; if (calM.m < 0) { calM.m = 11; calM.y--; } calRender(); loadTrips(); }
      else if (c === 'next') { calM.m++; if (calM.m > 11) { calM.m = 0; calM.y++; } calRender(); loadTrips(); }
      else if (c === 'today') { var a = S.today.split('-'); calM = { y: +a[0], m: +a[1] - 1 }; calRender(); pickDay(S.today); }
    };
  }
  document.addEventListener('DOMContentLoaded', wire);
  if (document.readyState !== 'loading') wire();
  // tutup bila pindah laman
  setInterval(function () { if (calOpen && S.view !== 'lintasan') calHide(); }, 500);
})();
