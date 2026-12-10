const DAYS = 12;   // rentang grafik (hari)
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pad = n => String(n).padStart(2, '0');
const ymdToDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtD = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const fmtDM = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
const fmtT = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const rp = n => 'Rp' + Number(n).toLocaleString('id-ID');
const rpSp = n => 'Rp ' + Number(n).toLocaleString('id-ID');
const COLORS = ['#3B3BFF', '#000000', '#7FA8FF', '#FFE600', '#9CA3AF'];
function toast(msg) {
  console.error(msg);
  const s = document.getElementById('stats');
  if (s && !D) s.innerHTML = `<p class="md:col-span-2 xl:col-span-4 text-sm text-red-600">${esc(msg)}</p>`;
}

let D = null;
async function load() {
  try {
    const res = await fetch('/api/dashboard/owner?hari=' + DAYS, { cache: 'no-store' });
    const d = await res.json().catch(() => ({}));
    if (res.status === 401) return location.replace('Login.html');
    if (res.status === 403) return location.replace('Dashboard.html');
    if (!res.ok) throw new Error(d.error || 'HTTP ' + res.status);
    const j = JSON.stringify(d.data);
if (j === load.last) return;

load.last = j;
D = d.data;
  } catch (e) { return toast('Gagal memuat dashboard: ' + e.message); }
  renderAll();
}

function renderGreeting() {
  const h = new Date().getHours(), w = h < 11 ? 'Pagi' : h < 15 ? 'Siang' : h < 18 ? 'Sore' : 'Malam';
  $('greet').textContent = `Selamat ${w}, ${D.user.nama}`;
}
function renderStats() {
  const s = D.stats;
  const sc = (icon, title, sub, l, r) => `
    <div class="bg-white rounded-xl border-2 border-[#FFE600] shadow-md overflow-hidden flex flex-col">
      <div class="relative p-4 pt-10 flex-1"><i class="${icon} absolute top-3 right-4 text-2xl"></i>
        <div class="text-3xl font-bold leading-tight">${title}</div><div class="text-sm mt-1">${sub}</div></div>
      <div class="bg-[#FFE600] px-4 py-2 flex justify-between gap-2 text-xs font-medium"><span>${l}</span><span class="text-right">${r}</span></div>
    </div>`;
  const b = s.banding_kemarin_persen;
  const banding = b === null ? '-' : b === 0 ? 'Tetap' : `${Math.abs(b)}% ${b > 0 ? 'Naik' : 'Turun'}`;
  $('stats').innerHTML =
    sc('fa-regular fa-clock', `${s.total_pemesanan} Pemesanan`, 'Jumlah Pemesanan', 'Total Pemesanan<br>Terjadwal', `${s.terjadwal} Pemesanan`) +
    sc('fa-solid fa-user', `${s.pelanggan} Pelanggan`, 'Jumlah Pelanggan', 'Total Pelanggan<br>Pemesanan Aktif', `${s.pelanggan_aktif} Pelanggan`) +
    sc('fa-solid fa-money-bill-wave', rp(s.pendapatan), 'Jumlah Pendapatan', 'Perbandingan<br>dengan Kemarin', banding) +
    sc('fa-solid fa-circle-user', s.pegawai_teratas ? esc(s.pegawai_teratas.nama) : '-', 'Pegawai Penanganan Terbanyak', 'Jumlah Pegawai', `${s.jumlah_pegawai} Pegawai`);
  const a = ymdToDate(D.periode.dari), z = ymdToDate(D.periode.sampai);
  $('period').textContent = `${fmtDM(a)} - ${fmtDM(z)} · ${D.periode.hari} hari terakhir`;
}
function renderBars() {
  const days = D.grafik.map(x => ({ d: ymdToDate(x.tgl), total: x.total }));
  const max = Math.max(...days.map(x => x.total), 1);
  const steps = [5e3, 10e3, 20e3, 25e3, 50e3, 100e3, 200e3, 250e3, 500e3, 1e6, 2e6, 5e6, 1e7, 2e7, 5e7];
  const step = steps.find(s => max / s <= 10) || steps[steps.length - 1], top = Math.ceil(max / step) * step, n = top / step;
  const ticks = Array.from({ length: n + 1 }, (_, i) => i * step);
  $('bars').innerHTML = `<div class="flex gap-2">
    <div class="relative w-[4.5rem] sm:w-20 h-64 flex-shrink-0">${ticks.map(t => `<span class="absolute right-1 text-[9px] font-semibold whitespace-nowrap" style="bottom:${t / top * 100}%;transform:translateY(50%)">${rpSp(t)}</span>`).join('')}</div>
    <div class="flex-1 min-w-0">
      <div class="relative h-64 border-l border-gray-300">
        ${ticks.map(t => `<div class="absolute left-0 right-0 border-t border-gray-300" style="bottom:${t / top * 100}%"></div>`).join('')}
        <div class="absolute inset-0 grid px-1" style="grid-template-columns:repeat(${days.length},minmax(0,1fr))">${days.map((x, i) => `
          <div class="flex items-end justify-center" title="${fmtDM(x.d)}: ${rp(x.total)}"><div class="w-full max-w-[1.75rem] rounded-t-md" style="height:${x.total / top * 100}%;background:${i % 2 ? '#000' : '#3B3BFF'}"></div></div>`).join('')}</div>
      </div>
      <div class="grid mt-2 px-1" style="grid-template-columns:repeat(${days.length},minmax(0,1fr))">${days.map(x => `<span class="text-[9px] font-semibold text-center">${fmtDM(x.d)}</span>`).join('')}</div>
    </div></div>`;
}
function renderDonut() {
  const list = D.layanan, sum = list.reduce((a, s) => a + s.n, 0) || 1, R = 42, C = 2 * Math.PI * R;
  let off = 0;
  const segs = list.map((s, i) => { const len = s.n / sum * C, el = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${COLORS[i % COLORS.length]}" stroke-width="20" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 60 60)"><title>${esc(s.nama)}: ${s.n} pemesanan (${Math.round(s.n / sum * 100)}%)</title></circle>`; off += len; return el; }).join('');
  $('donut').innerHTML = `<svg viewBox="0 0 120 120" class="w-full h-auto" role="img" aria-label="Komposisi pemesanan per layanan">${segs}</svg>`;
  $('legend').innerHTML = list.map((s, i) => `<span class="inline-flex items-center gap-2"><span class="w-7 h-2.5 rounded-full" style="background:${COLORS[i % COLORS.length]}"></span>${esc(s.nama)}</span>`).join('');
}
function renderRank() {
  $('cRank').innerHTML = `<div class="h-full flex flex-col bg-white border-2 border-[#3478FF] rounded-2xl overflow-hidden shadow-md">
    <div class="bg-[#3478FF] text-white px-5 py-2.5 text-sm font-semibold">Peringkat Layanan</div>
    <div class="flex-1 p-3 flex flex-col gap-2.5">${D.peringkat.length ? D.peringkat.map((s, i) => `
      <div class="border border-gray-200 rounded-lg px-5 py-3 grid grid-cols-[2.5rem_1fr_auto_auto] sm:grid-cols-[3rem_1fr_11rem_8rem] items-center gap-3 text-sm sm:text-base font-semibold">
        <span>#${i + 1}</span><span class="truncate">${esc(s.nama)}</span><span class="hidden sm:block">${s.n} Pemesanan</span><span class="text-right">${rp(s.total)}</span></div>`).join('')
      : '<div class="text-xs text-gray-500 text-center py-6">Belum ada data.</div>'}</div></div>`;
}
function renderAktivitas() {
  $('cAktivitas').innerHTML = `<div class="h-full flex flex-col bg-white border-2 border-[#3478FF] rounded-2xl overflow-hidden shadow-md">
    <div class="bg-[#3478FF] text-white px-4 py-2.5 text-sm font-semibold">Aktivitas Operasional Terbaru</div>
    <div class="flex-1 p-3 flex flex-col gap-2">${D.aktivitas.length ? D.aktivitas.map(a => { const w = new Date(a.waktu); return `
      <div class="border border-gray-200 rounded-lg px-3 py-2"><div class="flex items-center justify-between gap-3 text-sm font-semibold"><span>${esc(a.kode)}</span><span class="text-right">${esc(a.status)}</span></div>
        <div class="text-[11px] text-gray-500 mt-0.5">${esc(a.oleh)} · ${fmtD(w)} ${fmtT(w)}</div></div>`; }).join('')
      : '<div class="text-xs text-gray-500 text-center py-6">Belum ada aktivitas.</div>'}</div></div>`;
}
function renderAll() {
  [renderGreeting, renderStats, renderBars, renderDonut, renderRank, renderAktivitas]
    .forEach(fn => { try { fn(); } catch (e) { console.error(fn.name, e); } });
}

load();
window.addEventListener('focus', load);