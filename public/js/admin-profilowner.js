/* ====== DATA (GET /api/profil) ====== */
let profil = { nama: '', email: '', nomor: '', role: '', loginTerakhir: null };

async function api(url, opt = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opt });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { location.replace('Login.html'); throw new Error('Belum masuk.'); }
  if (!res.ok) { const e = new Error(data.error || Object.values(data.errors || {}).join(' ') || 'HTTP ' + res.status); e.status = res.status; e.data = data; throw e; }
  return data;
}

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const fmtDT = d => d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}` : '-';
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2600); }
function eye(id, btn) { const i = $(id), show = i.type === 'password'; i.type = show ? 'text' : 'password'; btn.firstElementChild.className = show ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'; }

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
  if (full && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Format email tidak valid.';
  return '';
}
function checkNomor(v, full) {
  if (!v) return '';
  if (!/^\+?\d*$/.test(v)) return 'Nomor hanya boleh berisi angka, tanpa huruf, spasi, atau simbol lain.';
  if (full) {
    if (!/^(\+62|08)/.test(v)) return 'Nomor harus diawali +62 atau 08.';
    const d = v.replace('+', '').length;
    if (d < 10 || d > 15) return 'Nomor harus 10-15 digit.';
  }
  return '';
}
function checkSandiBaru(v, lama) {   // aturan sama dengan backend (ValidateAuth::passwordError)
  if (!v) return 'Password baru wajib diisi.';
  if (v.length < 8) return 'Password baru minimal 8 karakter.';
  if (v.length > 72) return 'Password baru maksimal 72 karakter.';
  if (!/\p{L}/u.test(v) || !/\d/.test(v)) return 'Password harus mengandung huruf dan angka.';
  if (v === lama) return 'Password baru tidak boleh sama dengan password saat ini.';
  return '';
}
const emailBerubah = () => $('pEmail').value.trim().toLowerCase() !== profil.email.toLowerCase();
const RULES = {
  pNama: [checkNama, 'ePNama'], pEmail: [checkEmail, 'ePEmail'], pNomor: [checkNomor, 'ePNomor'],
  pSandi: [(v) => emailBerubah() && !v ? 'Password saat ini wajib diisi untuk mengganti email.' : '', 'ePSandi'],
  gLama: [(v) => v ? '' : 'Password saat ini wajib diisi.', 'eGLama'],
  gBaru: [(v, full) => !v ? 'Password baru wajib diisi.' : full ? checkSandiBaru(v, $('gLama').value) : '', 'eGBaru'],
  gUlang: [(v) => !v ? 'Ulangi password baru.' : v !== $('gBaru').value ? 'Password tidak sama dengan password baru.' : '', 'eGUlang']
};
const value = id => ['pSandi', 'gLama', 'gBaru', 'gUlang'].includes(id) ? $(id).value : $(id).value.trim();
function show(id, msg) {
  const inp = $(id), e = $(RULES[id][1]);
  e.textContent = msg || ''; e.classList.toggle('hidden', !msg);
  inp.style.borderColor = msg ? '#F87171' : ''; inp.style.background = msg ? '#FEF2F2' : '';
  inp.setAttribute('aria-invalid', msg ? 'true' : 'false');
}
function live(id) {
  const v = value(id), r = RULES[id][0];
  show(id, (id === 'gUlang' && v) ? r(v, false) : (id === 'gBaru' || id === 'pSandi' ? (v ? '' : r(v, false)) : r(v, false)));
}
function blur_(id) { const v = value(id); if (v) show(id, RULES[id][0](v, true)); }
function syncEmail() {
  const need = emailBerubah(), s = $('pSandi');
  s.disabled = !need; if (!need) { s.value = ''; show('pSandi', ''); }
}

/* ====== AKSI ====== */
async function saveProfile() {
  const nama = $('pNama').value.trim().replace(/\s+/g, ' '), email = $('pEmail').value.trim(), nomor = $('pNomor').value.trim();
  const errs = { pNama: checkNama(nama, true), pEmail: checkEmail(email, true), pNomor: checkNomor(nomor, true), pSandi: RULES.pSandi[0]($('pSandi').value) };
  Object.keys(errs).forEach(k => show(k, errs[k]));
  const first = Object.keys(errs).find(k => errs[k]);
  if (first) return $(first).focus();

  const body = { nama, email, nomor: nomor || null };
  if (emailBerubah()) body.password_saat_ini = $('pSandi').value;
  try {
    const d = (await api('/api/profil', { method: 'PUT', body: JSON.stringify(body) })).data;
    applyProfil(d);
    $('pSandi').value = ''; syncEmail();
    try { sessionStorage.setItem('simasifUser', JSON.stringify({ id: d.id, nama: d.nama, email: d.email, role: d.role.toLowerCase() })); } catch (_) { }
    toast('Profil berhasil disimpan.');
  } catch (e) {
    if (e.status === 422 && e.data.errors) {
      const er = e.data.errors, map = { nama: 'pNama', email: 'pEmail', nomor: 'pNomor', password_saat_ini: 'pSandi' };
      Object.entries(map).forEach(([k, id]) => { if (er[k]) show(id, er[k]); });
      const f = Object.entries(map).find(([k]) => er[k]); if (f) $(f[1]).focus();
    } else if (e.message !== 'Belum masuk.') toast(e.message);
  }
}

async function changePassword() {
  const errs = { gLama: RULES.gLama[0]($('gLama').value), gBaru: RULES.gBaru[0]($('gBaru').value, true), gUlang: RULES.gUlang[0]($('gUlang').value) };
  Object.keys(errs).forEach(k => show(k, errs[k]));
  const first = Object.keys(errs).find(k => errs[k]);
  if (first) return $(first).focus();

  try {
    await api('/api/profil/password', { method: 'PUT', body: JSON.stringify({ password_saat_ini: $('gLama').value, password_baru: $('gBaru').value }) });
    ['gLama', 'gBaru', 'gUlang'].forEach(k => { $(k).value = ''; $(k).type = 'password'; });
    document.querySelectorAll('#gLama,#gBaru,#gUlang').forEach(i => { const b = i.parentElement.querySelector('i'); if (b) b.className = 'fa-regular fa-eye'; });
    toast('Password berhasil diganti. Sesi di perangkat lain diakhiri.');
  } catch (e) {
    if (e.status === 422 && e.data.errors) {
      const er = e.data.errors;
      if (er.password_saat_ini) show('gLama', er.password_saat_ini);
      if (er.password_baru) show('gBaru', er.password_baru);
      $(er.password_saat_ini ? 'gLama' : 'gBaru').focus();
    } else if (e.message !== 'Belum masuk.') toast(e.message);
  }
}

/* ====== TAMPILAN ====== */
function applyProfil(d) {
  profil = { nama: d.nama, email: d.email, nomor: d.nomor || '', role: d.role, loginTerakhir: d.login_terakhir ? new Date(d.login_terakhir) : profil.loginTerakhir };
  $('pNama').value = profil.nama; $('pEmail').value = profil.email; $('pNomor').value = profil.nomor;
  syncEmail(); renderIdentity();
}
function renderIdentity() {
  $('sub').textContent = `Peran: ${profil.role}, Login terakhir ${fmtDT(profil.loginTerakhir)}`;
  document.querySelectorAll('#sidebar a[href="ProfilOwner.html"] .text-xl, #topbar a[href="ProfilOwner.html"] .text-sm').forEach(el => el.textContent = profil.nama);
}
async function loadProfil() {
  try { applyProfil((await api('/api/profil')).data); }
  catch (e) { if (e.message !== 'Belum masuk.') toast('Gagal memuat profil: ' + e.message); }
}

/* ====== SIDEBAR ====== */
const toggleSb = () => document.body.classList.toggle('sb-hidden');
document.body.classList.add('sb-hidden');   // tampil dengan navbar atas seperti desain
loadProfil();