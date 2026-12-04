/* HZ Trip - Matahari di Lintasan: pil+kartu kiri atas, panel LIN.MAT 3 baris di bawah, garis lengket di tengah layar */
(function () {
  'use strict';
  var HA = window.HzApp, S = HA.S, D2R = Math.PI / 180, NS = 'http://www.w3.org/2000/svg';
  var ST = { open: false, on: false, min: null, day: null, follow: false, shown: false, pbMin: null };
  var RNG = [240, 1200]; // penggeser jam 04.00-20.00

  // ---------- hitung (NOAA) ----------
  function calc(dateStr, lat, lng) {
    var p = (dateStr || S.today).split('-').map(Number), dt = new Date(p[0], p[1] - 1, p[2], 12, 0, 0);
    var tz = -dt.getTimezoneOffset(), N = Math.round((Date.UTC(p[0], p[1] - 1, p[2]) - Date.UTC(p[0], 0, 0)) / 864e5);
    var g = 2 * Math.PI / 365 * (N - 1);
    var eot = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    var dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    var la = lat * D2R, noon = 720 - 4 * lng - eot + tz;
    var c = (Math.cos(90.833 * D2R) / (Math.cos(la) * Math.cos(dec))) - Math.tan(la) * Math.tan(dec);
    var ha = Math.acos(Math.max(-1, Math.min(1, c))) / D2R;
    function pos(t) {
      var h = (t - noon) / 4 * D2R;
      var el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(h)) / D2R;
      var az = (Math.atan2(-Math.sin(h) * Math.cos(dec), Math.sin(dec) * Math.cos(la) - Math.cos(dec) * Math.sin(la) * Math.cos(h)) / D2R + 360) % 360;
      return { el: el, az: az };
    }
    var rise = noon - 4 * ha, set = noon + 4 * ha;
    return { rise: rise, set: set, noon: noon, day: 8 * ha, azRise: pos(rise).az, azSet: pos(set).az, elNoon: pos(noon).el, pos: pos };
  }
  function hm(m) { m = Math.round(m); var h = Math.floor(m / 60) % 24, n = ((m % 60) + 60) % 60; return (h < 10 ? '0' : '') + h + '.' + (n < 10 ? '0' : '') + n; }
  function dur(m) { m = Math.max(0, Math.round(m)); var h = Math.floor(m / 60), n = m % 60; return h ? h + ' j ' + n + ' m' : n + ' m'; }
  var ARAH = ['Utara', 'Timur laut', 'Timur', 'Tenggara', 'Selatan', 'Barat daya', 'Barat', 'Barat laut'];
  var ABR = ['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL'];
  function arah(a) { return ARAH[Math.round(a / 45) % 8]; }
  function abr(a) { return ABR[Math.round(a / 45) % 8]; }
  function nowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function clampMin(m) { return Math.max(RNG[0], Math.min(RNG[1], m)); }
  HA.sunCalc = calc;

  // ---------- gambar di layar: garis lengket di tengah peta (SVG di atas peta, tidak ikut bergeser) ----------
  var svg = null;
  function mk(n, a) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); return e; }
  function txt(x, y, s, col, w) {
    var t = mk('text', { x: Math.max(32, Math.min(w - 32, x)), y: y, 'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: col, 'font-size': 13, 'font-weight': 700, stroke: '#06202B', 'stroke-width': 3.5, 'paint-order': 'stroke', 'stroke-linejoin': 'round' });
    t.textContent = s; return t;
  }
  function draw(map) {
    if (!ST.on) { if (svg) svg.style.display = 'none'; return; }
    var sz = map.getSize(); if (!sz.x || !sz.y) return;
    if (!svg || !svg.parentNode) { svg = mk('svg', { 'class': 'sunSvg' }); map.getContainer().appendChild(svg); }
    svg.style.display = ''; svg.setAttribute('viewBox', '0 0 ' + sz.x + ' ' + sz.y);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var o = map.getCenter(), r = calc(dayStr(), o.lat, o.lng), t = ST.min == null ? clampMin(nowMin()) : ST.min, now = r.pos(t);
    var cx = sz.x / 2, cy = sz.y / 2, len = Math.min(sz.x, sz.y) * 0.42;
    function pt(az, f) { var a = az * D2R; return [cx + len * f * Math.sin(a), cy - len * f * Math.cos(a)]; }
    function ln(az, col, dash) {
      var e = pt(az, 1);
      svg.appendChild(mk('line', { x1: cx, y1: cy, x2: e[0], y2: e[1], stroke: '#06202B', 'stroke-opacity': .45, 'stroke-width': 6, 'stroke-linecap': 'round' }));
      var l = mk('line', { x1: cx, y1: cy, x2: e[0], y2: e[1], stroke: col, 'stroke-width': 3, 'stroke-linecap': 'round' }); if (dash) l.setAttribute('stroke-dasharray', '8 7'); svg.appendChild(l);
    }
    [[r.azRise, '#FFC94D', 'Terbit ' + hm(r.rise)], [r.azSet, '#FF8A3D', 'Terbenam ' + hm(r.set)]].forEach(function (a) {
      ln(a[0], a[1]); var p = pt(a[0], 0.8); svg.appendChild(txt(p[0], p[1] - 12, a[2], a[1], sz.x));
    });
    if (now.el > -1) {
      ln(now.az, '#FFFFFF', true);
      var p2 = pt(now.az, 0.6); svg.appendChild(mk('circle', { cx: p2[0], cy: p2[1], r: 11, fill: '#FFE27A', stroke: '#fff', 'stroke-width': 2 }));
      var p3 = pt(now.az, 0.9); svg.appendChild(txt(p3[0], p3[1] + 14, hm(t), '#FFFFFF', sz.x));
    }
    svg.appendChild(mk('circle', { cx: cx, cy: cy, r: 6, fill: '#7FB2FF', stroke: '#fff', 'stroke-width': 2 }));
  }

  // ---------- data ----------
  function dayStr() { return ST.day || S.mapDay || S.today; }
  function addDay(str, n) { var p = str.split('-').map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
  function info(map) {
    var o = map.getCenter(), day = dayStr(), r = calc(day, o.lat, o.lng), t = ST.min == null ? clampMin(nowMin()) : ST.min, now = r.pos(t);
    return { o: o, day: day, r: r, t: t, now: now, left: r.set - t, fajar: t < r.noon };
  }
  function shortTxt(i) { return '☀ ' + hm(i.t) + ' · ' + (i.now.el < 0 ? (i.fajar ? 'fajar' : 'senja') : Math.round(i.now.az) + '° · sisa ' + dur(i.left)); }
  function bigHtml(i) { return '<b>' + (i.now.el < 0 ? (i.fajar ? 'Fajar' : 'Senja') : dur(i.left)) + '</b><span>' + (i.now.el < 0 ? 'matahari di bawah cakrawala' : 'sisa terang') + ' pukul ' + hm(i.t) + '</span>'; }
  function posHtml(i) { return 'Azimut <b>' + Math.round(i.now.az) + '°</b> · tinggi <b>' + Math.round(i.now.el) + '°</b> · ' + (i.now.el < 0 ? (i.fajar ? 'fajar' : 'senja') : arah(i.now.az)); }
  function lineTxt(i) { return (i.now.el < 0 ? (i.fajar ? 'Fajar' : 'Senja') : 'Elv ' + Math.round(i.now.el) + '°') + ' az ' + Math.round(i.now.az) + '° ' + abr(i.now.az); }

  // ---------- pil + kartu (kiri atas) ----------
  function build(map, el) {
    var i = info(map), r = i.r, h = '<button type="button" class="sunHd" data-a="tog" aria-expanded="' + ST.open + '"><span>' + shortTxt(i) + '</span>' + (ST.open ? ' <i>▲</i>' : '') + '</button>';
    if (ST.open) {
      h += '<div class="sunBd"><label class="sunSw"><span>Garis matahari di peta</span><input type="checkbox" id="sunOn"' + (ST.on ? ' checked' : '') + '></label><div class="sunBig">' + bigHtml(i) + '</div>' +
        '<div class="sunTb"><div><span>Terbit</span><b>' + hm(r.rise) + '</b><small>' + Math.round(r.azRise) + '° ' + arah(r.azRise) + '</small></div>' +
        '<div><span>Terbenam</span><b>' + hm(r.set) + '</b><small>' + Math.round(r.azSet) + '° ' + arah(r.azSet) + '</small></div>' +
        '<div><span>Tengah hari</span><b>' + hm(r.noon) + '</b><small>tertinggi ' + Math.round(r.elNoon) + '°</small></div>' +
        '<div><span>Lama siang</span><b>' + dur(r.day) + '</b><small></small></div></div>' +
        '<div class="sunPos">' + posHtml(i) + '</div></div>';
    }
    el.className = 'sunAcc leaflet-control' + (ST.open ? ' open' : '');
    el.innerHTML = h;
  }
  function slide(map, el) {
    var i = info(map), hd = el.querySelector('.sunHd span'); if (hd) hd.textContent = shortTxt(i);
    var big = el.querySelector('.sunBig'); if (big) big.innerHTML = bigHtml(i);
    var ps = el.querySelector('.sunPos'); if (ps) ps.innerHTML = posHtml(i);
    panelSync();
    draw(map);
  }
  function full(map, el) { build(map, el); panelSync(); draw(map); fabSync(); }

  // ---------- panel LIN.MAT (bawah, 3 baris: 1.5 + 2.25 + 2.25 rem) ----------
  var CTL = null, FAB = null;
  var IC = function (p, w) { return '<svg width="' + (w || 20) + '" height="' + (w || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>'; };
  var SVGL = IC('<path d="M15 5l-7 7 7 7"/>'), SVGR = IC('<path d="M9 5l7 7-7 7"/>'), SVGM = IC('<path d="M5 12h14"/>', 18);
  var SVGRT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16"/></svg>';
  var SVGNW = IC('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>', 20);
  var SVGSUN = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/></svg>';
  function $(x) { return document.getElementById(x); }
  function track(r) {
    var a = ((r.rise - RNG[0]) / (RNG[1] - RNG[0]) * 100), b = ((r.set - RNG[0]) / (RNG[1] - RNG[0]) * 100), N = '#2B3544', D = '#9A7A22', T = '#FFFFFF';
    a = Math.max(0, Math.min(100, a)); b = Math.max(0, Math.min(100, b));
    return 'linear-gradient(90deg,' + N + ' 0,' + N + ' ' + (a - .5) + '%,' + T + ' ' + (a - .5) + '%,' + T + ' ' + (a + .5) + '%,' + D + ' ' + (a + .5) + '%,' + D + ' ' + (b - .5) + '%,' + T + ' ' + (b - .5) + '%,' + T + ' ' + (b + .5) + '%,' + N + ' ' + (b + .5) + '%,' + N + ' 100%)';
  }
  function panelSync() {
    if (!CTL || !$('sunPn')) return;
    var i = info(CTL.map);
    $('sunIn').textContent = lineTxt(i); $('sunT').textContent = hm(i.t);
    var rg = $('sunRg'); rg.value = i.t; rg.disabled = ST.follow; rg.style.setProperty('--sunTrk', track(i.r));
    if ($('sunD') !== document.activeElement) $('sunD').value = i.day;
    $('sunFk').checked = ST.follow;
  }
  function apply() { if (CTL) full(CTL.map, CTL.el); }
  function openPanel() {
    if (!CTL) return;
    ST.shown = true;
    HA.openSheet('<div class="sunPn" id="sunPn">' +
      '<div class="sunR1"><label class="sunFl" title="Ikuti lintasan"><input type="checkbox" id="sunFk" aria-label="Ikuti lintasan">' + SVGRT + '</label><span id="sunIn"></span><button type="button" class="sunMin" id="sunMn" aria-label="Sembunyikan panel matahari">' + SVGM + '</button></div>' +
      '<div class="sunR2"><button type="button" class="ib" id="sunP" aria-label="Hari sebelumnya">' + SVGL + '</button><input type="date" id="sunD"><button type="button" class="ib" id="sunN" aria-label="Hari berikutnya">' + SVGR + '</button></div>' +
      '<div class="sunR3"><input type="range" id="sunRg" min="' + RNG[0] + '" max="' + RNG[1] + '" step="5" aria-label="Jam"><b id="sunT"></b><button type="button" class="sunNw" id="sunNw" aria-label="Sekarang">' + SVGNW + '</button></div></div>');
    $('scrim').classList.remove('on'); $('sheet').classList.add('cmp'); $('sheet').classList.add('sunSh');
    HA.onSheetClose = function () { ST.shown = false; $('sheet').classList.remove('sunSh'); fabSync(); };
    $('sunMn').onclick = function () { HA.closeSheet(); };
    $('sunP').onclick = function () { ST.day = addDay(dayStr(), -1); apply(); };
    $('sunN').onclick = function () { ST.day = addDay(dayStr(), 1); apply(); };
    $('sunD').onchange = function () { if (this.value) { ST.day = this.value; apply(); } };
    $('sunRg').oninput = function () { ST.min = +this.value; slide(CTL.map, CTL.el); };
    $('sunNw').onclick = function () { ST.min = null; ST.day = S.today; ST.follow = false; apply(); };
    $('sunFk').onchange = function () {
      ST.follow = this.checked;
      if (ST.follow) {
        if (HA.PB && HA.PB.open && ST.pbMin != null) ST.min = clampMin(ST.pbMin);
        else HA.toast('Putar lintasan dulu, jam akan mengikuti');
      }
      apply();
    };
    fabSync(); panelSync();
  }
  function closePanel() { if (ST.shown && $('sunPn')) HA.closeSheet(); else ST.shown = false; fabSync(); }

  // ---------- tombol bulat (kanan bawah, paling atas): muncul saat garis menyala dan panel disembunyikan ----------
  function fabSync() {
    if (!FAB) return;
    var show = ST.on && !ST.shown;
    FAB.style.display = show ? '' : 'none';
    if (show && FAB.parentNode && FAB.parentNode.firstChild !== FAB) FAB.parentNode.insertBefore(FAB, FAB.parentNode.firstChild);
  }
  function makeFab(map) {
    var C = L.Control.extend({ options: { position: 'bottomright' }, onAdd: function () {
      var b = L.DomUtil.create('button', 'locbtn sunFab leaflet-control'); b.type = 'button'; b.setAttribute('aria-label', 'Buka panel matahari'); b.innerHTML = SVGSUN; b.style.display = 'none';
      L.DomEvent.disableClickPropagation(b);
      b.addEventListener('click', function () { openPanel(); });
      FAB = b; return b;
    } });
    new C().addTo(map);
  }

  // ---------- Ikuti lintasan: jam titik yang sedang diputar ----------
  HA.sunPb = function (d) {
    var m = d.getHours() * 60 + d.getMinutes(); ST.pbMin = m;
    if (!ST.on || !ST.follow || !CTL) return;
    var c = clampMin(m); if (c === ST.min) return;
    ST.min = c; slide(CTL.map, CTL.el);
  };

  HA.sunCtl = function (map) {
    var C = L.Control.extend({ options: { position: 'topleft' }, onAdd: function () {
      var el = L.DomUtil.create('div', 'sunAcc leaflet-control');
      L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
      el.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-a]'); if (!b) return;
        if (b.getAttribute('data-a') === 'tog') ST.open = !ST.open;
        full(map, el);
      });
      el.addEventListener('change', function (e) {
        if (e.target && e.target.id === 'sunOn') { ST.on = e.target.checked; full(map, el); if (ST.on) openPanel(); else closePanel(); }
      });
      map.on('zoomend moveend resize', function () { if (ST.on) { draw(map); panelSync(); } });
      HA.sunRefresh = function () { full(map, el); };
      setInterval(function () { if (ST.min == null && !(document.activeElement && document.activeElement.id === 'sunRg')) full(map, el); }, 60000);
      CTL = { map: map, el: el };
      full(map, el);
      return el;
    } });
    new C().addTo(map);
    makeFab(map);
  };
})();
