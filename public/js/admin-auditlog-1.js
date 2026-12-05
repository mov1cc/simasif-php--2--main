const MODUL_COLOR = { Auth: '#C8C8C8', Workflow: '#6A9BFF', Pembayaran: '#4DF04D', User: '#FFB000', Layanan: '#B388FF', Pelanggan: '#7BF0FF' };

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtDT = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
function showRange(msg) { const e = $('eRange'); e.textContent = msg || ''; e.classList.toggle('hidden', !msg); }

/* ====== STATE ====== */
const today = new Date(); today.setHours(0, 0, 0, 0);
$('dari').value = ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29));
$('sampai').value = ymd(today);
let filt = { dari: parse($('dari').value), sampai: parse($('sampai').value), modul: 'semua', user: 'semua' };
let page = 1, reqId = 0, filterReady = false, R = { data: [], total: 0, halaman: 1, halaman_total: 1 };
const open = new Set();

/* ====== DATA (GET /api/audit-log) ====== */
function fillFilters(f) {
  if (filterReady) return;
  $('modulF').innerHTML = '<option value="semua">Semua Modul</option>' + f.modul.map(m => `<option>${esc(m)}</option>`).join('');
  $('userF').innerHTML = '<option value="semua">Semua Pengguna</option>' + f.pengguna.map(u => `<option>${esc(u.nama)}</option>`).join('');
  filterReady = true;
}
async function load() {
  const my = ++reqId;
  const qs = new URLSearchParams({ dari: ymd(filt.dari), sampai: ymd(filt.sampai), modul: filt.modul, pengguna: filt.user, halaman: page });
  try {
    const res = await fetch('/api/audit-log?' + qs, { cache: 'no-store' });
    const d = await res.json().catch(() => ({}));
    if (res.status === 401) return location.replace('Login.html');
    if (res.status === 403) return location.replace('Dashboard.html');
    if (res.status === 422) return showRange(Object.values(d.errors || {}).join(' '));
    if (!res.ok) throw new Error(d.error || 'HTTP ' + res.status);
    if (my !== reqId) return;   // abaikan respons usang
    R = d.data;
    R.data = R.data.map(l => ({ ...l, waktu: new Date(l.waktu) }));
    page = R.halaman;
    fillFilters(R.filter);
  } catch (e) { $('rows').innerHTML = `<p class="text-sm text-red-600 text-center py-10">Gagal memuat audit log: ${esc(e.message)}</p>`; return; }
  render();
}
function applyFilter() {
  const a = $('dari').value, b = $('sampai').value;
  if (!a || !b) return showRange('Tanggal awal dan akhir wajib diisi.');
  if (parse(a) > parse(b)) return showRange('Tanggal akhir tidak boleh sebelum tanggal awal.');
  showRange('');
  filt = { dari: parse(a), sampai: parse(b), modul: $('modulF').value, user: $('userF').value };
  page = 1;
  load();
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
      ${l.detail ? `<button type="button" data-toggle-log="${esc(l.id)}" aria-expanded="${isOpen}" class="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-black"><i class="fa-solid ${isOpen ? 'fa-caret-down' : 'fa-caret-right'} w-3"></i> Detail</button>
        ${isOpen ? `<pre class="mt-2 bg-[#F7F7F7] border border-gray-200 rounded-lg p-3 text-[10px] leading-snug font-mono overflow-auto max-h-64 max-w-md">${esc(JSON.stringify(l.detail, null, 2))}</pre>` : ''}` : ''}</div>
    <div class="text-center font-semibold text-sm">${esc(l.ip)}</div></div>`;
}
function render() {
  $('sub').textContent = `Riwayat aktivitas pengguna internal. Total ${R.total} catatan.`;
  $('rows').innerHTML = R.data.length ? R.data.map(row).join('') : '<p class="text-sm text-gray-500 text-center py-10">Tidak ada catatan pada filter ini.</p>';
  renderPager(R.halaman_total);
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
function goPage(n) { page = n; window.scrollTo({ top: 0, behavior: 'smooth' }); load(); }

/* ====== EVENT ====== */
const toggleSb = () => document.body.classList.toggle('sb-hidden');
document.body.classList.add('sb-hidden');
document.querySelectorAll('#sidebar [aria-label="Sembunyikan menu"], #topbar [aria-label="Tampilkan menu"]').forEach(b => b.addEventListener('click', toggleSb));
document.querySelectorAll('#dari, #sampai, #modulF, #userF').forEach(i => i.addEventListener('change', applyFilter));
$('rows').addEventListener('click', e => { const b = e.target.closest('[data-toggle-log]'); if (b) toggle(b.dataset.toggleLog); });
$('pager').addEventListener('click', e => { const b = e.target.closest('[data-page]'); if (b && !b.disabled) goPage(Number(b.dataset.page)); });
load();