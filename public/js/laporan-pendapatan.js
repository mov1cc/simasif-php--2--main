const USER = 'Anonimus';
const LAY = [['Self Studio', 'SS', 75000], ['Family Studio', 'FS', 120000], ['Pasfoto', 'PF', 30000], ['Cetak Kilat', 'CK', 45000], ['Scan Foto', 'SC', 20000], ['Editing', 'ED', 35000]];
const NAMA = ['Sinta', 'Ayu Wardatul Widad', 'Ibrahim Movic', 'Riska Putri', 'Cika Larasati', 'Nafis Yulianto', 'Rara Rucika', 'Dewi Lestari', 'Bagus Santoso', 'Hendra Wijaya', 'Dimas Prakoso', 'Nabila Zahra', 'Agus Hermawan', 'Intan Permata', 'Fajar Nugroho'];
const VERIF = ['Risky', 'Risky', 'Movic', 'Ayu', 'Risky', 'Aldo', 'Abie'];
const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);
const dayAt = (offset, hour, minute) => { const date = new Date(TODAY); date.setDate(date.getDate() + offset); date.setHours(hour, minute); return date; };
const L36 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const trx = Array.from({ length: 70 }, (_, index) => {
  const offset = ((index * 11) % 41) - 40;
  const [layanan, prefix, harga] = LAY[(index * 5 + (index % 3)) % LAY.length];
  return {
    id: 't' + index,
    diverifikasi: dayAt(offset, 9 + (index % 8), (index * 7) % 60),
    kode: prefix + '-' + Array.from({ length: 6 }, (_, part) => L36[(index * 7 + part * 11 + 3) % L36.length]).join(''),
    pelanggan: NAMA[(index * 3) % NAMA.length],
    layanan,
    metode: index % 3 === 1 ? 'Transfer' : (index % 5 < 2 ? 'Transfer' : 'Langsung'),
    verifikator: VERIF[index % VERIF.length],
    status: index % 9 === 4 ? 'Ditolak' : 'Lunas',
    jumlah: harga
  };
});
const MENUNGGU = 5;

const $ = id => document.getElementById(id);
const esc = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pad = value => String(value).padStart(2, '0');
const ymd = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const parse = value => { const [year, month, day] = value.split('-').map(Number); return new Date(year, month - 1, day); };
const fmtD = date => `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
const fmtDT = date => `${fmtD(date)}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const fmtLong = date => `${date.getDate()} ${BLN[date.getMonth()]} ${date.getFullYear()}`;
const rp = value => 'Rp' + Number(Math.round(value)).toLocaleString('id-ID');
const METODE_LABEL = { Langsung: 'Langsung di Studio', Transfer: 'Transfer Bank' };

function applyFilter() {
  const start = $('dari').value, end = $('sampai').value, error = $('eRange');
  if (!start || !end) {
    error.textContent = 'Tanggal awal dan akhir wajib diisi.';
    error.classList.remove('hidden');
    return;
  }
  if (parse(start) > parse(end)) {
    error.textContent = 'Tanggal akhir tidak boleh sebelum tanggal awal.';
    error.classList.remove('hidden');
    return;
  }
  error.classList.add('hidden');
  filt = { dari: parse(start), sampai: parse(end), status: $('statusF').value };
  render();
}

function rows() {
  const end = new Date(filt.sampai);
  end.setDate(end.getDate() + 1);
  return trx.filter(transaction => transaction.diverifikasi >= filt.dari && transaction.diverifikasi < end && (filt.status === 'semua' || transaction.status === filt.status)).sort((a, b) => a.diverifikasi - b.diverifikasi);
}

function render() {
  const list = rows(), lunas = list.filter(transaction => transaction.status === 'Lunas');
  $('periode').textContent = `Periode: ${fmtLong(filt.dari)} – ${fmtLong(filt.sampai)} · dihitung dari tanggal verifikasi pembayaran`;
  $('printInfo').textContent = `Status: ${filt.status === 'semua' ? 'Semua Status' : filt.status} · Dicetak ${fmtDT(new Date())} oleh ${USER}`;

  const total = lunas.reduce((sum, transaction) => sum + transaction.jumlah, 0);
  const min = lunas.length ? Math.min(...lunas.map(transaction => transaction.jumlah)) : 0;
  const max = lunas.length ? Math.max(...lunas.map(transaction => transaction.jumlah)) : 0;
  const statCard = (icon, title, subtitle, label, value) => `
    <div class="avoid-break bg-white rounded-xl border-2 border-[#FFE600] shadow-md overflow-hidden flex flex-col">
      <div class="relative p-4 pt-10 flex-1"><i class="${icon} absolute top-3 right-4 text-xl"></i>
        <div class="text-2xl sm:text-3xl font-bold leading-tight">${title}</div><div class="text-xs mt-0.5">${subtitle}</div></div>
      <div class="bg-[#FFE600] px-4 py-2 flex justify-between gap-2 text-[11px] font-medium"><span>${label}</span><span class="text-right">${value}</span></div>
    </div>`;
  $('stats').innerHTML =
    statCard('fa-regular fa-clock', `${lunas.length} Transaksi`, 'Pembayaran Lunas Terverifikasi', 'Pembayaran<br>Menunggu Verifikasi', `${MENUNGGU} Transaksi`) +
    statCard('fa-solid fa-money-bill-wave', rp(total), 'Total Pendapatan Periode Ini', 'Transaksi Terendah', rp(min)) +
    statCard('fa-solid fa-check', rp(lunas.length ? total / lunas.length : 0), 'Rata-rata per Transaksi', 'Transaksi Tertinggi', rp(max));

  const panel = (title, body, scroll) => `<div class="h-full bg-white rounded-2xl border border-gray-200 shadow-md overflow-hidden flex flex-col">
    <div class="bg-[#3478FF] text-white text-xs font-semibold px-5 py-2.5">${title}</div>
    ${scroll ? `<div class="flex-1 relative min-h-[12rem]"><div class="scroll-fill absolute inset-0 overflow-y-auto p-3 flex flex-col gap-2">${body}</div></div>`
             : `<div class="flex-1 p-3 flex flex-col gap-2">${body}</div>`}</div>`;
  const line = (label, value) => `<div class="border border-gray-200 rounded-lg px-4 py-2 flex items-center justify-between gap-3 text-xs font-medium"><span>${label}</span><span class="font-semibold">${value}</span></div>`;
  const metodeRows = Object.keys(METODE_LABEL).map(method => line(METODE_LABEL[method], lunas.filter(transaction => transaction.metode === method).length)).join('');
  const layananRows = LAY.map(([name]) => line(esc(name), lunas.filter(transaction => transaction.layanan === name).length)).join('');
  const perHari = {};
  lunas.forEach(transaction => {
    const key = ymd(transaction.diverifikasi);
    perHari[key] = (perHari[key] || 0) + transaction.jumlah;
  });
  const hariRows = Object.keys(perHari).sort().map(key => line(fmtD(parse(key)), rp(perHari[key]))).join('') || '<div class="text-xs text-gray-500 text-center py-4">Belum ada pendapatan.</div>';
  $('cMetode').innerHTML = panel('Per Metode', metodeRows);
  $('cLayanan').innerHTML = panel('Per Layanan', layananRows);
  $('cHari').innerHTML = panel('Per Hari', hariRows, true);

  $('thead').innerHTML = ['Diverifikasi', 'Kode', 'Pelanggan', 'Layanan', 'Metode', 'Verifikator', 'Pembayaran', 'Jumlah'].map(heading => `<div>${heading}</div>`).join('');
  $('rows').innerHTML = (list.length ? list.map(transaction => `<div class="avoid-break grid grid-cols-[1.2fr_1.2fr_1.3fr_1.2fr_1.1fr_1.2fr_1.1fr_1.2fr] gap-2 border border-gray-200 rounded-lg px-2 py-2.5 text-xs font-medium text-center items-center">
      <div title="${fmtDT(transaction.diverifikasi)} WIB">${fmtD(transaction.diverifikasi)}</div><div>${esc(transaction.kode)}</div><div class="truncate" title="${esc(transaction.pelanggan)}">${esc(transaction.pelanggan)}</div><div>${esc(transaction.layanan)}</div><div>${esc(transaction.metode)}</div><div>${esc(transaction.verifikator)}</div>
      <div class="${transaction.status === 'Ditolak' ? 'text-red-600 font-semibold' : ''}">${esc(transaction.status)}</div><div>${rp(transaction.jumlah)}</div></div>`).join('')
    : '<p class="text-sm text-gray-500 text-center py-10">Tidak ada transaksi pada periode ini.</p>')
    + `<div class="avoid-break bg-black text-white rounded-lg px-6 py-2.5 flex items-center justify-between text-xs font-semibold"><span>Total Pendapatan</span><span>${rp(total)}</span></div>`;
}

function printReport() {
  if (!rows().length && !confirm('Tidak ada data pada periode ini. Tetap cetak?')) return;
  window.print();
}

let filt;
$('dari').value = ymd(new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() - 29));
$('sampai').value = ymd(TODAY);
filt = { dari: parse($('dari').value), sampai: parse($('sampai').value), status: 'semua' };

document.querySelectorAll('[data-toggle-sidebar]').forEach(button => button.addEventListener('click', () => document.body.classList.toggle('sb-hidden')));
document.querySelectorAll('#dari, #sampai, #statusF').forEach(input => input.addEventListener('change', applyFilter));
document.querySelector('[data-print-report]').addEventListener('click', printReport);
document.body.classList.add('sb-hidden');
render();