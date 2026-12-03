/* HZ Trip - Matahari di Lintasan: akordion kiri atas peta, garis terbit/terbenam/sekarang, tanggal ikut Lintasan */
(function () {
  'use strict';
  var HA = window.HzApp, S = HA.S, D2R = Math.PI / 180;
  var ST = { open: false, min: null };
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
  function arah(a) { return ARAH[Math.round(a / 45) % 8]; }
  function dmy(s) { var p = s.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function nowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function clampMin(m) { return Math.max(RNG[0], Math.min(RNG[1], m)); }
  HA.sunCalc = calc;

  // ---------- titik pusat: master induk (yang memuat tengah peta, atau pertama) ----------
  function bbox(pts) { var a = 90, b = -90, c = 180, d = -180; pts.forEach(function (p) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); }); return [a, b, c, d]; }
  function centre(map) {
    var ms = (S.settings.masters || []).filter(function (m) { return m && m.pts && m.pts.length >= 3 && m.parent == null; });
    if (ms.length) {
      var c = map.getCenter(), pick = ms[0];
      ms.forEach(function (m) { var b = bbox(m.pts); if (c.lat >= b[0] && c.lat <= b[1] && c.lng >= b[2] && c.lng <= b[3]) pick = m; });
      var b2 = bbox(pick.pts), mc = L.latLng((b2[0] + b2[1]) / 2, (b2[2] + b2[3]) / 2);
      if (map.getBounds().contains(mc)) return mc;
    }
    return map.getCenter();
  }

  // ---------- peta ----------
  var layer = null;
  function endPt(map, o, az, len) {
    var p = map.latLngToLayerPoint(o), r = az * D2R;
    return map.layerPointToLatLng(L.point(p.x + len * Math.sin(r), p.y - len * Math.cos(r)));
  }
  function lbl(ll, txt, col) {
    return L.marker(ll, { interactive: false, keyboard: false, icon: L.divIcon({ className: 'sunLb', html: '<span style="color:' + col + '">' + txt + '</span>', iconSize: [0, 0] }) });
  }
  function draw(map) {
    if (layer) { layer.remove(); layer = null; }
    if (!ST.open) return;
    var o = centre(map), r = calc(S.mapDay || S.today, o.lat, o.lng), t = ST.min == null ? clampMin(nowMin()) : ST.min, now = r.pos(t);
    var sz = map.getSize(), len = Math.min(sz.x, sz.y) * 0.42;
    layer = L.layerGroup().addTo(map);
    [[r.azRise, '#FFC94D', 'Terbit ' + hm(r.rise)], [r.azSet, '#FF8A3D', 'Terbenam ' + hm(r.set)]].forEach(function (a) {
      var e = endPt(map, o, a[0], len);
      L.polyline([o, e], { color: '#06202B', weight: 6, opacity: .45, interactive: false }).addTo(layer);
      L.polyline([o, e], { color: a[1], weight: 3, interactive: false }).addTo(layer);
      lbl(endPt(map, o, a[0], len * 0.8), a[2], a[1]).addTo(layer);
    });
    if (now.el > -1) {
      var e2 = endPt(map, o, now.az, len);
      L.polyline([o, e2], { color: '#06202B', weight: 6, opacity: .45, interactive: false }).addTo(layer);
      L.polyline([o, e2], { color: '#FFFFFF', weight: 3, dashArray: '8 7', interactive: false }).addTo(layer);
      L.circleMarker(endPt(map, o, now.az, len * 0.6), { radius: 11, color: '#fff', weight: 2, fillColor: '#FFE27A', fillOpacity: 1, interactive: false }).addTo(layer);
      lbl(endPt(map, o, now.az, len * 0.9), hm(t), '#FFFFFF').addTo(layer);
    }
    L.circleMarker(o, { radius: 6, color: '#fff', weight: 2, fillColor: '#7FB2FF', fillOpacity: 1, interactive: false }).addTo(layer);
  }

  // ---------- kartu ----------
  function info(map) {
    var o = centre(map), day = S.mapDay || S.today, r = calc(day, o.lat, o.lng), t = ST.min == null ? clampMin(nowMin()) : ST.min, now = r.pos(t);
    return { o: o, day: day, r: r, t: t, now: now, left: r.set - t };
  }
  function shortTxt(i) { return '☀ ' + hm(i.t) + ' · ' + Math.round(i.now.az) + '° · ' + (i.now.el < 0 ? 'malam' : 'sisa ' + dur(i.left)); }
  function bigHtml(i) { return '<b>' + (i.now.el < 0 ? 'Sudah terbenam' : dur(i.left)) + '</b><span>sisa terang pukul ' + hm(i.t) + ' · ' + dmy(i.day) + '</span>'; }
  function posHtml(i) { return 'Azimut <b>' + Math.round(i.now.az) + '°</b> · tinggi <b>' + Math.round(i.now.el) + '°</b> · ' + (i.now.el < 0 ? 'di bawah cakrawala' : arah(i.now.az)); }
  function build(map, el) {
    var i = info(map), r = i.r;
    if (!ST.open) { el.className = 'sunAcc leaflet-control'; el.innerHTML = '<button type="button" class="sunHd" aria-expanded="false">' + shortTxt(i) + '</button>'; return; }
    el.className = 'sunAcc open leaflet-control';
    el.innerHTML = '<button type="button" class="sunHd" aria-expanded="true"><span>' + shortTxt(i) + '</span> <i>▲</i></button>' +
      '<div class="sunBd"><div class="sunBig">' + bigHtml(i) + '</div>' +
      '<div class="sunTb"><div><span>Terbit</span><b>' + hm(r.rise) + '</b><small>' + Math.round(r.azRise) + '° ' + arah(r.azRise) + '</small></div>' +
      '<div><span>Terbenam</span><b>' + hm(r.set) + '</b><small>' + Math.round(r.azSet) + '° ' + arah(r.azSet) + '</small></div>' +
      '<div><span>Tengah hari</span><b>' + hm(r.noon) + '</b><small>tertinggi ' + Math.round(r.elNoon) + '°</small></div>' +
      '<div><span>Lama siang</span><b>' + dur(r.day) + '</b><small></small></div></div>' +
      '<div class="sunPos">' + posHtml(i) + '</div>' +
      '<div class="sunSl"><input type="range" id="sunRg" min="' + RNG[0] + '" max="' + RNG[1] + '" step="5" value="' + i.t + '" aria-label="Jam"><button type="button" class="btn sm" id="sunNow">Sekarang</button></div></div>';
    el.querySelector('#sunRg').oninput = function () { ST.min = +this.value; refresh(map, el, true); };
    el.querySelector('#sunNow').onclick = function () { ST.min = null; refresh(map, el, false); };
  }
  function refresh(map, el, fromSlider) {
    if (fromSlider) {
      var i = info(map), hd = el.querySelector('.sunHd span'); if (hd) hd.textContent = shortTxt(i);
      var big = el.querySelector('.sunBig'); if (big) big.innerHTML = bigHtml(i);
      var ps = el.querySelector('.sunPos'); if (ps) ps.innerHTML = posHtml(i);
    } else build(map, el);
    draw(map);
  }

  HA.sunCtl = function (map) {
    var C = L.Control.extend({ options: { position: 'topleft' }, onAdd: function () {
      var el = L.DomUtil.create('div', 'sunAcc leaflet-control');
      L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
      el.addEventListener('click', function (e) {
        var hd = e.target.closest && e.target.closest('.sunHd'); if (!hd) return;
        ST.open = !ST.open; build(map, el); draw(map);
      });
      build(map, el);
      map.on('zoomend moveend resize', function () { if (ST.open) draw(map); });
      HA.sunRefresh = function () { build(map, el); draw(map); };
      setInterval(function () { if (ST.min == null && document.getElementById('v-lintasan') && document.getElementById('v-lintasan').classList.contains('on')) { var hd = el.querySelector('.sunHd'); if (!ST.open) build(map, el); } }, 60000);
      return el;
    } });
    new C().addTo(map);
  };
  // tanggal Lintasan berubah -> hitung ulang
})();
