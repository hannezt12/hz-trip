/* HZ Trip - Suara Putar (v0.27.68): mesin Mobil atau Grand Prix + efek berpapasan, menyalip, tikungan.
   Disintesis WebAudio (tanpa berkas suara). Nada dan tempo mengikuti kecepatan titik yang sedang diputar. */
(function () {
  'use strict';
  var HA = window.HzApp;
  if (!HA || !HA.ok || !HA.PB) return;
  var S = HA.S;
  function $(id) { return document.getElementById(id); }
  var AC = window.AudioContext || window.webkitAudioContext;
  // km/j per 1000 rpm tiap gigi; putaran idle, batas naik gigi, turun gigi, maksimum
  var STY = {
    mobil: { name: 'Mobil', R: [6, 11, 17, 24, 32], idle: 850, up: 4600, down: 1750, max: 6200, fmul: 4, flt0: 350, fltK: 0.55, lfoD: 0.28, saw2: 0, gain: 0.1 },
    gp: { name: 'GP', R: [5, 7.5, 10, 13, 16.5, 20.5, 25, 30], idle: 4200, up: 13200, down: 7200, max: 15200, fmul: 4, flt0: 1400, fltK: 0.45, lfoD: 0.12, saw2: 0.55, gain: 0.075 }
  };
  var E = { ctx: null, o1: null, o2: null, o3: null, g3: null, lfo: null, lfoG: null, lg: null, mg: null, flt: null, ng: null, nf: null, buf: null, pan: false,
    gear: 0, shiftT: 0, lastV: 0, lastT: 0, lastH: null, acc: 0, timer: 0, on: false, passN: 0, popN: 0,
    nextPass: 0, lastOvt: 0, lastTurn: 0, lastPop: 0 };
  function sty() { return STY[S.settings.mesinSty] || STY.gp; }
  function fxOn() { return S.settings.mesinFx !== false; }
  function rpmOf(v, gear, st) { st = st || sty(); return Math.min(st.max, Math.max(st.idle, 1000 * v / st.R[Math.min(gear, st.R.length - 1)])); }
  function pickGear(v, gear, now, st) {
    st = st || sty();
    var g = Math.min(gear, st.R.length - 1);
    if (now - E.shiftT < 450) return g;
    if (g < st.R.length - 1 && rpmOf(v, g, st) >= st.up) g++;
    else if (g > 0 && 1000 * v / st.R[g] < st.down) g--;
    return g;
  }
  function build() {
    if (!AC) return false;
    if (E.ctx) return true;
    var c = E.ctx = new AC();
    E.pan = typeof c.createStereoPanner === 'function';
    var mg = E.mg = c.createGain(); mg.gain.value = 0; mg.connect(c.destination);
    var flt = E.flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 900; flt.Q.value = 2.5; flt.connect(mg);
    var lg = E.lg = c.createGain(); lg.gain.value = 0.7; lg.connect(flt);
    var o1 = E.o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 57;
    var o2 = E.o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 114;
    var o3 = E.o3 = c.createOscillator(); o3.type = 'sawtooth'; o3.frequency.value = 58;
    var g2 = c.createGain(); g2.gain.value = 0.35;
    var g3 = E.g3 = c.createGain(); g3.gain.value = 0;
    o1.connect(lg); o2.connect(g2); g2.connect(lg); o3.connect(g3); g3.connect(lg);
    var lfo = E.lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 28;
    var lfoG = E.lfoG = c.createGain(); lfoG.gain.value = 0.28; lfo.connect(lfoG); lfoG.connect(lg.gain);
    var len = c.sampleRate * 2, buf = E.buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    var ns = c.createBufferSource(); ns.buffer = buf; ns.loop = true;
    var nf = E.nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.6;
    var ng = E.ng = c.createGain(); ng.gain.value = 0;
    ns.connect(nf); nf.connect(ng); ng.connect(mg);
    o1.start(); o2.start(); o3.start(); lfo.start(); ns.start();
    return true;
  }
  function set(p, v, tc) { try { p.setTargetAtTime(v, E.ctx.currentTime, tc || 0.06); } catch (e) {} }

  // ---- efek: berpapasan / menyalip (angin + nada lewat dengan Doppler) ----
  function pass(strength, dur, dir) {
    var c = E.ctx; if (!c) return;
    var t = c.currentTime, d = dur || 1.1, s = Math.max(0.2, Math.min(1.2, strength));
    var ns = c.createBufferSource(); ns.buffer = E.buf; ns.loop = true;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(1100, t); bp.frequency.exponentialRampToValueAtTime(380, t + d);   // nada turun saat melewati
    var g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28 * s, t + d * 0.38); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    var tone = c.createOscillator(); tone.type = 'sawtooth';
    tone.frequency.setValueAtTime(260, t); tone.frequency.exponentialRampToValueAtTime(170, t + d);
    var tl = c.createBiquadFilter(); tl.type = 'lowpass'; tl.frequency.value = 900;
    var tg = c.createGain(); tg.gain.setValueAtTime(0.0001, t);
    tg.gain.exponentialRampToValueAtTime(0.07 * s, t + d * 0.38); tg.gain.exponentialRampToValueAtTime(0.0001, t + d);
    var out = c;
    var last = c.createGain(); last.gain.value = 1;
    ns.connect(bp); bp.connect(g); g.connect(last); tone.connect(tl); tl.connect(tg); tg.connect(last);
    if (E.pan) {
      var p = c.createStereoPanner(), a = dir || (Math.random() < 0.5 ? -1 : 1);
      p.pan.setValueAtTime(0.9 * a, t); p.pan.linearRampToValueAtTime(-0.9 * a, t + d);
      last.connect(p); p.connect(E.mg);
    } else last.connect(E.mg);
    ns.start(t); tone.start(t); ns.stop(t + d + 0.1); tone.stop(t + d + 0.1);
    E.passN++;
  }
  function swish(strength) { // tikungan: embusan singkat + decit ban halus
    var c = E.ctx; if (!c) return;
    var t = c.currentTime, d = 0.55;
    var ns = c.createBufferSource(); ns.buffer = E.buf; ns.loop = true;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(1500, t + d * 0.5); bp.frequency.exponentialRampToValueAtTime(600, t + d);
    var g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16 * strength, t + d * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    ns.connect(bp); bp.connect(g); g.connect(E.mg); ns.start(t); ns.stop(t + d + 0.1);
    if (strength > 0.7) {
      var sq = c.createOscillator(); sq.type = 'sine'; sq.frequency.setValueAtTime(1150, t); sq.frequency.linearRampToValueAtTime(1000, t + d);
      var sg = c.createGain(); sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(0.025, t + 0.12); sg.gain.exponentialRampToValueAtTime(0.0001, t + d);
      sq.connect(sg); sg.connect(E.mg); sq.start(t); sq.stop(t + d + 0.1);
    }
    E.passN++;
  }
  function pop(n) { // letupan knalpot saat lepas gas / turun gigi (gaya GP)
    var c = E.ctx; if (!c) return;
    for (var i = 0; i < n; i++) {
      var t = c.currentTime + i * (0.06 + Math.random() * 0.12);
      var ns = c.createBufferSource(); ns.buffer = E.buf;
      var hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1600 + Math.random() * 1400; hp.Q.value = 0.9;
      var g = c.createGain(); g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      ns.connect(hp); hp.connect(g); g.connect(E.mg); ns.start(t, Math.random()); ns.stop(t + 0.07);
      E.popN++;
    }
  }

  function tick() {
    if (!E.ctx) return;
    var pb = HA.PB, now = Date.now(), live = E.on && pb.open && pb.playing, st = sty();
    var v = live ? (+pb.v || 0) : 0;
    if (!live) { set(E.mg.gain, 0, 0.08); E.lastT = 0; E.lastH = null; return; }
    var dt = E.lastT ? Math.max(0.03, (now - E.lastT) / 1000) : 0.06;
    var rawAcc = E.lastT ? (v - E.lastV) / dt : 0; E.acc = E.acc * 0.6 + rawAcc * 0.4;
    E.lastV = v; E.lastT = now;
    var g = pickGear(v, E.gear, now, st);
    if (g !== E.gear) { E.gear = g; E.shiftT = now; set(E.mg.gain, 0.03, 0.015); if (st === STY.gp && fxOn() && E.acc < -2) pop(2); }
    var rpm = rpmOf(v, E.gear, st);
    var load = E.acc > 3 ? 1 : (E.acc < -6 ? 0.3 : 0.7);   // gas dalam, lepas gas, normal
    var f = rpm / 60 * st.fmul;
    set(E.o1.frequency, f); set(E.o2.frequency, f * 2); set(E.o3.frequency, f * 1.007); set(E.lfo.frequency, rpm / 60 * 2);
    set(E.g3.gain, st.saw2, 0.1); set(E.lfoG.gain, st.lfoD, 0.1);
    set(E.flt.frequency, st.flt0 + rpm * st.fltK + load * 300, 0.08);
    set(E.mg.gain, now - E.shiftT < 250 ? st.gain * 0.5 : st.gain + load * st.gain * 0.8, 0.05);
    // angin mengikuti kecepatan: makin cepat makin keras dan cerah
    var w = Math.pow(Math.min(1, v / 140), 1.15);
    set(E.ng.gain, 0.02 + w * 0.2, 0.12); set(E.nf.frequency, 500 + w * 1500, 0.15);
    // ---- efek perjalanan ----
    if (!fxOn()) return;
    if (v > 40) {
      if (!E.nextPass) E.nextPass = now + 2000 + Math.random() * 3000;
      if (now >= E.nextPass) {
        var base = 9000 - 5000 * Math.min(1, (v - 40) / 80);
        pass(0.5 + Math.min(0.6, v / 200), 1.0 + Math.random() * 0.5);
        E.nextPass = now + base * (0.6 + Math.random() * 0.8);
      }
      if (E.acc > 5 && now - E.lastOvt > 4000) { E.lastOvt = now; pass(1.1, 1.3); E.nextPass = Math.max(E.nextPass, now + 3500); }
    } else E.nextPass = 0;
    if (st === STY.gp && E.acc < -8 && v > 30 && now - E.lastPop > 1800) { E.lastPop = now; pop(3); }
    // perubahan arah (tikungan)
    var h = pb.hd;
    if (typeof h === 'number' && E.lastH !== null) {
      var dh = Math.abs(((h - E.lastH + 540) % 360) - 180), rate = dh / dt;
      if (v > 30 && rate > 20 && now - E.lastTurn > 3000) { E.lastTurn = now; swish(Math.min(1, rate / 45)); }
    }
    E.lastH = typeof h === 'number' ? h : null;
  }
  // ---- tombol ----
  var IC_ON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 9a4 4 0 0 1 0 6"/><path d="M19 6.5a8 8 0 0 1 0 11"/></svg>';
  var IC_OFF = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M3 3l18 18"/></svg>';
  function draw() {
    var b = $('pbSnd'); if (b) { b.className = 'btn sm' + (E.on ? ' on' : ''); b.innerHTML = E.on ? IC_ON : IC_OFF; b.setAttribute('aria-label', E.on ? 'Suara nyala' : 'Suara mati'); }
    var s = S.settings.mesinSty === 'mobil' ? 'mobil' : 'gp';
    document.querySelectorAll('#pbSty button').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-s') === s); });
    var f = $('pbFx'); if (f) { f.className = 'btn sm' + (fxOn() ? ' on' : ''); f.textContent = 'Efek: ' + (fxOn() ? 'ya' : 'tidak'); }
  }
  function toggle() {
    E.on = !E.on;
    if (E.on) {
      if (!build()) { E.on = false; HA.toast('Suara tidak didukung di perangkat ini'); }
      else { try { E.ctx.resume(); } catch (e) {} if (!E.timer) E.timer = setInterval(tick, 60); }
    }
    draw();
  }
  function init() {
    var f = $('pbFol'); if (!f || $('pbSnd')) return;
    var b = document.createElement('button'); b.id = 'pbSnd'; b.type = 'button'; f.parentNode.appendChild(b); b.onclick = toggle;
    var row = document.createElement('div'); row.className = 'pbr';
    row.innerHTML = '<div class="seg" id="pbSty"><button data-s="gp">Grand Prix</button><button data-s="mobil">Mobil</button></div><button class="btn sm" id="pbFx" type="button"></button>';
    f.parentNode.parentNode.appendChild(row);
    $('pbSty').onclick = function (e) { var s = e.target.getAttribute && e.target.getAttribute('data-s'); if (s) { S.settings.mesinSty = s; E.gear = 0; HA.saveSettings(); draw(); } };
    $('pbFx').onclick = function () { S.settings.mesinFx = !fxOn(); HA.saveSettings(); draw(); };
    E.on = false;   // bawaan mati
    draw();
  }
  HA.mesin = { rpmOf: rpmOf, pickGear: pickGear, state: E, tick: tick, pass: pass, STY: STY };
  init();
})();
