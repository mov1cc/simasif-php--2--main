/* Sidebar bersama untuk semua halaman Owner.
   Status disimpan di localStorage ('sidebarHidden') agar konsisten antar halaman
   dan tidak berubah saat refresh. Dimuat di <head> (tanpa defer). */
(function () {
  const KEY = 'sidebarHidden';
  const root = document.documentElement;

  function read() {
    try { return localStorage.getItem(KEY); } catch (_) { return null; }
  }
  function write(v) {
    try { localStorage.setItem(KEY, String(v)); } catch (_) { }
  }
  function apply(hidden) {
    root.classList.toggle('sb-hidden', hidden);
    if (document.body) document.body.classList.toggle('sb-hidden', hidden);
  }

  // Status awal: pakai nilai tersimpan; bila belum ada, tutup di layar kecil, buka di layar besar
  let saved = read();
  if (saved === null) {
    saved = window.innerWidth < 1024 ? 'true' : 'false';
    write(saved);
  }
  root.classList.toggle('sb-hidden', saved === 'true');   // sebelum render, cegah kedipan

  window.toggleSb = function () {
    const hidden = !root.classList.contains('sb-hidden');
    apply(hidden);
    write(hidden);
  };

  document.addEventListener('DOMContentLoaded', function () {
    apply(read() === 'true');
    document.querySelectorAll(
      '[data-toggle-sidebar], #sidebar [aria-label="Sembunyikan menu"], #topbar [aria-label="Tampilkan menu"]'
    ).forEach(function (b) {
      if (b.dataset.sbBound) return;
      if (b.hasAttribute('onclick') || b.hasAttribute('data-inline-click')) return;
      b.dataset.sbBound = '1';
      b.addEventListener('click', window.toggleSb);
    });
  });

  // Sinkron antar tab
  window.addEventListener('storage', function (e) {
    if (e.key === KEY) apply(e.newValue === 'true');
  });
})();