const KEY = 'simasif_pegawai_baru';   // sementara: antrean pegawai baru untuk halaman daftar (tanpa password); hapus saat API sudah ada
const KNOWN = { email: ['pegawai1@flamboyan.com', 'pegawai2@flamboyan.com', 'pegawai3@flamboyan.com', 'pegawai4@flamboyan.com'], nomor: ['081234567892', '081234567893', '081234567894', '081234567895'] };   // contoh data akun yang sudah ada
let aktif = true;

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2600); }
function queue() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }

/* ====== VALIDASI ====== */
function checkNama(v, full) {
  if (!v) return 'Nama wajib diisi.';
  if (!/^[\p{L}\s]+$/u.test(v)) return 'Nama hanya boleh berisi huruf dan spasi.';
  if (full && v.length < 3) return 'Nama minimal 3 karakter.';
  return '';
}
function checkEmail(v, full) {
  if (!v) return 'Email wajib diisi.';
  if (/\s/.test(v)) return 'Email tidak boleh mengandung spasi.';
  if (full) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Format email tidak valid.';
    const low = v.toLowerCase();
    if (KNOWN.email.includes(low) || queue().some(p => p.email.toLowerCase() === low)) return 'Email sudah digunakan akun lain.';
  }
  return '';
}
function checkNomor(v, full) {
  if (!v) return '';
  if (!/^\+?\d*$/.test(v)) return 'Nomor hanya boleh berisi angka, tanpa huruf, spasi, atau simbol lain.';
  if (full) {
    if (!/^(\+62|08)/.test(v)) return 'Nomor harus diawali +62 atau 08.';
    const d = v.replace('+', '').length;
    if (d < 10 || d > 15) return 'Nomor harus 10-15 digit.';
    if (KNOWN.nomor.includes(v) || queue().some(p => p.nomor === v)) return 'Nomor telepon sudah digunakan akun lain.';
  }
  return '';
}
function checkSandi(v, full) {
  if (!v) return 'Password wajib diisi.';
  if (full && v.length < 8) return 'Password minimal 8 karakter.';
  return '';
}
const FIELDS = { nama: ['fNama', 'eNama', checkNama], email: ['fEmail', 'eEmail', checkEmail], nomor: ['fNomor', 'eNomor', checkNomor], sandi: ['fSandi', 'eSandi', checkSandi] };
const val = f => f === 'sandi' ? $('fSandi').value : $(FIELDS[f][0]).value.trim();
function showErr(f, msg) {
  const inp = $(FIELDS[f][0]), e = $(FIELDS[f][1]);
  e.textContent = msg || ''; e.classList.toggle('hidden', !msg);
  inp.style.borderColor = msg ? '#F87171' : ''; inp.style.background = msg ? '#FEF2F2' : '';
  inp.setAttribute('aria-invalid', msg ? 'true' : 'false');
}
function liveCheck(f) { showErr(f, FIELDS[f][2](val(f), false)); }
function blurCheck(f) { const v = val(f); if (v) showErr(f, FIELDS[f][2](v, true)); }

/* ====== FORM ====== */
function toggleSandi() { const i = $('fSandi'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; $('eyeIco').className = show ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'; }
function toggleAktif() {
  aktif = !aktif;
  $('sw').setAttribute('aria-checked', aktif);
  $('sw').style.background = aktif ? '#3478FF' : '#B8B8B8';
  $('swKnob').style.left = aktif ? '1.375rem' : '0.125rem';
}
function submitForm() {
  const nama = $('fNama').value.trim().replace(/\s+/g, ' '), email = $('fEmail').value.trim(), nomor = $('fNomor').value.trim(), sandi = $('fSandi').value;
  const errs = { nama: checkNama(nama, true), email: checkEmail(email, true), nomor: checkNomor(nomor, true), sandi: checkSandi(sandi, true) };
  Object.keys(errs).forEach(f => showErr(f, errs[f]));
  const first = Object.keys(errs).find(f => errs[f]);
  if (first) return $(FIELDS[first][0]).focus();
  // sambungkan ke POST /api/pegawai { nama, email, nomor: nomor || null, password: sandi, aktif }; backend wajib hash password & validasi ulang; 422 { errors } -> tampilkan lewat showErr
  try { localStorage.setItem(KEY, JSON.stringify([...queue(), { nama, email, nomor, aktif }])); } catch (e) {}   // password sengaja tidak disimpan
  $('btnSave').disabled = true;
  toast('Pegawai ditambahkan.');
  setTimeout(() => { location.href = 'pegawai.html'; }, 900);
}

document.querySelectorAll('#sidebar [aria-label="Sembunyikan menu"], #topbar [aria-label="Tampilkan menu"]').forEach(button => button.addEventListener('click', () => document.body.classList.toggle('sb-hidden')));
document.querySelectorAll('[data-validate-field]').forEach(input => {
  const field = input.dataset.validateField;
  input.addEventListener('input', () => liveCheck(field));
  input.addEventListener('blur', () => blurCheck(field));
  input.addEventListener('keydown', event => { if (event.key === 'Enter') submitForm(); });
});
document.querySelector('[data-action="toggle-password"]').addEventListener('click', toggleSandi);
document.querySelector('#sw').addEventListener('click', toggleAktif);
document.querySelector('#btnSave').addEventListener('click', submitForm);
document.body.classList.add('sb-hidden');
$('fNama').focus();
