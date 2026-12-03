/* ====== KONFIGURASI ====== */
const API_URL = '/api/add-on';
const DUR_MAX = { Menit: 525600, Jam: 8760, Hari: 365 };   // = 365 hari
const KET = [['non', 'non'], ['foto', '/foto'], ['pcs', '/pcs']];

/* ====== STATE ====== */
let uid = 100, submitted = false, serverErrors = {};
const nid = p => p + (++uid);
const touched = new Set();
let editingId = null;
const layananId = new URLSearchParams(location.search).get('id');   // add on milik satu layanan (?id=...)
let addOns = [];
async function http(url, opt = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opt });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'HTTP ' + res.status); e.status = res.status; e.data = data; throw e; }
  return data;
}
async function loadAddOns() {
  if (!layananId) { showSummary('Buka halaman ini dari tombol "Add On" pada kartu layanan (parameter ?id= kosong).'); return; }
  try { addOns = (await http(`${API_URL}?layanan_id=${encodeURIComponent(layananId)}`)).data; }
  catch (e) { showSummary('Gagal memuat add on: ' + e.message); }
  renderList();
}
async function loadServiceName() {
  if (!layananId) return;
  try {
    const d = (await http('/api/layanan/' + encodeURIComponent(layananId))).data;
    document.querySelector('#list').previousElementSibling.previousElementSibling.textContent = 'Daftar Add-On - ' + d.nama;
  } catch (_) { }
}
/* kunci error backend -> kunci field di form */
function mapServerErrors(errs) {
  const out = {};
  for (const [k, msg] of Object.entries(errs || {})) {
    let m, key;
    if ((m = k.match(/^pilihan_harga\[(\d+)\]\.(nama|harga)$/))) { const c = state.choices[m[1]]; key = c && (m[2] === 'nama' ? 'ct:' : 'cp:') + c.id; }
    else key = { nama: 'nama', jenis_harga: 'jenis', harga_tunggal: 'hargaTunggal', keterangan_harga: 'ket', pilihan_harga: 'choices', deskripsi: 'deskripsi', durasi: 'durasi' }[k];
    if (key) out[key] = msg;
  }
  return out;
}
const state = {
  jenis: 'pilihan',
  nama: 'Hard File (Cetak)',          // Nama Add On (dipakai di kedua mode)
  hargaTunggal: '', ketTunggal: 'pcs',
  choices: [
    { id: 'c1', title: '3 × 4', price: '2000', ket: 'pcs' },
    { id: 'c2', title: '3R', price: '2000', ket: 'pcs' }],
  deskripsi: '', durVal: '', durUnit: 'Menit'
};

/* ====== VALIDASI ====== */
const int = s => (s === '' ? NaN : parseInt(s, 10));
function validate() {
  const e = {}, f = state, nama = f.nama.trim();
  if (!nama) e.nama = 'Nama add on wajib diisi.';
  else if (nama.length < 3) e.nama = 'Nama add on minimal 3 karakter.';
  else if (nama.length > 100) e.nama = 'Nama add on maksimal 100 karakter.';
  else if (addOns.some(a => a.id !== editingId && a.nama.toLowerCase() === nama.toLowerCase())) e.nama = 'Nama add on sudah digunakan.';

  if (!f.jenis) e.jenis = 'Pilih jenis add on.';
  if (f.jenis === 'tunggal') {
    if (f.hargaTunggal === '') e.hargaTunggal = 'Harga wajib diisi.';
    else if (int(f.hargaTunggal) < 1) e.hargaTunggal = 'Harga minimal Rp1.';
    if (!f.ketTunggal) e.ket = 'Pilih keterangan harga.';
  }
  if (f.jenis === 'pilihan') {
    if (!f.choices.length) e.choices = 'Minimal harus ada 1 pilihan harga.';
    const seen = new Set();
    f.choices.forEach(c => {
      const t = c.title.trim().toLowerCase();
      if (!t) e['ct:' + c.id] = 'Nama pilihan wajib diisi.';
      else if (seen.has(t)) e['ct:' + c.id] = 'Nama pilihan tidak boleh sama.';
      seen.add(t);
      if (c.price === '') e['cp:' + c.id] = 'Harga wajib diisi.';
      else if (int(c.price) < 1) e['cp:' + c.id] = 'Harga minimal Rp1.';
    });
  }
  if (f.deskripsi !== '') {
    const t = f.deskripsi.trim();
    if (!t) e.deskripsi = 'Deskripsi tidak boleh hanya berisi spasi.';
    else if (t.length > 1000) e.deskripsi = 'Deskripsi maksimal 1000 karakter.';
  }
  if (f.durVal !== '') {
    const d = int(f.durVal);
    if (d < 1) e.durasi = 'Durasi minimal 1.';
    else if (d > DUR_MAX[f.durUnit]) e.durasi = `Durasi maksimal 365 hari (${DUR_MAX[f.durUnit].toLocaleString('id-ID')} ${f.durUnit}).`;
  }
  return { ...serverErrors, ...e };
}

function showErrors() {
  const e = validate();
  const on = k => e[k] && (submitted || touched.has(k));
  document.querySelectorAll('[data-err]').forEach(p => {
    const k = p.dataset.err, v = on(k);
    p.textContent = v ? e[k] : '';
    p.classList.toggle('hidden', !v);
  });
  document.querySelectorAll('[data-key]').forEach(i => i.classList.toggle('field-error', !!on(i.dataset.key)));
}

/* ====== HELPER RENDER ====== */
const INP = 'w-full bg-[#EDEDED] border border-gray-300 rounded-md px-3.5 py-2 text-sm text-gray-800 focus:outline-none focus:border-blue-500 font-medium';
const SM = 'bg-[#EDEDED] border border-gray-200 rounded-lg px-3 py-1.5 text-xs text-gray-800 font-semibold w-full focus:outline-none focus:border-blue-500';
const BTN = 'bg-black hover:bg-gray-800 text-white rounded-full flex items-center justify-center flex-shrink-0 w-7 h-7 text-xs transition disabled:opacity-40 disabled:cursor-not-allowed';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const rp = v => (v === '' ? '' : 'Rp' + Number(v).toLocaleString('id-ID'));
const E = k => `<p data-err="${k}" class="hidden text-red-600 text-xs mt-1"></p>`;
const label = (t, opt) => `<label class="block text-base font-semibold text-gray-900">${t}${opt ? ' <span class="text-gray-400 font-normal text-xs">(Opsional)</span>' : ''}</label>`;
const field = (title, body, key, opt) => `<div class="space-y-1.5">${label(title, opt)}${body}${E(key)}</div>`;
const ketSeg = (cur, id) => `<div class="inline-flex border border-gray-800 bg-white text-[11px] font-bold flex-shrink-0">${KET.map(([v, l]) =>
  `<button type="button" onclick="setKet('${id}','${v}')" class="px-2 py-0.5 ${v === cur ? 'bg-[#FFE600]' : 'bg-white'} ${v !== 'pcs' ? 'border-r border-gray-800' : ''}">${l}</button>`).join('')}</div>`;
const jenisSeg = cur => `<div class="inline-flex rounded-md overflow-hidden shadow-sm">${[['tunggal', 'Harga Tunggal'], ['pilihan', 'Harga Daftar Pilihan']].map(([v, l]) =>
  `<button type="button" onclick="setJenis('${v}')" class="px-6 py-2 text-sm font-semibold text-white transition ${v === cur ? 'bg-[#2556C5]' : 'bg-[#3B7BFF]'}">${l}</button>`).join('')}</div>`;

function render() {
  const f = state;
  const namaField = field('Nama Add On', `<input data-set="f.nama" data-key="nama" value="${esc(f.nama)}" placeholder="Masukkan nama add on" class="${INP}">`, 'nama');
  let harga;
  if (f.jenis === 'tunggal') {
    harga =
      namaField +
      field('Harga Add On', `<input data-set="f.hargaTunggal" data-fmt="rp" data-key="hargaTunggal" inputmode="numeric" placeholder="Contoh: Rp50.000" value="${rp(f.hargaTunggal)}" class="${INP}">`, 'hargaTunggal') +
      `<div class="space-y-2">${label('Keterangan')}${ketSeg(f.ketTunggal, 't')}${E('ket')}</div>`;
  } else {
    harga = `<div class="space-y-2">
      <h3 class="text-base font-semibold text-gray-900">Atur Pilihan Harga Add On</h3>
      <div class="flex items-start gap-2.5">
        <div class="flex-grow min-w-0">
          <div class="bg-[#3B7BFF] rounded-lg px-2 py-1.5"><input data-set="f.nama" data-key="nama" value="${esc(f.nama)}" placeholder="Nama Add On" class="${SM} !bg-white !border-white"></div>
          ${E('nama')}
        </div>
        <div class="flex gap-2 flex-shrink-0">
          <button type="button" onclick="addChoice()" title="Tambah pilihan" class="${BTN}"><i class="fa-solid fa-plus"></i></button></div>
      </div>
      <div data-sort="choices" class="space-y-2">${f.choices.map(c => `
        <div class="flex items-start gap-2.5">
          <div class="flex-grow min-w-0 bg-white rounded-lg shadow border border-gray-200 px-2 py-1.5 flex flex-wrap items-start gap-2">
            <span class="sub-drag text-gray-700 pt-1.5"><i class="fa-solid fa-grip-lines text-sm"></i></span>
            <div class="flex-1 min-w-[8rem]"><input data-set="c.${c.id}.title" data-key="ct:${c.id}" value="${esc(c.title)}" placeholder="Nama pilihan" class="${SM}">${E('ct:' + c.id)}</div>
            <div class="w-28"><input data-set="c.${c.id}.price" data-fmt="rp" data-key="cp:${c.id}" inputmode="numeric" placeholder="Rp0" value="${rp(c.price)}" class="${SM} text-center">${E('cp:' + c.id)}</div>
            <div class="pt-1">${ketSeg(c.ket, c.id)}</div>
          </div>
          <div class="flex gap-2 flex-shrink-0">
            <button type="button" ${f.choices.length <= 1 ? 'disabled' : ''} onclick="delChoice('${c.id}')" title="Hapus" class="${BTN}"><i class="fa-solid fa-minus"></i></button></div>
        </div>`).join('')}</div>
      ${E('choices')}
    </div>`;
  }

  document.getElementById('app').innerHTML = `
    <div class="space-y-2">${label('Pilih Jenis Add On')}${jenisSeg(f.jenis)}${E('jenis')}</div>
    ${harga}
    ${field('Deskripsi', `<textarea rows="4" data-set="f.deskripsi" data-key="deskripsi" placeholder="Tuliskan deskripsi add on..." class="${INP}">${esc(f.deskripsi)}</textarea>`, 'deskripsi', 1)}
    <div class="space-y-1.5">${label('Tambah Durasi', 1)}<div class="flex gap-2">
      <input data-set="f.durVal" data-fmt="num" data-key="durasi" inputmode="numeric" placeholder="Contoh: 30" value="${esc(f.durVal)}" class="${INP}">
      <select data-set="f.durUnit" data-key="durasi" class="${INP} !w-32">${Object.keys(DUR_MAX).map(u => `<option ${u === f.durUnit ? 'selected' : ''}>${u}</option>`).join('')}</select></div>${E('durasi')}</div>`;

  const box = document.querySelector('[data-sort]');
  if (box) new Sortable(box, {
    handle: '.sub-drag', animation: 150, ghostClass: 'ghost',
    onEnd: ev => { state.choices.splice(ev.newIndex, 0, state.choices.splice(ev.oldIndex, 1)[0]); render(); }
  });
  document.getElementById('btn-submit').textContent = editingId ? 'Simpan Perubahan' : 'Tambah Add On';
  showErrors();
}

/* ====== EVENT INPUT (delegasi) ====== */
const app = document.getElementById('app');
app.addEventListener('input', ev => {
  const t = ev.target, path = t.dataset.set;
  if (!path) return;
  let v = t.value;
  if (t.dataset.fmt) {
    v = v.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12);   // hanya angka, tanpa negatif
    t.value = t.dataset.fmt === 'rp' ? rp(v) : v;
  }
  const a = path.split('.');
  if (a[0] === 'f') state[a[1]] = v;
  else state.choices.find(c => c.id === a[1])[a[2]] = v;
  delete serverErrors[t.dataset.key];
  touched.add(t.dataset.key);
  showErrors();
});
app.addEventListener('focusout', ev => {
  const k = ev.target.dataset && ev.target.dataset.key;
  if (k) { touched.add(k); showErrors(); }
});

/* ====== AKSI ====== */
const setJenis = v => { state.jenis = v; render(); };
const setKet = (id, v) => { if (id === 't') state.ketTunggal = v; else state.choices.find(c => c.id === id).ket = v; render(); };
const addChoice = () => { state.choices.push({ id: nid('c'), title: '', price: '', ket: 'pcs' }); render(); };
const delChoice = id => { if (state.choices.length <= 1) return; state.choices = state.choices.filter(c => c.id !== id); render(); };

/* ====== SUBMIT ====== */
function showSummary(msg) {
  const s = document.getElementById('summary');
  s.innerHTML = msg ? `<i class="fa-solid fa-circle-exclamation"></i> ${esc(msg)}` : '';
  s.classList.toggle('hidden', !msg);
}

function buildPayload() {
  const f = state, tunggal = f.jenis === 'tunggal';
  return {
    nama: f.nama.trim(),
    jenis_harga: f.jenis,
    harga_tunggal: tunggal ? int(f.hargaTunggal) : null,          // integer, mis. 50000
    keterangan_harga: tunggal ? f.ketTunggal : null,              // non | foto | pcs
    pilihan_harga: tunggal ? [] : f.choices.map(c => ({ nama: c.title.trim(), harga: int(c.price), keterangan: c.ket })),
    deskripsi: f.deskripsi.trim() || null,
    durasi: f.durVal === '' ? null : { nilai: int(f.durVal), satuan: f.durUnit }
  };
}

async function submitForm() {
  submitted = true;
  showErrors();
  const keys = Object.keys(validate());
  if (keys.length) {
    showSummary('Periksa kembali isian yang ditandai merah.');
    const el = document.querySelector(`[data-key="${keys[0]}"]`) || document.querySelector(`[data-err="${keys[0]}"]`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  showSummary('');
  const payload = buildPayload();
  if (!editingId) payload.layanan_id = layananId;
  try {
    await http(editingId ? `${API_URL}/${encodeURIComponent(editingId)}` : API_URL, { method: editingId ? 'PUT' : 'POST', body: JSON.stringify(payload) });
    resetForm(); render(); await loadAddOns();
    showSummary('');
  } catch (err) {
    if (err.status === 422) {   // validasi backend gagal
      serverErrors = mapServerErrors(err.data.errors);
      showErrors();
      showSummary(Object.values(err.data.errors || {}).join(' | ') || 'Validasi backend gagal.');
    } else showSummary('Gagal menyimpan: ' + err.message);
  }
}

/* ====== DAFTAR ADD ON ====== */
const sfx = k => (k === 'foto' ? '/foto' : k === 'pcs' ? '/pcs' : '');
const money = n => 'Rp' + Number(n).toLocaleString('id-ID');

function renderList() {
  const el = document.getElementById('list');
  if (!addOns.length) { el.innerHTML = '<p class="text-sm text-gray-500">Belum ada add on. Tambahkan lewat formulir.</p>'; return; }
  el.innerHTML = `<div id="list-items" class="space-y-4">${addOns.map(a => {
    const tg = a.jenis_harga === 'tunggal';
    return `<div class="flex flex-wrap items-start gap-2">
      <span class="list-drag bg-black text-white w-7 h-8 rounded-md flex items-center justify-center cursor-grab flex-shrink-0"><i class="fa-solid fa-grip-lines text-xs"></i></span>
      <div class="flex-1 min-w-[10rem] space-y-2">
        <div class="bg-[#3B7BFF] text-white rounded-md h-8 px-3 flex items-center justify-between gap-2 text-xs font-semibold"><span class="truncate">${esc(a.nama)}</span>${tg ? `<span class="flex-shrink-0">${money(a.harga_tunggal)}${sfx(a.keterangan_harga)}</span>` : ''}</div>
        ${tg ? '' : a.pilihan_harga.map(p => `<div class="bg-[#EDEDED] border border-gray-200 shadow-sm rounded-md h-8 px-3 flex items-center justify-between gap-2 text-xs font-semibold text-gray-800"><span class="truncate">${esc(p.nama)}</span><span class="flex-shrink-0">${money(p.harga)}${sfx(p.keterangan)}</span></div>`).join('')}
      </div>
      <div class="bg-[#EDEDED] border border-gray-300 rounded-md w-24 h-8 flex items-center justify-center text-[11px] font-semibold text-gray-800 flex-shrink-0">${a.durasi ? `+ ${a.durasi.nilai} ${a.durasi.satuan}` : '-'}</div>
      <button type="button" onclick="toggleAktif('${a.id}')" title="Ubah status" class="relative w-28 h-8 rounded-full border border-black bg-white flex-shrink-0 overflow-hidden">
        <span class="absolute top-0 bottom-0 w-[62%] rounded-full flex items-center justify-center text-xs font-bold ${a.aktif ? 'right-0 bg-[#FFE600] text-black' : 'left-0 bg-black text-white'}">${a.aktif ? 'Aktif' : 'Non'}</span></button>
      <button type="button" onclick="editAddOn('${a.id}')" title="Ubah" class="${BTN} !w-8 !h-8"><i class="fa-solid fa-pencil"></i></button>
      <button type="button" onclick="delAddOn('${a.id}')" title="Hapus" class="${BTN} !w-8 !h-8"><i class="fa-solid fa-trash"></i></button>
    </div>`;
  }).join('')}</div>`;
  new Sortable(document.getElementById('list-items'), {
    handle: '.list-drag', animation: 150, ghostClass: 'ghost',
    onEnd: async ev => {
      addOns.splice(ev.newIndex, 0, addOns.splice(ev.oldIndex, 1)[0]); renderList();
      try { await http(`${API_URL}/order`, { method: 'PUT', body: JSON.stringify({ ids: addOns.map(a => a.id) }) }); }
      catch (e) { showSummary('Gagal menyimpan urutan: ' + e.message); }
    }
  });
}

function resetForm() {
  Object.assign(state, { jenis: 'pilihan', nama: '', hargaTunggal: '', ketTunggal: 'pcs',
    choices: [{ id: nid('c'), title: '', price: '', ket: 'pcs' }], deskripsi: '', durVal: '', durUnit: 'Menit' });
  editingId = null; submitted = false; serverErrors = {}; touched.clear();
}


async function toggleAktif(id) {
  const a = addOns.find(x => x.id === id), next = !a.aktif;
  try { await http(`${API_URL}/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ aktif: next }) }); a.aktif = next; renderList(); }
  catch (e) { showSummary('Gagal mengubah status: ' + e.message); }
}

function editAddOn(id) {
  const a = addOns.find(x => x.id === id);
  resetForm(); editingId = id;
  Object.assign(state, {
    jenis: a.jenis_harga, nama: a.nama,
    hargaTunggal: a.harga_tunggal != null ? String(a.harga_tunggal) : '', ketTunggal: a.keterangan_harga || 'pcs',
    choices: a.pilihan_harga.length ? a.pilihan_harga.map(p => ({ id: nid('c'), title: p.nama, price: String(p.harga), ket: p.keterangan }))
                                    : [{ id: nid('c'), title: '', price: '', ket: 'pcs' }],
    deskripsi: a.deskripsi || '', durVal: a.durasi ? String(a.durasi.nilai) : '', durUnit: a.durasi ? a.durasi.satuan : 'Menit'
  });
  showSummary(''); render();
  document.getElementById('app').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function delAddOn(id) {
  if (!confirm('Hapus add on ini?')) return;
  try { await http(`${API_URL}/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
  catch (e) { return showSummary('Gagal menghapus: ' + e.message); }
  addOns = addOns.filter(a => a.id !== id);
  if (editingId === id) { resetForm(); render(); }
  renderList();
}

function onBack() {
  if (editingId) { resetForm(); render(); showSummary(''); } else history.back();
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

document.addEventListener('DOMContentLoaded', () => { render(); renderList(); loadServiceName(); loadAddOns(); });
