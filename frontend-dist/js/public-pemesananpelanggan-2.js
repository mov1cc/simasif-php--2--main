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
  var DEMO_FALLBACK = true;          /* true: pakai data contoh bila API tidak tersedia; false untuk produksi */
  var BUKA = 480, TUTUP = 1080;      /* jam operasional 08:00 - 18:00, dalam menit */
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Ming'];
  var q = new URLSearchParams(location.search);
  var form = $('pm-form'), status = $('pm-status');
  var L = null, layananId = '', demo = false, OPS = {}, sel = {}, fotoQty = 1, perluJadwal = true;
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var view = new Date(today.getFullYear(), today.getMonth(), 1), pilihTgl = '', jadwal = {}, adaJadwal = true;

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function rp(n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); }
  function kt(k) { return k === 'foto' ? '/foto' : k === 'pcs' ? '/pcs' : ''; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function mnt(t) { var p = t.split(':'); return Number(p[0]) * 60 + Number(p[1]); }
  function hhmm(m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
  function durTeks(m) { var j = Math.floor(m / 60), s = m % 60; return (j ? j + ' jam' : '') + (j && s ? ' ' : '') + (s ? s + ' menit' : ''); }
  function durasiMenit() { var d = L.durasi; if (!d || !d.nilai) return 30; return /^jam/i.test(d.satuan) ? d.nilai * 60 : d.nilai; }
  /* true bila halaman ini dibuka dari DetailLayanan.html */
function dariDetail() {
  try {
    if (!document.referrer) return false;
    var u = new URL(document.referrer);
    return u.origin === location.origin && /\/DetailLayanan\.html$/i.test(u.pathname);
  } catch (e) { return false; }
}

  /* ---------- Data contoh ---------- */
  var CETAK = [{ nama: '4 × 6', harga: 2500 }, { nama: '3 × 4 / 3 × 3 / 2 × 3', harga: 2000 }, { nama: '2R', harga: 4000 }, { nama: '3R', harga: 6000 }, { nama: '4R', harga: 8000 }, { nama: '5R', harga: 10000 }, { nama: '10R / Rs', harga: 20000 }, { nama: '12R / Rs', harga: 50000 }, { nama: '16Rs', harga: 130000 }];
  var DEMO = {
    id: 'demo', nama: 'Self Studio', jenis_harga: 'tunggal', harga_tunggal: 70000, durasi: { nilai: 30, satuan: 'Menit' },
    output_detail: [{ nama: '10 Soft File Hasil Foto + Editing', tipe: 'tetap' }, { nama: '1 HardFile (Cetak) Ukuran 4R', tipe: 'tetap' },
      { nama: 'Background Foto', tipe: 'pilihan', sub_pilihan: ['Merah', 'Biru', 'Krem', 'Abu - abu'] }],
    addons: [
      { nama: 'Cetak (Hardfile)', jenis_harga: 'pilihan', pilihan_harga: CETAK.map(function (c) { return { nama: c.nama, harga: c.harga, keterangan: 'pcs' }; }) },
      { nama: 'Editing', jenis_harga: 'tunggal', harga_tunggal: 5000, keterangan_harga: 'foto' },
      { nama: 'Background Foto', jenis_harga: 'pilihan', pilihan_harga: [{ nama: 'Merah', harga: 10000 }, { nama: 'Biru', harga: 10000 }, { nama: 'Krem', harga: 10000 }, { nama: 'Abu - abu', harga: 10000 }] }]
  };
  var DEMO_P = {
    id: 'demo-pilihan', nama: 'Cetak Kilat', jenis_harga: 'pilihan', keterangan_harga: 'pcs', durasi: null,
    output_detail: [{ nama: 'Soft File Foto Hasil Editing', tipe: 'tetap' }, { nama: 'HardFile (Cetak) Bebas Pilih Ukuran', tipe: 'tetap' }],
    harga_pilihan: [{ nama: 'Cetak (Hardfile)', pilihan: CETAK }],
    addons: [{ nama: 'Editing', jenis_harga: 'tunggal', harga_tunggal: 15000, keterangan_harga: 'foto' }, { nama: 'Scan Foto', jenis_harga: 'tunggal', harga_tunggal: 2000, keterangan_harga: 'foto' },
      { nama: 'Background Foto', jenis_harga: 'pilihan', pilihan_harga: [{ nama: 'Merah', harga: 5000 }, { nama: 'Biru', harga: 5000 }, { nama: 'Putih', harga: 5000 }, { nama: 'Hitam Putih', harga: 5000 }, { nama: 'Custom', harga: 5000 }] }]
  };
  var DEMO_F = {
    id: 'demo-foto', nama: 'Edit Foto', jenis_harga: 'tunggal', harga_tunggal: 5000, keterangan_harga: 'foto', durasi: null,
    output_detail: [{ nama: 'Soft File Foto Hasil Editing', tipe: 'tetap' }], addons: []
  };
  function demoPilih() { var m = q.get('demo'); return m === 'pilihan' ? DEMO_P : m === 'foto' ? DEMO_F : DEMO; }
  function demoJadwal(s) {
    var out = [];
    for (var i = 0; i < 42; i++) {
      var d = new Date(s); d.setDate(s.getDate() + i);
      if (d < today || d.getDate() % 3 === 0) continue;
      [['09:00', '09:30', 'Risky', 'Self Studio', 'menunggu'], ['09:30', '10:00', 'Shiva', 'Family Studio', 'dibayar'], ['10:00', '10:30', 'Zaidan', 'Self Studio', 'selesai'], ['13:00', '13:30', 'Andi', 'Pasfoto', 'menunggu'], ['15:00', '15:30', 'Putri', 'Self Studio', 'dibayar'], ['15:30', '16:00', 'Laila', 'Self Studio', 'menunggu']].forEach(function (b) {
        out.push({ tanggal: ymd(d), mulai: b[0], selesai: b[1], nama: b[2], layanan: b[3], status: b[4] });
      });
    }
    return out;
  }
  function kodeDemo() { var c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', k = 'SF-'; for (var i = 0; i < 7; i++) k += c.charAt(Math.floor(Math.random() * c.length)); return k; }

  var chev = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4 shrink-0 transition-transform group-aria-expanded:rotate-180 motion-reduce:transition-none" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  /* ---------- Muat layanan ---------- */
  function pakai(d, alasan) {
    demo = true; init(d);
    var n = document.createElement('p');
    n.className = 'mb-3 rounded-lg bg-[#fff6b3] px-3 py-2 text-xs';
    n.textContent = 'Mode contoh: ' + alasan + ' Menampilkan data demo (coba ?demo=pilihan atau ?demo=foto untuk jenis layanan lain).';
    form.before(n);
  }
  var idQ = q.get('layanan');
  if (!idQ) {
    if (DEMO_FALLBACK) pakai(demoPilih(), 'alamat tidak memiliki ?layanan=.');
    else status.textContent = 'Layanan belum dipilih.';
  } else {
    fetch('/api/publik/layanan/' + encodeURIComponent(idQ), { headers: { 'Accept': 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { try { init(d.data); } catch (e) { console.error(e); status.textContent = 'Data layanan tidak lengkap.'; } },
        function (err) {
          if (DEMO_FALLBACK) pakai(demoPilih(), 'API tidak dapat dijangkau (' + err.message + ').');
          else status.textContent = String(err.message) === '404' ? 'Layanan tidak ditemukan.' : 'Form tidak dapat dimuat. Coba muat ulang halaman.';
        });
  }

  /* ---------- Render pilihan ---------- */
  function grupHtml(list, pre) {
    return list.map(function (g, gi) {
      var rows = g.opsi.map(function (p, pi) {
        var k = pre + gi + '-' + pi;
        OPS[k] = {
  grup: g.nama,
  nama: p.nama,
  harga: Number(p.harga) || 0,
  ket: p.ket || '',
  aid: g.id
};
        return '<label class="baris cursor-pointer"><span>' + esc(p.nama) + '</span><span class="flex items-center gap-3"><span class="font-normal">' + rp(p.harga) + kt(p.ket) + '</span><input type="checkbox" class="cek" data-k="' + k + '" aria-label="Pilih ' + esc(p.nama) + '"></span></label>';
      }).join('');
      if (g.tunggal) {
        var p0 = g.opsi[0];
        return '<label class="head cursor-pointer"><span>' + esc(g.nama) + '</span><span class="flex items-center gap-3"><span>' + rp(p0.harga) + kt(p0.ket) + '</span><input type="checkbox" class="cek" data-k="' + pre + gi + '-0" aria-label="Pilih ' + esc(g.nama) + '"></span></label>';
      }
      return '<div><button type="button" class="head group" aria-expanded="true" aria-controls="' + pre + gi + '"><span>' + esc(g.nama) + '</span>' + chev + '</button><div id="' + pre + gi + '" class="mt-2 space-y-2">' + rows + '</div></div>';
    }).join('');
  }

  function ukuranHtml(list, pre) {
    return list.map(function (g, gi) {
      var rows = g.opsi.map(function (p, pi) {
        var k = pre + gi + '-' + pi;
        OPS[k] = { grup: g.nama, nama: p.nama, harga: Number(p.harga) || 0, ket: p.ket || '' };
        return '<li class="flex items-center gap-2"><div class="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-[13px] font-semibold shadow-[0_1px_4px_rgba(0,0,0,.3)]"><span>' + esc(p.nama) + '</span><span class="whitespace-nowrap">' + rp(p.harga) + kt(p.ket) + '</span></div>' +
          '<button type="button" class="qd" data-u="-1" data-k="' + k + '" aria-label="Kurangi ' + esc(p.nama) + '" disabled>&minus;</button>' +
          '<span class="grid h-9 w-12 shrink-0 place-items-center rounded-xl border border-black bg-white text-base font-semibold"><span class="sr-only">Jumlah ' + esc(p.nama) + ': </span><b data-uq="' + k + '">0</b></span>' +
          '<button type="button" class="qd" data-u="1" data-k="' + k + '" aria-label="Tambah ' + esc(p.nama) + '">+</button></li>';
      }).join('');
      return '<div><div class="head">' + (list.length === 1 ? 'Pilih Ukuran' : esc(g.nama)) + '</div><ul class="list-none m-0 mt-2 space-y-2 p-0">' + rows + '</ul></div>';
    }).join('');
  }

    /* ---------- Pulihkan draft (dari tombol "Edit Pesanan") ---------- */
    function ambilDraft() {
    if (demo) return null;
    try {
      var raw = JSON.parse(sessionStorage.getItem('sf_draft') || 'null');
      var d = raw && raw.draft;
      if (d && String(d.layanan_id) === String(layananId)) return d;
    } catch (e) {}
    try {
      var a = JSON.parse(localStorage.getItem(DRAFT_KEY + ':' + layananId) || 'null');
      if (a && a.draft && Date.now() - a.t < DRAFT_TTL) return a.draft;
      if (a) hapusDraftAuto();
    } catch (e) {}
    return null;
  }

  function pulihkan(d) {
    $('nama').value = d.nama || '';
    $('hp').value = d.hp || '';
    $('catatan').value = d.catatan || '';

    if (d.jumlah_foto && !$('pm-foto').hidden) setFoto(d.jumlah_foto);

    /* pilihan output (mis. warna background) */
    (d.latar || []).forEach(function (x) {
      (L.output_detail || []).forEach(function (o, i) {
        if (o.nama !== x.output) return;
        var r = form.querySelectorAll('input[name="lt' + i + '"]');
        Array.prototype.forEach.call(r, function (el) { if (el.value === x.pilihan) el.checked = true; });
      });
    });

    /* item harga & add-on */
    (d.item || []).forEach(function (it) {
      var key = Object.keys(OPS).filter(function (k) {
        var o = OPS[k];
        if (o.nama !== it.nama) return false;
        return it.sumber === 'harga'
          ? k.charAt(0) === 'h' && o.grup === it.grup
          : k.charAt(0) === 'a' && o.aid === it.addon_id;
      })[0];
      if (!key) return;
      var o = OPS[key];
      sel[key] = { grup: o.grup, nama: o.nama, harga: o.harga, ket: o.ket, qty: it.qty };
      var cb = form.querySelector('input.cek[data-k="' + key + '"]');
      if (cb) cb.checked = true;
    });

    /* jadwal */
    if (perluJadwal && d.tanggal && d.tanggal >= ymd(today)) {
      var p = d.tanggal.split('-');
      pilihTgl = d.tanggal;
      view = new Date(Number(p[0]), Number(p[1]) - 1, 1);
      $('tgl').value = d.tanggal;
      $('jam').value = d.jam_mulai || '';
    }
  }

    /* ---------- Draft otomatis (localStorage) ---------- */
  var DRAFT_KEY = 'sf_draft_auto';
  var DRAFT_TTL = 7 * 24 * 3600 * 1000;   // 7 hari

  function kumpulDraft() {
    var latar = [];
    (L.output_detail || []).forEach(function (o, i) {
      if (o.tipe !== 'pilihan') return;
      var r = form.querySelector('input[name="lt' + i + '"]:checked');
      if (r) latar.push({ output: o.nama, pilihan: r.value });
    });
    var item = Object.keys(sel).map(function (k) {
      var s = sel[k];
      return { sumber: k.charAt(0) === 'h' ? 'harga' : 'addon', addon_id: OPS[k].aid || null, grup: s.grup, nama: s.nama, qty: s.qty };
    });
    return {
      layanan_id: layananId, nama: $('nama').value, hp: $('hp').value, latar: latar, item: item,
      tanggal: $('tgl').value, jam_mulai: $('jam').value,
      jumlah_foto: L.jenis_harga === 'tunggal' && L.keterangan_harga === 'foto' ? fotoQty : null,
      catatan: $('catatan').value
    };
  }
  var tmrDraft = null;
  function simpanDraft() {
    if (demo || !L) return;
    clearTimeout(tmrDraft);
    tmrDraft = setTimeout(function () {
      try { localStorage.setItem(DRAFT_KEY + ':' + layananId, JSON.stringify({ t: Date.now(), draft: kumpulDraft() })); } catch (e) {}
    }, 300);
  }
  function hapusDraftAuto() {
    try { localStorage.removeItem(DRAFT_KEY + ':' + layananId); } catch (e) {}
  }

  function init(l) {
    L = l; layananId = l.id || idQ || '';
    document.title = 'Pemesanan ' + l.nama + ' - Flamboyan Photo Studio';
    $('pm-kembali').href = dariDetail()
  ? 'DetailLayanan.html?id=' + encodeURIComponent(layananId)
  : 'HalamanPelanggan.html#layanan';
    $('pm-ln').textContent = l.nama;
    var pf = l.keterangan_harga === 'foto' && l.jenis_harga === 'tunggal';
    fotoQty = 1; $('foto-n').value = 1; $('pm-foto').hidden = !pf;
    $('pm-lh').textContent = l.jenis_harga === 'tunggal' ? rp(l.harga_tunggal) + (pf ? '/foto' : '') : 'Pilih item di bawah';
    $('rk-nama').textContent = l.nama;
    var out = l.output_detail || [];
    $('pm-out').innerHTML = out.map(function (o) { return '<li class="kotak text-[13px] font-semibold">' + esc(o.nama) + '</li>'; }).join('');

    $('pm-latar').innerHTML = out.map(function (o, i) {
      if (o.tipe !== 'pilihan' || !(o.sub_pilihan || []).length) return '';
      return '<div><div class="head"><span>' + esc(o.nama) + '</span><span>Include</span></div><div class="mt-2 space-y-2">' + o.sub_pilihan.map(function (s) {
        return '<label class="baris cursor-pointer"><span>' + esc(s) + '</span><span class="flex items-center gap-3"><span class="font-normal">Free</span><input type="radio" name="lt' + i + '" value="' + esc(s) + '" class="cek" aria-label="Pilih ' + esc(s) + '"></span></label>';
      }).join('') + '</div></div>';
    }).join('');

    var hp = (l.harga_pilihan || []).map(function (g) {
      return { nama: g.nama, opsi: (g.pilihan || []).map(function (p) { return { nama: p.nama, harga: p.harga, ket: p.keterangan || l.keterangan_harga }; }) };
    });
    if (l.jenis_harga !== 'tunggal' && hp.length) { $('pm-harga').innerHTML = ukuranHtml(hp, 'h'); $('pm-harga-wrap').hidden = false; }
    var ad = (l.addons || []).map(function (a) {
  return a.jenis_harga === 'tunggal'
    ? {
        id: a.id,
        nama: a.nama,
        tunggal: true,
        opsi: [{
          nama: a.nama,
          harga: a.harga_tunggal,
          ket: a.keterangan_harga
        }]
      }
    : {
        id: a.id,
        nama: a.nama,
        opsi: (a.pilihan_harga || []).map(function (p) {
          return {
            nama: p.nama,
            harga: p.harga,
            ket: p.keterangan
          };
        })
      };
});
    if (ad.length) { $('pm-addon').innerHTML = grupHtml(ad, 'a'); $('pm-addon-wrap').hidden = false; }

    perluJadwal = l.kebutuhan_jadwal !== false;
    $('pm-jadwal').hidden = !perluJadwal;
    pilihTgl = ymd(today);
    var draft = ambilDraft();
    if (draft) pulihkan(draft);
    ringkas();
    if (perluJadwal) { opsiBulan(); muat(); }      // tidak perlu memanggil API jadwal bila disembunyikan
    status.hidden = true; form.hidden = false;
    $('tgl').min = ymd(today);
  }

  form.addEventListener('click', function (e) {
    var b = e.target.closest('button[aria-controls]');
    if (b) {
      var buka = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', buka ? 'true' : 'false');
      $(b.getAttribute('aria-controls')).hidden = !buka;
      return;
    }
    var u = e.target.closest('button[data-u]');
    if (u) {
      var uk = u.getAttribute('data-k'), ud = Number(u.getAttribute('data-u')), cur = sel[uk] ? sel[uk].qty : 0, nn = Math.min(99, Math.max(0, cur + ud));
      if (!nn) delete sel[uk];
      else if (sel[uk]) sel[uk].qty = nn;
      else sel[uk] = { grup: OPS[uk].grup, nama: OPS[uk].nama, harga: OPS[uk].harga, ket: OPS[uk].ket, qty: nn };
      $('e-pesanan').textContent = '';
      ringkas();
      if (!nn) { var pl = document.querySelector('#pm-harga button[data-u="1"][data-k="' + uk + '"]'); if (pl) pl.focus(); }
      return;
    }
    var s = e.target.closest('button[data-q]');
    if (s) {
      var k = s.getAttribute('data-k'), d = Number(s.getAttribute('data-q'));
      if (k === '_foto') setFoto(fotoQty + d);
      else { if (!sel[k]) return; sel[k].qty = Math.min(99, Math.max(1, sel[k].qty + d)); }
      ringkas();
      var n = document.querySelector('#rk-list button[data-k="' + k + '"][data-q="' + d + '"]');
      if (n) n.focus();
    }
  });
  form.addEventListener('change', function (e) {
    var t = e.target, k = t.getAttribute('data-k');
    if (k) { if (t.checked) sel[k] = { grup: OPS[k].grup, nama: OPS[k].nama, harga: OPS[k].harga, ket: OPS[k].ket, qty: 1 }; else delete sel[k]; }
    if (k || /^lt/.test(t.name || '')) { $('e-pesanan').textContent = ''; ringkas(); }
  });

  /* ---------- Jumlah foto (layanan berharga /foto) ---------- */
  function setFoto(n) { fotoQty = Math.min(999, Math.max(1, Math.round(n) || 1)); $('foto-n').value = fotoQty; }
  $('foto-min').addEventListener('click', function () { setFoto(fotoQty - 1); ringkas(); });
  $('foto-plus').addEventListener('click', function () { setFoto(fotoQty + 1); ringkas(); });
  $('foto-n').addEventListener('input', function () {
    var n = parseInt(this.value, 10);
    if (n >= 1) { fotoQty = Math.min(999, n); ringkas(); }
  });
  $('foto-n').addEventListener('change', function () { setFoto(parseInt(this.value, 10)); ringkas(); });

  /* ---------- Ringkasan & total ---------- */
  function baris(nama, harga, k, qty, bolehQty) {
    var tombol = '';

    if (bolehQty !== false) {
      tombol =
        '<span class="flex items-center gap-1.5">' +
        '<button type="button" class="qb" data-q="-1" data-k="' + (k || '') + '" aria-label="Kurangi"' +
        (k && qty > 1 ? '' : ' disabled') +
        '>&minus;</button>' +
        '<span class="w-7 rounded-lg border border-black text-center" aria-label="Jumlah">' + (qty || 1) + '</span>' +
        '<button type="button" class="qb" data-q="1" data-k="' + (k || '') + '" aria-label="Tambah"' +
        (k ? '' : ' disabled') +
        '>+</button>' +
        '</span>';
    } else {
      tombol =
        '<span class="w-7 rounded-lg border border-black text-center">1</span>';
    }

    return '<li class="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-[13px] font-semibold shadow-[0_1px_4px_rgba(0,0,0,.3)]">' +
      '<span class="flex-1">' + nama + '</span>' +
      '<span class="whitespace-nowrap">' + harga + '</span>' +
      tombol +
      '</li>';
}
  function ringkas() {
    var tu = L.jenis_harga === 'tunggal', pf = tu && L.keterangan_harga === 'foto';
    var tot = tu ? (Number(L.harga_tunggal) || 0) * (pf ? fotoQty : 1) : 0, h = '';
    $('rk-harga').textContent = tu ? rp(L.harga_tunggal) + (pf ? '/foto' : '') : '';
    if (pf && tu) h += baris('Jumlah foto yang diedit', rp(L.harga_tunggal) + '/foto', '_foto', fotoQty);
    (L.output_detail || []).forEach(function (o, i) {
      var c = '';
      if (o.tipe === 'pilihan') { var r = form.querySelector('input[name="lt' + i + '"]:checked'); if (r) c = ' (' + esc(r.value) + ')'; }
      h += baris(esc(o.nama) + c, 'Free');
    });
    Object.keys(sel).forEach(function (k) {
  var s = sel[k],
      inh = pf && k.charAt(0) === 'h',
      qy = inh ? fotoQty : s.qty;

  tot += s.harga * qy;

  h += baris(
    esc(s.nama) + (s.grup !== s.nama ? ' <small class="font-normal text-[#555]">· ' + esc(s.grup) + '</small>' : ''),
    rp(s.harga) + kt(s.ket),
    inh ? '_foto' : k,
    qy,
    s.ket !== 'non'
  );
});
    $('rk-list').innerHTML = h;
    Array.prototype.forEach.call(document.querySelectorAll('#pm-harga [data-uq]'), function (n) {
      var k = n.getAttribute('data-uq'), v = sel[k] ? sel[k].qty : 0;
      n.textContent = v;
      var m = document.querySelector('#pm-harga button[data-u="-1"][data-k="' + k + '"]');
      if (m) m.disabled = !v;
    });
    $('rk-total').textContent = rp(tot);
    return tot;
  }

  /* ---------- Kalender & slot ---------- */
  function gridStart(v) { var d = new Date(v.getFullYear(), v.getMonth(), 1); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; }
  function muat() {
    var s = gridStart(view), e = new Date(s); e.setDate(e.getDate() + 41);
    var p = demo ? Promise.resolve(demoJadwal(s)) : fetch('/api/publik/jadwal?dari=' + ymd(s) + '&sampai=' + ymd(e), { headers: { 'Accept': 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (d) { return d.data || []; });
    p.then(function (list) { adaJadwal = true; return list; }, function () { adaJadwal = false; return []; }).then(function (list) {
      jadwal = {}; list.forEach(function (b) { (jadwal[b.tanggal] = jadwal[b.tanggal] || []).push(b); });
      gambar(); panelHari();
    });
  }
  function warna(b) {
    var st = String(b.status || '').toLowerCase();
    return st === 'selesai' ? '#00d000' : (st === 'dibayar' || st === 'lunas' || st === 'diproses') ? '#8fabff' : '#ff8f8f';
  }
  function jm(m) { return hhmm(m).replace(':', ' : '); }
  function opsiBulan() {
    var h = '';
    for (var i = 0; i < 12; i++) {
      var d = new Date(today.getFullYear(), today.getMonth() + i, 1);
      h += '<option value="' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '">' + BULAN[d.getMonth()] + ' ' + d.getFullYear() + '</option>';
    }
    $('cal-bulan-pilih').innerHTML = h;
  }
  $('cal-bulan-pilih').addEventListener('change', function () {
    var p = this.value.split('-'); view = new Date(Number(p[0]), Number(p[1]) - 1, 1); muat();
  });
  function gambar() {
    $('cal-bulan').textContent = BULAN[view.getMonth()] + ' ' + view.getFullYear();
    $('cal-bulan-pilih').value = view.getFullYear() + '-' + pad(view.getMonth() + 1);
    $('cal-prev').disabled = view <= new Date(today.getFullYear(), today.getMonth(), 1);
    $('cal-next').disabled = view >= new Date(today.getFullYear(), today.getMonth() + 11, 1);
    var s = gridStart(view), h = '';
    for (var i = 0; i < 42; i++) {
      var d = new Date(s); d.setDate(s.getDate() + i);
      var k = ymd(d), list = jadwal[k] || [], luar = d.getMonth() !== view.getMonth();
      var chips = list.slice(0, 4).map(function (b) {
        return '<span class="block truncate rounded px-1 text-[9px] leading-[14px] text-black" style="background:' + warna(b) + '">' + esc(b.nama) + '</span>';
      }).join('') + (list.length > 4 ? '<span class="block w-fit rounded bg-[#d9d9d9] px-1 text-[9px] leading-[14px] text-black">+' + (list.length - 4) + '</span>' : '');
      h += '<button type="button" data-t="' + k + '" aria-pressed="' + (k === pilihTgl) + '" aria-label="' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear() + (list.length ? ', ' + list.length + ' pesanan' : '') +
        '" class="flex min-h-[58px] flex-col gap-0.5 rounded-lg p-1 text-left md:min-h-[112px] md:p-1.5 aria-pressed:ring-2 aria-pressed:ring-[#ff1a1a] ' + (luar ? 'bg-[#f0f3ff] text-[#7a8099]' : 'bg-[#e4ebff] text-black') + (k === ymd(today) ? ' ring-2 ring-[#3b78ff]' : '') + '">' +
        '<span class="flex w-full items-baseline justify-between text-[10px] md:text-xs"><span>' + HARI[(d.getDay() + 6) % 7] + '</span><b>' + d.getDate() + '</b></span>' +
        '<span class="hidden flex-col gap-0.5 md:flex">' + chips + '</span>' +
        (list.length ? '<span class="mt-auto self-end rounded bg-[#3b74ff] px-1 text-[10px] text-white md:hidden">' + list.length + '</span>' : '') + '</button>';
    }
    $('cal-grid').innerHTML = h;
  }
  function panelHari() {
    var box = $('cal-hari');
    var d = new Date(pilihTgl + 'T00:00:00'), pos = BUKA, free = 0, rows = '';
    var list = (jadwal[pilihTgl] || []).slice().sort(function (a, b) { return mnt(a.mulai) - mnt(b.mulai); });
    function kosong(a, b) {
      free += b - a;
      rows += '<li class="grid grid-cols-[84px_1fr] items-center gap-2 text-[11px]"><span class="whitespace-nowrap font-medium">' + jm(a) + ' - ' + jm(b) + '</span><span class="rounded border border-dashed border-[#8a9bd8] px-2 py-0.5 text-[#8a8a8a]">Slot Kosong <span class="text-[10px] text-[#aaa]">(' + durTeks(b - a) + ')</span></span></li>';
    }
    list.forEach(function (b) {
      var a = mnt(b.mulai), e = mnt(b.selesai);
      if (a > pos) kosong(pos, a);
      rows += '<li class="grid grid-cols-[84px_1fr] items-center gap-2 text-[11px]"><span class="whitespace-nowrap font-medium">' + jm(a) + ' - ' + jm(e) + '</span><span class="flex justify-between gap-2 rounded border border-[#cfd8f5] bg-white px-2 py-0.5"><b>' + esc(b.nama) + '</b><span>' + esc(b.layanan) + '</span></span></li>';
      pos = Math.max(pos, e);
    });
    if (pos < TUTUP) kosong(pos, TUTUP);
    box.innerHTML = '<h3 class="m-0 text-xl md:text-2xl font-medium">' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear() + '</h3>' +
      (adaJadwal ? '<p class="m-0 mt-1 text-[11px] font-semibold text-[#0b2bff]">' + (free ? 'Terdapat Slot Kosong (sisa ' + durTeks(free) + ')' : 'Tidak ada slot kosong') + '</p>' : '<p class="m-0 mt-1 text-[11px] text-[#c62828]">Jadwal tidak dapat dimuat.</p>') +
      '<ul class="list-none m-0 mt-3 space-y-1.5 rounded-lg bg-[#e4ebff] p-2">' + rows + '</ul>';
  }
  function pilih(k) { pilihTgl = k; $('tgl').value = k < ymd(today) ? '' : k; gambar(); panelHari(); }
  function geser(n) { view = new Date(view.getFullYear(), view.getMonth() + n, 1); muat(); }
  $('cal-prev').addEventListener('click', function () { geser(-1); });
  $('cal-next').addEventListener('click', function () { geser(1); });
  $('cal-hariini').addEventListener('click', function () {
    var sama = view.getMonth() === today.getMonth() && view.getFullYear() === today.getFullYear();
    view = new Date(today.getFullYear(), today.getMonth(), 1); pilih(ymd(today)); $('e-tgl').textContent = ''; if (!sama) muat();
  });
  $('cal-grid').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-t]');
    if (b) { pilih(b.getAttribute('data-t')); $('e-tgl').textContent = ''; $('tgl').removeAttribute('aria-invalid'); }
  });
  $('tgl').addEventListener('change', function () {
    var v = this.value; if (!v) return;
    var d = new Date(v + 'T00:00:00'), pindah = d.getMonth() !== view.getMonth() || d.getFullYear() !== view.getFullYear();
    if (pindah) view = new Date(d.getFullYear(), d.getMonth(), 1);
    pilihTgl = v; gambar(); panelHari(); if (pindah) muat();
  });

  /* ---------- Validasi & kirim ---------- */
  function validasi() {
    var ok = true, first = null;
    function e(id, pesan, el) {
      $(id).textContent = pesan;
      if (el) { if (pesan) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); }
      if (pesan) { ok = false; if (!first) first = el || $(id); }
    }
    var nama = $('nama').value.trim().replace(/\s+/g, ' ');
    e('e-nama', !nama ? 'Nama wajib diisi.' : nama.length < 3 ? 'Nama minimal 3 karakter.' : '', $('nama'));
    var hp = $('hp').value.replace(/[\s-]/g, '');
    e('e-hp', !hp ? 'Nomor HP/WhatsApp wajib diisi.' : !/^(\+62|62|0)8[0-9]{7,12}$/.test(hp) ? 'Format nomor belum benar, contoh: 08123456789.' : '', $('hp'));

    var latar = [], pesanLatar = '';
    (L.output_detail || []).forEach(function (o, i) {
      if (o.tipe !== 'pilihan' || !(o.sub_pilihan || []).length) return;
      var r = form.querySelector('input[name="lt' + i + '"]:checked');
      if (r) latar.push({ output: o.nama, pilihan: r.value }); else if (!pesanLatar) pesanLatar = 'Pilih ' + o.nama.toLowerCase() + ' terlebih dahulu.';
    });
    var item = Object.keys(sel).map(function (k) {
  var s = sel[k];

  return {
    sumber: k.charAt(0) === 'h' ? 'harga' : 'addon',
    addon_id: OPS[k].aid || null,
    grup: s.grup,
    nama: s.nama,
    qty: s.qty
  };
});
    var pesan = pesanLatar || (L.jenis_harga !== 'tunggal' && !item.length ? 'Pilih minimal satu item (jumlah lebih dari 0).' : '');
    e('e-pesanan', pesan, null);
    if (pesan && !first) first = $('pm-latar');

    var tgl = '', jam = '';
    if (perluJadwal) {
    tgl = $('tgl').value; jam = $('jam').value;
    var m = jam ? mnt(jam) : 0, akhir = m + durasiMenit(), now = new Date();
    e('e-tgl', !tgl ? 'Tanggal wajib diisi.' : new Date(tgl + 'T00:00:00') < today ? 'Tanggal tidak boleh sebelum hari ini.' : '', $('tgl'));
    var pj = !jam ? 'Jam mulai wajib diisi.' : '';
    if (!pj && (m < BUKA || akhir > TUTUP)) pj = 'Jam harus dalam jam operasional (08:00 - 18:00) dan selesai sebelum 18:00.';
    if (!pj && tgl === ymd(today) && m <= now.getHours() * 60 + now.getMinutes()) pj = 'Jam sudah lewat.';
    if (!pj && (jadwal[tgl] || []).some(function (b) { return m < mnt(b.selesai) && akhir > mnt(b.mulai); })) pj = 'Jam bertabrakan dengan jadwal lain, pilih slot kosong.';
    e('e-jam', pj, $('jam'));
    }

    if (!ok) { if (first.scrollIntoView) first.scrollIntoView({ block: 'center' }); if (first.focus && first.tagName !== 'DIV') first.focus({ preventScroll: true }); return null; }
    return { layanan_id: layananId, nama: nama, hp: hp, latar: latar, item: item, tanggal: tgl, jam_mulai: jam, jumlah_foto: L.jenis_harga === 'tunggal' && L.keterangan_harga === 'foto' ? fotoQty : null, catatan: $('catatan').value.trim() };
  }

  function sukses(kode) {
    form.hidden = true; $('pm-sukses').hidden = false;
    $('sk-kode').textContent = kode; $('sk-demo').hidden = !demo;
    window.scrollTo(0, 0); $('sk-judul').focus();
  }
  $('sk-salin').addEventListener('click', function () {
    var b = this, kode = $('sk-kode').textContent;
    if (navigator.clipboard) navigator.clipboard.writeText(kode).then(function () { b.textContent = 'Kode Tersalin'; }, function () { b.textContent = 'Salin manual: ' + kode; });
    else b.textContent = 'Salin manual: ' + kode;
  });

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var data = validasi(); if (!data) return;
    data.total = ringkas();
    var btn = $('pm-kirim'), lb = $('pm-kirim-l');
    btn.disabled = true; lb.textContent = 'Memproses...'; $('e-kirim').textContent = '';
    function selesai() { btn.disabled = false; lb.textContent = 'Buat Pesanan'; }

    if (demo) { setTimeout(function () { selesai(); sukses(kodeDemo()); }, 600); return; }
    try { sessionStorage.setItem('sf_draft', JSON.stringify({ draft: data })); }
    catch (e) { selesai(); $('e-kirim').textContent = 'Browser menolak menyimpan data pesanan.'; return; }
    location.href = 'KonfirmasiPemesanan.html';
  });
    form.addEventListener('input', simpanDraft);
  form.addEventListener('change', simpanDraft);
  form.addEventListener('click', function (e) {
    if (e.target.closest('button[data-q],button[data-u],#foto-min,#foto-plus,#cal-grid button')) simpanDraft();
  });
})();
