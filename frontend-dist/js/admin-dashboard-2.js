/* ====== KONFIGURASI ====== */
const ROUTES = { detail: 'DetailPemesanan.html' };

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pad = n => String(n).padStart(2, '0');
const NOW = new Date();
const fmtD = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const fmtT = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const AV = ['#00C800', '#7FA8FF', '#FF8A8A'];
const hue = s => [...s].reduce((a, c) => a + c.charCodeAt(0), 0);
const STATUS = { 'Pemesanan Dibuat': '#D9D9D9', 'Menunggu Pembayaran': '#FFE033', 'Pembayaran Diverifikasi': '#6A9BFF', 'Terjadwal': '#F27CF2', 'Sesi Foto': '#FFB27A', 'Proses Editing': '#7BF0FF', 'Hasil Siap': '#B388FF', 'Selesai': '#86F286' };
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2400);
}
function openDetail(id) { location.href = ROUTES.detail + '?id=' + encodeURIComponent(id); }

/* ====== DATA (GET /api/dashboard) ====== */
let D = null;
let lastJson = '';
async function loadDashboard() {
  try {
    const res = await fetch('/api/dashboard', { cache: 'no-store' });
    const d = await res.json().catch(() => null);

    if (res.status === 401) return; // user.js yang mengarahkan ke Login
    if (!res.ok || !d || !d.data)
      throw new Error((d && d.error) || 'Respons server tidak valid (HTTP ' + res.status + ')');

    const j = JSON.stringify(d.data);
    if (j === lastJson) return;
    lastJson = j;
    D = d.data;
  } catch (e) {
    if (!D) $('stats').innerHTML = `<p class="md:col-span-3 text-sm text-red-600">Gagal memuat dashboard: ${esc(e.message)}</p>`;
    return toast('Gagal memuat dashboard: ' + e.message);
  }
  renderAll();
}

/* ====== TAMPILAN ====== */
/* Tinggi area isi = batas maksimum baris (MAKS_VERIF = 5 baris), supaya kartu tetap
   setinggi kondisi penuh walaupun datanya kosong/sedikit. */
/* Area isi dikunci setinggi 4 baris penuh (maks. data = 4), tidak berubah walau data sedikit.
   Tiap baris: 4.25rem, jarak antarbaris 0.5rem (gap-2), padding p-3 (0.75rem x 2).
   4 x 4.25 + 3 x 0.5 + 1.5 = 20rem */
const BODY_H = 'height:20rem';
const ROW = 'h-[4.25rem]';
const card = (title, link, body) => `<div class="h-full flex flex-col bg-white border-2 border-[#3478FF] rounded-2xl overflow-hidden shadow-md">
  <div class="bg-[#3478FF] text-white px-4 py-2.5 flex items-center justify-between gap-3"><span class="text-sm font-semibold">${title}</span>${link ? `<a href="${link[1]}" class="text-xs font-semibold hover:underline">${link[0]}</a>` : ''}</div>
  <div class="p-3 flex flex-col gap-2 flex-shrink-0 overflow-hidden" style="${BODY_H}">${body}</div></div>`;
const eye = id => `<button type="button" onclick="openDetail('${id}')" title="Lihat detail" class="bg-[#FFE600] hover:bg-yellow-400 shadow rounded-full w-14 h-7 flex items-center justify-center flex-shrink-0"><i class="fa-regular fa-eye"></i></button>`;
const empty = t => `<div class="h-full flex items-center justify-center text-xs text-gray-500 text-center py-6 border border-dashed border-gray-300 rounded-lg">${t}</div>`;

function renderGreeting() {
  const h = NOW.getHours(), w = h < 11 ? 'Pagi' : h < 15 ? 'Siang' : h < 18 ? 'Sore' : 'Malam';
  $('greet').textContent = `Selamat ${w}, ${D.user.nama}`;
}
function renderStats() {
  const s = D.stats;
  const sc = (icon, title, sub, l, r) => `
    <div class="bg-white rounded-xl border-2 border-[#FFE600] shadow-md overflow-hidden flex flex-col">
      <div class="relative p-4 pt-10 flex-1"><span class="absolute top-3 right-4 text-2xl leading-none">${icon}</span>
        <div class="text-3xl font-bold leading-tight">${title}</div><div class="text-sm mt-1">${sub}</div></div>
      <div class="bg-[#FFE600] px-4 py-2 flex justify-between gap-2 text-xs font-medium"><span>${l}</span><span class="text-right">${r}</span></div>
    </div>`;
  $('stats').innerHTML =
    sc('<i class="fa-regular fa-clock"></i>', `${s.terjadwal_hari_ini} Pemesanan`, 'Pemesanan Terjadwal Hari Ini', 'Total Pemesanan<br>Terjadwal', `${s.terjadwal_total} Pemesanan`) +
    sc('<span class="bg-black text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded align-middle">NEW</span>', `${s.baru_hari_ini} Pemesanan`, 'Pemesanan Baru Hari Ini', 'Total Pemesanan', `${s.total} Pemesanan`) +
    sc('<i class="fa-solid fa-circle-notch"></i>', `${s.berjalan} Pemesanan`, 'Layanan Berjalan Sampai Proses Editing', 'Pemesanan Hasil Siap', `${s.hasil_siap} Pemesanan`);
}
function renderJadwal() {
  const list = D.jadwal_hari_ini.map(o => ({ ...o, jadwal: new Date(o.jadwal) }));
  $('cJadwal').innerHTML = `<div class="bg-[#3478FF] text-white rounded-xl px-4 py-2.5 flex items-center justify-between shadow-md"><span class="text-sm font-semibold">Jadwal Hari Ini</span><a href="Pemesanan.html" class="text-xs font-semibold hover:underline">Lihat Pemesanan</a></div>
    <div class="mt-2.5 flex flex-col gap-2.5">${list.length ? list.map(o => `
      <div class="bg-white border-2 border-[#3478FF] rounded-lg flex items-stretch min-w-0">
        <div class="w-28 sm:w-32 flex items-center justify-center text-sm font-semibold border-r border-gray-200 flex-shrink-0">${pad(o.jadwal.getHours())} : ${pad(o.jadwal.getMinutes())} WIB</div>
        <div class="flex-1 min-w-0 flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
          <span class="w-10 h-10 rounded-full flex items-center justify-center font-semibold text-lg flex-shrink-0" style="background:${AV[hue(o.id) % 3]}">${esc(o.nama.charAt(0).toUpperCase())}</span>
          <span class="font-semibold text-sm flex-1 min-w-[8rem] truncate" title="${esc(o.nama)}">${esc(o.nama)}</span>
          <span class="font-semibold text-sm w-28 truncate">${esc(o.layanan)}</span>
          <span class="text-[11px] font-semibold px-3 py-1 rounded-full whitespace-nowrap" style="background:${STATUS[o.status] || '#D9D9D9'}">${esc(o.status)}</span>
          <button type="button" onclick="openDetail('${o.id}')" class="bg-[#FFE600] hover:bg-yellow-400 text-sm font-bold px-4 py-1 rounded-full shadow inline-flex items-center gap-2"><i class="fa-regular fa-eye"></i> Detail</button>
        </div></div>`).join('') : empty('Tidak ada jadwal pemesanan hari ini.')}</div>`;
}
function renderHeat() {
  const COL = ['#DADADA', '#CBCBFF', '#9999F7', '#6B6BF0', '#3B3BFF'];
  const cells = D.heatmap.hari.map(h => {
    const [y, m, d] = h.tgl.split('-');
    return `<span class="aspect-square rounded-[3px]" style="background:${COL[Math.min(h.jumlah, 4)]}" title="${d}/${m}/${y}: ${h.jumlah} pelanggan"></span>`;
  }).join('');
  $('cHeat').innerHTML = `<div class="bg-white border-2 border-[#3478FF] rounded-2xl p-3 shadow-md">
    <div class="grid gap-[3px]" style="grid-template-columns:repeat(17,minmax(0,1fr))">${cells}</div>
    <div class="flex items-end justify-between gap-3 mt-4"><span class="text-xs font-semibold">Banyak Pelanggan Ditangani</span><span class="text-4xl font-bold leading-none">${D.heatmap.pelanggan_unik}</span></div></div>`;
}
function renderBaru() {
  $('cBaru').innerHTML = card('Pemesanan Terbaru', ['Lihat Pemesanan', 'Pemesanan.html'], D.terbaru.length ? D.terbaru.map(o => {
    const w = new Date(o.dibuat);
    return `<div class="${ROW} flex-shrink-0 border border-gray-200 rounded-lg px-3 py-2 flex items-center gap-3">
      <div class="min-w-0 flex-1"><div class="flex flex-wrap gap-x-4 text-sm font-semibold"><span>${esc(o.kode)}</span><span class="truncate">${esc(o.nama)}</span></div>
        <div class="text-[11px] text-gray-500 mt-0.5 truncate">${esc(o.layanan)} · ${fmtD(w)} · ${fmtT(w)} WIB</div></div>${eye(o.id)}</div>`;
  }).join('') : empty('Belum ada pemesanan.'));
}
function renderVerif() {
  const v = D.verifikasi;
  $('cVerif').innerHTML = card(
  'Verifikasi Transaksi' + (v.total > v.items.length ? ` <span class="font-normal text-[11px]">(+${v.total - v.items.length} lainnya)</span>` : ''),
  ['Lihat Transaksi', 'Transaksi.html'],
  v.items.length ? v.items.map(o => `
    <div class="${ROW} flex-shrink-0 border border-gray-200 rounded-lg px-3 py-2 flex items-center gap-3">
      <span class="w-9 h-9 rounded-full flex items-center justify-center font-semibold flex-shrink-0" style="background:${AV[hue(o.id) % 3]}">${esc(o.nama.charAt(0).toUpperCase())}</span>
      <span class="text-sm font-semibold flex-1 min-w-0 truncate" title="${esc(o.nama)}">${esc(o.nama)}</span><span class="text-sm font-medium">${esc(o.metode)}</span>
      <a href="Transaksi.html" title="Periksa pembayaran" class="bg-[#FFE600] hover:bg-yellow-400 shadow rounded-full w-14 h-7 flex items-center justify-center flex-shrink-0"><i class="fa-regular fa-eye"></i></a></div>`).join('')
  : empty('Tidak ada pembayaran yang menunggu verifikasi.'));
}
function renderAktivitas() {
  $('cAktivitas').innerHTML = card('Aktivitas Terbaru', null, D.aktivitas.length ? D.aktivitas.map(a => {
    const w = new Date(a.waktu);
    return `<div class="${ROW} flex-shrink-0 border border-gray-200 rounded-lg px-3 py-2 flex flex-col justify-center">
      <div class="flex items-center justify-between gap-3 text-sm font-semibold"><span>${esc(a.kode)}</span><span class="text-right">${esc(a.status)}</span></div>
      <div class="text-[11px] text-gray-500 mt-0.5">${esc(a.oleh)} · ${fmtD(w)} ${fmtT(w)}</div></div>`;
  }).join('') : empty('Belum ada aktivitas.'));
}
function renderAll() {
  [renderGreeting, renderStats, renderJadwal, renderHeat, renderBaru, renderVerif, renderAktivitas]
    .forEach(fn => { try { fn(); } catch (e) { console.error(fn.name, e); } });
}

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

loadDashboard();
window.addEventListener('focus', loadDashboard);   // data segar saat kembali ke tab
