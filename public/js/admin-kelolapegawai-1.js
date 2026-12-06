/* ====== DATA CONTOH (ganti dengan GET /api/pegawai) ====== */
const dt = (d, h, m) => new Date(2026, 11, d, h, m);

let staff = [];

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

document.querySelectorAll('#sidebar [aria-label="Sembunyikan menu"], #topbar [aria-label="Tampilkan menu"]').forEach(button => button.addEventListener('click', () => document.body.classList.toggle('sb-hidden')));

document.querySelector('[data-action="add"]').addEventListener('click', () => {
  location.href = 'TambahPegawai.html';
});

$('rows').addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const { action, staffId } = button.dataset;

  if (action === 'edit') {
    location.href = 'TambahPegawai.html?id=' + encodeURIComponent(staffId);
  }

  if (action === 'set-active') {
    setActive(staffId, button.dataset.active === 'true');
  }

  if (action === 'delete') {
    delStaff(staffId);
  }
});

document.body.classList.add('sb-hidden');
load();