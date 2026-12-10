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
  var HALAMAN_BAYAR = 'Pembayaran.html';          /* sesuaikan dengan halaman Anda */
  var HALAMAN_STATUS = 'CekPemesanan.html';    /* sesuaikan dengan halaman Anda */
  var kode = String(new URLSearchParams(location.search).get('kode') || '').trim().toUpperCase();

  function gagal(pesan) {
    $('ku-konten').hidden = true;
    $('ku-error').innerHTML = pesan + ' <a href="HalamanPelanggan.html#cek-pemesanan" class="underline">Cek pemesanan</a> atau <a href="HalamanPelanggan.html#layanan" class="underline">buat pesanan baru</a>.';
    $('ku-error').hidden = false;
  }
  if (!kode) { gagal('Kode pemesanan tidak ditemukan.'); return; }
  if (!/^[A-Z]{1,2}-[A-Z0-9]{6}$/.test(kode)) { gagal('Kode pemesanan tidak valid.'); return; }
  $('ku-konten').hidden = true;

  fetch('/api/publik/pemesanan/' + encodeURIComponent(kode), { headers: { 'Accept': 'application/json' } })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, s: r.status, d: d }; }); })
    .then(function (r) {
      if (!r.ok) return gagal(r.s === 429 ? r.d.error : 'Kode pemesanan tidak ditemukan.');
      tampil(r.d.data.kode);
    }, function () { gagal('Tidak bisa terhubung ke server.'); });

  function tampil(k) {
    kode = k;
    $('ku-kode').textContent = k;
    $('ku-demo').hidden = true;
    $('ku-bayar').href = HALAMAN_BAYAR + '?kode=' + encodeURIComponent(k);
    $('ku-lihat').href = HALAMAN_STATUS + '?kode=' + encodeURIComponent(k);
    document.title = 'Pemesanan Berhasil ' + k + ' - Flamboyan Photo Studio';
    $('ku-konten').hidden = false;
    $('ku-judul').focus({ preventScroll: true });
  }

  /* ---------- Salin kode ---------- */
  var lb = $('ku-salin-l'), timer = null;
  function info(t) { lb.textContent = t; clearTimeout(timer); timer = setTimeout(function () { lb.textContent = 'Salin Kode'; }, 2500); }
  function pilihKode() { var r = document.createRange(); r.selectNodeContents($('ku-kode')); var sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(r); }
  $('ku-salin').addEventListener('click', function () {
    function ok() { info('Kode Tersalin'); }
    function manual() { pilihKode(); info('Tekan Ctrl+C untuk menyalin'); }
    if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(kode).then(ok, manual); return; }
    try { pilihKode(); if (document.execCommand('copy')) ok(); else manual(); } catch (e) { manual(); }
  });
})();
