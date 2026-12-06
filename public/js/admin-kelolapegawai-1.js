/* ====== DATA CONTOH (ganti dengan GET /api/pegawai) ====== */
const dt = (d, h, m) => new Date(2026, 11, d, h, m);

let staff = [], editId = null;

async function api(url, opt = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opt });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { location.replace('Login.html'); throw new Error('Belum masuk.'); }
  if (res.status === 403) { location.replace('Dashboard.html'); throw new Error('Akses ditolak.'); }
  if (!res.ok) { const e = new Error(data.error || Object.values(data.errors || {}).join(' ') || 'HTTP ' + res.status); e.status = res.status; e.data = data; throw e; }
  return data;
}
const toStaff = p => ({ ...p, login: p.login ? new Date(p.login) : null });
async function load() {
  try { staff = (await api('/api/pegawai')).data.map(toStaff); }
  catch (e) { toast('Gagal memuat pegawai: ' + e.message); }
  render();
}

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pad = n => String(n).padStart(2, '0');
const fmtDT = d => d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}` : 'Belum pernah';
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2600); }

/* ====== TABEL ====== */
function render() {
  $('rows').innerHTML = staff.length ? staff.map(p => `
    <div class="border border-gray-200 rounded-lg px-2 py-2.5 grid grid-cols-[1.6fr_2fr_1.5fr_1fr_1.5fr_2.4fr] gap-2 items-center text-sm font-semibold text-center">
      <div class="truncate" title="${esc(p.nama)}">${esc(p.nama)}</div>
      <div class="truncate" title="${esc(p.email)}">${esc(p.email)}</div>
      <div>${esc(p.nomor)}</div>
      <div><span class="inline-block text-xs font-bold px-3 py-0.5 rounded-md ${p.aktif ? 'bg-[#00D100] text-black' : 'bg-[#A0A0A0] text-black'}">${p.aktif ? 'Aktif' : 'Nonaktif'}</span></div>
      <div>${fmtDT(p.login)}</div>
      <div class="flex items-center justify-center gap-2 flex-wrap">
        <button type="button" data-action="edit" data-staff-id="${esc(p.id)}" class="bg-[#FFE600] hover:bg-yellow-400 text-sm font-medium px-3 py-0.5 rounded-md inline-flex items-center gap-1.5"><i class="fa-solid fa-pencil text-xs"></i> Edit</button>
        ${p.aktif
          ? `<button type="button" data-action="set-active" data-staff-id="${esc(p.id)}" data-active="false" class="bg-black hover:bg-gray-800 text-white text-sm font-medium px-3 py-0.5 rounded-md">Nonaktifkan</button>`
          : `<button type="button" data-action="set-active" data-staff-id="${esc(p.id)}" data-active="true" class="bg-[#00D100] hover:bg-green-600 text-black text-sm font-medium px-4 py-0.5 rounded-md">Aktifkan</button>`}
        <button type="button" data-action="delete" data-staff-id="${esc(p.id)}" title="Hapus akun" class="bg-[#FF8A8A] hover:bg-[#ff7474] text-black text-sm px-2.5 py-0.5 rounded-md"><i class="fa-regular fa-trash-can"></i></button>
      </div></div>`).join('') : '<p class="text-sm text-gray-500 text-center py-10">Belum ada akun pegawai.</p>';
}
async function setActive(id, on) {
  const p = staff.find(x => x.id === id); if (!p) return;
  const msg = on ? `Aktifkan kembali akun "${p.nama}"?` : `Nonaktifkan akun "${p.nama}"? Pegawai ini langsung tidak bisa login atau mengakses sistem.`;
  if (!confirm(msg)) return;
  try { await api('/api/pegawai/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ aktif: on }) }); }
  catch (e) { return toast('Gagal mengubah status: ' + e.message); }
  p.aktif = on; render();
  toast(on ? `Akun ${p.nama} diaktifkan.` : `Akun ${p.nama} dinonaktifkan.`);
}
async function delStaff(id) {
  const p = staff.find(x => x.id === id); if (!p) return;
  if (!confirm(`Hapus akun "${p.nama}"? Tindakan ini tidak bisa dibatalkan.\nJika pegawai pernah memproses pemesanan atau pembayaran, sebaiknya cukup dinonaktifkan.`)) return;
  try { await api('/api/pegawai/' + encodeURIComponent(id), { method: 'DELETE' }); }
  catch (e) { return toast(e.message); }
  staff = staff.filter(x => x.id !== id); render(); toast('Akun pegawai dihapus.');
}

/* ====== VALIDASI ====== */
function checkNama(v, full) {
  if (!v) return 'Nama pegawai wajib diisi.';
  if (!/^[\p{L}\s]+$/u.test(v)) return 'Nama hanya boleh berisi huruf dan spasi.';
  if (full && v.length < 3) return 'Nama minimal 3 karakter.';
  return '';
}
function checkEmail(v, full) {
  if (!v) return 'Email wajib diisi.';
  if (/\s/.test(v)) return 'Email tidak boleh mengandung spasi.';
  if (full) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Format email tidak valid.';
    if (staff.some(p => p.email.toLowerCase() === v.toLowerCase() && p.id !== editId)) return 'Email sudah digunakan akun lain.';
  }
  return '';
}
function checkNomor(v, full) {
  if (!v) return 'Nomor telepon wajib diisi.';
  if (!/^\+?\d*$/.test(v)) return 'Nomor hanya boleh berisi angka, tanpa huruf, spasi, atau simbol lain.';
  if (full) {
    if (!/^(\+62|08)/.test(v)) return 'Nomor harus diawali +62 atau 08.';
    const d = v.replace('+', '').length;
    if (d < 10 || d > 15) return 'Nomor harus 10-15 digit.';
    if (staff.some(p => p.nomor === v && p.id !== editId)) return 'Nomor telepon sudah digunakan akun lain.';
  }
  return '';
}
function checkSandi(v, full) {
  if (!v) return editId ? '' : 'Kata sandi wajib diisi.';
  if (full) {
    if (v.length < 8) return 'Kata sandi minimal 8 karakter.';
    if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return 'Kata sandi harus mengandung huruf dan angka.';
  }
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
function openForm(id) {
  editId = id || null;
  const p = id ? staff.find(x => x.id === id) : null;
  $('formTitle').textContent = p ? 'Edit Pegawai' : 'Tambah Pegawai';
  $('fNama').value = p ? p.nama : ''; $('fEmail').value = p ? p.email : ''; $('fNomor').value = p ? p.nomor : ''; $('fSandi').value = '';
  $('sandiHint').textContent = p ? '(kosongkan jika tidak diubah)' : '';
  $('fSandi').type = 'password'; $('eyeIco').className = 'fa-regular fa-eye';
  Object.keys(FIELDS).forEach(f => showErr(f, ''));
  $('formModal').classList.remove('hidden'); $('formModal').classList.add('flex');
  setTimeout(() => $('fNama').focus(), 0);
}
function closeForm() { $('formModal').classList.add('hidden'); $('formModal').classList.remove('flex'); }
function toggleSandi() { const i = $('fSandi'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; $('eyeIco').className = show ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'; }
async function saveForm() {
  const nama = $('fNama').value.trim().replace(/\s+/g, ' '), email = $('fEmail').value.trim(), nomor = $('fNomor').value.trim(), sandi = $('fSandi').value;
  const errs = { nama: checkNama(nama, true), email: checkEmail(email, true), nomor: checkNomor(nomor, true), sandi: checkSandi(sandi, true) };
  Object.keys(errs).forEach(f => showErr(f, errs[f]));
  const first = Object.keys(errs).find(f => errs[f]);
  if (first) return $(FIELDS[first][0]).focus();

  const body = { nama, email, nomor: nomor || null };
  if (sandi) body.password = sandi;
  const btn = document.querySelector('[data-action="save"]'); btn.disabled = true;
  try {
    const url = editId ? '/api/pegawai/' + encodeURIComponent(editId) : '/api/pegawai';
    const d = (await api(url, { method: editId ? 'PUT' : 'POST', body: JSON.stringify(body) })).data;
    if (editId) { Object.assign(staff.find(p => p.id === editId), toStaff(d)); toast('Data pegawai diperbarui.'); }
    else { staff.push(toStaff(d)); toast('Pegawai ditambahkan.'); }
    closeForm(); render();
  } catch (e) {
    if (e.status === 422) {                       // validasi backend -> tampilkan di field
      const er = e.data.errors || {};
      showErr('nama', er.nama); showErr('email', er.email); showErr('nomor', er.nomor); showErr('sandi', er.password);
    } else toast('Gagal menyimpan: ' + e.message);
  } finally { btn.disabled = false; }
}

document.querySelectorAll('#sidebar [aria-label="Sembunyikan menu"], #topbar [aria-label="Tampilkan menu"]').forEach(button => button.addEventListener('click', () => document.body.classList.toggle('sb-hidden')));
document.querySelector('[data-action="add"]').addEventListener('click', () => openForm());
document.querySelector('[data-action="toggle-password"]').addEventListener('click', toggleSandi);
document.querySelector('[data-action="cancel"]').addEventListener('click', closeForm);
document.querySelector('[data-action="save"]').addEventListener('click', saveForm);
document.querySelectorAll('[data-validate-field]').forEach(input => {
  const field = input.dataset.validateField;
  input.addEventListener('input', () => liveCheck(field));
  input.addEventListener('blur', () => blurCheck(field));
});
$('rows').addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action, staffId } = button.dataset;
  if (action === 'edit') openForm(staffId);
  if (action === 'set-active') setActive(staffId, button.dataset.active === 'true');
  if (action === 'delete') delStaff(staffId);
});
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeForm(); });
document.body.classList.add('sb-hidden');
load();
