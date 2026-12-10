// v0.27.36 Kode letak: tahan judul laman/panel 0,6 detik -> kotak kecil berisi kode huruf, jalur kata, versi, tombol Salin.
// Daftar kode di bawah (VIEW, ROOT, JUDUL) adalah SATU-SATUNYA sumber; bisa di-grep (mis. LIN.KAT.ISI).
(function () {
  'use strict';
  var HA = window.HzApp; if (!HA) return;
  var S = HA.S;
  // Laman utama (view)
  var VIEW = { spido: ['SPD', 'Spidometer'], lintasan: ['LIN', 'Lintasan'], riwayat: ['RWY', 'Riwayat'], set: ['PGT', 'Pengaturan'], data: ['PGT.DATA', 'Pengaturan › Data peta'] };
  // Laman layar penuh (bertumpuk di atas view): [selector akar, selector bilah judul (opsional), kode, jalur kata]
  var ROOT = [
    ['#idEd', '.idh', 'LIN.KAT.ISI', 'Lintasan › Kategori › Isi data'],
    ['#d5Ed', '.d5h', 'LIN.KAT.2D', 'Lintasan \u203A Kategori \u203A Lapisan \u203A 2.5D'],
    ['#edPg', '.edTop', 'EDT', 'Editor tata letak'],
    ['#pmEd', '.pmEh', 'CTK.MST.TLT', 'Cetak › Master › Editor tata letak'],
    ['#lyEd', '.lyh', 'CTK.MST.LYT', 'Cetak › Master › Atur tata letak'],
    ['#klEd', '', 'KOL', 'Kolase'],
    ['#tdPrev', '.tpb', 'TND.PRV', 'Pratinjau PDF tanda'],
    ['#calUI', '.cal-h', 'PSY.KAL', 'Peta saya › Kalibrasi'],
    ['#tuneUI', '.cal-h', 'PSY.SET', 'Peta saya › Setel lapisan'],
    ['#cleanUI', '.cal-h', 'PSY.BRS', 'Peta saya › Bersihkan gambar']
  ];
  // Kode judul panel (teks sebelum " · ")
  var JUDUL = {
    'PETA SAYA': 'PSY', 'TAMBAH PETA': 'PSY.TMB', 'PETA TERPASANG': 'PSY.PSG', 'LAPISAN': 'LAP', 'LAPISAN BARU': 'LAP.BRU', 'LAPISAN BERKAS': 'LAP.BKS',
    'UMUR TANAM': 'LAP.UMR', 'BULAN TANAM': 'LAP.BLN', 'ATUR BANYAK BLOK': 'LAP.BNY', 'IMPOR CSV': 'LAP.CSV', 'PILIH BLOK': 'LAP.PBL', 'SALIN KE TANDA': 'LAP.SLN',
    'EDIT BLOK': 'BLK', 'KATEGORI': 'KAT', 'TANDA TITIK': 'TTK', 'TANGGAL KATEGORI': 'KAT.TGL', 'TANGGAL': 'KAT.TGL', 'RENTANG TANGGAL': 'KAT.RNT',
    'LEBUNG': 'LBG', 'DANAU DAN SUNGAI': 'DNS', 'DANAU': 'DNU', 'SUNGAI': 'SNG', 'MASTER': 'MST', 'MASTER BARU': 'MST.BRU', 'PERBATASAN': 'MST.BTS', 'SIMPAN TEMPLATE': 'MST.TPL',
    'CETAK': 'CTK', 'CETAK MARKING': 'CTK.MRK', 'OBJEK': 'OBJ', 'DAFTAR OBJEK': 'OBJ.DFT', 'PILIH JENIS': 'OBJ.JNS', 'OBJEK BARU': 'OBJ.BRU', 'EDIT OBJEK': 'OBJ.EDT',
    'BATAS WILAYAH': 'BTS', 'DAFTAR TANDA': 'DFT', 'DAFTAR MARKING': 'DFT.MRK', 'WARNA TANDA': 'WRN', 'GAYA TANDA': 'GYA', 'TANDA': 'TND.INF',
    'RIWAYAT': 'RWY.BLK', 'RIWAYAT BLOK': 'RWY.BLK', 'RIWAYAT STATUS': 'RWY.STS', 'TEBANG': 'TBG', 'TEBANG SELESAI': 'TBG.SLS', 'TANDAI': 'TDI', 'TANDAI SEBAGIAN': 'TDI.SBG',
    'UBAH LUASAN': 'UBH.LSN', 'UBAH TANGGAL DAN WAKTU': 'UBH.TGL', 'UBAH KATEGORI': 'UBH.KAT', 'PUTARAN BARU?': 'PTR', 'CATATAN TANDA': 'CTT',
    'PERJALANAN': 'PJL', 'PERJALANAN BARU': 'PJL.BRU', 'UBAH PERJALANAN': 'PJL.UBH', 'TEMPAT BARU': 'TMP.BRU', 'UBAH TEMPAT': 'TMP.UBH', 'IMPOR GOOGLE TIMELINE': 'TMP.GTL',
    'VERSI SIMPANAN': 'VRS', 'PULIHKAN CADANGAN': 'CDG.PLH', 'BUAT CADANGAN DULU?': 'CDG.BRU', 'ISI DATA': 'LIN.KAT.ISI', 'SIMPAN': 'ISI.SMP', 'BUANG PERUBAHAN?': 'BPR',
    'SIMPAN PERUBAHAN?': 'SPR', 'MENU EDITOR': 'EDT.MNU', 'TEKS': 'TKS', 'TITIK': 'TTK.EDT', 'PETA': 'SPD.PTA', 'PAPAN': 'PPN', 'LAPISAN: PILIH MASTER': 'LIN.KAT.LAP.PIL', 'IKON TANDA TITIK': 'TTK.IKN', 'SUSUN ULANG NOMOR': 'TTK.NMR'
  };
  var SETKEY = { jadwal: ['JDW', 'Jadwal dan rekam otomatis'], tempat: ['TMP', 'Tempat'], unit: ['UNT', 'Unit dan pengemudi'], peta: ['PTA', 'Peta'], data: ['DAT', 'Data'], kal: ['KAL', 'Kalibrasi kecepatan'], latar: ['LTR', 'Perekaman latar belakang'], tampil: ['TMA', 'Tema'], tentang: ['TTG', 'Tentang'] };

  function vis(e) { return !!(e && e.offsetParent !== null || (e && e.getClientRects().length)); }
  function norm(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }
  function auto(t) { return t.toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(' ').filter(Boolean).slice(0, 3).map(function (w) { return w.slice(0, 3); }).join('-') || 'JDL'; }
  function judulKode(t) {
    var k = norm(t).split(' · ')[0].toUpperCase();
    if (JUDUL[k]) return JUDUL[k];
    var k2 = k.replace(/ BLOK .*$/, '').replace(/ \d+ BLOK.*$/, '');
    if (JUDUL[k2]) return JUDUL[k2];
    return auto(k);
  }
  // Konteks dasar: [kode, jalur] dari view / mode / laman layar penuh teratas
  function base() {
    var v = S.view || 'spido', c = VIEW[v] || ['?', v], code = c[0], path = c[1];
    if (v === 'spido') {
      if (HA.TD && HA.TD.on) { code = 'SPD.TND'; path = 'Spidometer › Tanda'; }
      else if (HA.SP && HA.SP.active) { code = 'SPD.PTA'; path = 'Spidometer › Peta'; }
    } else if (v === 'lintasan' && HA.KM && HA.KM.mode === 'kategori') { code = 'LIN.KAT'; path = 'Lintasan › Kategori'; }
    else if (v === 'set' && S.setPage && SETKEY[S.setPage]) { code = 'PGT.' + SETKEY[S.setPage][0]; path = 'Pengaturan › ' + SETKEY[S.setPage][1]; }
    for (var i = 0; i < ROOT.length; i++) {
      var r = document.querySelector(ROOT[i][0]);
      if (r && vis(r)) {
        code = ROOT[i][2]; path = ROOT[i][3];
        if (ROOT[i][0] === '#idEd' && r.classList.contains('idv')) { code = 'LIN.KAT.LHT'; path = 'Lintasan › Kategori › Lihat data'; }
      }
    }
    return [code, path];
  }
  function inRoot(el) { for (var i = 0; i < ROOT.length; i++) { var r = el.closest(ROOT[i][0]); if (r) return ROOT[i]; } return null; }
  // Hasil: {code, path} atau null bila elemen bukan judul
  function resolve(t) {
    if (!t || !t.closest) return null;
    if (t.closest('button,input,textarea,select,a,label')) return null;
    var e, b, tx;
    if ((e = t.closest('#sheet .st'))) { b = base(); tx = norm(e.textContent); return { code: b[0] + '.' + judulKode(tx), path: b[1] + ' › ' + tx }; }
    var rt = inRoot(t);
    if (rt) {
      var root = t.closest(rt[0]);
      if (rt[1] && t.closest(rt[1])) { var cur = base(); return { code: cur[0], path: cur[1] }; }
      if (!rt[1]) { var rc = root.getBoundingClientRect(); if (t.getBoundingClientRect().top - rc.top < 64) return { code: rt[2], path: rt[3] }; }
      return null;
    }
    if (t.closest('#ttl')) { b = base(); return { code: b[0], path: b[1] }; }
    if ((e = t.closest('.spage .sph'))) { b = base(); return { code: b[0], path: b[1] }; }
    return null;
  }
  HA.kodeLetak = function () { var b = base(); return { code: b[0], path: b[1] }; };

  function verTxt() { var v = document.querySelector('.ver'); var m = v && /Versi\s+([0-9.]+)/.exec(v.textContent); return m ? m[1] : ''; }
  var box = null, boxT = 0;
  function hide() { if (box) { box.remove(); box = null; } clearTimeout(boxT); }
  function salin(txt, done) {
    function fb() { try { var a = document.createElement('textarea'); a.value = txt; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); done(true); } catch (e) { done(false); } }
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { done(true); }, fb); else fb(); } catch (e) { fb(); }
  }
  function show(r) {
    hide();
    box = document.createElement('div'); box.id = 'kdBox';
    var esc = HA.esc || function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    box.innerHTML = '<div class="kdc">' + esc(r.code) + '</div><div class="kdp">' + esc(r.path) + '</div><div class="kdv">Versi ' + esc(verTxt()) + '</div><div class="kdb"><button type="button" class="btn sm" id="kdCp">Salin</button><button type="button" class="btn sm" id="kdX">Tutup</button></div>';
    document.body.appendChild(box);
    box.querySelector('#kdX').onclick = hide;
    box.querySelector('#kdCp').onclick = function () { var b = this; salin(r.code, function (ok) { b.textContent = ok ? 'Tersalin' : 'Gagal'; }); };
    if (navigator.vibrate) { try { navigator.vibrate(25); } catch (e) {} }
    boxT = setTimeout(hide, 12000);
  }

  // Tahan 0,6 dtk
  var tm = 0, sx = 0, sy = 0, fired = 0;
  function cancel() { clearTimeout(tm); tm = 0; }
  document.addEventListener('pointerdown', function (e) {
    cancel();
    if (box && !box.contains(e.target)) hide();
    var r = resolve(e.target); if (!r) return;
    sx = e.clientX; sy = e.clientY;
    tm = setTimeout(function () { tm = 0; fired = Date.now(); show(r); }, 600);
  }, true);
  document.addEventListener('pointermove', function (e) { if (tm && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) cancel(); }, true);
  ['pointerup', 'pointercancel', 'scroll'].forEach(function (n) { document.addEventListener(n, cancel, true); });
  // jangan teruskan ketukan yang menutup tahan lama
  document.addEventListener('click', function (e) { if (Date.now() - fired < 500 && !(box && box.contains(e.target))) { e.stopPropagation(); e.preventDefault(); } }, true);
  // matikan menu bawaan WebView / pilih teks hanya pada judul
  document.addEventListener('contextmenu', function (e) { if (resolve(e.target) || (e.target.closest && e.target.closest('#kdBox'))) e.preventDefault(); }, true);
})();
