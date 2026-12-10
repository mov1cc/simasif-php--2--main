const idParam = new URLSearchParams(location.search).get('id');
const API = '/api/pemesanan/' + encodeURIComponent(idParam || '') + '/file';
const STATUS = { 'Pemesanan Dibuat':'#D9D9D9','Menunggu Pembayaran':'#FFE033','Pembayaran Diverifikasi':'#6A9BFF','Terjadwal':'#F27CF2','Sesi Foto':'#FFB27A','Proses Editing':'#7BF0FF','Hasil Siap':'#B388FF','Selesai':'#86F286' };
let KODE = '', NAMA = '', LAYANAN = '', STATUS_NOW = '';
let hasil = [], ref = [], uploads = [], seq = 10, dragId = null, dragList = null;
let BISA_UBAH = false, MAKS_HASIL = 30;
const J = { 'Content-Type': 'application/json' };

async function http(url, opt = {}) {
  const res = await fetch(url, opt);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || Object.values(data.errors || {}).join(' | ') || 'HTTP ' + res.status);
  return data;
}
function renderMeta() {
  $('meta').innerHTML = `<span><b>${esc(KODE)}</b> · ${esc(NAMA)} · ${esc(LAYANAN)} ·</span><span class="text-[11px] font-semibold px-4 py-0.5 rounded-full" style="background:${STATUS[STATUS_NOW] || '#D9D9D9'}">${esc(STATUS_NOW)}</span>`;
}
async function loadFiles() {
  if (!idParam) { toast('Buka dari tombol File Fotografi pada detail pemesanan.'); return; }
  try {
    const d = (await http(API)).data;
    ({ kode: KODE, nama: NAMA, layanan: LAYANAN, status: STATUS_NOW } = d.pemesanan);
    BISA_UBAH = d.bisa_ubah === true;
    MAKS_HASIL = Number(d.maks?.hasil) || 30;
    $('uploadPanel').classList.toggle('hidden', !BISA_UBAH);
    hasil = d.hasil.map(g => ({ id: g.id, src: g.url, caption: g.caption || '' }));
    ref = d.referensi.map(g => ({ id: g.id, src: g.url, ket: g.ket || '' }));
  } catch (e) { toast('Gagal memuat file: ' + e.message); }
  renderMeta(); renderHasil(); renderRef(); renderUploads();
}
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp'], MAX_MB = 5;

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const sizeText = b => (b / 1048576 >= 0.1 ? (b / 1048576).toFixed(1).replace(/\.0$/, '') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2400);
}
if (idParam) $('back').href = 'DetailPemesanan.html?id=' + encodeURIComponent(idParam);


/* ====== KARTU GAMBAR ====== */
const frame = (g, i, list) => `<div class="relative aspect-video bg-[#7F7F7F]">
    ${g.src ? `<img src="${esc(g.src)}" alt="" class="w-full h-full object-cover">` : '<div class="w-full h-full flex items-center justify-center text-white/60"><i class="fa-regular fa-image text-3xl"></i></div>'}
    ${list !== 'hasil' || BISA_UBAH ? '<span class="handle absolute top-2 left-2 w-6 h-6 bg-white rounded-md flex items-center justify-center cursor-grab text-xs" title="Tahan &amp; geser untuk mengurutkan"><i class="fa-solid fa-grip-lines"></i></span>' : ''}
    <span class="absolute bottom-2 left-2 w-6 h-6 bg-white rounded-md text-[10px] font-bold flex items-center justify-center">${i + 1}</span>
    <button type="button" onclick="openLb('${list}', ${i})" title="Lihat ukuran besar" class="absolute bottom-2 right-2 w-6 h-6 bg-white rounded-md flex items-center justify-center text-xs hover:bg-gray-100"><i class="fa-solid fa-expand"></i></button></div>`;
function renderHasil() {
  $('eHasil').classList.toggle('hidden', hasil.length > 0);
  $('eHasil').textContent = BISA_UBAH ? 'Belum ada file hasil. Unggah lewat panel Upload Hasil Fotografi.' : 'Belum ada file hasil.';
  $('gHasil').innerHTML = hasil.map((g, i) => `<article data-id="${g.id}" class="g-card bg-white rounded-xl border border-gray-200 shadow-md overflow-hidden flex flex-col">
    ${frame(g, i, 'hasil')}
    ${BISA_UBAH ? `<div class="p-3 flex flex-col gap-2">
      <label class="text-[10px] font-medium">Tambah Keterangan</label>
      <textarea rows="1" maxlength="120" title="Tarik sudut kanan bawah untuk memperbesar atau memperkecil" onkeydown="if(event.key==='Enter')event.preventDefault()" oninput="setCaption('${g.id}', this.value)" class="w-full bg-[#EDEDED] border border-gray-300 rounded-md px-2 py-1.5 text-xs leading-snug focus:outline-none resize-y min-h-[2rem] max-h-60 overflow-auto">${esc(g.caption)}</textarea>
      <div class="flex items-center gap-1.5">
        <button type="button" onclick="delHasil('${g.id}')" title="Hapus" class="w-8 h-8 bg-black text-white rounded-md flex items-center justify-center text-xs hover:bg-gray-800 flex-shrink-0"><i class="fa-solid fa-trash"></i></button>
        <button type="button" onclick="saveHasil('${g.id}')" class="flex-1 bg-[#FFE600] hover:bg-yellow-400 text-black text-[10px] font-bold py-2 rounded-md shadow">Simpan</button></div>
    </div>` : ''}</article>`).join('');
}
function renderRef() {
  $('eRef').classList.toggle('hidden', ref.length > 0);
  $('gRef').innerHTML = ref.map((g, i) => `<article data-id="${g.id}" class="g-card bg-white rounded-xl border border-gray-200 shadow-md overflow-hidden flex flex-col">
    ${frame(g, i, 'ref')}
    <div class="p-3 flex flex-col gap-2">
      <div class="text-[10px] font-medium">Keterangan</div>
      <div title="Tarik sudut kanan bawah untuk memperbesar atau memperkecil" class="bg-[#EDEDED] border border-gray-300 rounded-md px-2 py-1.5 text-[10px] leading-snug text-justify h-24 min-h-[2.5rem] max-h-80 resize-y overflow-auto">${g.ket ? esc(g.ket) : '<span class="text-gray-500">Tidak ada keterangan.</span>'}</div>
      <button type="button" onclick="download('${g.id}')" class="bg-[#FFE600] hover:bg-yellow-400 text-black text-[10px] font-bold py-2 rounded-md shadow">Unduh</button>
    </div></article>`).join('');
}
const findH = id => hasil.find(g => g.id === id);
const setCaption = (id, v) => { findH(id).caption = v; };
async function saveHasil(id) {
  if (!BISA_UBAH) return;
  try { await http(`${API}/${id}`, { method: 'PUT', headers: J, body: JSON.stringify({ caption: findH(id).caption }) }); toast('Keterangan file tersimpan.'); }
  catch (e) { toast('Gagal menyimpan: ' + e.message); }
}
function removeHasil(id) {
  const g = findH(id); if (!g) return;
  if (g.src && g.src.startsWith('blob:')) URL.revokeObjectURL(g.src);
  hasil = hasil.filter(x => x.id !== id);
}
async function delHasil(id) {
  if (!BISA_UBAH) return;
  if (!confirm('Hapus file hasil ini?')) return;
  try { await http(`${API}/${id}`, { method: 'DELETE' }); } catch (e) { return toast('Gagal menghapus: ' + e.message); }
  hasil = hasil.filter(x => x.id !== id); uploads = uploads.filter(u => u.itemId !== id);
  renderHasil(); renderUploads();
}
function download(id) {
  const g = ref.find(x => x.id === id); if (!g) return;
  const a = document.createElement('a'); a.href = g.src + '?unduh=1'; document.body.appendChild(a); a.click(); a.remove();
}
async function saveOrder(name) {
  if (name === 'hasil' && !BISA_UBAH) return;
  try { await http(`${API}/order`, { method: 'PUT', headers: J, body: JSON.stringify({ jenis: name === 'hasil' ? 'hasil' : 'ref', ids: (name === 'hasil' ? hasil : ref).map(g => g.id) }) }); }
  catch (e) { toast('Gagal menyimpan urutan: ' + e.message); }
}
/* urutan: tahan ikon grip lalu geser (dalam kelompok yang sama) */
['gHasil', 'gRef'].forEach(cid => {
  const el = $(cid), name = el.dataset.list, arr = () => name === 'hasil' ? hasil : ref, draw = () => name === 'hasil' ? renderHasil() : renderRef();
  el.addEventListener('mousedown', e => { const h = e.target.closest('.handle'); if (h) h.closest('.g-card').draggable = true; });
  el.addEventListener('dragstart', e => {
    const c = e.target.closest('.g-card');
    if (!c || !c.draggable) { e.preventDefault(); return; }
    dragId = c.dataset.id; dragList = name; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId);
    setTimeout(() => c.classList.add('opacity-40'), 0);
  });
  el.addEventListener('dragover', e => { if (dragId && dragList === name) e.preventDefault(); });
  el.addEventListener('drop', e => {
    e.preventDefault();
    const c = e.target.closest('.g-card');
    if (!c || !dragId || dragList !== name || c.dataset.id === dragId) return;
    const a = arr(), from = a.findIndex(g => g.id === dragId), to = a.findIndex(g => g.id === c.dataset.id);
    a.splice(to, 0, a.splice(from, 1)[0]);
  });
  el.addEventListener('dragend', () => { const moved = dragId; dragId = dragList = null; draw(); if (moved) saveOrder(name); });
});

/* ====== PRATINJAU BESAR ====== */
let lbList = 'hasil', lbIdx = 0;
const lbArr = () => lbList === 'hasil' ? hasil : ref;
function openLb(list, i) { lbList = list; lbIdx = i; drawLb(); $('lightbox').classList.remove('hidden'); $('lightbox').classList.add('flex'); }
function closeLb() { $('lightbox').classList.add('hidden'); $('lightbox').classList.remove('flex'); }
function lbMove(d) { const n = lbArr().length; if (!n) return; lbIdx = (lbIdx + d + n) % n; drawLb(); }
function drawLb() {
  const a = lbArr(), g = a[lbIdx]; if (!g) return closeLb();
  $('lbCount').textContent = `${lbList === 'hasil' ? 'File Hasil' : 'File Referensi'} · ${lbIdx + 1} / ${a.length}`;
  $('lbImg').innerHTML = g.src ? `<img src="${esc(g.src)}" alt="" class="w-full h-full object-contain">` : '<div class="text-white/70 flex flex-col items-center gap-2"><i class="fa-regular fa-image text-6xl"></i><span class="text-xs">Pratinjau belum tersedia</span></div>';
  $('lbCap').textContent = (lbList === 'hasil' ? g.caption : g.ket) || '';
}
document.addEventListener('keydown', e => {
  if ($('lightbox').classList.contains('hidden')) return;
  if (e.key === 'Escape') closeLb(); if (e.key === 'ArrowLeft') lbMove(-1); if (e.key === 'ArrowRight') lbMove(1);
});

/* ====== UPLOAD ====== */
const drop = $('drop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('bg-yellow-50', 'border-black'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('bg-yellow-50', 'border-black'); }));
drop.addEventListener('drop', e => handleFiles(e.dataTransfer.files));
function handleFiles(list) {
  if (!BISA_UBAH) return toast('Unggah file hasil tidak tersedia pada tahap pemesanan ini.');
  let slots = Math.max(0, MAKS_HASIL - hasil.length - uploads.filter(u => !u.done).length);
  let limitNotified = false;
  [...list].forEach(f => {
    if (!OK_TYPES.includes(f.type)) return toast(`"${f.name}" ditolak: hanya JPG/PNG/WebP.`);
    if (f.size > MAX_MB * 1048576) return toast(`"${f.name}" melebihi ${MAX_MB} MB.`);
    if (slots === 0) {
      if (!limitNotified) toast(`Maksimal ${MAKS_HASIL} gambar hasil.`);
      limitNotified = true;
      return;
    }
    slots--;
    const u = { id: 'u' + (++seq), name: f.name, size: f.size, pct: 0, done: false, file: f };
    uploads.push(u); runUpload(u);
  });
  $('file').value = ''; renderUploads();
}
function runUpload(u) {
  const x = u.xhr = new XMLHttpRequest();
  x.open('POST', API + '?jenis=hasil');
  x.setRequestHeader('Content-Type', u.file.type);
  x.upload.onprogress = e => { if (e.lengthComputable) { u.pct = e.loaded / e.total * 100; renderUploads(); } };
  x.onload = () => {
    let d = {}; try { d = JSON.parse(x.responseText); } catch (_) { }
    if (x.status !== 201) { uploads = uploads.filter(v => v !== u); renderUploads(); return toast(`"${u.name}" gagal: ${d.error || 'HTTP ' + x.status}`); }
    u.pct = 100; u.done = true;
    const g = { id: d.data.id, src: d.data.url, caption: '' };
    u.itemId = g.id; hasil.push(g); renderHasil(); renderUploads();
  };
  x.onerror = () => { uploads = uploads.filter(v => v !== u); renderUploads(); toast(`"${u.name}" gagal: jaringan terputus.`); };
  x.send(u.file);
}
function cancelUpload(id) {
  const u = uploads.find(x => x.id === id); if (!u) return;
  if (u.xhr) u.xhr.abort(); uploads = uploads.filter(x => x !== u); renderUploads();
}
async function removeUpload(id) {
  const u = uploads.find(x => x.id === id); if (!u) return;
  if (u.itemId) { try { await http(`${API}/${u.itemId}`, { method: 'DELETE' }); } catch (e) { return toast('Gagal menghapus: ' + e.message); } hasil = hasil.filter(g => g.id !== u.itemId); }
  uploads = uploads.filter(x => x !== u); renderHasil(); renderUploads();
}
function renderUploads() {
  $('uploads').innerHTML = uploads.map(u => `
    <div class="bg-white rounded-lg border border-gray-200 shadow-md px-4 py-3 flex items-center gap-3">
      <span class="w-11 h-11 bg-black text-white rounded-md flex items-center justify-center flex-shrink-0"><i class="fa-regular fa-file text-xl"></i></span>
      <div class="min-w-0 ${u.done ? 'flex-1' : 'w-32 sm:w-40'}"><div class="font-semibold truncate">${esc(u.name)}</div><div class="text-sm text-gray-600">${sizeText(u.size)}</div></div>
      ${u.done
        ? `<span class="text-green-600 font-semibold flex items-center gap-1.5"><i class="fa-regular fa-circle-check"></i> Completed</span>
           <button type="button" onclick="removeUpload('${u.id}')" title="Hapus" class="text-red-600 text-xl ml-2 hover:opacity-70"><i class="fa-regular fa-trash-can"></i></button>`
        : `<div class="flex-1 h-1.5 bg-gray-300 rounded-full overflow-hidden"><div class="h-full bg-blue-700" style="width:${Math.round(u.pct)}%"></div></div>
           <span class="font-medium w-10 text-right">${Math.round(u.pct)}%</span>
           <button type="button" onclick="cancelUpload('${u.id}')" title="Batalkan" class="text-xl ml-1 hover:opacity-70"><i class="fa-solid fa-xmark"></i></button>`}
    </div>`).join('');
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

loadFiles();
