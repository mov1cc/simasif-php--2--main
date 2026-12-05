/* ====== DATA CONTOH (ganti dengan GET /api/audit-log?dari=&sampai=&modul=&pengguna=&halaman=) ====== */
const USERS = [['Risky', 'Pegawai'], ['Ayu Wardatul Widad', 'Pegawai'], ['Aldo', 'Pegawai'], ['Abie', 'Pegawai'], ['Anonimus', 'Owner']];
const MODUL_COLOR = { Auth: '#C8C8C8', Workflow: '#6A9BFF', Pembayaran: '#4DF04D', User: '#FFB000', Layanan: '#B388FF', Pelanggan: '#7BF0FF' };
const MODULS = Object.keys(MODUL_COLOR);
const FLOW = ['pemesanan_dibuat', 'menunggu_pembayaran', 'pembayaran_diverifikasi', 'terjadwal', 'sesi_foto', 'proses_editing', 'hasil_siap', 'selesai'];
const NOW = new Date();
const KODE = i => 'SF-' + Array.from({ length: 6 }, (_, k) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[(i * 7 + k * 11 + 3) % 32]).join('');
// aktivitas -> [modul, judul, pembuat detail]
const ACT = [
  ['Auth', 'Login Berhasil', (i, u) => ({ role: u[1].toLowerCase(), email: u[0].split(' ')[0].toLowerCase() + '@simasif.local' })],
  ['Auth', 'Logout', null],
  ['Workflow', 'Ubah Status Pemesanan', i => { const f = i % 7; return { ke: FLOW[f + 1], dari: FLOW[f], catatan: i % 4 === 0 ? 'Foto sudah dicek pelanggan' : null, kode_unik: KODE(i), pemesanan_id: 10 + (i % 40) }; }],
  ['Pembayaran', 'Verifikasi pembayaran (lunas)', i => ({ metode: i % 2 ? 'transfer' : 'langsung', kode_unik: KODE(i), jumlah_bayar: [75000, 120000, 30000, 45000][i % 4] + '.00', transaksi_id: 1 + (i % 60) })],
  ['Pembayaran', 'Tolak pembayaran', i => ({ metode: 'transfer', kode_unik: KODE(i), alasan: 'Nominal tidak sesuai', transaksi_id: 1 + (i % 60) })],
  ['User', 'Ubah akun pegawai', i => ({ id: 1 + (i % 4), perubahan: { nama: { ke: 'Ayu Wardatul Widad', dari: 'Pegawai Demo' } } })],
  ['Layanan', 'Ubah harga layanan', i => ({ id: 1 + (i % 6), perubahan: { harga_tunggal: { ke: 75000, dari: 70000 } } })],
  ['Pelanggan', 'Tambah pelanggan', i => ({ id: 20 + i, nama: 'Pelanggan Baru', nomor: '08123456789' })]
];
const ACT_PATTERN = [0, 2, 3, 1, 0, 2, 5, 0, 1, 3, 4, 0, 2, 6, 1, 7, 0, 2, 3, 1];
const logs = Array.from({ length: 174 }, (_, i) => {
  const [modul, judul, mk] = ACT[ACT_PATTERN[i % ACT_PATTERN.length]], u = USERS[(i * 3 + (i % 5)) % USERS.length];
  const d = new Date(NOW.getTime() - i * 372 * 60000);
  return { id: 'l' + i, waktu: d, user: u[0], role: u[1], modul, aktivitas: judul, detail: mk ? mk(i, u) : null, ip: i % 6 === 5 ? '192.168.1.' + (10 + i % 40) : '127.0.0.1' };
});

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtDT = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/* ====== FILTER ====== */
$('modulF').innerHTML = '<option value="semua">Semua Modul</option>' + MODULS.map(m => `<option>${m}</option>`).join('');
$('userF').innerHTML = '<option value="semua">Semua Pengguna</option>' + USERS.map(u => `<option>${esc(u[0])}</option>`).join('');
const today = new Date(); today.setHours(0, 0, 0, 0);
$('dari').value = ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29));
$('sampai').value = ymd(today);
let filt = { dari: parse($('dari').value), sampai: parse($('sampai').value), modul: 'semua', user: 'semua' }, page = 1, open = new Set();
const PER = 10;
function applyFilter() {
  const a = $('dari').value, b = $('sampai').value, e = $('eRange');
  if (!a || !b) { e.textContent = 'Tanggal awal dan akhir wajib diisi.'; e.classList.remove('hidden'); return; }
  if (parse(a) > parse(b)) { e.textContent = 'Tanggal akhir tidak boleh sebelum tanggal awal.'; e.classList.remove('hidden'); return; }
  e.classList.add('hidden');
  filt = { dari: parse(a), sampai: parse(b), modul: $('modulF').value, user: $('userF').value }; page = 1;
  render();
}
function filtered() {
  const end = new Date(filt.sampai); end.setDate(end.getDate() + 1);
  return logs.filter(l => l.waktu >= filt.dari && l.waktu < end && (filt.modul === 'semua' || l.modul === filt.modul) && (filt.user === 'semua' || l.user === filt.user));
}

/* ====== TAMPILAN ====== */
function toggle(id) { open.has(id) ? open.delete(id) : open.add(id); render(); }
function row(l) {
  const isOpen = open.has(l.id);
  return `<div class="border border-gray-200 rounded-lg px-3 py-3.5 grid grid-cols-[1.3fr_1.3fr_1.2fr_2.6fr_1fr] gap-2 items-center">
    <div class="text-center font-semibold text-sm">${fmtDT(l.waktu)}</div>
    <div class="text-center"><div class="font-semibold text-sm">${esc(l.user)}</div><div class="text-[10px] text-gray-500">${esc(l.role)}</div></div>
    <div class="text-center"><span class="inline-block text-sm font-semibold px-4 py-0.5 rounded-lg" style="background:${MODUL_COLOR[l.modul] || '#C8C8C8'}">${esc(l.modul)}</span></div>
    <div class="min-w-0"><div class="font-semibold text-sm">${esc(l.aktivitas)}</div>
      ${l.detail ? `<button type="button" data-toggle-log="${l.id}" aria-expanded="${isOpen}" class="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-black"><i class="fa-solid ${isOpen ? 'fa-caret-down' : 'fa-caret-right'} w-3"></i> Detail</button>
        ${isOpen ? `<pre class="mt-2 bg-[#F7F7F7] border border-gray-200 rounded-lg p-3 text-[10px] leading-snug font-mono overflow-auto max-h-64 max-w-md">${esc(JSON.stringify(l.detail, null, 2))}</pre>` : ''}` : ''}</div>
    <div class="text-center font-semibold text-sm">${esc(l.ip)}</div></div>`;
}
function render() {
  const all = filtered(), pages = Math.max(1, Math.ceil(all.length / PER));
  page = Math.min(Math.max(page, 1), pages);
  $('sub').textContent = `Riwayat aktivitas pengguna internal. Total ${all.length} catatan.`;
  $('rows').innerHTML = all.length ? all.slice((page - 1) * PER, page * PER).map(row).join('') : '<p class="text-sm text-gray-500 text-center py-10">Tidak ada catatan pada filter ini.</p>';
  renderPager(pages);
}
function renderPager(pages) {
  const nav = 'w-9 h-9 rounded-full bg-white text-black border border-gray-200 flex items-center justify-center shadow-md disabled:opacity-40 disabled:cursor-not-allowed';
  let from = Math.max(1, page - 3), to = Math.min(pages, from + 6); from = Math.max(1, to - 6);
  let nums = '';
  for (let i = from; i <= to; i++) nums += `<button type="button" data-page="${i}" class="w-7 h-7 rounded-full text-sm font-bold ${i === page ? 'bg-[#FFE600]' : ''} text-black">${i}</button>`;
  $('pager').innerHTML = `
    <button type="button" class="${nav}" ${page <= 1 ? 'disabled' : ''} data-page="${page - 1}" title="Sebelumnya"><i class="fa-solid fa-chevron-left"></i></button>
    <div class="bg-white border border-gray-200 rounded-full px-1.5 py-1 flex items-center gap-1 shadow-md">${nums}</div>
    <button type="button" class="${nav}" ${page >= pages ? 'disabled' : ''} data-page="${page + 1}" title="Berikutnya"><i class="fa-solid fa-chevron-right"></i></button>`;
}
function goPage(nextPage) { page = nextPage; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }

const toggleSb = () => document.body.classList.toggle('sb-hidden');
document.body.classList.add('sb-hidden');

document.querySelectorAll('#sidebar [aria-label="Sembunyikan menu"], #topbar [aria-label="Tampilkan menu"]').forEach(button => button.addEventListener('click', toggleSb));
document.querySelectorAll('#dari, #sampai, #modulF, #userF').forEach(input => input.addEventListener('change', applyFilter));
$('rows').addEventListener('click', event => {
  const button = event.target.closest('[data-toggle-log]');
  if (button) toggle(button.dataset.toggleLog);
});
$('pager').addEventListener('click', event => {
  const button = event.target.closest('[data-page]');
  if (button && !button.disabled) goPage(Number(button.dataset.page));
});
render();
