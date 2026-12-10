(function () {
  /* ---------- Menu hamburger ---------- */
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

  /* ---------- Form login ---------- */
  var form = document.getElementById('form-login');
  var email = document.getElementById('email');
  var password = document.getElementById('password');
  var errEmail = document.getElementById('err-email');
  var errPassword = document.getElementById('err-password');
  var status = document.getElementById('status');
  var btn = document.getElementById('btn-masuk');
  var toggle = document.getElementById('pw-toggle');
  var ikonTutup = document.getElementById('ikon-mata-tutup');
  var ikonBuka = document.getElementById('ikon-mata-buka');

  var emailPola = /^[A-Za-z0-9._%+\-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9\-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

  function setError(input, el, pesan) {
    el.textContent = pesan;
    if (pesan) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function cekEmail() {
    var v = email.value.trim();
    if (!v) { setError(email, errEmail, 'Email wajib diisi.'); return false; }
    if (/\s/.test(v)) { setError(email, errEmail, 'Email tidak boleh mengandung spasi.'); return false; }
    if (v.indexOf('@') === -1) { setError(email, errEmail, 'Email harus mengandung tanda @, contoh: nama@studio.com.'); return false; }
    if (v.split('@').length > 2) { setError(email, errEmail, 'Email hanya boleh memiliki satu tanda @.'); return false; }
    if (v.split('@')[0] === '') { setError(email, errEmail, 'Tuliskan nama sebelum tanda @.'); return false; }
    if (/@[^.]*$/.test(v)) { setError(email, errEmail, 'Domain email belum lengkap, contoh: nama@studio.com.'); return false; }
    if (/\.\.|^\.|\.@/.test(v) || !emailPola.test(v)) { setError(email, errEmail, 'Format email belum benar, contoh: nama@studio.com.'); return false; }
    setError(email, errEmail, '');
    return true;
  }

  function cekPassword() {
    if (!password.value) { setError(password, errPassword, 'Password wajib diisi.'); return false; }
    setError(password, errPassword, '');
    return true;
  }

  /* Saat keluar dari kolom, hanya cek jika sudah ada isinya.
     Kolom kosong baru ditandai saat tombol Masuk ditekan. */
  email.addEventListener('blur', function () { if (email.value.trim()) cekEmail(); });
  password.addEventListener('blur', function () { if (password.value) cekPassword(); });
  email.addEventListener('input', function () { if (email.hasAttribute('aria-invalid')) cekEmail(); });
  password.addEventListener('input', function () { if (password.hasAttribute('aria-invalid')) cekPassword(); });

  toggle.addEventListener('click', function () {
    var tampil = password.type === 'password';
    password.type = tampil ? 'text' : 'password';
    ikonTutup.classList.toggle('hidden', tampil);
    ikonBuka.classList.toggle('hidden', !tampil);
    toggle.setAttribute('aria-pressed', tampil ? 'true' : 'false');
    toggle.setAttribute('aria-label', tampil ? 'Sembunyikan password' : 'Tampilkan password');
  });

  function setStatus(pesan, warna) {
    status.textContent = pesan;
    status.className = 'mt-3 text-[13px] text-center ' + (warna || '');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    setStatus('');

    var okEmail = cekEmail();
    var okPass = cekPassword();
    if (!okEmail) { email.focus(); return; }
    if (!okPass) { password.focus(); return; }

    btn.disabled = true;
btn.textContent = 'Memproses...';
fetch('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: email.value.trim(), password: password.value })
}).then(function (res) {
  return res.json().catch(function () { return {}; }).then(function (d) { return { res: res, d: d }; });
}).then(function (r) {
  if (r.res.ok) { location.href = r.d.data.role === 'owner' ? 'DashboardOwner.html' : 'Dashboard.html'; return; }
  if (r.res.status === 422 && r.d.errors) {
    if (r.d.errors.email) setError(email, errEmail, r.d.errors.email);
    if (r.d.errors.password) setError(password, errPassword, r.d.errors.password);
  } else setStatus(r.d.error || 'Gagal masuk. Coba lagi.', 'text-[#c62828]');
}).catch(function () {
  setStatus('Tidak bisa terhubung ke server.', 'text-[#c62828]');
}).then(function () { btn.disabled = false; btn.textContent = 'Masuk'; });
  });
})();
