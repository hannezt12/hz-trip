/* HZ Trip - Kalibrasi kecepatan (v0.27.65): angka dasbor 20/40/60/80 dipasangkan dengan kecepatan GPS */
(function () {
  'use strict';
  var HA = window.HzApp;
  if (!HA || !HA.ok) return;
  var S = HA.S, Plug = HA.Plug;
  function $(id) { return document.getElementById(id); }
  var PTS = [20, 40, 60, 80];
  HA.calBuf = [];

  function cal() { var c = S.settings.cal; return (c && c.length === 4) ? c : [0, 0, 0, 0]; }
  function calOn() { return cal().some(function (v) { return v > 0; }); }
  HA.calOn = calOn;
  // kecepatan GPS (km/j) -> perkiraan angka dasbor; sama dengan Sched.dashOf di Android
  HA.dash = function (g) {
    var c = cal(), gx = [0], dy = [0], i;
    if (!(g > 0)) return g;
    for (i = 0; i < 4; i++) if (c[i] > 0 && c[i] > gx[gx.length - 1]) { gx.push(c[i]); dy.push(PTS[i]); }
    if (gx.length === 1) return g;
    for (i = 1; i < gx.length; i++) if (g <= gx[i]) return dy[i - 1] + (g - gx[i - 1]) * (dy[i] - dy[i - 1]) / (gx[i] - gx[i - 1]);
    var n = gx.length, sl = (dy[n - 1] - dy[n - 2]) / (gx[n - 1] - gx[n - 2]);
    if (sl < 0.5) sl = 1;
    return dy[n - 1] + (g - gx[n - 1]) * sl;
  };
  function push() { try { Plug.setKal({ kal: calOn() ? cal().join(',') : '' }).catch(function () {}); } catch (e) {} }
  HA.kalSub = function () { return calOn() ? 'Angka dasbor aktif · ' + cal().filter(function (v) { return v > 0; }).length + ' titik' : 'Kecepatan GPS asli'; };

  function f1(v) { return (Math.round(v * 10) / 10).toString().replace('.', ','); }
  function live() {
    var now = Date.now(), ok = S.mode === 'rekam' && S.live.t && now - S.live.t < 3000;
    return ok ? S.live.g : null;
  }
  function render() {
    var c = cal(), g = live(), h = '';
    h += '<div class="h">KALIBRASI KECEPATAN</div><div class="card">';
    h += '<div class="muted">Kecepatan GPS sekarang</div><div id="kalLive" style="font-size:2.25rem;font-weight:700;line-height:1.2">' + (g == null ? '–' : f1(g)) + '</div>';
    h += '<div class="muted" style="margin-top:4px">Saat dasbor menunjukkan angka di bawah dan kecepatan stabil, ketuk tombol angka itu. Perekaman harus menyala.</div>';
    h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px">';
    PTS.forEach(function (p, i) {
      h += '<button class="btn" data-k="' + i + '" style="height:5.5rem;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px"><b style="font-size:2rem;line-height:1">' + p + '</b><span class="muted" style="font-size:0.8125rem">' + (c[i] > 0 ? 'GPS ' + f1(c[i]) + ' ✓' : 'belum') + '</span></button>';
    });
    h += '</div>';
    h += '<label class="row" style="gap:8px;margin-top:14px"><input type="checkbox" id="kalShow"' + (S.settings.showGps ? ' checked' : '') + '><span>Tampilkan angka GPS kecil di Spidometer</span></label>';
    h += '<button class="btn danger" id="kalReset" style="width:100%;margin-top:12px"' + (calOn() ? '' : ' disabled') + '>Reset (kembali ke GPS asli)</button>';
    h += '</div>';
    $('kalBody').innerHTML = h;
    $('kalBody').querySelectorAll('button[data-k]').forEach(function (b) { b.onclick = function () { capture(+b.getAttribute('data-k')); }; });
    $('kalShow').onchange = function () { S.settings.showGps = this.checked; HA.saveSettings(); };
    $('kalReset').onclick = function () {
      HA.askConfirm('Reset kalibrasi?', 'Angka kembali memakai kecepatan GPS asli. Data yang sudah tercatat tidak berubah.', 'Reset', function () {
        S.settings.cal = [0, 0, 0, 0]; HA.saveSettings(); push(); render(); if (HA.renderSetMenu && !S.setPage) HA.renderSetMenu();
      });
    };
  }
  function capture(i) {
    var T = PTS[i], now = Date.now(), c = cal().slice(), b, j, mx = -1, mn = 1e9, sum = 0, accMax = 0;
    if (S.mode !== 'rekam' || !S.live.t || now - S.live.t > 3000) { HA.toast('Perekaman belum menyala atau GPS belum ada'); return; }
    b = HA.calBuf.filter(function (x) { return now - x.t <= 6000; });
    if (b.length < 4) { HA.toast('Data GPS belum cukup, tunggu beberapa detik'); return; }
    b.forEach(function (x) { sum += x.g; if (x.g > mx) mx = x.g; if (x.g < mn) mn = x.g; if (x.acc > accMax) accMax = x.acc; });
    if (mx - mn > 2.5) { HA.toast('Kecepatan belum stabil'); return; }
    if (accMax > 30) { HA.toast('Akurasi GPS kurang baik (±' + Math.round(accMax) + ' m)'); return; }
    var g = sum / b.length;
    if (g > T * 1.05 || g < T * 0.6) { HA.toast('GPS ' + f1(g) + ' terlalu jauh dari ' + T + '. Periksa angka dasbor.'); return; }
    g = Math.round(g * 10) / 10;
    for (j = 0; j < 4; j++) {
      if (j < i && c[j] > 0 && c[j] >= g) { HA.toast('GPS ' + PTS[j] + ' (' + f1(c[j]) + ') harus lebih kecil dari GPS ' + T); return; }
      if (j > i && c[j] > 0 && c[j] <= g) { HA.toast('GPS ' + PTS[j] + ' (' + f1(c[j]) + ') harus lebih besar dari GPS ' + T); return; }
    }
    c[i] = g; S.settings.cal = c; HA.saveSettings(); push(); render();
    HA.toast(T + ' km/j tersimpan · GPS ' + f1(g));
  }
  HA.renderKal = function () { render(); };
  // angka GPS hidup + isi penyangga stabilitas
  HA.calFeed = function (g, acc) {
    HA.calBuf.push({ t: Date.now(), g: g, acc: acc });
    while (HA.calBuf.length > 12) HA.calBuf.shift();
  };
  setInterval(function () {
    if (S.view === 'set' && S.setPage === 'kal' && $('kalLive')) $('kalLive').textContent = live() == null ? '–' : f1(live());
  }, 500);
  setTimeout(push, 3000);
})();
