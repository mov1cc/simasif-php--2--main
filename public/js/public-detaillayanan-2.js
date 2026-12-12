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
  var $ = function (id) { return document.getElementById(id); };
  var status = $('dl-status');

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function rp(n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); }
  function ket(k) {
  k = String(k == null ? '' : k).toLowerCase().trim().replace(/^\/|^per\s+/, '');
  return k === 'foto' ? '/foto' : k === 'pcs' ? '/pcs' : '';
  }
  function satuan(d) { return d ? d.nilai + ' ' + String(d.satuan).toLowerCase() : '-'; }
  function baris(a, b) {
    return '<li class="baris"><span>' + esc(a) + '</span><span class="whitespace-nowrap">' + (b || '') + '</span></li>';
  }


  /* ===== MODE CONTOH =====
     true  : jika ?id= kosong / API tidak tersedia, tampilkan data contoh di bawah.
     false : tampilkan pesan error (untuk produksi). */
  var DEMO_FALLBACK = false;
  function svgFoto(w) { return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="520"><rect width="900" height="520" fill="' + w + '"/></svg>'); }
  var DEMO = {
    id: 'demo', nama: 'Self Studio', jenis_harga: 'tunggal', harga_tunggal: 70000, keterangan_harga: '',
    durasi: { nilai: 30, satuan: 'Menit' }, estimasi_hasil: { nilai: 1, satuan: 'Hari' }, maks_orang: 7,
    deskripsi: 'Sesi foto mandiri di studio dengan pencahayaan profesional. Cocok untuk pas foto, foto profil, maupun foto bersama teman.',
    galeri: [{ url: svgFoto('#4b82ff'), caption: 'Contoh foto 1' }, { url: svgFoto('#ffe100'), caption: 'Contoh foto 2' }, { url: svgFoto('#f58cff'), caption: 'Contoh foto 3' }],
    output_detail: [{ nama: '10 Soft File Hasil Foto + Editing', tipe: 'tetap' }, { nama: '1 HardFile (Cetak) Ukuran 4R', tipe: 'tetap' }, { nama: '1 Warna Backround Foto (Bebas Pilih Warna)', tipe: 'tetap' }],
    addons: [
      { nama: 'Cetak (Hardfile)', jenis_harga: 'pilihan', pilihan_harga: [
        { nama: '4 × 6', harga: 2500, keterangan: 'pcs' }, { nama: '3 × 4 / 3 × 3 / 2 × 3', harga: 2000, keterangan: 'pcs' },
        { nama: '2R', harga: 4000, keterangan: 'pcs' }, { nama: '3R', harga: 6000, keterangan: 'pcs' }, { nama: '4R', harga: 8000, keterangan: 'pcs' },
        { nama: '5R', harga: 10000, keterangan: 'pcs' }, { nama: '10R / Rs', harga: 20000, keterangan: 'pcs' },
        { nama: '12R / Rs', harga: 50000, keterangan: 'pcs' }, { nama: '16Rs', harga: 130000, keterangan: 'pcs' }] },
      { nama: 'Editing', jenis_harga: 'tunggal', harga_tunggal: 5000, keterangan_harga: 'foto' },
      { nama: 'Background Foto', jenis_harga: 'pilihan', pilihan_harga: [
        { nama: 'Merah', harga: 10000 }, { nama: 'Biru', harga: 10000 }, { nama: 'Krem', harga: 10000 }, { nama: 'Abu - abu', harga: 10000 }] }
    ]
  };
  var DEMO_PILIHAN = {
    id: 'demo-pilihan', nama: 'Cetak Kilat', jenis_harga: 'pilihan', keterangan_harga: 'pcs',
    durasi: null, estimasi_hasil: { nilai: 30, satuan: 'Menit' }, maks_orang: null,
    deskripsi: 'Cetak foto cepat, hasil jadi dalam hitungan menit. Bebas pilih ukuran sesuai kebutuhan Anda.',
    galeri: [{ url: svgFoto('#ffe100'), caption: 'Contoh cetak 1' }, { url: svgFoto('#4b82ff'), caption: 'Contoh cetak 2' }],
    output_detail: [{ nama: 'Soft File Foto Hasil Editing', tipe: 'tetap' }, { nama: 'HardFile (Cetak) Bebas Pilih Ukuran', tipe: 'tetap' }],
    harga_pilihan: [{ nama: 'Cetak (Hardfile)', pilihan: [
      { nama: '4 × 6', harga: 2500 }, { nama: '3 × 4 / 3 × 3 / 2 × 3', harga: 2000 }, { nama: '2R', harga: 4000 },
      { nama: '3R', harga: 6000 }, { nama: '4R', harga: 8000 }, { nama: '5R', harga: 10000 },
      { nama: '10R / Rs', harga: 20000 }, { nama: '12R / Rs', harga: 50000 }, { nama: '16Rs', harga: 130000 }] }],
    addons: [
      { nama: 'Editing', jenis_harga: 'tunggal', harga_tunggal: 15000, keterangan_harga: 'foto' },
      { nama: 'Scan Foto', jenis_harga: 'tunggal', harga_tunggal: 2000, keterangan_harga: 'foto' },
      { nama: 'Background Foto', jenis_harga: 'pilihan', pilihan_harga: [
        { nama: 'Merah', harga: 5000 }, { nama: 'Biru', harga: 5000 }, { nama: 'Putih', harga: 5000 },
        { nama: 'Hitam Putih', harga: 5000 }, { nama: 'Custom', harga: 5000 }] }
    ]
  };
  function pakaiDemo(alasan) {
    var dm = new URLSearchParams(location.search).get('demo') === 'pilihan' ? DEMO_PILIHAN : DEMO;
    id = dm.id;
    render(dm);
    var n = document.createElement('p');
    n.className = 'mb-3 rounded-lg bg-[#fff6b3] px-3 py-2 text-xs text-black';
    n.textContent = 'Mode contoh: ' + alasan + ' Menampilkan data demo (tambahkan ?demo=pilihan untuk contoh layanan berharga pilihan).';
    $('dl-konten').before(n);
  }

  var id = new URLSearchParams(location.search).get('id');
  if (!id && !DEMO_FALLBACK) {
    status.textContent = 'Layanan tidak dipilih. Kembali ke daftar layanan untuk memilih.';
    $('dl-pesan').hidden = true;
    $('dl-aksi').hidden = false;
    return;
  }

  /* ---------- Galeri (scroll-snap + titik penanda) ---------- */
  function renderGaleri(l) {
    var foto = (l.galeri || []).map(function (g) { return { url: g.url, alt: g.caption || l.nama }; });
    if (!foto.length && l.cover) foto = [{ url: l.cover, alt: 'Foto layanan ' + l.nama }];
    var box = $('dl-galeri'), dots = $('dl-dots');
    if (!foto.length) { box.setAttribute('aria-hidden', 'true'); box.removeAttribute('tabindex'); return; }

    box.innerHTML = foto.map(function (f) {
      return '<img src="' + esc(f.url) + '" alt="' + esc(f.alt) + '" loading="lazy" class="w-full h-full shrink-0 snap-center object-cover">';
    }).join('');
    if (foto.length < 2) return;

    dots.innerHTML = foto.map(function (_, i) {
      return '<button type="button" data-i="' + i + '" aria-label="Foto ' + (i + 1) + '" class="h-2.5 w-2.5 rounded-full bg-white/60 aria-[current=true]:bg-white shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"></button>';
    }).join('');
    var tombol = dots.querySelectorAll('button');
    function tandai() {
      var i = Math.round(box.scrollLeft / box.clientWidth);
      tombol.forEach(function (b, k) { b.setAttribute('aria-current', k === i ? 'true' : 'false'); });
    }
    box.addEventListener('scroll', tandai, { passive: true });
    dots.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b) box.scrollTo({ left: box.clientWidth * Number(b.getAttribute('data-i')), behavior: 'smooth' });
    });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') box.scrollBy({ left: box.clientWidth, behavior: 'smooth' });
      if (e.key === 'ArrowLeft') box.scrollBy({ left: -box.clientWidth, behavior: 'smooth' });
    });
    tandai();
  }

  /* ---------- Harga utama ---------- */
  function hargaUtama(l) {
  if (l.jenis_harga === 'tunggal') return rp(l.harga_tunggal) + ket(l.keterangan_harga);
  var min = null;
  (l.harga_pilihan || []).forEach(function (g) {
    (g.pilihan || []).forEach(function (p) {
      var h = Number(p.harga);
      if (min === null || h < min.h) {
        min = { h: h, k: p.keterangan || g.keterangan_harga || l.keterangan_harga };
      }
    });
  });
  return min ? 'Mulai ' + rp(min.h) + ket(min.k) : '-';
}

  /* ---------- Add-on (akordeon) ---------- */
  var chevron = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4 shrink-0 transition-transform group-aria-expanded:rotate-180 motion-reduce:transition-none" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  var kelasHead = 'flex w-full items-center justify-between gap-3 rounded-lg bg-[#3b74ff] px-3 py-2 text-left text-[13px] font-semibold text-white';

  function renderAddons(list, tid, wid, pre) {
    if (!list || !list.length) return;
    $(tid).innerHTML = list.map(function (a, i) {
      if (a.jenis_harga === 'tunggal') {
        return '<div class="' + kelasHead + '"><span>' + esc(a.nama) + '</span><span class="whitespace-nowrap">' + rp(a.harga_tunggal) + ket(a.keterangan_harga) + '</span></div>';
      }
      var isi = (a.pilihan_harga || []).map(function (p) { return baris(p.nama, rp(p.harga) + ket(p.keterangan)); }).join('');
      return '<div><button type="button" class="group ' + kelasHead + ' focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1a1a1a]" aria-expanded="true" aria-controls="' + pre + i + '"><span>' + esc(a.nama) + '</span>' + chevron + '</button>' +
        '<ul id="' + pre + i + '" class="list-none m-0 mt-2 p-0 space-y-2">' + isi + '</ul></div>';
    }).join('');
    $(wid).hidden = false;
  }
  ['dl-addon', 'dl-hargalist'].forEach(function (cid) { $(cid).addEventListener('click', function (e) {
    var b = e.target.closest('button[aria-controls]');
    if (!b) return;
    var buka = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', buka ? 'true' : 'false');
    document.getElementById(b.getAttribute('aria-controls')).hidden = !buka;
  }); });

  /* ---------- Harga Layanan (khusus jenis_harga = 'pilihan') ---------- */
  function renderHarga(l) {
  if (l.jenis_harga === 'tunggal') return;
  var grup = (l.harga_pilihan || []).map(function (g) {
    return { nama: g.nama, jenis_harga: 'pilihan', pilihan_harga: (g.pilihan || []).map(function (p) {
      return { nama: p.nama, harga: p.harga, keterangan: p.keterangan || g.keterangan_harga || l.keterangan_harga };
    }) };
  });
  renderAddons(grup, 'dl-hargalist', 'dl-harga-wrap', 'hp-');
  }

  /* ---------- Render halaman ---------- */
  function render(l) {
    document.title = l.nama + ' - Flamboyan Photo Studio';
    $('dl-nama').textContent = l.nama;
    $('dl-harga').textContent = hargaUtama(l);
    $('dl-durasi').textContent = 'Durasi : ' + satuan(l.durasi);
    $('dl-estimasi').textContent = 'Estimasi Hasil : ' + satuan(l.estimasi_hasil);
    $('dl-maks').textContent = 'Maks. ' + (l.maks_orang || '-') + ' orang';
    if (l.deskripsi) { $('dl-deskripsi').textContent = l.deskripsi; $('dl-deskripsi').hidden = false; }

    $('dl-output').innerHTML = (l.output_detail || []).map(function (o) {
      return baris(o.nama, o.tipe === 'pilihan' && o.sub_pilihan ? esc(o.sub_pilihan.join(', ')) : '');
    }).join('');

    renderGaleri(l);
    renderHarga(l);
    renderAddons(l.addons, 'dl-addon', 'dl-addon-wrap', 'ad-');

    $('dl-pesan').href = 'PemesananPelanggan.html?layanan=' + encodeURIComponent(id);
    $('dl-pesan').setAttribute('aria-label', 'Pesan ' + l.nama);

    status.hidden = true;
    $('dl-konten').hidden = false;
    $('dl-aksi').hidden = false;
  }

  if (!id) {
    status.textContent = 'Layanan tidak dipilih. Kembali ke daftar layanan untuk memilih.';
    return;
  }

  var control = ('AbortController' in window) ? new AbortController() : null;
  var timeout = control ? setTimeout(function () { control.abort(); }, 15000) : null;

  fetch('/api/publik/layanan/' + encodeURIComponent(id) + '?v=' + Date.now(), {
    headers: { 'Accept': 'application/json' },
    cache: 'no-store',
    signal: control ? control.signal : undefined
  })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      clearTimeout(timeout);
      if (!d || !d.data) throw new Error('invalid');
      try { render(d.data); }
      catch (err) { console.error(err); status.textContent = 'Data layanan tidak lengkap.'; }
    })
    .catch(function (err) {
      clearTimeout(timeout);
      if (DEMO_FALLBACK) return pakaiDemo('API tidak dapat dijangkau (' + err.message + ').');
      status.textContent = err.name === 'AbortError'
        ? 'Permintaan detail layanan terlalu lama. Silakan muat ulang halaman.'
        : String(err.message) === '404'
          ? 'Layanan tidak ditemukan.'
          : String(err.message) === 'invalid'
            ? 'Respons detail layanan tidak valid.'
            : 'Detail layanan tidak dapat dimuat. Coba muat ulang halaman.';
    });
})();
