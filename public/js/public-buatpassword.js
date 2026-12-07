(function () {
  var navToggle = document.getElementById('nav-toggle');
  var menu = document.getElementById('menu');

  function setMenu(buka) {
    menu.classList.toggle('hidden', !buka);
    navToggle.setAttribute('aria-expanded', buka ? 'true' : 'false');
    navToggle.setAttribute('aria-label', buka ? 'Tutup menu' : 'Buka menu');
  }

  navToggle.addEventListener('click', function () {
    setMenu(menu.classList.contains('hidden'));
  });
  menu.addEventListener('click', function (e) {
    if (e.target.closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !menu.classList.contains('hidden') && navToggle.offsetParent !== null) {
      setMenu(false);
      navToggle.focus();
    }
  });
  window.matchMedia('(min-width: 768px)').addEventListener('change', function (e) {
    if (e.matches) setMenu(false);
  });
})();

(function () {
  var $ = function (id) { return document.getElementById(id); };
  var DEMO_FALLBACK = false;
  var HALAMAN_LOGIN = 'Login.html';
  var MIN = 8;
  var token = String(new URLSearchParams(location.search).get('token') || '').trim();
  var demo = false;
  var pw = $('pw');
  var pw2 = $('pw2');

  $('bp-login').href = HALAMAN_LOGIN;

  function tampilError(html) {
    $('bp-form-wrap').hidden = true;
    $('bp-sukses').hidden = true;
    $('bp-error').innerHTML = html;
    $('bp-error').hidden = false;
  }

  if (!token) {
    if (DEMO_FALLBACK) {
      demo = true;
      $('bp-demo').hidden = false;
    } else {
      tampilError('Tautan tidak valid atau sudah tidak berlaku. Minta tautan baru kepada admin, atau <a href="' + HALAMAN_LOGIN + '" class="underline">kembali ke login</a>.');
    }
  }

if (token) {
    fetch('/api/auth/cek-token?token=' + encodeURIComponent(token), { headers: { 'Accept': 'application/json' } })
      .then(function (r) { if (r.status === 410) location.replace('LupaPassword.html?kedaluwarsa=1'); })
      .catch(function () {});
  }

  function setErr(id, el, pesan) {
    $(id).textContent = pesan;
    if (pesan) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
    return !pesan;
  }

  function cek() {
    var a = pw.value;
    var b = pw2.value;
    var ok1 = setErr('e-pw', pw, !a ? 'Password baru wajib diisi.' : a.length < MIN ? 'Password minimal ' + MIN + ' karakter.' : '');
    var ok2 = setErr('e-pw2', pw2, !b ? 'Ulangi password baru.' : (a && b !== a) ? 'Password tidak sama.' : '');
    if (!ok1) pw.focus();
    else if (!ok2) pw2.focus();
    return ok1 && ok2;
  }

  [pw, pw2].forEach(function (el) {
    el.addEventListener('input', function () {
      if (el.hasAttribute('aria-invalid') || $('e-bp').textContent) {
        $('e-bp').textContent = '';
        if (el === pw) {
          if (pw.value.length >= MIN) setErr('e-pw', pw, '');
        } else if (pw2.value === pw.value) {
          setErr('e-pw2', pw2, '');
        }
      }
    });
  });

  function sukses() {
    pw.value = '';
    pw2.value = '';
    $('bp-form-wrap').hidden = true;
    $('bp-sukses').hidden = false;
    $('bp-sukses-judul').focus();
  }

  $('bp-form').addEventListener('submit', function (e) {
    e.preventDefault();
    $('e-bp').textContent = '';
    if (!cek()) return;

    var btn = $('bp-simpan');
    var lb = $('bp-simpan-l');
    btn.disabled = true;
    lb.textContent = 'Menyimpan...';

    function selesai() {
      btn.disabled = false;
      lb.textContent = 'Simpan Password';
    }

    if (demo) {
      setTimeout(function () {
        selesai();
        sukses();
      }, 600);
      return;
    }

    fetch('/api/auth/buat-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ token: token, password: pw.value })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { return { r: r, d: d }; });
    }).then(function (x) {
      selesai();
      if (x.r.ok) { sukses(); setTimeout(function () { location.href = HALAMAN_LOGIN; }, 4000); return; }
      if (x.r.status === 410) { location.replace('LupaPassword.html?kedaluwarsa=1'); return; }
      if (x.r.status === 422 && x.d.errors && x.d.errors.password) { setErr('e-pw', pw, x.d.errors.password); pw.focus(); return; }
      $('e-bp').textContent = x.d.error || 'Password gagal disimpan. Coba lagi.';
    }).catch(function () {
      selesai();
      $('e-bp').textContent = 'Password gagal disimpan. Periksa koneksi Anda lalu coba lagi.';
    });
  });
})();