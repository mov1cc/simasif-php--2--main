/* ====== KONFIGURASI ====== */
const MAX = 8, MAX_MB = 5, OK_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const sid = new URLSearchParams(location.search).get('id');
const GAL = `/api/layanan/${encodeURIComponent(sid || '')}/gallery`;
async function http(url, opt = {}) {
  const res = await fetch(url, opt);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || Object.values(data.errors || {}).join(' | ') || 'HTTP ' + res.status);
  return data;
}
const J = { 'Content-Type': 'application/json' };

/* ====== DATA ====== */
let items = [];   // dari GET /api/layanan/:id/gallery (src = url gambar)
let uploads = [], seq = 10, dragId = null;

/* ====== HELPER ====== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const sizeText = b => (b / 1048576 >= 0.1 ? (b / 1048576).toFixed(1).replace(/\.0$/, '') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2400);
}

/* ====== GALERI ====== */
function renderGrid() {
  $('count').textContent = `${items.length}/${MAX} gambar`;
  $('empty').classList.toggle('hidden', items.length > 0);
  const ico = 'w-8 h-8 bg-black text-white rounded-md flex items-center justify-center text-xs hover:bg-gray-800 flex-shrink-0';
  $('grid').innerHTML = items.map((g, i) => `
    <article data-id="${g.id}" class="g-card bg-white rounded-xl border border-gray-200 shadow-md overflow-hidden flex flex-col">
      <div class="relative aspect-video bg-[#7F7F7F]">
        ${g.src ? `<img src="${esc(g.src)}" alt="" class="w-full h-full object-cover">` : '<div class="w-full h-full flex items-center justify-center text-white/60"><i class="fa-regular fa-image text-3xl"></i></div>'}
        <span class="handle absolute top-2 left-2 w-6 h-6 bg-white rounded-md flex items-center justify-center cursor-grab text-xs" title="Tahan &amp; geser untuk mengurutkan"><i class="fa-solid fa-grip-lines"></i></span>
        ${g.cover ? '<i class="fa-solid fa-star absolute top-2 right-2 text-[#FFE600] text-lg drop-shadow"></i>' : ''}
        <span class="absolute bottom-2 left-2 w-6 h-6 bg-white rounded-md text-[10px] font-bold flex items-center justify-center">${i + 1}</span>
      </div>
      <div class="p-3 flex flex-col gap-2">
        <label class="text-[10px] font-medium">Tambah Keterangan <span class="text-gray-500">(opsional)</span></label>
        <input type="text" value="${esc(g.caption)}" maxlength="120" placeholder="Boleh dikosongkan" oninput="setCaption('${g.id}', this.value)" class="bg-[#EDEDED] border border-gray-300 rounded-md px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#FFE600]">
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="openCrop('${g.id}')" title="Potong gambar" class="${ico}"><i class="fa-solid fa-crop-simple"></i></button>
          <button type="button" onclick="delItem('${g.id}')" title="Hapus" class="${ico}"><i class="fa-solid fa-trash"></i></button>
          <button type="button" ${g.cover ? 'disabled' : ''} onclick="setCover('${g.id}')" class="flex-1 text-white text-[10px] font-bold py-2 rounded-md ${g.cover ? 'bg-gray-400 cursor-default' : 'bg-black hover:bg-gray-800'}">Jadikan Cover</button>
        </div>
        <button type="button" onclick="saveItem('${g.id}')" class="bg-[#FFE600] hover:bg-yellow-400 text-black text-[10px] font-bold py-2 rounded-md shadow">Simpan</button>
      </div>
    </article>`).join('');
}
const find = id => items.find(g => g.id === id);
const setCaption = (id, v) => { find(id).caption = v; };
async function saveItem(id) {
  try { await http(`${GAL}/${id}`, { method: 'PUT', headers: J, body: JSON.stringify({ caption: find(id).caption }) }); toast('Gambar tersimpan pada layanan'); }
  catch (e) { toast('Gagal menyimpan: ' + e.message); }
}
async function saveOrder() {
  try { await http(`${GAL}/order`, { method: 'PUT', headers: J, body: JSON.stringify({ ids: items.map(g => g.id) }) }); }
  catch (e) { toast('Gagal menyimpan urutan: ' + e.message); }
}
async function loadGallery() {
  if (!sid) { toast('Buka dari tombol Gallery pada kartu layanan (?id= kosong).'); renderGrid(); return; }
  try {
    const d = (await http('/api/layanan/' + encodeURIComponent(sid))).data;
    $('svcName').textContent = ' - ' + d.nama;
    items = (await http(GAL)).data.map(g => ({ id: g.id, src: g.url, caption: g.caption, cover: g.cover }));
  } catch (e) { toast('Gagal memuat galeri: ' + e.message); }
  renderGrid();
}
function coverFirst() {   // cover selalu berada di urutan pertama
  const i = items.findIndex(g => g.cover);
  if (i > 0) items.unshift(items.splice(i, 1)[0]);
}
async function setCover(id) {
  try { await http(`${GAL}/${id}`, { method: 'PUT', headers: J, body: JSON.stringify({ cover: true }) }); }
  catch (e) { return toast('Gagal mengubah cover: ' + e.message); }
  items.forEach(g => g.cover = g.id === id);
  coverFirst(); renderGrid(); toast('Cover dipindah ke urutan pertama.');
}
function removeItem(id) {
  const g = find(id); if (!g) return;
  if (g.src && g.src.startsWith('blob:')) URL.revokeObjectURL(g.src);
  items = items.filter(x => x.id !== id);
  if (g.cover && items.length) items[0].cover = true;
}
async function delItem(id) {
  if (!confirm('Hapus gambar ini dari galeri?')) return;
  try { await http(`${GAL}/${id}`, { method: 'DELETE' }); } catch (e) { return toast('Gagal menghapus: ' + e.message); }
  removeItem(id);
  uploads = uploads.filter(u => u.itemId !== id);
  renderGrid(); renderUploads();
}

/* urutan: tahan ikon grip lalu geser */
const grid = $('grid');
grid.addEventListener('mousedown', e => { const h = e.target.closest('.handle'); if (h) h.closest('.g-card').draggable = true; });
grid.addEventListener('dragstart', e => {
  const c = e.target.closest('.g-card');
  if (!c || !c.draggable) { e.preventDefault(); return; }
  dragId = c.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId);
  setTimeout(() => c.classList.add('opacity-40'), 0);
});
grid.addEventListener('dragover', e => { if (dragId) e.preventDefault(); });
grid.addEventListener('drop', e => {
  e.preventDefault();
  const c = e.target.closest('.g-card');
  if (!c || !dragId || c.dataset.id === dragId) return;
  const from = items.findIndex(g => g.id === dragId), to = items.findIndex(g => g.id === c.dataset.id);
  items.splice(to, 0, items.splice(from, 1)[0]);
  coverFirst();
});
grid.addEventListener('dragend', () => { const moved = dragId; dragId = null; renderGrid(); if (moved) saveOrder(); });

/* ====== UPLOAD ====== */
const drop = $('drop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('bg-yellow-50', 'border-black'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('bg-yellow-50', 'border-black'); }));
drop.addEventListener('drop', e => handleFiles(e.dataTransfer.files));

function handleFiles(list) {
  [...list].forEach(f => {
    if (!OK_TYPES.includes(f.type)) return toast(`"${f.name}" ditolak: hanya JPG/PNG/WebP.`);
    if (f.size > MAX_MB * 1048576) return toast(`"${f.name}" melebihi ${MAX_MB} MB.`);
    const pending = uploads.filter(u => !u.done).length;
    if (items.length + pending >= MAX) return toast(`Maksimal ${MAX} gambar.`);
    const u = { id: 'u' + (++seq), name: f.name, size: f.size, pct: 0, done: false, file: f };
    uploads.push(u); runUpload(u);
  });
  $('file').value = '';
  renderUploads();
}
// Upload nyata: POST biner gambar ke /api/layanan/:id/gallery (progres dari XMLHttpRequest)
function runUpload(u) {
  const x = u.xhr = new XMLHttpRequest();
  x.open('POST', GAL);
  x.setRequestHeader('Content-Type', u.file.type);
  x.upload.onprogress = e => { if (e.lengthComputable) { u.pct = e.loaded / e.total * 100; renderUploads(); } };
  x.onload = () => {
    let d = {}; try { d = JSON.parse(x.responseText); } catch (_) { }
    if (x.status !== 201) { uploads = uploads.filter(v => v !== u); renderUploads(); return toast(`"${u.name}" gagal: ${d.error || 'HTTP ' + x.status}`); }
    u.pct = 100; u.done = true;
    const g = { id: d.data.id, src: d.data.url, caption: '', cover: d.data.cover };
    u.itemId = g.id; items.push(g); renderGrid(); renderUploads();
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
  if (u.itemId) { try { await http(`${GAL}/${u.itemId}`, { method: 'DELETE' }); } catch (e) { return toast('Gagal menghapus: ' + e.message); } removeItem(u.itemId); }
  uploads = uploads.filter(x => x !== u);
  renderGrid(); renderUploads();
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

/* ====== CROP ====== */
const PRESETS = [['free', 'Bebas'], ['16/9', '16:9'], ['4/3', '4:3'], ['3/2', '3:2'], ['1/1', '1:1'], ['3/4', '3:4']];
const MINC = 30;
let cropId = null, preset = 'free', cr = { x: 0, y: 0, w: 0, h: 0 }, SW = 0, SH = 0, cdrag = null;
const cimg = $('cropImg'), crect = $('cropRect');
const clamp = (v, a, b) => Math.min(Math.max(v, a), Math.max(a, b));
const curRatio = () => { if (preset === 'free') return null; const [a, b] = preset.split('/').map(Number); return a / b; };
['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].forEach(h => {
  const d = document.createElement('div'); d.className = 'ch ch-' + h; d.dataset.h = h; crect.appendChild(d);
});

function openCrop(id) {
  const g = find(id);
  if (!g.src) return toast('Belum ada gambar untuk dipotong.');
  cropId = id; preset = 'free'; renderPresets();
  $('cropModal').classList.remove('hidden'); $('cropModal').classList.add('flex');
  cimg.onload = initCrop; cimg.src = g.src;
  if (cimg.complete && cimg.naturalWidth) initCrop();
}
function closeCrop() { $('cropModal').classList.add('hidden'); $('cropModal').classList.remove('flex'); }
function initCrop() {
  SW = cimg.clientWidth; SH = cimg.clientHeight;
  if (!SW) return;
  cr = { x: SW * 0.05, y: SH * 0.05, w: SW * 0.9, h: SH * 0.9 };
  const r = curRatio(); if (r) fitRatio(r);
  drawCrop();
}
function fitRatio(r) {   // kotak terbesar dengan rasio r, di tengah gambar
  const w = Math.min(SW * 0.9, SH * 0.9 * r), h = w / r;
  cr = { x: (SW - w) / 2, y: (SH - h) / 2, w, h };
}
function setPreset(k) {
  preset = k; renderPresets();
  const r = curRatio(); if (r) fitRatio(r);
  drawCrop();
}
function renderPresets() {
  $('ratios').innerHTML = PRESETS.map(([k, l]) =>
    `<button type="button" onclick="setPreset('${k}')" class="text-xs font-semibold px-3 py-1.5 rounded-full ${k === preset ? 'bg-black text-white' : 'bg-gray-200 hover:bg-gray-300'}">${l}</button>`).join('');
}
function drawCrop() {
  Object.assign(crect.style, { left: cr.x + 'px', top: cr.y + 'px', width: cr.w + 'px', height: cr.h + 'px' });
  const k = cimg.naturalWidth / SW;
  $('cropInfo').textContent = `${Math.round(cr.w * k)} x ${Math.round(cr.h * k)} px`;
}

/* geser & ubah ukuran dengan mouse/sentuh */
crect.addEventListener('pointerdown', e => {
  e.preventDefault();
  cdrag = { mode: e.target.dataset.h || 'move', px: e.clientX, py: e.clientY, s: { ...cr } };
  crect.setPointerCapture(e.pointerId);
});
crect.addEventListener('pointermove', e => {
  if (!cdrag) return;
  const dx = e.clientX - cdrag.px, dy = e.clientY - cdrag.py, s = cdrag.s;
  if (cdrag.mode === 'move') { cr.x = clamp(s.x + dx, 0, SW - s.w); cr.y = clamp(s.y + dy, 0, SH - s.h); }
  else resizeCrop(cdrag.mode, dx, dy, s);
  drawCrop();
});
['pointerup', 'pointercancel'].forEach(ev => crect.addEventListener(ev, () => { cdrag = null; }));

function resizeCrop(hd, dx, dy, s) {
  const r = curRatio(); let L = s.x, T = s.y, R = s.x + s.w, B = s.y + s.h;
  const hasW = hd.includes('w'), hasE = hd.includes('e'), hasN = hd.includes('n'), hasS = hd.includes('s');
  if (!r) {                                   // bebas
    if (hasW) L = clamp(s.x + dx, 0, R - MINC);
    if (hasE) R = clamp(s.x + s.w + dx, L + MINC, SW);
    if (hasN) T = clamp(s.y + dy, 0, B - MINC);
    if (hasS) B = clamp(s.y + s.h + dy, T + MINC, SH);
  } else if (hd.length === 2) {               // sudut, rasio terkunci
    const ax = hasW ? R : L, ay = hasN ? B : T;
    let w = hasW ? s.w - dx : s.w + dx;
    const maxW = Math.min(hasW ? ax : SW - ax, (hasN ? ay : SH - ay) * r);
    w = clamp(w, Math.max(MINC, MINC * r), maxW); const h = w / r;
    L = hasW ? ax - w : ax; R = L + w; T = hasN ? ay - h : ay; B = T + h;
  } else if (hd === 'e' || hd === 'w') {      // sisi kiri/kanan, rasio terkunci
    const cy = s.y + s.h / 2, ax = hd === 'w' ? R : L;
    let w = hd === 'w' ? s.w - dx : s.w + dx;
    const maxW = Math.min(hd === 'w' ? ax : SW - ax, 2 * Math.min(cy, SH - cy) * r);
    w = clamp(w, Math.max(MINC, MINC * r), maxW); const h = w / r;
    L = hd === 'w' ? ax - w : ax; R = L + w; T = cy - h / 2; B = T + h;
  } else {                                    // sisi atas/bawah, rasio terkunci
    const cx = s.x + s.w / 2, ay = hd === 'n' ? B : T;
    let h = hd === 'n' ? s.h - dy : s.h + dy;
    const maxH = Math.min(hd === 'n' ? ay : SH - ay, 2 * Math.min(cx, SW - cx) / r);
    h = clamp(h, Math.max(MINC, MINC / r), maxH); const w = h * r;
    T = hd === 'n' ? ay - h : ay; B = T + h; L = cx - w / 2; R = L + w;
  }
  cr = { x: L, y: T, w: R - L, h: B - T };
}
window.addEventListener('resize', () => {
  if ($('cropModal').classList.contains('hidden') || !SW) return;
  const w = cimg.clientWidth, h = cimg.clientHeight; if (!w) return;
  const fx = w / SW, fy = h / SH;
  cr = { x: cr.x * fx, y: cr.y * fy, w: cr.w * fx, h: cr.h * fy }; SW = w; SH = h; drawCrop();
});

function applyCrop() {
  const g = find(cropId), im = new Image();
  im.onload = () => {
    const k = im.naturalWidth / SW;
    const c = document.createElement('canvas'); c.width = Math.round(cr.w * k); c.height = Math.round(cr.h * k);
    c.getContext('2d').drawImage(im, cr.x * k, cr.y * k, cr.w * k, cr.h * k, 0, 0, c.width, c.height);
    c.toBlob(async blob => {
      try {
        const d = (await http(`${GAL}/${g.id}/image`, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob })).data;
        g.src = d.url;
        closeCrop(); renderGrid(); toast('Gambar dipotong dan disimpan.');
      } catch (e) { toast('Gagal menyimpan hasil potongan: ' + e.message); }
    }, 'image/jpeg', 0.92);
  };
  im.src = g.src;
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

renderGrid(); renderUploads(); loadGallery();
