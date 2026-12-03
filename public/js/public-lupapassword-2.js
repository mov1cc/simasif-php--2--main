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

  /* ---------- Form lupa password ---------- */
  var form = document.getElementById('form-lupa');
  var email = document.getElementById('email');
  var errEmail = document.getElementById('err-email');
  var status = document.getElementById('status');
  var btn = document.getElementById('btn-kirim');
  var tampilForm = document.getElementById('tampil-form');
  var tampilSukses = document.getElementById('tampil-sukses');
  var emailTujuan = document.getElementById('email-tujuan');
  var btnUlang = document.getElementById('btn-ulang');
  var pola = /^[A-Za-z0-9._%+\-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9\-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

  function setError(pesan) {
    errEmail.textContent = pesan;
    if (pesan) email.setAttribute('aria-invalid', 'true');
    else email.removeAttribute('aria-invalid');
  }
  function cekEmail() {
    var v = email.value.trim();
    if (!v) { setError('Email wajib diisi.'); return false; }
    if (/\s/.test(v)) { setError('Email tidak boleh mengandung spasi.'); return false; }
    if (v.indexOf('@') === -1) { setError('Email harus mengandung tanda @, contoh: nama@studio.com.'); return false; }
    if (v.split('@').length > 2) { setError('Email hanya boleh memiliki satu tanda @.'); return false; }
    if (v.split('@')[0] === '') { setError('Tuliskan nama sebelum tanda @.'); return false; }
    if (/@[^.]*$/.test(v)) { setError('Domain email belum lengkap, contoh: nama@studio.com.'); return false; }
    if (/\.\.|^\.|\.@/.test(v) || !pola.test(v)) { setError('Format email belum benar, contoh: nama@studio.com.'); return false; }
    setError('');
    return true;
  }
  email.addEventListener('blur', function () { if (email.value.trim()) cekEmail(); });
  email.addEventListener('input', function () { if (email.hasAttribute('aria-invalid')) cekEmail(); });

  function kirim(setelah) {
    btn.disabled = true;
    btn.textContent = 'Mengirim…';
    status.textContent = '';
    /* GANTI bagian ini dengan request ke backend Anda, contoh:
       fetch('/api/lupa-password', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ email: email.value.trim() })
       }).then(...)
       Tampilkan pesan yang sama baik email terdaftar maupun tidak,
       agar tidak membocorkan daftar akun. */
    setTimeout(function () {
      btn.disabled = false;
      btn.textContent = 'Kirim Tautan';
      setelah();
    }, 800);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!cekEmail()) { email.focus(); return; }
    kirim(function () {
      emailTujuan.textContent = email.value.trim();
      tampilForm.classList.add('hidden');
      tampilSukses.classList.remove('hidden');
      tampilSukses.focus();
    });
  });

  btnUlang.addEventListener('click', function () {
    tampilSukses.classList.add('hidden');
    tampilForm.classList.remove('hidden');
    email.focus();
  });
})();
