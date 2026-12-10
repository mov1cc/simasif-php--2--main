(function () {
        /* ---------- Menu hamburger ---------- */
        var navToggle = document.getElementById("nav-toggle");
        var menu = document.getElementById("menu");
        function setMenu(buka) {
          menu.classList.toggle("hidden", !buka);
          navToggle.setAttribute("aria-expanded", buka ? "true" : "false");
          navToggle.setAttribute(
            "aria-label",
            buka ? "Tutup menu" : "Buka menu",
          );
        }
        navToggle.addEventListener("click", function () {
          setMenu(menu.classList.contains("hidden"));
        });
        menu.addEventListener("click", function (e) {
          if (e.target.closest("a")) setMenu(false);
        });
        document.addEventListener("keydown", function (e) {
          if (
            e.key === "Escape" &&
            !menu.classList.contains("hidden") &&
            navToggle.offsetParent !== null
          ) {
            setMenu(false);
            navToggle.focus();
          }
        });
        window
          .matchMedia("(min-width: 768px)")
          .addEventListener("change", function (e) {
            if (e.matches) setMenu(false);
          });

        /* ---------- Footer "reveal": beri ruang setinggi footer ---------- */
        var footer = document.querySelector("footer");
        var main = document.querySelector("main");
        function sesuaikan() {
          main.style.marginBottom = footer.offsetHeight + "px";
        }
        sesuaikan();
        window.addEventListener("resize", sesuaikan);
        if ("ResizeObserver" in window)
          new ResizeObserver(sesuaikan).observe(footer);
      })();
      (function () {
  var $ = function (i) { return document.getElementById(i); };
  var status = $('kf-status');
  function esc(s) { return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  function rp(n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); }
  function kt(k) { return k === 'foto' ? '/foto' : k === 'pcs' ? '/pcs' : ''; }
  function cap(t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase(); }
  function baris(a, b) {
    return '<li class="flex items-center justify-between gap-3 rounded-lg border border-[#ddd] bg-white px-3 py-2 text-[13px] md:text-sm font-semibold"><span>' + a + '</span><span class="whitespace-nowrap">' + b + '</span></li>';
  }
  function chip(t) { return '<li class="rounded-lg border border-[#ccc] bg-white px-2 py-1 text-[10px] md:text-xs font-semibold">' + esc(t) + '</li>'; }

  var raw = null;
  try { raw = JSON.parse(sessionStorage.getItem('sf_draft') || 'null'); } catch (e) {}
  var draft = raw && raw.draft;
  if (!draft) {
    status.innerHTML = 'Data pesanan tidak ditemukan. <a href="HalamanPelanggan.html#layanan" class="underline">Pilih layanan</a> terlebih dahulu.';
    return;
  }
  $('kf-edit').href = 'PemesananPelanggan.html?layanan=' + encodeURIComponent(draft.layanan_id || '');

  function post(url) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(draft) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); });
  }
  function pesanError(d) {
    var er = d.errors || {}, a = Object.keys(er).map(function (k) { return er[k]; });
    return d.error || a.join(' ') || 'Pesanan tidak valid.';
  }

  function render(p) {
    var L = p.layanan, h = '';
    $('kf-nama').textContent = p.nama;
    $('kf-hp').textContent = p.hp;
    $('kf-ln').textContent = L.nama;
    $('kf-lh').textContent = L.harga != null ? rp(L.harga) + (L.keterangan_harga === 'foto' ? '/foto' : '') : '';
    var c = '';
    if (L.durasi && L.durasi.nilai) c += chip('Estimasi : ' + L.durasi.nilai + ' ' + cap(L.durasi.satuan));
    if (L.maks_orang) c += chip('Maks. ' + L.maks_orang + ' Orang');
    if (L.estimasi_hasil && L.estimasi_hasil.nilai) c += chip('Estimasi Hasil : ' + L.estimasi_hasil.nilai + ' ' + cap(L.estimasi_hasil.satuan));
    $('kf-chip').innerHTML = c;

    if (L.jumlah_foto) h += baris('Jumlah foto yang diedit', rp(L.harga) + '/foto x ' + L.jumlah_foto);
    p.output.forEach(function (o) { h += baris(esc(o.nama) + (o.pilihan ? ' (' + esc(o.pilihan) + ')' : ''), 'Free'); });
    p.items.forEach(function (it) {
      h += baris(esc(it.nama) + (it.grup !== it.nama ? ' <small class="font-normal text-[#555]">· ' + esc(it.grup) + '</small>' : ''),
        rp(it.harga) + kt(it.keterangan) + (it.qty > 1 ? ' x ' + it.qty : ''));
    });
    $('kf-rows').innerHTML = h;
    $('kf-total').textContent = rp(p.total);

    if (p.jadwal) {
      var t = p.jadwal.tanggal.split('-');
      $('kf-tgl').textContent = t[2] + '/' + t[1] + '/' + t[0];
      $('kf-jam').textContent = p.jadwal.jam_mulai + ' - ' + p.jadwal.jam_selesai + ' WIB';
    } else { $('kf-tgl').textContent = '-'; $('kf-jam').textContent = '-'; }
    $('kf-cat').textContent = p.catatan || '-';
    status.hidden = true; $('kf-konten').hidden = false;
  }

  post('/api/publik/pemesanan/pratinjau').then(function (r) {
    if (r.ok) return render(r.d.data);
    status.innerHTML = esc(pesanError(r.d)) + ' <a href="PemesananPelanggan.html?layanan=' + encodeURIComponent(draft.layanan_id || '') + '" class="underline">Edit pesanan</a>';
  }, function () { status.textContent = 'Tidak bisa terhubung ke server. Coba muat ulang halaman.'; });

  function sukses(kode) {
  location.href = 'KodeUnik.html?kode=' + encodeURIComponent(kode);
  }
  $('sk-salin').addEventListener('click', function () {
    var b = this, kode = $('sk-kode').textContent;
    if (navigator.clipboard) navigator.clipboard.writeText(kode).then(function () { b.textContent = 'Kode Tersalin'; }, function () { b.textContent = 'Salin manual: ' + kode; });
    else b.textContent = 'Salin manual: ' + kode;
  });

  $('kf-ok').addEventListener('click', function () {
    var btn = this, lb = $('kf-ok-l');
    btn.disabled = true; lb.textContent = 'Memproses...'; $('kf-err').textContent = '';
    function selesai() { btn.disabled = false; lb.textContent = 'Konfirmasi Pesanan'; }
    post('/api/publik/pemesanan').then(function (r) {
      selesai();
            if (r.ok) {
        try {
          sessionStorage.removeItem('sf_draft');
          localStorage.removeItem('sf_draft_auto:' + draft.layanan_id);
        } catch (e) {}
        return sukses(r.d.data.kode);
      }
      $('kf-err').textContent = pesanError(r.d) + (r.status === 422 ? ' Silakan pilih Edit Pesanan.' : '');
    }, function () {
      selesai(); $('kf-err').textContent = 'Pesanan gagal dikirim. Periksa koneksi Anda lalu coba lagi.';
    });
  });
})();
