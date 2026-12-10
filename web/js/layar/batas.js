/* HZ Trip - Peringatan batas kecepatan (v0.27.66): ikon spiker di Spidometer. Bunyi dan suara dikerjakan layanan Android. */
(function () {
  'use strict';
  var HA = window.HzApp;
  if (!HA || !HA.ok) return;
  var S = HA.S, Plug = HA.Plug;
  function $(id) { return document.getElementById(id); }
  var SVG_ON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 9a4 4 0 0 1 0 6"/><path d="M19 6.5a8 8 0 0 1 0 11"/></svg>';
  var SVG_OFF = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M3 3l18 18"/></svg>';
  function lim() { var v = +S.settings.lim; return v >= 5 && v <= 200 ? Math.round(v) : 60; }
  function push() { try { Plug.setLimit({ on: !!S.settings.limOn, kmh: lim() }).catch(function () {}); } catch (e) {} }
  function draw() {
    var b = $('btnSpk'); if (!b) return;
    var on = !!S.settings.limOn;
    b.className = 'spk' + (on ? ' on' : '');
    b.innerHTML = (on ? SVG_ON : SVG_OFF) + (on ? '<i>' + lim() + '</i>' : '');
    b.setAttribute('aria-label', on ? 'Peringatan batas ' + lim() + ' km/j nyala' : 'Peringatan batas kecepatan mati');
  }
  function openBox() {
    var v = lim();
    HA.openSheet('<div class="grab"></div><div class="st">BATAS KECEPATAN</div>' +
      '<div class="muted" style="margin:6px 0 10px">Angka dasbor (km/j). Bunyi, suara, dan getar seketika bila kecepatan melebihi batas.</div>' +
      '<div class="row" style="gap:10px;align-items:center"><button class="btn" id="lmM" style="width:56px;height:56px;font-size:1.5rem" aria-label="Kurangi">−</button>' +
      '<input id="lmV" type="number" inputmode="numeric" min="5" max="200" value="' + v + '" style="flex:1;height:56px;font-size:1.75rem;text-align:center;font-weight:700">' +
      '<button class="btn" id="lmP" style="width:56px;height:56px;font-size:1.5rem" aria-label="Tambah">+</button></div>' +
      '<label class="row" style="gap:8px;margin-top:14px"><input type="checkbox" id="lmOn"' + (S.settings.limOn ? ' checked' : '') + '><span>Peringatan nyala</span></label>' +
      '<div class="row" style="gap:10px;margin-top:14px"><button class="btn" id="lmT" style="flex:1;height:50px">Coba bunyi</button><button class="btn pri" id="lmS" style="flex:1;height:50px">Simpan</button></div>');
    function cur() { var n = Math.round(+$('lmV').value); return n >= 5 && n <= 200 ? n : lim(); }
    $('lmM').onclick = function () { $('lmV').value = Math.max(5, cur() - 5); };
    $('lmP').onclick = function () { $('lmV').value = Math.min(200, cur() + 5); };
    $('lmT').onclick = function () {
      Plug.setLimit({ on: !!S.settings.limOn, kmh: lim() }).catch(function () {});
      Plug.speedAlertTest().catch(function () { HA.toast('Coba bunyi hanya di app Android'); });
    };
    $('lmS').onclick = function () {
      S.settings.lim = cur(); S.settings.limOn = $('lmOn').checked;
      HA.saveSettings(); push(); draw(); HA.closeSheet();
      HA.toast(S.settings.limOn ? 'Peringatan batas ' + lim() + ' km/j nyala' : 'Peringatan batas mati');
    };
  }
  function init() {
    var w = document.querySelector('.gwrap'); if (!w || $('btnSpk')) return;
    var b = document.createElement('button'); b.id = 'btnSpk'; b.type = 'button'; w.appendChild(b);
    var timer = null, long = false;
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    b.addEventListener('pointerdown', function () { long = false; clearTimeout(timer); timer = setTimeout(function () { long = true; if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e) {} } openBox(); }, 600); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { b.addEventListener(ev, function () { clearTimeout(timer); }); });
    b.addEventListener('click', function () {
      if (long) { long = false; return; }
      S.settings.limOn = !S.settings.limOn; HA.saveSettings(); push(); draw();
      HA.toast(S.settings.limOn ? 'Peringatan batas ' + lim() + ' km/j nyala' : 'Peringatan batas mati');
    });
    draw();
  }
  init();
  setTimeout(push, 3000);
})();
