/* HZ Trip - Suara mesin mobil saat Putar (v0.27.67): disintesis WebAudio, tinggi nada dan tempo mengikuti kecepatan titik. */
(function () {
  'use strict';
  var HA = window.HzApp;
  if (!HA || !HA.ok || !HA.PB) return;
  var S = HA.S;
  function $(id) { return document.getElementById(id); }
  var AC = window.AudioContext || window.webkitAudioContext;
  // km/j per 1000 rpm untuk gigi 1..5 (mobil penumpang)
  var RATIO = [6, 11, 17, 24, 32], IDLE = 850, UP = 4600, DOWN = 1750, MAXR = 6200;
  var E = { ctx: null, o1: null, o2: null, lfo: null, lg: null, mg: null, flt: null, noise: null, ng: null, gear: 0, shiftT: 0, lastV: 0, lastT: 0, timer: 0, on: false };

  function rpmOf(v, gear) { return Math.min(MAXR, Math.max(IDLE, 1000 * v / RATIO[gear])); }
  // pilih gigi dengan histeresis: naik bila putaran melewati UP, turun bila di bawah DOWN
  function pickGear(v, gear, now) {
    var g = gear;
    if (now - E.shiftT < 450) return g;
    if (g < RATIO.length - 1 && rpmOf(v, g) >= UP) g++;
    else if (g > 0 && 1000 * v / RATIO[g] < DOWN) g--;
    return g;
  }
  function build() {
    if (!AC) return false;
    if (E.ctx) return true;
    var c = E.ctx = new AC();
    var mg = E.mg = c.createGain(); mg.gain.value = 0; mg.connect(c.destination);
    var flt = E.flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 900; flt.Q.value = 2.5; flt.connect(mg);
    var lg = E.lg = c.createGain(); lg.gain.value = 0.7; lg.connect(flt);   // modulasi letupan silinder
    var o1 = E.o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 57;
    var o2 = E.o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 114;
    var g2 = c.createGain(); g2.gain.value = 0.35;
    o1.connect(lg); o2.connect(g2); g2.connect(lg);
    var lfo = E.lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 28;
    var lfoG = c.createGain(); lfoG.gain.value = 0.28; lfo.connect(lfoG); lfoG.connect(lg.gain);
    // desis angin/ban
    var len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    var ns = E.noise = c.createBufferSource(); ns.buffer = buf; ns.loop = true;
    var nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.6;
    var ng = E.ng = c.createGain(); ng.gain.value = 0;
    ns.connect(nf); nf.connect(ng); ng.connect(mg);
    o1.start(); o2.start(); lfo.start(); ns.start();
    return true;
  }
  function set(p, v, tc) { try { p.setTargetAtTime(v, E.ctx.currentTime, tc || 0.06); } catch (e) {} }
  function tick() {
    if (!E.ctx) return;
    var pb = HA.PB, now = Date.now(), live = E.on && pb.open && pb.playing;
    var v = live ? (+pb.v || 0) : 0;
    if (!live) { set(E.mg.gain, 0, 0.08); return; }
    var g = pickGear(v, E.gear, now);
    if (g !== E.gear) { E.gear = g; E.shiftT = now; set(E.mg.gain, 0.04, 0.015); }
    var rpm = rpmOf(v, E.gear);
    var dt = E.lastT ? Math.max(0.05, (now - E.lastT) / 1000) : 0.1, acc = (v - E.lastV) / dt;
    E.lastV = v; E.lastT = now;
    var load = acc > 1.5 ? 1 : (acc < -2 ? 0.45 : 0.7); // gas dalam, lepas gas
    var f = rpm / 60 * 4;
    set(E.o1.frequency, f); set(E.o2.frequency, f * 2); set(E.lfo.frequency, rpm / 60 * 2);
    set(E.flt.frequency, 350 + rpm * 0.55 + load * 250, 0.08);
    set(E.mg.gain, now - E.shiftT < 250 ? 0.07 : 0.1 + load * 0.08, 0.05);
    set(E.ng.gain, Math.min(0.12, v / 160 * 0.12), 0.1);
  }
  function btnDraw() {
    var b = $('pbSnd'); if (!b) return;
    b.className = 'btn sm' + (E.on ? ' on' : '');
    b.innerHTML = E.on
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 9a4 4 0 0 1 0 6"/><path d="M19 6.5a8 8 0 0 1 0 11"/></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M3 3l18 18"/></svg>';
    b.setAttribute('aria-label', E.on ? 'Suara mesin nyala' : 'Suara mesin mati');
  }
  function toggle() {
    E.on = !E.on; S.settings.mesin = E.on; HA.saveSettings();
    if (E.on) {
      if (!build()) { E.on = false; HA.toast('Suara tidak didukung di perangkat ini'); }
      else { try { E.ctx.resume(); } catch (e) {} if (!E.timer) E.timer = setInterval(tick, 60); }
    }
    btnDraw();
  }
  function init() {
    var f = $('pbFol'); if (!f || $('pbSnd')) return;
    var b = document.createElement('button'); b.id = 'pbSnd'; b.type = 'button'; f.parentNode.appendChild(b);
    b.onclick = toggle;
    E.on = false; // bawaan mati; ikon dipakai menyalakan di tiap Putar (gerakan pengguna diperlukan oleh browser)
    btnDraw();
  }
  HA.mesin = { rpmOf: rpmOf, pickGear: pickGear, state: E, tick: tick };
  init();
})();
