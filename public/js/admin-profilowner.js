/* ====== DATA CONTOH (ganti dengan GET /api/profil) ====== */
let profil = { nama: 'Anonimus', email: 'owner@simasif.local', nomor: '', role: 'Owner', loginTerakhir: new Date(2026, 11, 2, 13, 21) };

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const fmtDT = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2600); }
function eye(id, btn) { const i = $(id), show = i.type === 'password'; i.type = show ? 'text' : 'password'; btn.firstElementChild.className = show ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'; }

/* ====== VALIDASI ====== */
function checkNama(v, full) {   // wajib, hanya huruf & spasi, min. 3 karakter
  if (!v) return 'Nama wajib diisi.';
  if (!/^[\p{L}\s]+$/u.test(v)) return 'Nama hanya boleh berisi huruf dan spasi.';
  if (full && v.length < 3) return 'Nama minimal 3 karakter.';
  return '';
}
function checkEmail(v, full) {  // wajib, format valid (keunikan dicek backend)
  if (!v) return 'Email wajib diisi.';
  if (/\s/.test(v)) return 'Email tidak boleh mengandung spasi.';
  if (full && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Format email tidak valid.';
  return '';
}
function checkNomor(v, full) {  // opsional; bila diisi: angka saja, +62 atau 08, 10-15 digit
  if (!v) return '';
  if (!/^\+?\d*$/.test(v)) return 'Nomor hanya boleh berisi angka, tanpa huruf, spasi, atau simbol lain.';
  if (full) {
    if (!/^(\+62|08)/.test(v)) return 'Nomor harus diawali +62 atau 08.';
    const d = v.replace('+', '').length;
    if (d < 10 || d > 15) return 'Nomor harus 10-15 digit.';
  }
  return '';
}
const emailBerubah = () => $('pEmail').value.trim().toLowerCase() !== profil.email.toLowerCase();
const RULES = {
  pNama: [checkNama, 'ePNama'], pEmail: [checkEmail, 'ePEmail'], pNomor: [checkNomor, 'ePNomor'],
  pSandi: [(v) => emailBerubah() && !v ? 'Password saat ini wajib diisi untuk mengganti email.' : '', 'ePSandi'],
  gLama: [(v) => v ? '' : 'Password saat ini wajib diisi.', 'eGLama'],
  gBaru: [(v, full) => !v ? 'Password baru wajib diisi.' : full && v.length < 8 ? 'Password baru minimal 8 karakter.' : full && v === $('gLama').value ? 'Password baru tidak boleh sama dengan password saat ini.' : '', 'eGBaru'],
  gUlang: [(v) => !v ? 'Ulangi password baru.' : v !== $('gBaru').value ? 'Password tidak sama dengan password baru.' : '', 'eGUlang']
};
const value = id => ['pSandi', 'gLama', 'gBaru', 'gUlang'].includes(id) ? $(id).value : $(id).value.trim();
function show(id, msg) {
  const inp = $(id), e = $(RULES[id][1]);
  e.textContent = msg || ''; e.classList.toggle('hidden', !msg);
  inp.style.borderColor = msg ? '#F87171' : ''; inp.style.background = msg ? '#FEF2F2' : '';
  inp.setAttribute('aria-invalid', msg ? 'true' : 'false');
}
function live(id) {   // saat mengetik: pesan "wajib" & karakter terlarang; untuk kolom ulangi, cek kecocokan
  const v = value(id), r = RULES[id][0];
  show(id, (id === 'gUlang' && v) ? r(v, false) : (id === 'gBaru' || id === 'pSandi' ? (v ? '' : r(v, false)) : r(v, false)));
}
function blur_(id) { const v = value(id); if (v) show(id, RULES[id][0](v, true)); }
function syncEmail() {   // password saat ini hanya diperlukan jika email diganti
  const need = emailBerubah(), s = $('pSandi');
  s.disabled = !need; if (!need) { s.value = ''; show('pSandi', ''); }
}

/* ====== AKSI ====== */
function saveProfile() {
  const nama = $('pNama').value.trim().replace(/\s+/g, ' '), email = $('pEmail').value.trim(), nomor = $('pNomor').value.trim();
  const errs = { pNama: checkNama(nama, true), pEmail: checkEmail(email, true), pNomor: checkNomor(nomor, true), pSandi: RULES.pSandi[0]($('pSandi').value) };
  Object.keys(errs).forEach(k => show(k, errs[k]));
  const first = Object.keys(errs).find(k => errs[k]);
  if (first) return $(first).focus();
  // sambungkan ke PUT /api/profil { nama, email, nomor: nomor || null, password_saat_ini? }; backend memverifikasi password saat email diganti
  Object.assign(profil, { nama, email, nomor });
  $('pSandi').value = ''; syncEmail(); renderIdentity();
  toast('Profil berhasil disimpan.');
}
function changePassword() {
  const errs = { gLama: RULES.gLama[0]($('gLama').value), gBaru: RULES.gBaru[0]($('gBaru').value, true), gUlang: RULES.gUlang[0]($('gUlang').value) };
  Object.keys(errs).forEach(k => show(k, errs[k]));
  const first = Object.keys(errs).find(k => errs[k]);
  if (first) return $(first).focus();
  // sambungkan ke PUT /api/profil/password { password_saat_ini, password_baru }; backend memverifikasi password lama, meng-hash yang baru, dan mengakhiri sesi lain
  ['gLama', 'gBaru', 'gUlang'].forEach(k => { $(k).value = ''; $(k).type = 'password'; });
  document.querySelectorAll('#gLama,#gBaru,#gUlang').forEach(i => { const b = i.parentElement.querySelector('i'); if (b) b.className = 'fa-regular fa-eye'; });
  toast('Password berhasil diganti.');
}

/* ====== TAMPILAN ====== */
function renderIdentity() {
  $('sub').textContent = `Peran: ${profil.role}, Login terakhir ${fmtDT(profil.loginTerakhir)}`;
  document.querySelectorAll('#sidebar a[href="profil.html"] .text-xl, #topbar a[href="profil.html"] .text-sm').forEach(el => el.textContent = profil.nama);
}
$('pNama').value = profil.nama; $('pEmail').value = profil.email; $('pNomor').value = profil.nomor;
syncEmail(); renderIdentity();

/* ====== SIDEBAR ====== */
const toggleSb = () => document.body.classList.toggle('sb-hidden');
document.body.classList.add('sb-hidden');   // tampil dengan navbar atas seperti desain