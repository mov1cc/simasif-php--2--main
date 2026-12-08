/* ====== KONFIGURASI ====== */
// Isi rute sesuai proyekmu. Kosong = tampil pesan "belum tersambung".
const ROUTES = { tambah: 'FormTambahLayanan.html', edit: 'FormTambahLayanan.html', addOn: 'FormAddon.html', gallery: 'Galeri.html', publik: 'HalamanPelanggan.html#layanan' };

/* ====== DATA (GET /api/layanan) ====== */
let services = [];
const toView = l => ({
  ...l, publik: l.tampil_publik, estimasi: l.estimasi_hasil, maks: l.maks_orang,
  output: l.output.map(o => o.nama), sesi: l.sesi || 0
});
async function api(url, opt = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opt });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || Object.values(data.errors || {}).join(' | ') || 'HTTP ' + res.status);
  return data;
}
async function loadServices() {
  try { services = (await api('/api/layanan')).data.map(toView); }
  catch (e) { toast('Gagal memuat layanan: ' + e.message); }
  refresh();
}
let filter = 'semua', q = '', view = 'grid';

/* ====== HELPER ====== */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const money = n => 'Rp' + Number(n).toLocaleString('id-ID');
const priceOf = s => s.jenis_harga === 'tunggal' ? s.harga_tunggal : Math.min(...s.harga_pilihan.flatMap(g => g.pilihan.map(p => p.harga)));
const priceText = s => s.jenis_harga === 'tunggal' ? money(s.harga_tunggal) + (s.keterangan_harga === 'foto' ? '/foto' : '') : 'Mulai ' + money(priceOf(s));
const omzet = s => s.sesi * priceOf(s);
const unit = d => d ? `${d.nilai} ${d.satuan.toLowerCase()}` : '-';
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2200);
}
function go(key, id) {
  const url = ROUTES[key];
  if (!url) return toast('Halaman ini belum tersambung.');
  location.href = url + (id ? '?id=' + encodeURIComponent(id) : '');
}

/* ====== STATISTIK ====== */
function renderStats() {
  const sc = (icon, color, title, sub, l, r) => `
    <div class="bg-white rounded-xl border-2 border-[#FFE600] shadow-md overflow-hidden flex flex-col">
      <div class="relative p-4 pt-10 flex-1"><i class="${icon} ${color} absolute top-3 right-4 text-2xl"></i>
        <div class="text-3xl font-bold leading-tight">${title}</div><div class="text-sm mt-1">${sub}</div></div>
      <div class="bg-[#FFE600] px-4 py-2 flex justify-between gap-2 text-xs font-medium"><span>${l}</span><span class="text-right">${r}</span></div>
    </div>`;
  const aktif = services.filter(s => s.aktif).length;
  const sorted = [...services].sort((a, b) => b.sesi - a.sesi);
  const top = sorted[0], low = sorted[sorted.length - 1];
  const tot = services.reduce((a, s) => a + omzet(s), 0);
  const pct = s => (tot ? Math.round(omzet(s) / tot * 100) : 0) + '% Total Studio';
  document.getElementById('stats').innerHTML =
    sc('fa-solid fa-tower-broadcast', 'text-black', `${aktif} Layanan`, 'Total Layanan Aktif', 'Keseluruhan<br>Layanan', `${services.length} Layanan<br>Aktif/Non Aktif`) +
    sc('fa-solid fa-arrow-trend-up', 'text-green-500', top ? esc(top.nama) : '-', top ? `${top.sesi} Sesi Dipesan` : 'Belum ada layanan', 'Kontribusi Omzet', top ? pct(top) : '-') +
    sc('fa-solid fa-arrow-trend-down', 'text-red-600', low ? esc(low.nama) : '-', low ? `${low.sesi} Sesi Dipesan` : 'Belum ada layanan', 'Kontribusi Omzet', low ? pct(low) : '-');
}

/* ====== FILTER, TAMPILAN ====== */
function renderPills() {
  const n = { semua: services.length, aktif: services.filter(s => s.aktif).length };
  n.non = n.semua - n.aktif;
  document.getElementById('pills').innerHTML = [['semua', 'Semua'], ['aktif', 'Aktif'], ['non', 'Non']].map(([k, l]) =>
    `<button type="button" onclick="setFilter('${k}')" class="bg-black text-white text-xs font-semibold px-4 py-1.5 rounded-full ${filter === k ? 'ring-2 ring-offset-1 ring-[#FFE600]' : 'opacity-75'}">${l} ${n[k]}</button>`).join('');
}
const setFilter = k => { filter = k; renderPills(); renderCards(); };
function setView(v) {
  view = v;
  document.getElementById('v-grid').className = 'w-9 h-9 flex items-center justify-center ' + (v === 'grid' ? 'bg-black text-white' : 'bg-gray-300 text-white');
  document.getElementById('v-list').className = 'w-9 h-9 flex items-center justify-center ' + (v === 'list' ? 'bg-black text-white' : 'bg-gray-300 text-white');
  renderCards();
}

/* ====== KARTU LAYANAN ====== */
function card(s, list) {
  const btn = 'bg-black text-white text-[10px] font-bold px-2.5 py-1.5 rounded-md flex items-center gap-1.5 hover:bg-gray-800';
  return `<article class="bg-white rounded-2xl shadow-md border border-gray-200 overflow-hidden flex ${list ? 'flex-col sm:flex-row' : 'flex-col'} ${s.aktif ? '' : 'opacity-70'}">
    <div class="relative bg-[#7F7F7F] flex-shrink-0 ${list ? 'h-40 sm:h-auto sm:w-48' : 'h-44'}">
      ${s.cover ? `<img src="${esc(s.cover)}" alt="" class="absolute inset-0 w-full h-full object-cover">` : ''}
      ${s.aktif ? '' : '<span class="absolute top-2 left-2 bg-black text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">Non Aktif</span>'}</div>
    <div class="p-3 flex-1 min-w-0 flex flex-col gap-2">
      <div class="flex items-baseline justify-between gap-2">
        <h3 class="text-xl font-bold truncate">${esc(s.nama)}</h3><span class="text-sm font-bold flex-shrink-0">${priceText(s)}</span></div>
      <div class="flex flex-wrap justify-between gap-x-3 gap-y-1 text-[10px] text-gray-800">
        <span><i class="fa-regular fa-clock"></i> ${unit(s.durasi)}</span>
        <span><i class="fa-solid fa-hourglass-half"></i> Hasil ${unit(s.estimasi)}</span>
        <span><i class="fa-solid fa-people-group"></i> Maks. ${s.maks || '-'} orang</span></div>
      <ul class="text-[10px] leading-4 flex flex-col gap-1 flex-1 content-start">${s.output.slice(0, 3).map(o => `<li class="bg-gray-100 rounded px-2 py-1">${esc(o)}</li>`).join('')}</ul>
      <button type="button" role="switch" aria-checked="${s.publik}" onclick="togglePublik('${s.id}')" title="Tampilkan / sembunyikan di halaman publik" class="w-full bg-[#0A4DFF] hover:bg-[#0841d6] text-white text-[11px] font-bold px-3 py-2 rounded-md shadow flex items-center justify-between gap-3 text-left">
        <span>Tampilkan Pada Layanan Publik</span>
        <span class="relative w-12 h-6 bg-white rounded-full flex-shrink-0"><span class="absolute top-1 w-4 h-4 bg-black rounded-full transition-all ${s.publik ? 'left-7' : 'left-1'}"></span></span>
      </button>
      <div class="flex items-center gap-1.5 flex-wrap">
        <button type="button" onclick="go('addOn','${s.id}')" class="${btn}"><i class="fa-regular fa-square-plus"></i> Add On</button>
        <button type="button" onclick="go('gallery','${s.id}')" class="${btn}"><i class="fa-regular fa-image"></i> Gallery</button>
        <button type="button" onclick="delService('${s.id}')" title="Hapus" class="${btn}"><i class="fa-regular fa-trash-can"></i></button>
        <button type="button" onclick="go('edit','${s.id}')" class="flex-1 min-w-[8rem] bg-[#FFE600] hover:bg-yellow-400 text-black text-[10px] font-bold px-2.5 py-1.5 rounded-md">Edit Detail &amp; Harga</button>
      </div>
    </div></article>`;
}

function renderCards() {
  const term = q.trim().toLowerCase();
  const rows = services.filter(s => (filter === 'semua' || (filter === 'aktif') === s.aktif) && s.nama.toLowerCase().includes(term));
  const el = document.getElementById('cards');
  el.className = 'mt-6 ' + (view === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5' : 'flex flex-col gap-4');
  el.innerHTML = rows.length ? rows.map(s => card(s, view === 'list')).join('')
    : '<p class="text-sm text-gray-500 col-span-full">Tidak ada layanan yang cocok.</p>';
}

async function togglePublik(id) {
  const s = services.find(x => x.id === id);
  const next = !s.publik;   // OFF = non aktif, ON = aktif
  try {
    await api('/api/layanan/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ tampil_publik: next, aktif: next }) });
  } catch (e) { return toast('Gagal mengubah status: ' + e.message); }
  s.publik = s.aktif = s.tampil_publik = next;
  refresh();
  toast(next ? `"${s.nama}" ditampilkan di halaman publik dan diaktifkan.` : `"${s.nama}" disembunyikan dari publik dan dinonaktifkan.`);
}

async function delService(id) {
  const s = services.find(x => x.id === id);
  if (!confirm(`Hapus layanan "${s.nama}"? Add on dan galerinya ikut terhapus.`)) return;
  try { await api('/api/layanan/' + encodeURIComponent(id), { method: 'DELETE' }); }
  catch (e) { return toast('Gagal menghapus: ' + e.message); }
  services = services.filter(x => x.id !== id);
  refresh();
}
function refresh() { renderStats(); renderPills(); renderCards(); }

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

setView('grid');
loadServices();
