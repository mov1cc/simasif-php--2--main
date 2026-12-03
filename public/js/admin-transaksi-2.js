let trx = [];
let q = '', fStatus = 'semua', fMetode = 'semua', sort = 'default', page = 1, actId = null;
const PER = 10;

async function api(url, opt = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opt });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || Object.values(data.errors || {}).join(' ') || 'HTTP ' + res.status); e.status = res.status; throw e; }
  return data;
}
const hue = s => [...s].reduce((a, c) => a + c.charCodeAt(0), 0);
const toTrx = o => ({ ...o, ci: hue(o.id), waktu: o.waktu ? new Date(o.waktu) : null });
async function loadTrx() {
  try { trx = (await api('/api/transaksi')).data.map(toTrx); }
  catch (e) { toast('Gagal memuat transaksi: ' + e.message); }
  refresh();
}

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pad = n => String(n).padStart(2, '0');
const fmtDT = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())} WIB`;
const money = n => 'Rp' + Number(n).toLocaleString('id-ID');
const AV = ['#7FA8FF', '#FF8A8A', '#00C800'];
const STATUS = { 'Lunas': '#8EF08E', 'Ditolak': '#FF8A8A', 'Menunggu Verifikasi': '#FFE033', 'Belum Dibayar': '#C4C4C4' };
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2600);
}
function openModal(id) { $(id).classList.remove('hidden'); $(id).classList.add('flex'); }
function closeModal(id) { $(id).classList.add('hidden'); $(id).classList.remove('flex'); }

/* ====== STATISTIK ====== */
function renderStats() {
  const sc = (icon, title, sub, l, r) => `
    <div class="bg-white rounded-xl border-2 border-[#FFE600] shadow-md overflow-hidden flex flex-col">
      <div class="relative p-4 pt-9 flex-1"><i class="${icon} absolute top-3 right-4 text-xl"></i>
        <div class="text-2xl font-bold leading-tight">${title}</div><div class="text-[13px]">${sub}</div></div>
      <div class="bg-[#FFE600] px-4 py-2 flex justify-between gap-2 text-[11px] font-medium"><span>${l}</span><span class="text-right">${r}</span></div>
    </div>`;
  const n = f => trx.filter(f).length;
  $('stats').innerHTML =
    sc('fa-solid fa-user-check', `${n(o => o.status === 'Lunas')} Pemesanan`, 'Total Pemesanan Lunas', 'Pembayaran<br>Menunggu Verifikasi', `${n(o => o.status === 'Menunggu Verifikasi')} Pemesanan`) +
    sc('fa-solid fa-money-bill-transfer', `${n(o => o.metode === 'Transfer')} Pemesanan`, 'Total Pembayaran Metode Transfer', 'Pemesanan<br>Metode Langsung', `${n(o => o.metode === 'Langsung')} Pemesanan`) +
    sc('fa-solid fa-ban', `${n(o => o.status === 'Ditolak')} Pemesanan`, 'Total Pemesanan Ditolak', 'Total Pemesanan Tidak<br>Upload Bukti', `${n(o => o.bukti === 'Belum Ada')} Pemesanan`);
}

/* ====== TABEL ====== */
const COLS = 'grid grid-cols-[2.3fr_1.2fr_1.1fr_1fr_1.1fr_1.7fr_1.3fr_1.5fr_1fr] items-center gap-2';
function renderHead() {
  const ico = sort === 'za' ? 'fa-arrow-down-z-a' : 'fa-arrow-down-a-z';
  const tip = sort === 'az' ? 'Urutkan Z-A' : 'Urutkan A-Z';
  $('thead').innerHTML = `
    <div class="flex items-center"><button type="button" onclick="cycleSort()" title="${tip}" class="w-8 h-8 flex items-center justify-center rounded-md hover:bg-white/20 ${sort === 'default' ? '' : 'bg-white/20'}"><i class="fa-solid ${ico}"></i></button><span class="flex-1">Pelanggan</span></div>
    <div>Kode</div><div>Layanan</div><div>Metode</div><div>Jumlah</div><div>Status</div><div>Bukti</div><div>Aksi</div><div>Pegawai</div>`;
}
function cycleSort() { sort = sort === 'az' ? 'za' : 'az'; renderTable(); }
function filtered() {
  const term = q.trim().toLowerCase(), digits = term.replace(/\D/g, '');
  const rows = trx.filter(o =>
    (fStatus === 'semua' || o.status === fStatus) && (fMetode === 'semua' || o.metode === fMetode) &&
    (!term || o.nama.toLowerCase().includes(term) || o.kode.toLowerCase().includes(term) || (digits && o.nomor.includes(digits))));
  if (sort !== 'default') rows.sort((a, b) => a.nama.localeCompare(b.nama, 'id') * (sort === 'az' ? 1 : -1));
  return rows;
}
const pill = (txt, bg) => `<span class="inline-block text-[11px] font-semibold px-3 py-1 rounded-full whitespace-nowrap" style="background:${bg}">${esc(txt)}</span>`;
function buktiCell(o) {
  if (o.bukti === 'Tersedia') return `<button type="button" onclick="showProof('${o.id}')" class="bg-[#FFE600] hover:bg-yellow-400 text-xs font-bold px-3 py-1 rounded-full shadow inline-flex items-center gap-1.5"><i class="fa-regular fa-eye"></i> Tersedia</button>`;
  if (o.bukti === 'Tidak Perlu') return '<span class="inline-block bg-black text-white text-xs font-bold px-4 py-1 rounded-full">Tidak Perlu</span>';
  return '<span class="inline-block bg-gray-300 text-gray-700 text-xs font-bold px-3 py-1 rounded-full">Belum Ada</span>';
}
function aksiCell(o) {
  if (o.status === 'Menunggu Verifikasi') {
    return `<div class="flex items-center justify-center gap-4">
      <button type="button" onclick="openReject('${o.id}')" title="Tolak pembayaran" class="w-8 h-8 rounded-full bg-red-600 hover:bg-red-700 text-white shadow flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
      <button type="button" onclick="verify('${o.id}')" title="Verifikasi pembayaran" class="w-8 h-8 rounded-full bg-[#00C800] hover:bg-green-600 text-white shadow flex items-center justify-center"><i class="fa-solid fa-check"></i></button></div>`;
  }
  if (o.status === 'Belum Dibayar') return '<div class="text-xs text-gray-500">Menunggu bukti dari pelanggan</div>';
  return `<div title="${esc(o.alasan)}"><div class="font-bold text-sm">${o.status === 'Lunas' ? 'Diverifikasi' : 'Ditolak'}</div><div class="text-[10px] text-gray-500 font-medium">${o.waktu ? fmtDT(o.waktu) : ''}</div></div>`;
}
function row(o) {
  return `<div class="${COLS} bg-white rounded-lg border border-gray-200 shadow-md px-4 py-3 text-center">
    <div class="flex items-center gap-4 min-w-0">
      <span class="w-11 h-11 rounded-full flex items-center justify-center font-semibold text-lg flex-shrink-0" style="background:${AV[o.ci % 3]}">${esc(o.nama.charAt(0).toUpperCase())}</span>
      <div class="min-w-0 flex-1"><div class="font-bold text-sm truncate" title="${esc(o.nama)}">${esc(o.nama)}</div><div class="text-gray-500 font-semibold text-sm">${esc(o.nomor)}</div></div></div>
    <div class="font-bold text-sm">${esc(o.kode)}</div>
    <div class="font-semibold text-sm">${esc(o.layanan)}</div>
    <div class="font-semibold text-sm">${esc(o.metode)}</div>
    <div class="font-semibold text-sm">${money(o.jumlah)}</div>
    <div>${pill(o.status, STATUS[o.status] || '#D9D9D9')}</div>
    <div>${buktiCell(o)}</div>
    <div>${aksiCell(o)}</div>
    <div class="font-semibold text-sm">${esc(o.pegawai)}</div></div>`;
}
function renderTable() {
  renderHead();
  const all = filtered(), pages = Math.max(1, Math.ceil(all.length / PER));
  page = Math.min(Math.max(page, 1), pages);
  $('rows').innerHTML = all.length ? all.slice((page - 1) * PER, page * PER).map(row).join('')
    : '<p class="text-sm text-gray-500 text-center py-10">Tidak ada transaksi yang cocok.</p>';
  renderPager(pages);
}
function renderPager(pages) {
  const nav = 'w-9 h-9 rounded-full bg-white text-black border border-gray-200 flex items-center justify-center shadow-md disabled:opacity-40 disabled:cursor-not-allowed';
  let nums = '';
  for (let i = 1; i <= pages; i++)
    nums += `<button type="button" onclick="goPage(${i})" class="w-7 h-7 rounded-full text-sm font-bold ${i === page ? 'bg-[#FFE600]' : ''} text-black">${i}</button>`;
  $('pager').innerHTML = `
    <button type="button" class="${nav}" ${page <= 1 ? 'disabled' : ''} onclick="goPage(${page - 1})" title="Sebelumnya"><i class="fa-solid fa-chevron-left"></i></button>
    <div class="bg-white border border-gray-200 rounded-full px-1.5 py-1 flex items-center gap-1 shadow-md">${nums}</div>
    <button type="button" class="${nav}" ${page >= pages ? 'disabled' : ''} onclick="goPage(${page + 1})" title="Berikutnya"><i class="fa-solid fa-chevron-right"></i></button>`;
}
function goPage(p) { page = p; renderTable(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
function refresh() { renderStats(); renderTable(); }

/* ====== BUKTI PEMBAYARAN ====== */
function showProof(id) {
  const o = trx.find(x => x.id === id); if (!o) return;
  const kv = (k, v) => `<div class="flex gap-3 bg-[#F5F5F5] rounded-md px-3 py-1.5 text-sm"><div class="w-28 font-semibold flex-shrink-0">${k}</div><div class="min-w-0 flex-1">${v}</div></div>`;
  const pending = o.status === 'Menunggu Verifikasi';
  // gambar bukti dari backend, mis. <img src="/api/transaksi/:id/bukti">; di sini hanya pratinjau kosong
  $('proofBody').innerHTML = `
    <img src="/api/transaksi/${encodeURIComponent(o.id)}/bukti" alt="Bukti pembayaran ${esc(o.kode)}" class="rounded-xl w-full max-h-[28rem] object-contain bg-[#7F7F7F]">
    <div class="flex flex-col gap-1.5 mt-4">
      ${kv('Pelanggan', esc(o.nama))}${kv('Kode', esc(o.kode))}${kv('Layanan', esc(o.layanan))}${kv('Jumlah', money(o.jumlah))}${kv('Status', pill(o.status, STATUS[o.status] || '#D9D9D9'))}
      ${o.alasan ? kv('Alasan ditolak', esc(o.alasan)) : ''}</div>
    ${pending ? `<div class="flex justify-end gap-2 mt-5">
      <button type="button" onclick="closeModal('proofModal'); openReject('${o.id}')" class="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-5 py-2 rounded-md flex items-center gap-2"><i class="fa-solid fa-xmark"></i> Tolak</button>
      <button type="button" onclick="closeModal('proofModal'); verify('${o.id}')" class="bg-[#00C800] hover:bg-green-600 text-white text-xs font-bold px-5 py-2 rounded-md flex items-center gap-2"><i class="fa-solid fa-check"></i> Verifikasi</button></div>` : ''}`;
  openModal('proofModal');
}

/* ====== VERIFIKASI & TOLAK ====== */
async function verify(id) {
  const o = trx.find(x => x.id === id); if (!o || o.status !== 'Menunggu Verifikasi') return;
  if (o.bukti === 'Belum Ada') return toast('Bukti pembayaran belum diunggah.');
  if (!confirm(`Verifikasi pembayaran ${money(o.jumlah)} dari "${o.nama}" (${o.kode})?`)) return;
  try {
    await api(`/api/transaksi/${encodeURIComponent(id)}/verifikasi`, { method: 'PATCH' });
    await loadTrx(); toast(`Pembayaran ${o.kode} diverifikasi. Pemesanan bisa dilanjutkan.`);
  } catch (e) { toast(e.message); if (e.status === 409) loadTrx(); }
}
function openReject(id) {
  const o = trx.find(x => x.id === id); if (!o || o.status !== 'Menunggu Verifikasi') return;
  actId = id; $('alasan').value = ''; showAlasan(''); $('cAlasan').textContent = '0/255';
  $('rejectInfo').innerHTML = `Tolak pembayaran <b>${money(o.jumlah)}</b> dari <b>${esc(o.nama)}</b> (${esc(o.kode)})?`;
  openModal('rejectModal'); setTimeout(() => $('alasan').focus(), 0);
}
/* alasan: aturan sama dengan catatan (maks. 255, ASCII, tanpa HTML/script) */
const MAX_ALASAN = 255;
function checkAlasan(v) {
  const t = v.trim();
  if (!t) return '';
  if (t.length > MAX_ALASAN) return `Alasan maksimal ${MAX_ALASAN} karakter.`;
  if (/[<>]/.test(t)) return 'Alasan tidak boleh mengandung HTML atau script.';
  if (/[\r\n]/.test(t)) return 'Alasan tidak boleh berisi baris baru.';
  if (/[^\x00-\x7F]/.test(t)) return 'Alasan hanya boleh berisi karakter ASCII (tanpa emoji).';
  if (!/^[A-Za-z0-9 .,:;!?()\-_\/'"]+$/.test(t)) return 'Alasan hanya boleh berisi huruf, angka, spasi, dan tanda . , : ; ! ? ( ) - _ / \' "';
  return '';
}
function showAlasan(err) {
  const ta = $('alasan'), e = $('eAlasan');
  e.textContent = err || ''; e.classList.toggle('hidden', !err);
  ta.style.borderColor = err ? '#F87171' : ''; ta.style.background = err ? '#FEF2F2' : '';
}
function liveAlasan() {
  const v = $('alasan').value.trim(), c = $('cAlasan');
  c.textContent = `${v.length}/${MAX_ALASAN}`; c.classList.toggle('text-red-600', v.length > MAX_ALASAN); c.classList.toggle('text-gray-500', v.length <= MAX_ALASAN);
  showAlasan(checkAlasan(v));
}
async function confirmReject() {
  const o = trx.find(x => x.id === actId); if (!o) return;
  const err = checkAlasan($('alasan').value); showAlasan(err);
  if (err) { $('alasan').focus(); return; }
  try {
    await api(`/api/transaksi/${encodeURIComponent(o.id)}/tolak`, { method: 'PATCH', body: JSON.stringify({ alasan: $('alasan').value.trim() || null }) });
    closeModal('rejectModal'); await loadTrx(); toast(`Pembayaran ${o.kode} ditolak. Pelanggan diminta membayar ulang.`);
  } catch (e) { toast(e.message); if (e.status === 409) { closeModal('rejectModal'); loadTrx(); } }
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal('rejectModal'); closeModal('proofModal'); } });

/* ====== SIDEBAR ====== */

const toggleSb = () => {
    const html = document.documentElement;
    const body = document.body;

    html.classList.toggle('sb-hidden');
    body.classList.toggle('sb-hidden');

    const isHidden = html.classList.contains('sb-hidden');

    localStorage.setItem('sidebarHidden', isHidden);
};


// Saat halaman dibuka, ambil kondisi terakhir
document.addEventListener("DOMContentLoaded", () => {

    const isHidden = localStorage.getItem('sidebarHidden');

    if (isHidden === 'true') {
        document.documentElement.classList.add('sb-hidden');
        document.body.classList.add('sb-hidden');
    }

    if (window.innerWidth < 1024 && isHidden === null) {
        document.documentElement.classList.add('sb-hidden');
        document.body.classList.add('sb-hidden');

        localStorage.setItem('sidebarHidden', 'true');
    }

});

loadTrx();
