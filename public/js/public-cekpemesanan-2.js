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
  var DEMO_FALLBACK = false;                 /* true: bila API tidak tersedia tampilkan contoh; false untuk produksi */
  var HALAMAN_BAYAR = 'Pembayaran.html';    /* sesuaikan dengan halaman Anda */
  var MAKS = 5 * 1024 * 1024, TIPE = ['image/jpeg', 'image/png', 'image/webp'];
  var TAHAP = [['dibuat', 'Pemesanan Dibuat'], ['menunggu_pembayaran', 'Menunggu Pembayaran'], ['pembayaran_diverifikasi', 'Pembayaran Diverifikasi'], ['terjadwal', 'Terjadwal'],
    ['sesi_foto', 'Sesi Foto'], ['proses_editing', 'Proses Editing'], ['hasil_siap', 'Hasil Siap'], ['selesai', 'Selesai']];
  var BAYAR = { belum_dibayar: ['Belum Dibayar', 'bg-[#cfcfcf]'], menunggu_verifikasi: ['Menunggu Verifikasi', 'bg-[#ffe033]'], lunas: ['Lunas', 'bg-[#80ff80]'], ditolak: ['Ditolak', 'bg-[#ff8080]'] };
  var WARNA = { dibuat: '#f1f1f1', menunggu_pembayaran: '#fff0a0', pembayaran_diverifikasi: '#b8c8ff', terjadwal: '#ffc8f8', sesi_foto: '#ffdfc8', proses_editing: '#c8f8ff', hasil_siap: '#dcc8ff', selesai: '#c8ffc8' };
  var ik = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  var q = new URLSearchParams(location.search);
  var kode = String(q.get('kode') || '').trim().toUpperCase(), demo = false, data = null;

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function rp(n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); }
  function kt(k) { return k === 'foto' ? '/foto' : k === 'pcs' ? '/pcs' : ''; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function aman(u) { u = String(u || ''); return /^(https?:\/\/|blob:|\/(?!\/))/.test(u) ? u : ''; }
  function ukuran(b) { b = Number(b) || 0; return b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
  function baris(a, b) { return '<li class="flex items-center justify-between gap-3 rounded-lg border border-[#ddd] bg-white px-3 py-2 text-[13px] md:text-sm font-semibold"><span>' + a + '</span><span class="whitespace-nowrap">' + b + '</span></li>'; }
  var fmt = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function waktu(iso) {
    var d = new Date(iso); if (isNaN(d)) return esc(iso || '');
    var p = {}; fmt.formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return p.day + '/' + p.month + '/' + p.year + ', ' + p.hour + ':' + p.minute + ' WIB';
  }

  function demoBase() {
    return { kode: kode || 'SS-S399WF', status: 'menunggu_pembayaran', pembayaran: { status: 'belum_dibayar' }, nama: 'Risky Aditya Putra', tanggal: '2026-12-12', jam_mulai: '09:00',
      total: 106000, jumlah_foto: 3, latar: [],
      layanan: { nama: 'Self Studio', jenis_harga: 'tunggal', harga_tunggal: 70000,
        output_detail: [{ nama: '10 Soft File Hasil Foto + Editing' }, { nama: '1 HardFile (Cetak) Ukuran 4R' }, { nama: '1 Backround Foto (Bebas Pilih Warna)' }] },
      item: [{ grup: 'Cetak (Hardfile)', nama: '4 × 6', harga: 2500, ket: 'pcs', qty: 2 }, { grup: 'Cetak (Hardfile)', nama: '3R', harga: 6000, ket: 'pcs', qty: 1 },
        { grup: 'Editing', nama: 'Editing', harga: 5000, ket: 'foto', qty: 3 }, { grup: 'Background Foto', nama: 'Merah', harga: 10000, ket: '', qty: 1 }],
      file: [{ id: 'f1', nama: 'Photo 2026-09-05 18-42-31.png', ukuran: 2411724, url: URL.createObjectURL(new Blob(['Contoh file'], { type: 'text/plain' })) }],
      hasil: [],
      riwayat: [{ judul: 'Pemesanan Dibuat', waktu: '2026-12-10T14:00:00Z', oleh: 'Pelanggan/Sistem', keterangan: 'Pemesanan Dibuat Pelanggan' }] };
  }

  function demoOrder() {
    var o = demoBase();
    var dm = q.get('demo');
    if (dm === 'verifikasi') o.pembayaran = { status: 'menunggu_verifikasi' };
    if (dm === 'ditolak') o.pembayaran = { status: 'ditolak', catatan: 'Bukti pembayaran Anda tidak valid.' };
    if (dm !== 'selesai') return o;
    var png = { nama: 'Photo 2026-09-05 18-42-31.png', ukuran: 2411724, url: o.file[0].url };
    o.status = 'selesai'; o.pembayaran = { status: 'lunas' };
    o.hasil = [Object.assign({ id: 'h1' }, png), Object.assign({ id: 'h2' }, png), Object.assign({ id: 'h3' }, png)];
    o.riwayat = [['selesai', 'Selesai', '2026-12-11T04:35:00Z'], ['hasil_siap', 'Hasil Siap', '2026-12-11T04:30:00Z'], ['proses_editing', 'Proses Editing', '2026-12-11T04:00:00Z'],
      ['sesi_foto', 'Sesi Foto', '2026-12-11T03:00:00Z'], ['terjadwal', 'Terjadwal', '2026-12-10T14:15:00Z'], ['pembayaran_diverifikasi', 'Pembayaran Diverifikasi', '2026-12-10T14:15:00Z'],
      ['menunggu_pembayaran', 'Menunggu Pembayaran', '2026-12-10T14:10:00Z']].map(function (r) {
      return { status: r[0], judul: r[1], waktu: r[2], oleh: 'Anonimus', keterangan: 'Pemesanan Diperbarui Pegawai' };
    }).concat(o.riwayat);
    return o;
  }

  /* ---------- Render ---------- */
  function renderFiles() {
    var f = data.file || [], tutup = data.status === 'hasil_siap' || data.status === 'selesai';
    $('st-files').innerHTML = f.length ? f.map(function (x) {
      var u = aman(x.url);
      return '<li class="flex items-center justify-between gap-3 rounded-lg border border-[#ddd] bg-white px-3 py-2"><div class="min-w-0"><p class="m-0 break-words text-sm md:text-base">' + esc(x.nama) + '</p><p class="m-0 text-[10px] text-[#555]">' + ukuran(x.ukuran) + '</p></div>' +
        (tutup ? '' : '<div class="flex shrink-0 items-center gap-3">' +
          (u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" aria-label="Lihat ' + esc(x.nama) + '" class="grid h-8 w-8 place-items-center rounded"><svg ' + ik + ' class="h-5 w-5"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></a>' : '') +
          '<button type="button" data-del="' + esc(x.id) + '" aria-label="Hapus ' + esc(x.nama) + '" class="grid h-8 w-8 place-items-center rounded"><svg ' + ik + ' class="h-5 w-5"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/></svg></button></div>') + '</li>';
    }).join('') : '<li class="text-sm text-[#555]">Belum ada file pendukung.</li>';
  }
  function render(o) {
    data = o; kode = o.kode || kode;
    var L = o.layanan || {}, tu = L.jenis_harga === 'tunggal', pf = tu && L.keterangan_harga === 'foto', fq = o.jumlah_foto || 1;
    var tot = tu ? (Number(L.harga_tunggal) || 0) * (pf ? fq : 1) : 0, h = '';
    $('st-kode').textContent = kode; $('st-nama').textContent = o.nama || '-';
    var tg = String(o.tanggal || '').split('-');
    $('st-tgl').textContent = tg.length === 3 ? tg[2] + '/' + tg[1] + '/' + tg[0] : '-';
    var jm = String(o.jam_mulai || '').split(':'), jh = Number(jm[0]);
    $('st-jam').textContent = jm.length >= 2 ? pad(jh % 12 || 12) + ':' + jm[1] + ' ' + (jh >= 12 ? 'PM' : 'AM') : '-';
    $('st-ln').textContent = L.nama || '';
    $('st-lh').textContent = tu ? rp(L.harga_tunggal) + (pf ? '/foto' : '') : '';
    if (pf) h += baris('Jumlah foto yang diedit', rp(L.harga_tunggal) + '/foto x ' + fq);
    (L.output_detail || []).forEach(function (x) {
      var lt = (o.latar || []).filter(function (a) { return a.output === x.nama; })[0];
      h += baris(esc(x.nama) + (lt ? ' (' + esc(lt.pilihan) + ')' : ''), 'Free');
    });
    (o.item || []).forEach(function (it) {
      tot += it.harga * it.qty;
      h += baris(esc(it.nama) + (it.grup !== it.nama ? ' <small class="font-normal text-[#555]">· ' + esc(it.grup) + '</small>' : ''), rp(it.harga) + kt(it.ket) + (it.qty > 1 ? ' x ' + it.qty : ''));
    });
    $('st-rows').innerHTML = h;
    $('st-total').textContent = rp(typeof o.total === 'number' ? o.total : tot);

    var idx = TAHAP.map(function (t) { return t[0]; }).indexOf(o.status); if (idx < 0) idx = 0;
    var selesai = o.status === 'selesai';
    $('st-tahap').innerHTML = TAHAP.map(function (t, i) {
      var done = i < idx || selesai, now = i === idx && !selesai;
      var ic = done ? '<span class="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-black bg-[#00c800] text-white"><svg ' + ik + ' class="h-3 w-3" stroke-width="3.5"><path d="m5 12 4.5 4.5L19 7"/></svg></span>'
        : now ? '<span class="h-5 w-5 shrink-0 rounded-full border border-black bg-[#3b74ff]"></span>' : '<span class="h-5 w-5 shrink-0 rounded-full border-2 border-black bg-white"></span>';
      return '<li class="flex items-center gap-3 text-sm md:text-base"' + (now ? ' aria-current="step"' : '') + '>' + ic + '<span>' + t[1] + '</span><span class="sr-only">' + (done ? ', selesai' : now ? ', sedang berjalan' : ', belum') + '</span>' +
        (now ? '<span class="rounded-full bg-[#3b74ff] px-2 py-0.5 text-[10px] text-white" aria-hidden="true">Sedang Berjalan</span>' : '') + '</li>';
    }).join('');
    var pct = Math.round((selesai ? TAHAP.length : idx + 1) / TAHAP.length * 100);
    $('st-bar-isi').style.width = pct + '%'; $('st-bar').setAttribute('aria-valuenow', pct);

    var pb = (o.pembayaran && o.pembayaran.status) || 'belum_dibayar', info = BAYAR[pb] || BAYAR.belum_dibayar;
    $('st-pill').textContent = info[0]; $('st-pill').className = 'rounded-full px-3 py-0.5 text-xs font-semibold ' + info[1];
    var ketBayar = pb === 'ditolak' ? ((o.pembayaran && o.pembayaran.catatan) || 'Bukti pembayaran Anda tidak valid.') : '';
    $('st-pill-ket').textContent = ketBayar; $('st-pill-ket').hidden = !ketBayar;
    var perlu = pb === 'belum_dibayar' || pb === 'ditolak', url = HALAMAN_BAYAR + '?kode=' + encodeURIComponent(kode);
    $('st-bayar').hidden = !perlu; $('st-bayar').href = url;

    renderFiles();
    var tutup = o.status === 'hasil_siap' || o.status === 'selesai';
    $('st-upload-wrap').hidden = tutup; $('st-file-tutup').hidden = !tutup;
    var hs = o.hasil || [];
    $('st-hasil-kosong').hidden = hs.length > 0;
    $('st-hasil').innerHTML = hs.map(function (x) {
      var u = aman(x.url);
      return '<li class="flex items-center justify-between gap-3 rounded-lg border border-[#ddd] bg-white px-3 py-2"><div class="min-w-0"><p class="m-0 break-words text-sm md:text-base">' + esc(x.nama) + '</p><p class="m-0 text-[10px] text-[#555]">' + ukuran(x.ukuran) + '</p></div>' +
        (u ? '<a href="' + esc(u) + '" download aria-label="Unduh ' + esc(x.nama) + '" class="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#ffe100] px-3 py-1 text-xs font-semibold text-black no-underline hover:brightness-95"><svg ' + ik + ' class="h-4 w-4"><path d="M12 4v12m0 0-4-4m4 4 4-4M4 20h16"/></svg>Unduh</a>' : '') + '</li>';
    }).join('');
    $('st-riwayat').innerHTML = (o.riwayat || []).map(function (r) {
      var key = r.status || (TAHAP.filter(function (t) { return t[1].toLowerCase() === String(r.judul || '').toLowerCase(); })[0] || [''])[0];
      return '<li class="w-full break-words rounded px-3 py-2 text-xs" style="background:' + (WARNA[key] || '#f1f1f1') + '"><p class="m-0 font-semibold">' + esc(r.judul) + '</p><p class="m-0">' + waktu(r.waktu) + (r.oleh ? ', ' + esc(r.oleh) : '') + '</p>' + (r.keterangan ? '<p class="m-0">' + esc(r.keterangan) + '</p>' : '') + '</li>';
    }).join('');
    document.title = 'Status ' + kode + ' - Flamboyan Photo Studio';
    $('st-status').hidden = true; $('st-konten').hidden = false;
  }
  function gagal(pesan) {
    $('st-status').hidden = true; $('st-konten').hidden = true;
    $('st-error').innerHTML = pesan + ' <a href="HalamanPelanggan.html#cek-pemesanan" class="underline">Cek pemesanan</a> atau <a href="HalamanPelanggan.html#layanan" class="underline">buat pesanan baru</a>.';
    $('st-error').hidden = false;
  }

  /* ---------- Muat data ---------- */
  function ambil() {
    return fetch('/api/publik/pemesanan/' + encodeURIComponent(kode), { headers: { 'Accept': 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (r) { return r.data; });
  }
  function pakaiDemo() {
    demo = true; render(data || demoOrder());
    if (!document.getElementById('st-demo')) {
      var n = document.createElement('p'); n.id = 'st-demo';
      n.className = 'mb-3 rounded-lg bg-[#fff6b3] px-3 py-2 text-xs';
      n.textContent = 'Mode contoh: menampilkan data demo (coba ?demo=selesai, ?demo=verifikasi, atau ?demo=ditolak).';
      $('st-konten').before(n);
    }
  }
  if (!kode) {
    if (DEMO_FALLBACK) { kode = 'SS-S399WF'; pakaiDemo(); } else gagal('Kode pemesanan tidak ditemukan.');
  } else if (!/^[A-Z]{1,2}-[A-Z0-9]{6}$/.test(kode)) {
    gagal('Kode pemesanan tidak valid.');
  } else {
    ambil().then(function (d) { try { render(d); } catch (e) { console.error(e); gagal('Data pemesanan tidak lengkap.'); } },
      function (err) {
        if (DEMO_FALLBACK) pakaiDemo();
        else gagal(String(err.message) === '404' ? 'Pemesanan tidak ditemukan.' : 'Status pemesanan tidak dapat dimuat.');
      });
  }

  /* ---------- File pendukung ---------- */
  function pesanFile(t, galat) { var m = $('st-file-msg'); m.textContent = t; m.className = 'm-0 mt-1 min-h-4 text-xs ' + (galat ? 'text-[#c62828]' : 'text-[#1b6e2e]'); }
  $('st-file').addEventListener('change', function () { pesanFile('', false); this.removeAttribute('aria-invalid'); });
  $('st-upload').addEventListener('click', function () {
    var inp = $('st-file'), f = inp.files[0], p = '';
    if (!f) p = 'Pilih file terlebih dahulu.';
    else if (TIPE.indexOf(f.type) < 0) p = 'Format file harus JPG, PNG, atau WebP.';
    else if (f.size > MAKS) p = 'Ukuran file maksimal 5 MB.';
    if (p) { pesanFile(p, true); inp.setAttribute('aria-invalid', 'true'); inp.focus(); return; }
    var btn = this, lb = $('st-upload-l'); btn.disabled = true; lb.textContent = 'Mengunggah...';
    function selesai() { btn.disabled = false; lb.textContent = 'Unggah File'; }
    function berhasil(x) { data.file = (data.file || []).concat([x]); renderFiles(); inp.value = ''; pesanFile('File berhasil diunggah.', false); selesai(); }
    if (demo) { berhasil({ id: 'd' + Date.now(), nama: f.name, ukuran: f.size, url: URL.createObjectURL(f) }); return; }
    var fd = new FormData(); fd.append('file', f);
    fetch('/api/publik/pemesanan/' + encodeURIComponent(kode) + '/file', { method: 'POST', headers: { 'Accept': 'application/json' }, body: fd })
  .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) {
    if (!r.ok) throw new Error(d.error || Object.values(d.errors || {})[0] || 'gagal'); return d; }); })
  .then(function (r) { berhasil(r.data); }, function (e) { pesanFile(e.message || 'File gagal diunggah. Coba lagi.', true); selesai(); });
    });
  $('st-files').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-del]'); if (!b) return;
    var id = b.getAttribute('data-del'), x = (data.file || []).filter(function (a) { return String(a.id) === id; })[0];
    if (!x || !window.confirm('Hapus file "' + x.nama + '"?')) return;
    function hapus() { data.file = data.file.filter(function (a) { return String(a.id) !== id; }); renderFiles(); pesanFile('File dihapus.', false); }
    if (demo) { hapus(); return; }
    fetch('/api/publik/pemesanan/' + encodeURIComponent(kode) + '/file/' + encodeURIComponent(id), { method: 'DELETE', headers: { 'Accept': 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); hapus(); }, function () { pesanFile('File gagal dihapus. Coba lagi.', true); })
      .catch(function () { pesanFile('File gagal dihapus. Coba lagi.', true); });
  });
})();
