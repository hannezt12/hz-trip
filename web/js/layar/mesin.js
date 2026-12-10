/* HZ Trip - Suara Putar (v0.27.69): mesin diesel Truk 6 gigi (turbo, rem angin) atau Grand Prix, plus efek perjalanan.
   Disintesis WebAudio (tanpa berkas). Mesin dibentuk dari rangkaian letupan + derau "tak", bukan nada murni.
   Kecepatan dibaca dari POSISI pemutaran menurut jam nyata, jadi tidak terpengaruh beratnya penggambaran peta/zoom. */
(function () {
  'use strict';
  var HA = window.HzApp;
  if (!HA || !HA.ok || !HA.PB) return;
  var S = HA.S;
  function $(id) { return document.getElementById(id); }
  var AC = window.AudioContext || window.webkitAudioContext;
  // R = km/j per 1000 rpm per gigi; pulse = letupan per putaran; duty = lebar letupan; dalam rpm: idle/naik/turun/maks
  var STY = {
    truk: { R: [5, 9, 14, 21, 30, 42], idle: 650, up: 2100, down: 1100, max: 2500, pulse: 3, duty: 0.2, lpA: 260, lpB: 0.22, lpQ: 0.7, knA: 700, knB: 0.35, knG: 0.9, jit: 40, body: 1, gain: 0.34, shiftMs: 700, dip: 380, turbo: 1, saw2: 0 },
    gp: { R: [5, 7.5, 10, 13, 16.5, 20.5, 25, 30], idle: 4200, up: 13200, down: 7200, max: 15200, pulse: 4, duty: 0.32, lpA: 1800, lpB: 0.32, lpQ: 0.6, knA: 2200, knB: 0.15, knG: 0.7, jit: 14, body: 1, gain: 0.2, shiftMs: 450, dip: 220, turbo: 0, saw2: 1 }
  };
  var E = { ctx: null, P: null, P2: null, pg2: null, bodyG: null, lp: null, nz: null, nBp: null, nG: null, kn: null, jitN: null, jitG: null,
    tur: null, turG: null, turN: null, turNG: null, wBp: null, wG: null, mg: null, buf: null, pan: false,
    gear: 0, shiftT: 0, lastV: 0, lastT: 0, lastH: null, acc: 0, boost: 0, timer: 0, on: false, sty: '',
    passN: 0, popN: 0, brakeN: 0, nextPass: 0, lastOvt: 0, lastTurn: 0, lastPop: 0, lastBrake: 0, lastBlow: 0 };
  function styKey() { return S.settings.mesinSty === 'gp' ? 'gp' : 'truk'; }
  function sty() { return STY[styKey()]; }
  function fxOn() { return S.settings.mesinFx !== false; }
  function rpmOf(v, gear, st) { st = st || sty(); return Math.min(st.max, Math.max(st.idle, 1000 * v / st.R[Math.min(gear, st.R.length - 1)])); }
  function pickGear(v, gear, now, st) {
    st = st || sty();
    var g = Math.min(gear, st.R.length - 1);
    if (now - E.shiftT < st.shiftMs) return g;
    if (g < st.R.length - 1 && rpmOf(v, g, st) >= st.up) g++;
    else if (g > 0 && 1000 * v / st.R[g] < st.down) g--;
    return g;
  }
  function pulseWave(c, duty) { // rangkaian letupan sempit: koefisien deret Fourier dari persegi panjang sempit
    var N = 96, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
    for (var n = 1; n <= N; n++) re[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    return c.createPeriodicWave(re, im);
  }
  function build() {
    if (!AC) return false;
    if (E.ctx) return true;
    var c = E.ctx = new AC();
    E.pan = typeof c.createStereoPanner === 'function';
    var mg = E.mg = c.createGain(); mg.gain.value = 0; mg.connect(c.destination);
    var len = c.sampleRate * 2, buf = E.buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    function noise() { var n = c.createBufferSource(); n.buffer = buf; n.loop = true; n.start(0, Math.random() * 1.5); return n; }
    // badan mesin: letupan -> lowpass lembut
    var P = E.P = c.createOscillator(); P.setPeriodicWave(pulseWave(c, sty().duty)); P.frequency.value = 32;
    var P2 = E.P2 = c.createOscillator(); P2.setPeriodicWave(pulseWave(c, 0.3)); P2.frequency.value = 33;
    var pg2 = E.pg2 = c.createGain(); pg2.gain.value = 0;
    var bodyG = E.bodyG = c.createGain(); bodyG.gain.value = 1;
    var lp = E.lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.Q.value = 0.7;
    P.connect(bodyG); P2.connect(pg2); pg2.connect(bodyG); bodyG.connect(lp); lp.connect(mg);
    // ketidakteraturan (getar halus)
    var jn = E.jitN = noise(); var jl = c.createBiquadFilter(); jl.type = 'lowpass'; jl.frequency.value = 18;
    var jg = E.jitG = c.createGain(); jg.gain.value = 30; jn.connect(jl); jl.connect(jg); jg.connect(P.detune); jg.connect(P2.detune);
    // bunyi "tak" tiap letupan: derau dikalikan rangkaian letupan
    var nz = E.nz = noise(); var nbp = E.nBp = c.createBiquadFilter(); nbp.type = 'bandpass'; nbp.frequency.value = 900; nbp.Q.value = 1.1;
    var nG = E.nG = c.createGain(); nG.gain.value = 0; var kn = E.kn = c.createGain(); kn.gain.value = 0.9;
    nz.connect(nbp); nbp.connect(nG); nG.connect(mg); P.connect(kn); kn.connect(nG.gain);
    // turbo: desing + desis
    var tur = E.tur = c.createOscillator(); tur.type = 'triangle'; tur.frequency.value = 1800;
    var turG = E.turG = c.createGain(); turG.gain.value = 0; tur.connect(turG); turG.connect(mg);
    var tn = E.turN = noise(); var tbp = c.createBiquadFilter(); tbp.type = 'bandpass'; tbp.frequency.value = 5200; tbp.Q.value = 1.2;
    var tng = E.turNG = c.createGain(); tng.gain.value = 0; tn.connect(tbp); tbp.connect(tng); tng.connect(mg);
    // angin
    var wn = noise(); var wBp = E.wBp = c.createBiquadFilter(); wBp.type = 'bandpass'; wBp.frequency.value = 700; wBp.Q.value = 0.6;
    var wG = E.wG = c.createGain(); wG.gain.value = 0; wn.connect(wBp); wBp.connect(wG); wG.connect(mg);
    P.start(); P2.start(); tur.start();
    return true;
  }
  function set(p, v, tc) { try { p.setTargetAtTime(v, E.ctx.currentTime, tc || 0.06); } catch (e) {} }
  function burst(freq, q, gain, dur, hp) { // derau pendek tersaring: desis rem, lepas turbo, letupan
    var c = E.ctx, t = c.currentTime, n = c.createBufferSource(); n.buffer = E.buf;
    var f = c.createBiquadFilter(); f.type = hp ? 'highpass' : 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    var g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.04, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f); f.connect(g); g.connect(E.mg); n.start(t, Math.random()); n.stop(t + dur + 0.05);
  }
  function pass(strength, dur) { // berpapasan/menyalip: angin + nada lewat (Doppler turun) + geser kiri-kanan
    var c = E.ctx; if (!c) return;
    var t = c.currentTime, d = dur || 1.1, s = Math.max(0.2, Math.min(1.2, strength));
    var ns = c.createBufferSource(); ns.buffer = E.buf; ns.loop = true;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(1100, t); bp.frequency.exponentialRampToValueAtTime(380, t + d);
    var g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28 * s, t + d * 0.38); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    var tone = c.createOscillator(); tone.type = 'sawtooth'; tone.frequency.setValueAtTime(190, t); tone.frequency.exponentialRampToValueAtTime(120, t + d);
    var tl = c.createBiquadFilter(); tl.type = 'lowpass'; tl.frequency.value = 700;
    var tg = c.createGain(); tg.gain.setValueAtTime(0.0001, t); tg.gain.exponentialRampToValueAtTime(0.07 * s, t + d * 0.38); tg.gain.exponentialRampToValueAtTime(0.0001, t + d);
    var last = c.createGain(); last.gain.value = 1;
    ns.connect(bp); bp.connect(g); g.connect(last); tone.connect(tl); tl.connect(tg); tg.connect(last);
    if (E.pan) { var p = c.createStereoPanner(), a = Math.random() < 0.5 ? -1 : 1; p.pan.setValueAtTime(0.9 * a, t); p.pan.linearRampToValueAtTime(-0.9 * a, t + d); last.connect(p); p.connect(E.mg); } else last.connect(E.mg);
    ns.start(t); tone.start(t); ns.stop(t + d + 0.1); tone.stop(t + d + 0.1);
    E.passN++;
  }
  function swish(strength) { // tikungan
    var c = E.ctx; if (!c) return;
    var t = c.currentTime, d = 0.55, ns = c.createBufferSource(); ns.buffer = E.buf; ns.loop = true;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(1500, t + d * 0.5); bp.frequency.exponentialRampToValueAtTime(600, t + d);
    var g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * strength, t + d * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    ns.connect(bp); bp.connect(g); g.connect(E.mg); ns.start(t); ns.stop(t + d + 0.1);
    if (strength > 0.7) {
      var sq = c.createOscillator(); sq.type = 'sine'; sq.frequency.setValueAtTime(1150, t); sq.frequency.linearRampToValueAtTime(1000, t + d);
      var sg = c.createGain(); sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(0.025, t + 0.12); sg.gain.exponentialRampToValueAtTime(0.0001, t + d);
      sq.connect(sg); sg.connect(E.mg); sq.start(t); sq.stop(t + d + 0.1);
    }
    E.passN++;
  }
  function pops(n) { for (var i = 0; i < n; i++) { (function (k) { setTimeout(function () { if (E.ctx) { burst(1600 + Math.random() * 1400, 0.9, 0.2, 0.05, false); E.popN++; } }, k * (60 + Math.random() * 120)); })(i); }  }
  function applyStyle(st) { // ganti gaya: bentuk letupan dan parameter tetap
    if (E.sty === styKey()) return; E.sty = styKey(); E.gear = 0;
    E.P.setPeriodicWave(pulseWave(E.ctx, st.duty)); set(E.pg2.gain, st.saw2 ? 0.6 : 0, 0.1);
    set(E.jitG.gain, st.jit, 0.1); set(E.kn.gain, st.knG, 0.1);
  }
  // posisi pemutaran menurut jam nyata (tidak tergantung bingkai gambar)
  function posNow(pb) {
    var w = pb.wall; if (!w) return pb.pos;
    var el = performance.now() - w; if (el > 1500) return pb.pos;
    return Math.min(pb.len, pb.posW + el * pb.mult);
  }
  function tick() {
    if (!E.ctx) return;
    var pb = HA.PB, now = Date.now(), live = E.on && pb.open && pb.playing, st = sty(), mult = Math.max(1, +pb.mult || 1);
    if (!live) { set(E.mg.gain, 0, 0.08); set(E.turG.gain, 0, 0.1); set(E.turNG.gain, 0, 0.1); set(E.wG.gain, 0, 0.1); E.lastT = 0; E.lastH = null; E.boost = 0; return; }
    applyStyle(st);
    var c0 = pb.at ? pb.at(posNow(pb)) : null, v = c0 ? c0.v : (+pb.v || 0), h = c0 ? c0.h : null;
    var dt = E.lastT ? Math.max(0.03, (now - E.lastT) / 1000) : 0.06;
    var accW = E.lastT ? (v - E.lastV) / dt : 0;
    var accT = accW / mult;                       // percepatan menurut waktu lintasan (km/j per detik)
    E.acc = E.acc * 0.6 + accT * 0.4;
    E.lastV = v; E.lastT = now;
    var g = pickGear(v, E.gear, now, st);
    if (g !== E.gear) { E.gear = g; E.shiftT = now; set(E.mg.gain, 0.03, 0.02); if (styKey() === 'gp' && fxOn() && E.acc < -2) pops(2); }
    var rpm = rpmOf(v, E.gear, st);
    var load = E.acc > 3 ? 1 : (E.acc < -6 ? 0.25 : 0.65);
    var f = rpm / 60 * st.pulse;
    set(E.P.frequency, f, 0.05); set(E.P2.frequency, f * 1.006, 0.05);
    set(E.lp.frequency, st.lpA + rpm * st.lpB + load * (styKey() === 'gp' ? 500 : 120), 0.08); E.lp.Q.value = st.lpQ;
    set(E.nBp.frequency, st.knA + rpm * st.knB, 0.08);
    var idleF = Math.max(0, 1 - (rpm - st.idle) / (st.idle * 0.8));          // idle halus: letupan "tak" dan getar dikecilkan
    set(E.nG.gain, (0.12 + 0.28 * (1 - idleF)) * (0.6 + load * 0.5), 0.08);
    set(E.jitG.gain, st.jit * (0.35 + 0.65 * (1 - idleF)), 0.1);
    var shifting = now - E.shiftT < st.dip;
    set(E.mg.gain, shifting ? st.gain * 0.25 : st.gain * (0.75 + load * 0.45), 0.05);
    // turbo: naik pelan saat gas dalam, turun lebih pelan saat lepas gas
    var wantB = styKey() === 'truk' ? (E.acc > 1.5 ? Math.min(1, 0.45 + E.acc / 10) : (E.acc > -1 ? 0.22 : 0)) * Math.min(1, v / 25) : 0;
    E.boost += (wantB - E.boost) * (wantB > E.boost ? 0.16 : 0.07);
    set(E.tur.frequency, 1500 + E.boost * 4300, 0.06); set(E.turG.gain, E.boost * 0.05, 0.08); set(E.turNG.gain, E.boost * 0.03, 0.1);
    // angin
    var w = Math.pow(Math.min(1, v / 140), 1.15);
    set(E.wG.gain, 0.015 + w * 0.17, 0.12); set(E.wBp.frequency, 500 + w * 1500, 0.15);
    if (!fxOn()) return;
    var sq = Math.sqrt(mult);                     // tempo efek mengikuti pengali putar
    if (v > 40) {
      if (!E.nextPass) E.nextPass = now + 2000 + Math.random() * 3000;
      if (now >= E.nextPass) {
        var base = 9000 - 5000 * Math.min(1, (v - 40) / 80);
        pass(0.5 + Math.min(0.6, v / 200), 1.0 + Math.random() * 0.5);
        E.nextPass = now + Math.max(1000, base * (0.6 + Math.random() * 0.8) / sq);
      }
      if (E.acc > 5 && now - E.lastOvt > Math.max(1200, 4000 / sq)) { E.lastOvt = now; pass(1.1, 1.3); E.nextPass = Math.max(E.nextPass, now + 1500); }
    } else E.nextPass = 0;
    if (styKey() === 'gp' && E.acc < -8 && v > 30 && now - E.lastPop > Math.max(900, 1800 / sq)) { E.lastPop = now; pops(3); }
    if (styKey() === 'truk') {
      // lepas turbo (pssh pendek) saat gas dilepas; rem angin pelan saat kecepatan turun mendadak
      if (E.boost > 0.45 && E.acc < -3 && now - E.lastBlow > Math.max(1200, 2500 / sq)) { E.lastBlow = now; burst(3000, 0.8, 0.07, 0.35, true); E.brakeN += 0; }
      if (E.acc < -8 && v > 10 && now - E.lastBrake > Math.max(1500, 3000 / sq)) { E.lastBrake = now; burst(2200, 0.7, 0.045, 0.8, true); E.brakeN++; }
    }
    if (typeof h === 'number' && E.lastH !== null) {
      var dh = Math.abs(((h - E.lastH + 540) % 360) - 180), rate = dh / dt / mult;
      if (v > 30 && rate > 20 && now - E.lastTurn > Math.max(1000, 3000 / sq)) { E.lastTurn = now; swish(Math.min(1, rate / 45)); }
    }
    E.lastH = typeof h === 'number' ? h : null;
  }
  // ---- tombol (satu baris, simbol) ----
  var SV = function (d) { return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
  var IC = {
    on: SV('<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 9a4 4 0 0 1 0 6"/><path d="M19 6.5a8 8 0 0 1 0 11"/>'),
    off: SV('<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M3 3l18 18"/>'),
    truk: SV('<path d="M2 6h11v10H2z"/><path d="M13 9h4l4 4v3h-8"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'),
    gp: SV('<path d="M2 15l3-1 3-4h6l2 3 6 1v3H2z"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="18" cy="17.5" r="1.8"/>')
  };
  function draw() {
    var b = $('pbSnd'); if (b) { b.className = 'btn' + (E.on ? ' on' : ''); b.innerHTML = E.on ? IC.on : IC.off; b.setAttribute('aria-label', E.on ? 'Suara nyala' : 'Suara mati'); }
    var s = $('pbSty'); if (s) { s.innerHTML = IC[styKey()]; s.setAttribute('aria-label', styKey() === 'gp' ? 'Gaya Grand Prix' : 'Gaya Truk'); }
    var f = $('pbFx'); if (f) { f.className = 'btn' + (fxOn() ? ' on' : ''); f.setAttribute('aria-label', fxOn() ? 'Efek nyala' : 'Efek mati'); }
  }
  function toggle() {
    E.on = !E.on;
    if (E.on) {
      if (!build()) { E.on = false; HA.toast('Suara tidak didukung di perangkat ini'); }
      else { try { E.ctx.resume(); } catch (e) {} if (!E.timer) E.timer = setInterval(tick, 50); }
    }
    draw();
  }
  function init() {
    if (!$('pbSnd') || !$('pbSty') || !$('pbFx')) return;
    $('pbSnd').onclick = toggle;
    $('pbSty').onclick = function () { S.settings.mesinSty = styKey() === 'gp' ? 'truk' : 'gp'; HA.saveSettings(); draw(); HA.toast(styKey() === 'gp' ? 'Grand Prix' : 'Truk'); };
    $('pbFx').onclick = function () { S.settings.mesinFx = !fxOn(); HA.saveSettings(); draw(); HA.toast(fxOn() ? 'Efek nyala' : 'Efek mati'); };
    E.on = false;   // bawaan mati
    draw();
  }
  HA.mesin = { rpmOf: rpmOf, pickGear: pickGear, state: E, tick: tick, pass: pass, STY: STY };
  init();
})();
