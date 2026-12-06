/* ====== STATE ====== */
let aktif = true;
const editId = new URLSearchParams(location.search).get('id');   // ada = mode edit (PUT)

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2600);
}

/* ====== VALIDASI (sisi klien; backend tetap validasi ulang + cek keunikan) ====== */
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
  if (!v) return '';   // opsional
  if (!/^\+?\d*$/.test(v)) return 'Nomor hanya boleh berisi angka, tanpa huruf, spasi, atau simbol lain.';
  if (full) {
    if (!/^(\+62|08)/.test(v)) return 'Nomor harus diawali +62 atau 08.';
    const d = v.replace('+', '').length;
    if (d < 10 || d > 15) return 'Nomor harus 10-15 digit.';
  }
  return '';
}
function checkSandi(v, full) {
  if (!v) return editId ? '' : 'Password wajib diisi.';   // saat edit boleh kosong = tidak diubah
  if (full) {
    if (v.length < 8) return 'Password minimal 8 karakter.';
    if (v.length > 72) return 'Password maksimal 72 karakter.';
    if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return 'Password harus mengandung huruf dan angka.';
  }
  return '';
}
const FIELDS = {
  nama: ['fNama', 'eNama', checkNama], email: ['fEmail', 'eEmail', checkEmail],
  nomor: ['fNomor', 'eNomor', checkNomor], sandi: ['fSandi', 'eSandi', checkSandi]
};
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
function toggleSandi() {
  const i = $('fSandi'), show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  $('eyeIco').className = show ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
}
function toggleAktif() {
  aktif = !aktif;
  $('sw').setAttribute('aria-checked', aktif);
  $('sw').style.background = aktif ? '#3478FF' : '#B8B8B8';
  $('swKnob').style.left = aktif ? '1.375rem' : '0.125rem';
}

async function submitForm() {
  const nama = $('fNama').value.trim().replace(/\s+/g, ' '),
        email = $('fEmail').value.trim(),
        nomor = $('fNomor').value.trim(),
        sandi = $('fSandi').value;
  const errs = { nama: checkNama(nama, true), email: checkEmail(email, true), nomor: checkNomor(nomor, true), sandi: checkSandi(sandi, true) };
  Object.keys(errs).forEach(f => showErr(f, errs[f]));
  const first = Object.keys(errs).find(f => errs[f]);
  if (first) return $(FIELDS[first][0]).focus();

  const body = { nama, email, nomor: nomor || null };
  if (sandi) body.password = sandi;
  if (!editId) body.aktif = aktif;

  $('btnSave').disabled = true;
  try {
    const res = await fetch(editId ? '/api/pegawai/' + encodeURIComponent(editId) : '/api/pegawai', {
      method: editId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));

    if (res.status === 401) return location.replace('Login.html');
    if (res.status === 403) return location.replace('Dashboard.html');
    if (res.status === 422) {                       // validasi backend (mis. email/nomor sudah dipakai)
      const er = data.errors || {};
      showErr('nama', er.nama); showErr('email', er.email);
      showErr('nomor', er.nomor); showErr('sandi', er.password);
      const f = ['nama', 'email', 'nomor', 'sandi'].find(k => er[k === 'sandi' ? 'password' : k]);
      if (f) $(FIELDS[f][0]).focus();
      $('btnSave').disabled = false;
      return;
    }
    if (!res.ok) throw new Error(data.error || 'HTTP ' + res.status);

    toast(editId ? 'Data pegawai diperbarui.' : 'Pegawai ditambahkan.');
    setTimeout(() => { location.href = 'KelolaPegawai.html'; }, 900);
  } catch (err) {
    toast('Gagal menyimpan: ' + err.message);
    $('btnSave').disabled = false;
  }
}

/* ====== EVENT ====== */
document.querySelectorAll('#sidebar [aria-label="Sembunyikan menu"], #topbar [aria-label="Tampilkan menu"]')
  .forEach(b => b.addEventListener('click', () => document.body.classList.toggle('sb-hidden')));
document.querySelectorAll('[data-validate-field]').forEach(input => {
  const field = input.dataset.validateField;
  input.addEventListener('input', () => liveCheck(field));
  input.addEventListener('blur', () => blurCheck(field));
  input.addEventListener('keydown', e => { if (e.key === 'Enter') submitForm(); });
});
document.querySelector('[data-action="toggle-password"]').addEventListener('click', toggleSandi);
$('sw').addEventListener('click', toggleAktif);
$('btnSave').addEventListener('click', submitForm);
document.body.classList.add('sb-hidden');

/* ====== MODE EDIT: isi form dari GET /api/pegawai ====== */
(async () => {
  if (editId) {
    document.title = 'SIMASIF - Edit Pegawai';
    document.querySelector('h1').textContent = 'Edit Pegawai';
    document.querySelector('main > p').textContent = 'Ubah data akun pegawai. Kosongkan password jika tidak ingin mengubahnya.';
    $('btnSave').textContent = 'Simpan Perubahan';
    $('btnSave').disabled = true;
    $('rowAktif').classList.add('hidden');   // status aktif diubah dari halaman Kelola Pegawai
    $('sandiHint').textContent = 'Kosongkan jika tidak diubah. Jika diisi: minimal 8 karakter, huruf dan angka.';
    try {
      const res = await fetch('/api/pegawai');
      if (res.status === 401) return location.replace('Login.html');
      if (res.status === 403) return location.replace('Dashboard.html');
      const list = (await res.json().catch(() => ({}))).data || [];
      const p = list.find(x => x.id === editId);
      if (!p) throw new Error('Pegawai tidak ditemukan.');
      $('fNama').value = p.nama; $('fEmail').value = p.email; $('fNomor').value = p.nomor || '';
      $('btnSave').disabled = false;
    } catch (err) {
      toast('Gagal memuat data pegawai: ' + err.message);
      setTimeout(() => { location.href = 'KelolaPegawai.html'; }, 1500);
      return;
    }
  }
  $('fNama').focus();
})();