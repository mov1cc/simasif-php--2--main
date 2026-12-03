(function () {
  /* ---------- Menu hamburger ---------- */
  var navToggle = document.getElementById('nav-toggle');
  var menu = document.getElementById('menu');
  function setMenu(buka) {
    menu.classList.toggle('hidden', !buka);
    navToggle.setAttribute('aria-expanded', buka ? 'true' : 'false');
    navToggle.setAttribute('aria-label', buka ? 'Tutup menu' : 'Buka menu');
  }
  navToggle.addEventListener('click', function () { setMenu(menu.classList.contains('hidden')); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !menu.classList.contains('hidden') && navToggle.offsetParent !== null) {
      setMenu(false); navToggle.focus();
    }
  });
  window.matchMedia('(min-width: 768px)').addEventListener('change', function (e) { if (e.matches) setMenu(false); });

  /* ---------- Footer "reveal": beri ruang setinggi footer ---------- */
  var footer = document.querySelector('footer');
  var main = document.querySelector('main');
  function sesuaikan() { main.style.marginBottom = footer.offsetHeight + 'px'; }
  sesuaikan();
  window.addEventListener('resize', sesuaikan);
  if ('ResizeObserver' in window) new ResizeObserver(sesuaikan).observe(footer);
})();

(function () {
  var $ = function (i) { return document.getElementById(i); };
  var DEMO_FALLBACK = false;                       /* true: bila API tidak tersedia tampilkan contoh; false untuk produksi */
  var HALAMAN_STATUS = 'StatusPemesanan.html';    /* sesuaikan dengan halaman Anda */
  var REKENING = { bank: 'BCA', nomor: '1234567890', atas_nama: 'Studio Flamboyan', qr: '' };  /* cadangan bila API tidak mengirim data rekening */
  var MAKS = 5 * 1024 * 1024, TIPE = ['image/jpeg', 'image/png', 'image/webp'];
  var q = new URLSearchParams(location.search);
  var kode = String(q.get('kode') || '').trim().toUpperCase(), demo = false, rek = REKENING;

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function rp(n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); }
  function kt(k) { return k === 'foto' ? '/foto' : k === 'pcs' ? '/pcs' : ''; }
  function baris(a, b) { return '<li class="flex items-center justify-between gap-3 rounded-lg border border-[#ddd] bg-white px-3 py-2 text-[13px] md:text-sm font-semibold"><span>' + a + '</span><span class="whitespace-nowrap">' + b + '</span></li>'; }
  function salin(teks, ok, manual) {
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(teks).then(ok, manual); else manual();
  }

  function demoOrder() {
    return { kode: kode || 'SF-FMT6RQ', status: 'menunggu_pembayaran', total: 106000, jumlah_foto: 3,
      layanan: { nama: 'Self Studio', jenis_harga: 'tunggal', harga_tunggal: 70000,
        output_detail: [{ nama: '10 Soft File Hasil Foto + Editing' }, { nama: '1 HardFile (Cetak) Ukuran 4R' }, { nama: '1 Backround Foto (Bebas Pilih Warna)' }] },
      latar: [],
      item: [{ grup: 'Cetak (Hardfile)', nama: '4 × 6', harga: 2500, ket: 'pcs', qty: 2 }, { grup: 'Cetak (Hardfile)', nama: '3R', harga: 6000, ket: 'pcs', qty: 1 },
        { grup: 'Editing', nama: 'Editing', harga: 5000, ket: 'foto', qty: 3 }, { grup: 'Background Foto', nama: 'Merah', harga: 10000, ket: '', qty: 1 }] };
  }
  function qrContoh() {
    var r = '', n = 29, i, j, seed = 7;
    function f(x, y) { return '<rect x="' + x + '" y="' + y + '" width="7" height="7"/><rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="5" height="5" fill="#fff"/><rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="3" height="3"/>'; }
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      if ((i < 8 && j < 8) || (i < 8 && j > 20) || (i > 20 && j < 8)) continue;
      seed = (seed * 9301 + 49297) % 233280; if (seed / 233280 > 0.52) r += '<rect x="' + j + '" y="' + i + '" width="1" height="1"/>';
    }
    return '<svg viewBox="0 0 29 29" class="h-full w-full" aria-hidden="true" shape-rendering="crispEdges">' + f(0, 0) + f(22, 0) + f(0, 22) + r + '</svg>';
  }

  function init(o) {
    var L = o.layanan || {}, tu = L.jenis_harga === 'tunggal', pf = tu && L.keterangan_harga === 'foto', fq = o.jumlah_foto || 1;
    var tot = tu ? (Number(L.harga_tunggal) || 0) * (pf ? fq : 1) : 0, h = '';
    kode = o.kode || kode;
    $('pb-kode').textContent = kode; $('pb-kode2').textContent = kode;
    $('pb-ln').textContent = L.nama || '';
    $('pb-lh').textContent = tu ? rp(L.harga_tunggal) + (pf ? '/foto' : '') : '';
    if (pf) h += baris('Jumlah foto yang diedit', rp(L.harga_tunggal) + '/foto x ' + fq);
    (L.output_detail || []).forEach(function (x) {
      var lt = (o.latar || []).filter(function (a) { return a.output === x.nama; })[0];
      h += baris(esc(x.nama) + (lt ? ' (' + esc(lt.pilihan) + ')' : ''), 'Free');
    });
    (o.item || []).forEach(function (it) {
      tot += it.harga * it.qty;
      h += baris(esc(it.nama) + (it.grup !== it.nama ? ' <small class="font-normal text-[#555]">· ' + esc(it.grup) + '</small>' : ''), rp(it.harga) + kt(it.ket) + (it.qty > 1 ? ' x ' + it.qty : ''));
    });
    $('pb-rows').innerHTML = h;
    $('pb-total').textContent = rp(typeof o.total === 'number' ? o.total : tot);

    rek = o.rekening || REKENING;
    $('pb-rek').textContent = rek.bank + ' - ' + rek.nomor;
    $('pb-an').textContent = 'a.n. ' + rek.atas_nama;
    if (rek.qr) $('pb-qr').innerHTML = '<img src="' + esc(rek.qr) + '" alt="Kode QR pembayaran" class="h-full w-full object-contain">';
    else if (demo) $('pb-qr').innerHTML = qrContoh();
    else $('pb-qr').hidden = true;

    $('pb-kembali').href = HALAMAN_STATUS + '?kode=' + encodeURIComponent(kode);
    $('sk-status').href = $('pb-kembali').href;
    document.title = 'Pembayaran ' + kode + ' - Flamboyan Photo Studio';
    if (demo) {
      var n = document.createElement('p');
      n.className = 'mb-3 rounded-lg bg-[#fff6b3] px-3 py-2 text-xs';
      n.textContent = 'Mode contoh: menampilkan data demo.';
      $('pb-konten').before(n);
    }
    if (o.bisa_bayar === false) {
  $('pb-form').hidden = true; $('pb-kirim').hidden = true;
  var inf = document.createElement('p');
  inf.className = 'mt-4 rounded-lg bg-[#e4ebff] px-3 py-3 text-sm';
  inf.textContent = o.bayar === 'Lunas' ? 'Pembayaran pesanan ini sudah diverifikasi.' : 'Pesanan ini sudah melewati tahap pembayaran.';
  $('pb-kembali').before(inf);
} else if (o.bayar === 'Ditolak' && o.alasan) {
  var no = document.createElement('p');
  no.className = 'mb-3 rounded-lg bg-[#ffd9d9] px-3 py-2 text-sm';
  no.textContent = 'Pembayaran sebelumnya ditolak: ' + o.alasan + '. Silakan kirim ulang.';
  $('pb-konten').before(no);
}
    $('pb-status').hidden = true; $('pb-konten').hidden = false;
  }

  function gagal(pesan) {
    $('pb-status').hidden = true;
    $('pb-error').innerHTML = pesan + ' <a href="HalamanPelanggan.html#cek-pemesanan" class="underline">Cek pemesanan</a> atau <a href="HalamanPelanggan.html#layanan" class="underline">buat pesanan baru</a>.';
    $('pb-error').hidden = false;
  }

  /* ---------- Metode & salin rekening ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('input[name="metode"]'), function (r) {
    r.addEventListener('change', function () {
      var t = document.querySelector('input[name="metode"]:checked').value === 'transfer';
      $('pb-transfer').hidden = !t; $('pb-tunai').hidden = t; $('e-kirim').textContent = '';
    });
  });
  var tmr = null;
  $('pb-salin').addEventListener('click', function () {
    var lb = $('pb-salin-l');
    function info(t) { lb.textContent = t; clearTimeout(tmr); tmr = setTimeout(function () { lb.textContent = 'Salin Nomor Rekening'; }, 2500); }
    salin(rek.nomor, function () { info('Nomor Tersalin'); }, function () { info('Salin manual: ' + rek.nomor); });
  });

  /* ---------- Kirim pembayaran ---------- */
  function sukses(metode) {
    $('pb-konten').hidden = true; $('pb-sukses').hidden = false; $('sk-demo').hidden = !demo;
    $('sk-teks').textContent = metode === 'transfer'
      ? 'Bukti pembayaran untuk pesanan ' + kode + ' sudah kami terima dan menunggu pengecekan dari pihak studio. Pantau perkembangannya melalui status pemesanan.'
      : 'Pilihan bayar langsung di studio untuk pesanan ' + kode + ' sudah tercatat. Sebutkan kode pemesanan kepada petugas saat membayar.';
    window.scrollTo(0, 0); $('sk-judul').focus();
  }
  $('pb-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var metode = document.querySelector('input[name="metode"]:checked').value, f = $('bukti').files[0], pesan = '';
    $('e-kirim').textContent = '';
    if (metode === 'transfer') {
      if (!f) pesan = 'Bukti transfer wajib diunggah.';
      else if (TIPE.indexOf(f.type) < 0) pesan = 'Format file harus JPG, PNG, atau WebP';
      else if (f.size > MAKS) pesan = 'Ukuran file maksimal 5 MB.';
      $('e-bukti').textContent = pesan;
      if (pesan) { $('bukti').setAttribute('aria-invalid', 'true'); $('bukti').focus(); return; }
      $('bukti').removeAttribute('aria-invalid');
    }
    var btn = $('pb-kirim'), lb = $('pb-kirim-l');
    btn.disabled = true; lb.textContent = 'Mengirim...';
    function selesai() { btn.disabled = false; lb.textContent = 'Kirim Pembayaran'; }
    if (demo) { setTimeout(function () { selesai(); sukses(metode); }, 600); return; }
    var fd = new FormData();
    fd.append('metode', metode);
    if (metode === 'transfer') { fd.append('bukti', f); fd.append('referensi', $('ref').value.trim()); }
    fetch('/api/publik/pemesanan/' + encodeURIComponent(kode) + '/pembayaran', { method: 'POST', headers: { 'Accept': 'application/json' }, body: fd })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function () { selesai(); sukses(metode); })
      .catch(function () { selesai(); $('e-kirim').textContent = 'Pembayaran gagal dikirim. Periksa koneksi dan file Anda, lalu coba lagi.'; });
  });
  $('bukti').addEventListener('change', function () { $('e-bukti').textContent = ''; this.removeAttribute('aria-invalid'); });

   /* ---------- Mulai ---------- */
  function pakaiDemo() { demo = true; init(demoOrder()); }
  if (!kode) {
    if (DEMO_FALLBACK) { kode = 'SF-FMT6RQ'; pakaiDemo(); } else gagal('Kode pemesanan tidak ditemukan.');
  } else if (!/^[A-Z]{1,2}-[A-Z0-9]{6}$/.test(kode)) {
    gagal('Kode pemesanan tidak valid.');
  } else {
    fetch('/api/publik/pemesanan/' + encodeURIComponent(kode) + '/pembayaran', { headers: { 'Accept': 'application/json' } })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, s: r.status, d: d }; });
      })
      .then(function (r) {
        if (!r.ok) return gagal(r.s === 429 ? r.d.error : 'Kode pemesanan tidak ditemukan.');
        init(r.d.data);
      }, function () { gagal('Tidak bisa terhubung ke server.'); });
  }
})();
