/* ====== KONFIGURASI ====== */
// Isi rute halaman detail pemesanan. Kosong = tampil pesan "belum tersambung".
const ROUTES = { detail: 'DetailPemesanan.html' };

let orders = [];
let orderStats = { total: 0, selesai: 0, lunas: 0, menunggu_pembayaran: 0, hari_ini: 0, minggu_ini: 0 };
let totalPages = 1;
const hue = s => [...s].reduce((a, c) => a + c.charCodeAt(0), 0);
async function loadOrders() {
  try {
    const params = new URLSearchParams({ q, status: stat, bayar: pay, tanggal: dateStr, sort, page: String(page), per: String(PER) });
    const res = await fetch('/api/pemesanan?' + params), d = await res.json();
    if (!res.ok) throw new Error(d.error || 'HTTP ' + res.status);
    orders = d.data.map(o => ({ ...o, jadwal: new Date(o.jadwal), ci: hue(o.id) }));
    orderStats = d.stats;
    page = d.pagination.page;
    totalPages = d.pagination.pages;
  } catch (e) { toast('Gagal memuat pemesanan: ' + e.message); }
  renderStats(); renderTable();
}
let q = '', stat = 'semua', pay = 'semua', dateStr = '', sort = 'default', page = 1;
const PER = 10;

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pad = n => String(n).padStart(2, '0');
const fmtDate = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const fmtTime = d => `${pad(d.getHours())} : ${pad(d.getMinutes())} WIB`;
const money = n => 'Rp' + Number(n).toLocaleString('id-ID');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = new Date(); TODAY.setHours(0, 0, 0, 0);
const AV = ['#7FA8FF', '#FF8A8A', '#00C800'];   // warna avatar bergantian biru, merah muda, hijau
const STATUS = {
  'Pemesanan Dibuat': '#D9D9D9', 'Menunggu Pembayaran': '#FFE033', 'Pembayaran Diverifikasi': '#6A9BFF', 'Terjadwal': '#F27CF2',
  'Sesi Foto': '#FFB27A', 'Proses Editing': '#7BF0FF', 'Hasil Siap': '#B388FF', 'Selesai': '#86F286'
};
const BAYAR = { 'Belum Dibayar': '#C4C4C4', 'Menunggu Verifikasi': '#FFE033', 'Lunas': '#8EF08E', 'Ditolak': '#FF8A8A' };
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2400);
}
function go(key, id) {
  const url = ROUTES[key];
  if (!url) return toast('Halaman ini belum tersambung.');
  location.href = url + (id ? '?id=' + encodeURIComponent(id) : '');
}

/* ====== STATISTIK ====== */
function renderStats() {
  const sc = (icon, title, sub, l, r) => `
    <div class="bg-white rounded-xl border-2 border-[#FFE600] shadow-md overflow-hidden flex flex-col">
      <div class="relative p-4 pt-10 flex-1"><span class="absolute top-3 right-4 text-2xl leading-none">${icon}</span>
        <div class="text-3xl font-bold leading-tight">${title}</div><div class="text-sm mt-1">${sub}</div></div>
      <div class="bg-[#FFE600] px-4 py-2 flex justify-between gap-2 text-xs font-medium"><span>${l}</span><span class="text-right">${r}</span></div>
    </div>`;
  const dayMs = 86400000, ws = new Date(TODAY); ws.setDate(ws.getDate() - ((TODAY.getDay() + 6) % 7));   // awal minggu (Senin)
  const selesai = orderStats.selesai;
  const verif = orderStats.lunas;
  const hariIni = orderStats.hari_ini;
  const mingguIni = orderStats.minggu_ini;
  const menunggu = orderStats.menunggu_pembayaran;
  const badge = '<span class="relative inline-block"><i class="fa-solid fa-certificate"></i><i class="fa-solid fa-check text-white absolute inset-0 flex items-center justify-center text-[10px]"></i></span>';
  $('stats').innerHTML =
    sc('<i class="fa-solid fa-check-double"></i>', `${selesai} Pemesanan`, 'Total Pemesanan Selesai', 'Total Pemesanan', `${orderStats.total} Pemesanan`) +
    sc(badge, `${verif} Pemesanan`, 'Total Pemesanan Pembayaran Diverifikasi', 'Pesanan Menunggu Pembayaran', `${menunggu} Pemesanan`) +
    sc('<i class="fa-regular fa-calendar-check"></i>', `${hariIni} Pemesanan`, 'Total Pemesanan Hari Ini', 'Total Pemesanan Minggu Ini', `${mingguIni} Pemesanan`);
}

/* ====== FILTER & TABEL ====== */
$('statusF').innerHTML = '<option value="semua">Semua Status</option>' + Object.keys(STATUS).map(s => `<option>${s}</option>`).join('');
$('payF').innerHTML = '<option value="semua">Semua Pembayaran</option>' + Object.keys(BAYAR).map(s => `<option>${s}</option>`).join('');
function setDate(v) { dateStr = v; $('dateText').textContent = v ? v.split('-').reverse().map((x, i) => i === 2 ? x.slice(2) : x).join('/') : 'DD/MM/YY'; $('dateClear').classList.toggle('hidden', !v); page = 1; loadOrders(); }
function clearDate() { $('dateF').value = ''; setDate(''); }

const COLS = 'grid grid-cols-[2.4fr_1.2fr_1.1fr_1.7fr_1.5fr_1fr_1fr] items-center gap-2';
function renderHead() {
  const ico = sort === 'za' ? 'fa-arrow-down-z-a' : 'fa-arrow-down-a-z';
  const tip = sort === 'az' ? 'Urutkan Z-A' : 'Urutkan A-Z';
  $('thead').innerHTML = `
    <div class="flex items-center"><button type="button" onclick="cycleSort()" title="${tip}" class="w-8 h-8 flex items-center justify-center rounded-md hover:bg-white/20 ${sort === 'default' ? '' : 'bg-white/20'}"><i class="fa-solid ${ico}"></i></button><span class="flex-1">Pelanggan</span></div>
    <div>Kode</div><div>Jadwal</div><div>Status</div><div>Pembayaran</div><div>Total</div><div>Aksi</div>`;
}
function cycleSort() { sort = sort === 'az' ? 'za' : 'az'; page = 1; loadOrders(); }   // dua kondisi: A-Z dan Z-A (urutan awal = urutan data)

function filtered() {
  return orders;
}

const pill = (txt, bg) => `<span class="inline-block text-[11px] font-semibold px-3 py-1 rounded-full whitespace-nowrap" style="background:${bg}">${esc(txt)}</span>`;
function row(o) {
  return `<div class="${COLS} bg-white rounded-lg border border-gray-200 shadow-md px-4 py-3 text-center">
    <div class="flex items-center gap-4 min-w-0">
      <span class="w-12 h-12 rounded-full flex items-center justify-center font-semibold text-xl flex-shrink-0" style="background:${AV[o.ci % 3]}">${esc(o.nama.charAt(0).toUpperCase())}</span>
      <div class="min-w-0 flex-1"><div class="font-bold text-sm truncate" title="${esc(o.nama)}">${esc(o.nama)}</div><div class="text-gray-500 font-semibold text-sm">${esc(o.nomor)}</div></div></div>
    <div class="font-bold text-sm">${esc(o.kode)}</div>
    <div><div class="font-bold text-sm">${fmtDate(o.jadwal)}</div><div class="text-[10px] font-semibold">${fmtTime(o.jadwal)}</div></div>
    <div>${pill(o.status, STATUS[o.status] || '#D9D9D9')}</div>
    <div>${pill(o.bayar, BAYAR[o.bayar] || '#C4C4C4')}</div>
    <div class="font-semibold text-sm">${money(o.total)}</div>
    <div><button type="button" onclick="go('detail','${o.id}')" class="bg-[#FFE600] hover:bg-yellow-400 text-sm font-bold px-4 py-1.5 rounded-full shadow inline-flex items-center gap-2"><i class="fa-regular fa-eye"></i> Detail</button></div>
  </div>`;
}
function renderTable() {
  renderHead();
  const rows = filtered();
  $('rows').innerHTML = rows.length ? rows.map(row).join('')
    : '<p class="text-sm text-gray-500 text-center py-10">Tidak ada pemesanan yang cocok.</p>';
  renderPager(totalPages);
}
function renderPager(pages) {
  const nav = 'w-9 h-9 rounded-full bg-white text-black border border-gray-200 flex items-center justify-center shadow-md disabled:opacity-40 disabled:cursor-not-allowed';
  let nums = '';
  const first = Math.max(1, page - 2), last = Math.min(pages, page + 2);
  for (let i = first; i <= last; i++)
    nums += `<button type="button" onclick="goPage(${i})" class="w-7 h-7 rounded-full text-sm font-bold ${i === page ? 'bg-[#FFE600]' : ''} text-black">${i}</button>`;
  $('pager').innerHTML = `
    <button type="button" class="${nav}" ${page <= 1 ? 'disabled' : ''} onclick="goPage(${page - 1})" title="Sebelumnya"><i class="fa-solid fa-chevron-left"></i></button>
    <div class="bg-white border border-gray-200 rounded-full px-1.5 py-1 flex items-center gap-1 shadow-md">${nums}</div>
    <button type="button" class="${nav}" ${page >= pages ? 'disabled' : ''} onclick="goPage(${page + 1})" title="Berikutnya"><i class="fa-solid fa-chevron-right"></i></button>`;
}
function goPage(p) { page = p; loadOrders(); window.scrollTo({ top: 0, behavior: 'smooth' }); }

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

loadOrders();
