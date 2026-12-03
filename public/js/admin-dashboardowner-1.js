/* ====== KONFIGURASI ====== */
const USER_NAME = 'Sitta';   // ganti dengan nama owner yang sedang login
const DAYS = 12;             // rentang grafik: 12 hari terakhir sampai hari ini

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pad = n => String(n).padStart(2, '0');
const NOW = new Date(), TODAY = new Date(NOW); TODAY.setHours(0, 0, 0, 0);
const at = (daysAgo, h = 10, m = 0) => { const d = new Date(TODAY); d.setDate(d.getDate() - daysAgo); d.setHours(h, m); return d; };
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const fmtD = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const fmtDM = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
const fmtT = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const rp = n => 'Rp' + Number(n).toLocaleString('id-ID');
const rpSp = n => 'Rp ' + Number(n).toLocaleString('id-ID');

/* ====== DATA CONTOH (ganti dengan GET /api/dashboard/owner?hari=12) ====== */
const SVC = [['Self Studio', 70000], ['Family Studio', 120000], ['Pas Foto', 30000], ['Scan Foto', 20000], ['Cetak Kilat', 30000]];
const STAFF = ['Risky', 'Dewi', 'Bayu'];
const POOL = ['Ayu Wardatul Widad', 'Ibrahim Movic', 'Riska Putri', 'Cika Larasati', 'Nafis Yulianto', 'Rara Rucika', 'Dewi Lestari', 'Bagus Santoso', 'Hendra Wijaya', 'Dimas Prakoso', 'Nabila Zahra', 'Agus Hermawan', 'Intan Permata', 'Fajar Nugroho', 'Salsa Maharani', 'Smith', 'Yogi Prasetya', 'Rivaldo Putra', 'Zidan Raka', 'Rico Azri', 'Dika Diki', 'Morrisey', 'Putri Ayu', 'Doni Saputra'];
const PER_DAY = [3, 2, 5, 4, 5, 6, 7, 8, 7, 6, 7, 4];   // jumlah pemesanan per hari (contoh)
const SVC_PATTERN = [0, 0, 1, 0, 2, 0, 1, 3, 0, 4, 2, 1];
const STAFF_PATTERN = [0, 0, 1, 0, 2];
const bookings = []; let k = 0;
for (let i = 0; i < DAYS; i++) {
  const ago = DAYS - 1 - i;
  for (let j = 0; j < PER_DAY[i % PER_DAY.length]; j++, k++) {
    const [layanan, harga] = SVC[SVC_PATTERN[k % SVC_PATTERN.length]];
    bookings.push({ tgl: at(ago), layanan, jumlah: harga, pelanggan: POOL[(k * 5 + 3) % POOL.length], pegawai: STAFF[STAFF_PATTERN[k % STAFF_PATTERN.length]], status: ago <= 1 ? 'Terjadwal' : 'Selesai' });
  }
}
const AKTIVITAS = [
  ['SS-S399WF', 'Terjadwal', 'Risky / Pegawai', at(1, 19, 11)],
  ['SS-S399WF', 'Pembayaran Diverifikasi', 'Risky / Pegawai', at(1, 19, 8)],
  ['SS-S399WF', 'Pemesanan Dibuat', 'Pelanggan / sistem', at(1, 19, 0)]
];

/* ====== PERHITUNGAN ====== */
const days = []; for (let i = DAYS - 1; i >= 0; i--) { const d = at(i, 0); days.push({ d, total: bookings.filter(b => sameDay(b.tgl, d)).reduce((a, b) => a + b.jumlah, 0) }); }
const COLORS = ['#3B3BFF', '#000000', '#7FA8FF', '#FFE600', '#9CA3AF'];

/* ====== TAMPILAN ====== */
function renderGreeting() {
  const h = NOW.getHours(), w = h < 11 ? 'Pagi' : h < 15 ? 'Siang' : h < 18 ? 'Sore' : 'Malam';
  $('greet').textContent = `Selamat ${w}, ${USER_NAME}`;
}
function renderStats() {
  const sc = (icon, title, sub, l, r) => `
    <div class="bg-white rounded-xl border-2 border-[#FFE600] shadow-md overflow-hidden flex flex-col">
      <div class="relative p-4 pt-10 flex-1"><i class="${icon} absolute top-3 right-4 text-2xl"></i>
        <div class="text-3xl font-bold leading-tight">${title}</div><div class="text-sm mt-1">${sub}</div></div>
      <div class="bg-[#FFE600] px-4 py-2 flex justify-between gap-2 text-xs font-medium"><span>${l}</span><span class="text-right">${r}</span></div>
    </div>`;
  const total = bookings.reduce((a, b) => a + b.jumlah, 0);
  const cust = new Set(bookings.map(b => b.pelanggan)).size, custAktif = new Set(bookings.filter(b => b.status === 'Terjadwal').map(b => b.pelanggan)).size;
  const terjadwal = bookings.filter(b => b.status === 'Terjadwal').length;
  const cnt = {}; bookings.forEach(b => cnt[b.pegawai] = (cnt[b.pegawai] || 0) + 1);
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  const today = days[days.length - 1].total, yest = days[days.length - 2] ? days[days.length - 2].total : 0;
  const diff = yest ? Math.round((today - yest) / yest * 100) : null;
  const banding = diff === null ? '-' : diff === 0 ? 'Tetap' : `${Math.abs(diff)}% ${diff > 0 ? 'Naik' : 'Turun'}`;
  $('stats').innerHTML =
    sc('fa-regular fa-clock', `${bookings.length} Pemesanan`, 'Jumlah Pemesanan', 'Total Pemesanan<br>Terjadwal', `${terjadwal} Pemesanan`) +
    sc('fa-solid fa-user', `${cust} Pelanggan`, 'Jumlah Pelanggan', 'Total Pelanggan<br>Pemesanan Aktif', `${custAktif} Pelanggan`) +
    sc('fa-solid fa-money-bill-wave', rp(total), 'Jumlah Pendapatan', 'Perbandingan<br>dengan Kemarin', banding) +
    sc('fa-solid fa-circle-user', top ? esc(top[0]) : '-', 'Pegawai Penanganan Terbanyak', 'Jumlah Pegawai', `${STAFF.length} Pegawai`);
  $('period').textContent = `${fmtDM(days[0].d)} - ${fmtDM(days[days.length - 1].d)} · ${DAYS} hari terakhir`;
}
function renderBars() {
  const max = Math.max(...days.map(x => x.total), 1);
  const steps = [5e3, 10e3, 20e3, 25e3, 50e3, 100e3, 200e3, 250e3, 500e3, 1e6, 2e6, 5e6];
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
function byService() {
  const m = {}; bookings.forEach(b => { const o = m[b.layanan] = m[b.layanan] || { nama: b.layanan, n: 0, total: 0 }; o.n++; o.total += b.jumlah; });
  return Object.values(m).sort((a, b) => b.n - a.n || b.total - a.total);
}
function renderDonut() {
  const list = byService(), sum = list.reduce((a, s) => a + s.n, 0) || 1, R = 42, C = 2 * Math.PI * R;
  let off = 0;
  const segs = list.map((s, i) => { const len = s.n / sum * C, el = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${COLORS[i % COLORS.length]}" stroke-width="20" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 60 60)"><title>${esc(s.nama)}: ${s.n} pemesanan (${Math.round(s.n / sum * 100)}%)</title></circle>`; off += len; return el; }).join('');
  $('donut').innerHTML = `<svg viewBox="0 0 120 120" class="w-full h-auto" role="img" aria-label="Komposisi pemesanan per layanan">${segs}</svg>`;
  $('legend').innerHTML = list.map((s, i) => `<span class="inline-flex items-center gap-2"><span class="w-7 h-2.5 rounded-full" style="background:${COLORS[i % COLORS.length]}"></span>${esc(s.nama)}</span>`).join('');
}
function renderRank() {
  const list = byService().slice(0, 3);
  $('cRank').innerHTML = `<div class="bg-white border-2 border-[#3478FF] rounded-2xl overflow-hidden shadow-md">
    <div class="bg-[#3478FF] text-white px-5 py-2.5 text-sm font-semibold">Peringkat Layanan</div>
    <div class="p-3 flex flex-col gap-2.5">${list.map((s, i) => `
      <div class="border border-gray-200 rounded-lg px-5 py-3 grid grid-cols-[2.5rem_1fr_auto_auto] sm:grid-cols-[3rem_1fr_11rem_8rem] items-center gap-3 text-sm sm:text-base font-semibold">
        <span>#${i + 1}</span><span class="truncate">${esc(s.nama)}</span><span class="hidden sm:block">${s.n} Pemesanan</span><span class="text-right">${rp(s.total)}</span></div>`).join('')}</div></div>`;
}
function renderAktivitas() {
  $('cAktivitas').innerHTML = `<div class="bg-white border-2 border-[#3478FF] rounded-2xl overflow-hidden shadow-md">
    <div class="bg-[#3478FF] text-white px-4 py-2.5 text-sm font-semibold">Aktivitas Operasional Terbaru</div>
    <div class="p-3 flex flex-col gap-2">${AKTIVITAS.map(([kode, st, oleh, w]) => `
      <div class="border border-gray-200 rounded-lg px-3 py-2"><div class="flex items-center justify-between gap-3 text-sm font-semibold"><span>${esc(kode)}</span><span class="text-right">${esc(st)}</span></div>
        <div class="text-[11px] text-gray-500 mt-0.5">${esc(oleh)} · ${fmtD(w)} ${fmtT(w)}</div></div>`).join('')}</div></div>`;
}

/* ====== SIDEBAR ====== */
const toggleSb = () => document.body.classList.toggle('sb-hidden');
document.body.classList.add('sb-hidden');   // tampil dengan navbar atas seperti desain; menu dibuka lewat tombol di kiri navbar

renderGreeting(); renderStats(); renderBars(); renderDonut(); renderRank(); renderAktivitas();
