const ROUTES = { pemesanan: 'LaporanPemesanan.html' };
const TODAY = new Date(); TODAY.setHours(0, 0, 0, 0);

const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pad = v => String(v).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = v => { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtD = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const fmtDT = d => `${fmtD(d)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const fmtLong = d => `${d.getDate()} ${BLN[d.getMonth()]} ${d.getFullYear()}`;
const rp = v => 'Rp' + Number(Math.round(v)).toLocaleString('id-ID');
const METODE_LABEL = { Langsung: 'Langsung di Studio', Transfer: 'Transfer Bank' };

function toast(message) {
  const el = $('toast');
  el.textContent = message; el.classList.remove('hidden');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.add('hidden'), 2400);
}
function showRangeError(msg) {
  const e = $('eRange');
  e.textContent = msg || ''; e.classList.toggle('hidden', !msg);
}

let filt, R = null, reqId = 0;

/* ====== DATA (GET /api/laporan/pendapatan) ====== */
async function applyFilter() {
  const start = $('dari').value, end = $('sampai').value;
  if (!start || !end) return showRangeError('Tanggal awal dan akhir wajib diisi.');
  if (parse(start) > parse(end)) return showRangeError('Tanggal akhir tidak boleh sebelum tanggal awal.');
  showRangeError('');
  filt = { dari: parse(start), sampai: parse(end), status: $('statusF').value };
  await load();
}

async function load() {
  const my = ++reqId;
  const qs = new URLSearchParams({ dari: ymd(filt.dari), sampai: ymd(filt.sampai), status: filt.status });
  try {
    const res = await fetch('/api/laporan/pendapatan?' + qs, { cache: 'no-store' });
    const d = await res.json().catch(() => ({}));
    if (res.status === 401) return location.replace('Login.html');
    if (res.status === 403) return location.replace('Dashboard.html');
    if (res.status === 422) return showRangeError(Object.values(d.errors || {}).join(' '));
    if (!res.ok) throw new Error(d.error || 'HTTP ' + res.status);
    if (my !== reqId) return;   // abaikan respons usang
    R = d.data;
    R.data = R.data.map(t => ({ ...t, diverifikasi: new Date(t.diverifikasi) }));
  } catch (e) { return toast('Gagal memuat laporan: ' + e.message); }
  render();
}

/* ====== TAMPILAN ====== */
function render() {
  const list = R.data, s = R.stats;
  $('periode').textContent = `Periode: ${fmtLong(filt.dari)} – ${fmtLong(filt.sampai)} · dihitung dari tanggal verifikasi pembayaran`;
  $('printInfo').textContent = `Status: ${filt.status === 'semua' ? 'Semua Status' : filt.status} · Dicetak ${fmtDT(new Date(R.dicetak_pada))} oleh ${R.dicetak_oleh}`;

  const statCard = (icon, title, subtitle, label, value) => `
    <div class="avoid-break bg-white rounded-xl border-2 border-[#FFE600] shadow-md overflow-hidden flex flex-col">
      <div class="relative p-4 pt-10 flex-1"><i class="${icon} absolute top-3 right-4 text-xl"></i>
        <div class="text-2xl sm:text-3xl font-bold leading-tight">${title}</div><div class="text-xs mt-0.5">${subtitle}</div></div>
      <div class="bg-[#FFE600] px-4 py-2 flex justify-between gap-2 text-[11px] font-medium"><span>${label}</span><span class="text-right">${value}</span></div>
    </div>`;
  $('stats').innerHTML =
    statCard('fa-regular fa-clock', `${s.lunas} Transaksi`, 'Pembayaran Lunas Terverifikasi', 'Pembayaran<br>Menunggu Verifikasi', `${s.menunggu_verifikasi} Transaksi`) +
    statCard('fa-solid fa-money-bill-wave', rp(s.total_pendapatan), 'Total Pendapatan Periode Ini', 'Transaksi Terendah', rp(s.terendah)) +
    statCard('fa-solid fa-check', rp(s.rata_rata), 'Rata-rata per Transaksi', 'Transaksi Tertinggi', rp(s.tertinggi));

  const panel = (title, body, scroll) => `<div class="h-full bg-white rounded-2xl border border-gray-200 shadow-md overflow-hidden flex flex-col">
    <div class="bg-[#3478FF] text-white text-xs font-semibold px-5 py-2.5">${title}</div>
    ${scroll ? `<div class="flex-1 relative min-h-[12rem]"><div class="scroll-fill absolute inset-0 overflow-y-auto p-3 flex flex-col gap-2">${body}</div></div>`
             : `<div class="flex-1 p-3 flex flex-col gap-2">${body}</div>`}</div>`;
  const line = (label, value) => `<div class="border border-gray-200 rounded-lg px-4 py-2 flex items-center justify-between gap-3 text-xs font-medium"><span>${label}</span><span class="font-semibold">${value}</span></div>`;

  $('cMetode').innerHTML = panel('Per Metode', R.per_metode.map(x => line(METODE_LABEL[x.metode] || esc(x.metode), x.jumlah)).join(''));
  $('cLayanan').innerHTML = panel('Per Layanan', R.per_layanan.map(x => line(esc(x.nama), x.jumlah)).join('')
    || '<div class="text-xs text-gray-500 text-center py-4">Belum ada layanan.</div>');
  $('cHari').innerHTML = panel('Per Hari', R.per_hari.map(x => line(fmtD(parse(x.tgl)), rp(x.total))).join('')
    || '<div class="text-xs text-gray-500 text-center py-4">Belum ada pendapatan.</div>', true);

  $('thead').innerHTML = ['Diverifikasi', 'Kode', 'Pelanggan', 'Layanan', 'Metode', 'Verifikator', 'Pembayaran', 'Jumlah'].map(h => `<div>${h}</div>`).join('');
  $('rows').innerHTML = (list.length ? list.map(t => `<div class="avoid-break grid grid-cols-[1.2fr_1.2fr_1.3fr_1.2fr_1.1fr_1.2fr_1.1fr_1.2fr] gap-2 border border-gray-200 rounded-lg px-2 py-2.5 text-xs font-medium text-center items-center">
      <div title="${fmtDT(t.diverifikasi)} WIB">${fmtD(t.diverifikasi)}</div><div>${esc(t.kode)}</div><div class="truncate" title="${esc(t.pelanggan)}">${esc(t.pelanggan)}</div><div>${esc(t.layanan)}</div><div>${esc(t.metode)}</div><div>${esc(t.verifikator)}</div>
      <div class="${t.status === 'Ditolak' ? 'text-red-600 font-semibold' : ''}">${esc(t.status)}</div><div>${rp(t.jumlah)}</div></div>`).join('')
    : '<p class="text-sm text-gray-500 text-center py-10">Tidak ada transaksi pada periode ini.</p>')
    + `<div class="avoid-break bg-black text-white rounded-lg px-6 py-2.5 flex items-center justify-between text-xs font-semibold"><span>Total Pendapatan</span><span>${rp(s.total_pendapatan)}</span></div>`;
}

function exportExcel(filename, title, period, status, headers, rows, totalLabel, totalValue) {
  const cell = value => `<td style="mso-number-format:'\\@';">${esc(value ?? '')}</td>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"></head><body><table>
    <tr><th colspan="${headers.length}">${esc(title)}</th></tr>
    <tr><td>Periode</td><td colspan="${headers.length - 1}">${esc(period)}</td></tr>
    <tr><td>Status</td><td colspan="${headers.length - 1}">${esc(status)}</td></tr>
    <tr>${headers.map(header => `<th>${esc(header)}</th>`).join('')}</tr>
    ${rows.map(row => `<tr>${row.map(cell).join('')}</tr>`).join('')}
    <tr><td colspan="${headers.length - 1}">${esc(totalLabel)}</td>${cell(totalValue)}</tr>
  </table></body></html>`;
  const url = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportReport() {
  if (!R) return;
  if (!R.data.length && !confirm('Tidak ada data pada periode ini. Tetap ekspor?')) return;
  const status = filt.status === 'semua' ? 'Semua Status' : filt.status;
  const rows = R.data.map(t => [fmtD(t.diverifikasi), t.kode, t.pelanggan, t.layanan, METODE_LABEL[t.metode] || t.metode, t.verifikator, t.status, rp(t.jumlah)]);
  exportExcel(
    `laporan-pendapatan_${ymd(filt.dari)}_${ymd(filt.sampai)}.xls`,
    'Laporan Pendapatan', `${fmtLong(filt.dari)} - ${fmtLong(filt.sampai)} (tanggal verifikasi pembayaran)`, status,
    ['Diverifikasi', 'Kode', 'Pelanggan', 'Layanan', 'Metode', 'Verifikator', 'Pembayaran', 'Jumlah'],
    rows, 'Total Pendapatan', rp(R.stats.total_pendapatan)
  );
}

/* ====== INIT ====== */
$('dari').value = ymd(new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() - 29));
$('sampai').value = ymd(TODAY);
filt = { dari: parse($('dari').value), sampai: parse($('sampai').value), status: 'semua' };

document.querySelectorAll('#dari, #sampai, #statusF').forEach(i => i.addEventListener('change', applyFilter));
document.querySelector('[data-export-report]').addEventListener('click', exportReport);
load();