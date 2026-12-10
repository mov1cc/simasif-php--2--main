(function () {
  var h = document.documentElement;

  // Fallback jika masih ada halaman yang memakai Tailwind CDN
  if (document.querySelector('script[src*="cdn.tailwindcss.com"]')) {
    h.classList.add('tw-wait');

    var buka = function () {
      h.classList.remove('tw-wait');
    };

    document.addEventListener('DOMContentLoaded', function () {
      var fonts = (document.fonts && document.fonts.ready) || Promise.resolve();

      Promise.race([
        fonts,
        new Promise(function (r) {
          setTimeout(r, 800);
        })
      ]).then(function () {
        requestAnimationFrame(function () {
          requestAnimationFrame(buka);
        });
      });
    });

    setTimeout(buka, 2500);
  }

  document.addEventListener('DOMContentLoaded', function () {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        h.classList.add('ready');
        // Fade-in saat wadah pertama kali menerima konten
[
  'stats', 'rows', 'cards', 'board', 'cal', 'panel',
  'cJadwal', 'cHeat', 'cBaru', 'cVerif', 'cAktivitas',
  'cRank', 'bars', 'donut', 'legend', 'cInfo', 'cHarga',
  'cAddon', 'cTotal', 'cStatus', 'cRiwayat', 'cMetode',
  'cLayanan', 'cHari', 'list', 'grid', 'daftar-layanan'
].forEach(function (id) {
  var el = document.getElementById(id);

  if (!el || el.children.length) return;

  var mo = new MutationObserver(function () {
    if (el.children.length) {
      el.classList.add('fade-in');
      mo.disconnect();
    }
  });

  mo.observe(el, { childList: true });
});
      });
    });
  });
})();
