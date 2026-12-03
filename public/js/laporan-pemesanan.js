const ROUTES = { pendapatan: 'laporan-pendapatan.html' };
const USER = 'Anonimus';
const ST = ['Pemesanan Dibuat', 'Menunggu Pembayaran', 'Pembayaran Diverifikasi', 'Terjadwal', 'Sesi Foto', 'Proses Editing', 'Hasil Siap', 'Selesai'];
const STATUS_CLASS = {
  'Pemesanan Dibuat': 'status-created',
  'Menunggu Pembayaran': 'status-awaiting-payment',
  'Pembayaran Diverifikasi': 'status-payment-verified',
  'Terjadwal': 'status-scheduled',
  'Sesi Foto': 'status-session',
  'Proses Editing': 'status-editing',
  'Hasil Siap': 'status-ready',
  'Selesai': 'status-completed'
};
const LAY = [['Self Studio', 'SS', 75000], ['Family Studio', 'FS', 120000], ['Pasfoto', 'PF', 30000], ['Cetak Kilat', 'CK', 45000], ['Scan Foto', 'SC', 20000], ['Editing', 'ED', 35000]];
const NAMA = ['Sinta', 'Ayu Wardatul Widad', 'Ibrahim Movic', 'Riska Putri', 'Cika Larasati', 'Nafis Yulianto', 'Rara Rucika', 'Dewi Lestari', 'Bagus Santoso', 'Hendra Wijaya', 'Dimas Prakoso', 'Nabila Zahra', 'Agus Hermawan', 'Intan Permata', 'Fajar Nugroho'];
const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);
const dayAt = (offset, hour, minute) => { const date = new Date(TODAY); date.setDate(date.getDate() + offset); date.setHours(hour, minute); return date; };
const L36 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function statusFor(offset, index) {
  if (offset < -5) return index % 9 === 0 ? 'Hasil Siap' : 'Selesai';
  if (offset < -2) return ['Hasil Siap', 'Proses Editing', 'Selesai'][index % 3];
  if (offset <= 0) return ['Sesi Foto', 'Proses Editing', 'Terjadwal'][index % 3];
  if (offset <= 4) return ['Terjadwal', 'Pembayaran Diverifikasi'][index % 2];
  return ['Pemesanan Dibuat', 'Menunggu Pembayaran', 'Pembayaran Diverifikasi', 'Terjadwal'][index % 4];
}

const orders = Array.from({ length: 64 }, (_, index) => {
  const offset = ((index * 11) % 56) - 40;
  const [layanan, prefix, harga] = LAY[(index * 5 + (index % 3)) % LAY.length];
  const status = statusFor(offset, index);
  const bayar = status === 'Pemesanan Dibuat' ? 'Belum Dibayar' : status === 'Menunggu Pembayaran' ? (index % 2 ? 'Menunggu Verifikasi' : 'Belum Dibayar') : 'Lunas';
  const jadwal = dayAt(offset, 9 + (index % 9), index % 2 ? 30 : 0);
  const kode = prefix + '-' + Array.from({ length: 6 }, (_, part) => L36[(index * 7 + part * 11 + 3) % L36.length]).join('');
  return { id: 'r' + index, dibuat: dayAt(offset - 2 - (index % 5), 20, 0), kode, pelanggan: NAMA[(index * 3) % NAMA.length], layanan, jadwal, status, bayar, total: harga };
});

const $ = id => document.getElementById(id);
const esc = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pad = value => String(value).padStart(2, '0');
const ymd = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const parse = value => { const [year, month, day] = value.split('-').map(Number); return new Date(year, month - 1, day); };
const fmtD = date => `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
const fmtDT = date => `${fmtD(date)}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const fmtLong = date => `${date.getDate()} ${BLN[date.getMonth()]} ${date.getFullYear()}`;
const rp = value => 'Rp' + Number(value).toLocaleString('id-ID');

function toast(message) {
  const element = $('toast');
  element.textContent = message;
  element.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.add('hidden'), 2400);
}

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
  return orders.filter(order => order.jadwal >= filt.dari && order.jadwal < end && (filt.status === 'semua' || order.status === filt.status)).sort((a, b) => a.jadwal - b.jadwal);
}

function render() {
  const list = rows();
  $('periode').textContent = `Periode: ${fmtLong(filt.dari)} - ${fmtLong(filt.sampai)}`;
  $('printInfo').textContent = `Status: ${filt.status === 'semua' ? 'Semua Status' : filt.status} · Dicetak ${fmtDT(new Date())} oleh ${USER}`;

  const statCard = (icon, title, subtitle, label, value) => `
    <div class="avoid-break bg-white rounded-xl border-2 border-[#FFE600] shadow-md overflow-hidden flex flex-col">
      <div class="relative p-4 pt-10 flex-1"><i class="${icon} absolute top-3 right-4 text-xl"></i>
        <div class="text-2xl sm:text-3xl font-bold leading-tight">${title}</div><div class="text-xs mt-0.5">${subtitle}</div></div>
      <div class="bg-[#FFE600] px-4 py-2 flex justify-between gap-2 text-[11px] font-medium"><span>${label}</span><span class="text-right">${value}</span></div>
    </div>`;
  const total = list.reduce((sum, order) => sum + order.total, 0);
  const count = predicate => list.filter(predicate).length;
  $('stats').innerHTML =
    statCard('fa-regular fa-clock', `${list.length} Pemesanan`, 'Pemesanan Periode Ini', 'Total Pemesanan', `${orders.length} Pemesanan`) +
    statCard('fa-solid fa-money-bill-wave', rp(total), 'Total Tagihan Pemesanan', 'Pemesanan Lunas', `${count(order => order.bayar === 'Lunas')} Pemesanan`) +
    statCard('fa-solid fa-check', `${count(order => order.status === 'Selesai')} Pemesanan`, 'Total Pemesanan Selesai', 'Total Pemesanan Terjadwal', `${count(order => order.status === 'Terjadwal')} Pemesanan`);

  const panel = (title, body) => `<div class="h-full bg-white rounded-2xl border border-gray-200 shadow-md overflow-hidden flex flex-col"><div class="bg-[#3478FF] text-white text-xs font-semibold px-5 py-2.5">${title}</div><div class="flex-1 p-3 flex flex-col gap-2">${body}</div></div>`;
  const line = (label, value) => `<div class="border border-gray-200 rounded-lg px-4 py-2 flex items-center justify-between gap-3 text-xs font-medium">${label}<span class="font-semibold">${value}</span></div>`;
  $('cStatus').innerHTML = panel('Per Status', ST.map(status => line(`<span class="inline-block text-[11px] font-semibold px-3 py-0.5 rounded-full ${STATUS_CLASS[status]}">${status}</span>`, list.filter(order => order.status === status).length)).join(''));
  $('cLayanan').innerHTML = panel('Per Layanan', LAY.map(([name]) => line(esc(name), list.filter(order => order.layanan === name).length)).join(''));

  $('thead').innerHTML = ['Dibuat', 'Kode', 'Pelanggan', 'Layanan', 'Jadwal', 'Status', 'Pembayaran', 'Total'].map(heading => `<div>${heading}</div>`).join('');
  $('rows').innerHTML = (list.length ? list.map(order => `<div class="avoid-break grid grid-cols-[1fr_1.2fr_1.3fr_1.2fr_1.5fr_1.7fr_1.2fr_1.1fr] gap-2 border border-gray-200 rounded-lg px-2 py-2.5 text-xs font-medium text-center items-center">
      <div>${fmtD(order.dibuat)}</div><div>${esc(order.kode)}</div><div class="truncate" title="${esc(order.pelanggan)}">${esc(order.pelanggan)}</div><div>${esc(order.layanan)}</div><div>${fmtDT(order.jadwal)}</div><div>${esc(order.status)}</div><div>${esc(order.bayar)}</div><div>${rp(order.total)}</div></div>`).join('')
    : '<p class="text-sm text-gray-500 text-center py-10">Tidak ada pemesanan pada periode ini.</p>')
    + `<div class="avoid-break bg-black text-white rounded-lg px-6 py-2.5 flex items-center justify-between text-xs font-semibold"><span>Total Nilai Tagihan</span><span>${rp(total)}</span></div>`;
}

function printReport() {
  if (!rows().length && !confirm('Tidak ada data pada periode ini. Tetap cetak?')) return;
  window.print();
}

let filt;
$('statusF').innerHTML = '<option value="semua">Semua Status</option>' + ST.map(status => `<option>${status}</option>`).join('');
$('dari').value = ymd(new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() - 29));
$('sampai').value = ymd(TODAY);
filt = { dari: parse($('dari').value), sampai: parse($('sampai').value), status: 'semua' };

document.querySelectorAll('[data-toggle-sidebar]').forEach(button => button.addEventListener('click', () => document.body.classList.toggle('sb-hidden')));
document.querySelector('[data-go="pendapatan"]').addEventListener('click', () => {
  if (!ROUTES.pendapatan) return toast('Halaman ini belum tersambung.');
  location.href = ROUTES.pendapatan;
});
document.querySelectorAll('#dari, #sampai, #statusF').forEach(input => input.addEventListener('change', applyFilter));
document.querySelector('[data-print-report]').addEventListener('click', printReport);
document.body.classList.add('sb-hidden');
render();