<?php
declare(strict_types=1);
require_once __DIR__ . '/V.php';
require_once __DIR__ . '/ValidatePemesanan.php';
require_once __DIR__ . '/ValidatePelanggan.php';
require_once __DIR__ . '/Jadwal.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/PublikStatusApi.php';

/**
 * Endpoint publik untuk PemesananPelanggan.html (tanpa login):
 *   GET  /api/publik/jadwal?dari=YYYY-MM-DD&sampai=YYYY-MM-DD   slot terpakai (nama disamarkan)
 *   POST /api/publik/pemesanan                                  buat pemesanan, balasan {data:{kode,total}}
 * Harga SELALU dihitung ulang di server dari data layanan/add on (harga dari klien diabaikan).
 * Memakai fungsi global index.php: out(), readJson(), ctype(), qs(), findIdx(), newId(), newKode(), nowIso().
 */
final class PublikPemesananApi
{
    private const MAKS_ITEM = 50;
    private const MAKS_PESAN = 10;   // maks. pesanan baru per IP per 15 menit
    private const MAKS_GAGAL = 20;   // maks. kode salah per IP per 15 menit

    public static function handle(string $m, string $p): void
    {
        if ($p === '/api/publik/jadwal' && $m === 'GET') self::jadwal();
        if ($p === '/api/publik/pemesanan/pratinjau' && $m === 'POST') self::pratinjau();
        if ($p === '/api/publik/pemesanan' && $m === 'POST') self::buat();
        if ($m === 'GET' && preg_match('#^/api/publik/pemesanan/([A-Za-z]{1,2}-[A-Za-z0-9]{6})$#', $p, $r)) self::cekKode($r[1]);
    }

    /* ---------- jadwal (publik) ---------- */
    private static function jadwal(): never
    {
        $dari = qs('dari'); $sampai = qs('sampai');
        if ($err = Jadwal::validate($dari, $sampai)) out(422, ['errors' => $err]);

        $data = array_map(fn($r) => [
            'tanggal' => $r['tgl'], 'mulai' => $r['jam'], 'selesai' => $r['akhir'],
            'nama' => self::namaDepan($r['nama']),                 // privasi: hanya nama depan
            'layanan' => $r['layanan'],
            'status' => $r['status'] === 'Selesai' ? 'selesai' : ($r['bayar'] === 'Lunas' ? 'dibayar' : 'menunggu'),
        ], Jadwal::rowsFromDatabase($dari, $sampai));

        header('Cache-Control: no-store');
        out(200, ['data' => $data]);
    }

    private static function namaDepan(string $n): string
    {
        $w = preg_split('/\s+/u', V::str($n), -1, PREG_SPLIT_NO_EMPTY);
        return $w[0] ?? '';
    }

    /* ---------- pratinjau konfirmasi (tidak menulis apa pun ke DB) ---------- */
    private static function pratinjau(): never
    {
        if (ctype() !== 'application/json') out(415, ['error' => 'Content-Type harus application/json.']);
        $b = readJson();
        $b = is_array($b) ? $b : [];

        $layananId = is_string($b['layanan_id'] ?? null) ? $b['layanan_id'] : '';
        $layananRows = Db::fetchRows(
            'SELECT id, nama, CASE WHEN aktif THEN 1 ELSE 0 END AS aktif,
                    CASE WHEN tampil_publik THEN 1 ELSE 0 END AS tampil_publik,
                    jenis_harga, harga_tunggal, harga_pilihan, keterangan_harga, durasi,
                    estimasi_hasil, maks_orang, output,
                    CASE WHEN kebutuhan_jadwal THEN 1 ELSE 0 END AS kebutuhan_jadwal
             FROM layanan WHERE id = :id LIMIT 1',
            [':id' => $layananId]
        );
        $layanan = $layananRows[0] ?? null;
        if ($layanan !== null) {
            foreach (['aktif', 'tampil_publik', 'kebutuhan_jadwal'] as $field) $layanan[$field] = (bool) $layanan[$field];
            foreach (['harga_pilihan', 'durasi', 'estimasi_hasil', 'output'] as $field) {
                if (is_string($layanan[$field] ?? null)) $layanan[$field] = json_decode($layanan[$field], true);
            }
        }

        $addons = Db::fetchRows(
            'SELECT id, layanan_id, CASE WHEN aktif THEN 1 ELSE 0 END AS aktif, nama, jenis_harga,
                    harga_tunggal, keterangan_harga, pilihan_harga, durasi
             FROM addon WHERE layanan_id = :id ORDER BY urutan ASC, id ASC',
            [':id' => $layananId]
        );
        foreach ($addons as &$addon) {
            $addon['aktif'] = (bool) $addon['aktif'];
            if (is_string($addon['pilihan_harga'])) $addon['pilihan_harga'] = json_decode($addon['pilihan_harga'], true);
            if (is_string($addon['durasi'])) $addon['durasi'] = json_decode($addon['durasi'], true);
        }
        unset($addon);

        $pemesanan = [];
        $tanggal = V::str($b['tanggal'] ?? null);
        if ($layanan !== null && $layanan['kebutuhan_jadwal']
            && preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $tanggal, $bagian)
            && checkdate((int) $bagian[2], (int) $bagian[3], (int) $bagian[1])) {
            $tz = new DateTimeZone('Asia/Jakarta');
            $awal = new DateTimeImmutable($tanggal . ' 00:00:00', $tz);
            $akhir = $awal->modify('+1 day');
            $pemesanan = Db::fetchRows(
                'SELECT id, kode, nama, nomor, layanan_id, layanan, jadwal, status, bayar, durasi_menit
                 FROM pemesanan WHERE layanan_id = :id
                   AND jadwal::timestamptz >= CAST(:awal AS timestamptz)
                   AND jadwal::timestamptz < CAST(:akhir AS timestamptz)',
                [':id' => $layananId, ':awal' => $awal->format('c'), ':akhir' => $akhir->format('c')]
            );
        }

        $db = ['layanan' => $layanan !== null ? [$layanan] : [], 'addon' => $addons, 'pemesanan' => $pemesanan];
        [$e, $d] = self::susun($b, $db);
        if ($e) out(422, ['errors' => $e]);

        $canon = ValidatePelanggan::canon($d['nomor']);
        $nomorAlternatif = str_starts_with($canon, '0') ? '+62' . substr($canon, 1) : $canon;
        $pelanggan = Db::fetchRows(
            'SELECT nama FROM pelanggan WHERE nomor IN (:nomor, :alternatif) ORDER BY terdaftar ASC, id ASC LIMIT 1',
            [':nomor' => $canon, ':alternatif' => $nomorAlternatif]
        );
        if ($pelanggan) $d['nama'] = $pelanggan[0]['nama'];

        $l = $db['layanan'][findIdx($db['layanan'], $d['layanan_id'])];
        $tunggal = $l['jenis_harga'] === 'tunggal';

        $total = $d['harga_layanan'];
        $items = [];
        foreach ($d['addons'] as $a) {
        $sub = $a['harga'] * $a['qty'];
        $total += $sub;
        $items[] = ['nama' => $a['nama'], 'grup' => $a['grup'] ?? $a['nama'], 'harga' => $a['harga'],
                    'keterangan' => $a['keterangan'], 'qty' => $a['qty'], 'subtotal' => $sub];
        }

        $pil = [];
        foreach ($d['output_pilihan'] as $x) $pil[$x['output']] = $x['pilihan'];
        $output = array_map(fn($n) => ['nama' => $n, 'pilihan' => $pil[$n] ?? null], $d['output']);

        $jadwal = null;
        if (!empty($l['kebutuhan_jadwal'])) {
        $mulai = new DateTimeImmutable($d['jadwal']);
        $jadwal = [
            'tanggal' => $mulai->format('Y-m-d'),
            'jam_mulai' => $mulai->format('H:i'),
            'jam_selesai' => $mulai->modify('+' . (int) $d['durasi_menit'] . ' minutes')->format('H:i'),
            ];
        }

        header('Cache-Control: no-store');
        out(200, ['data' => [
            'nama' => $d['nama'],
            'hp' => $d['nomor'],
            'layanan' => [
                'nama' => $l['nama'],
                'harga' => $tunggal ? (int) $l['harga_tunggal'] : null,
                'keterangan_harga' => $l['keterangan_harga'],
                'jumlah_foto' => $d['jumlah_foto'],
                'subtotal' => $d['harga_layanan'],
                'durasi' => $l['durasi'],
                'estimasi_hasil' => $l['estimasi_hasil'] ?? null,
                'maks_orang' => $l['maks_orang'] ?? null,
            ],
            'output' => $output,
            'items' => $items,
            'jadwal' => $jadwal,
            'catatan' => $d['catatan_khusus'],
            'total' => $total,
            ]]);
    }

    /* ---------- buat pemesanan ---------- */
    private static function buat(): never
    {
        if (ctype() !== 'application/json') out(415, ['error' => 'Content-Type harus application/json.']);
        $b = readJson();
        $b = is_array($b) ? $b : [];
        $key = 'pp:' . hash('sha256', Auth::ip());

        [$c, $body] = Db::write(function (array &$db) use ($b, $key) {
            Auth::prune($db);
            $wait = Auth::locked($db, $key);
            if ($wait > 0)
                return [429, ['error' => 'Terlalu banyak pesanan dari perangkat ini. Coba lagi dalam ' . (int) ceil($wait / 60) . ' menit.']];

            [$e, $d] = self::susun($b, $db);
            if ($e) return [422, ['errors' => $e]];

            /* cari pelanggan dari nomor (+62812 = 0812); belum ada -> dibuat. Nama pelanggan lama tidak ditimpa. */
            $c0 = ValidatePelanggan::canon($d['nomor']);
            $pi = null;
            foreach ($db['pelanggan'] as $i => $cu)
                if (ValidatePelanggan::canon($cu['nomor']) === $c0) { $pi = $i; break; }
            if ($pi === null) {
                $db['pelanggan'][] = ['id' => newId('c'), 'pemesanan' => 0, 'berjalan' => 0, 'terdaftar' => date('c'),
                                      'nama' => $d['nama'], 'nomor' => $d['nomor']];
                $pi = array_key_last($db['pelanggan']);
            }
            $pel = $db['pelanggan'][$pi];

            $total = $d['harga_layanan'];
            foreach ($d['addons'] as $a) $total += $a['harga'] * $a['qty'];

            $now = nowIso();
            $row = ['id' => newId('o'), 'kode' => newKode($db, $d['layanan']), 'status' => ValidatePemesanan::FLOW[0],
                    'bayar' => 'Belum Dibayar', 'dibuat' => $now,
                    'pelanggan_id' => $pel['id'], 'nama' => $pel['nama'], 'nomor' => $pel['nomor'],
                    'layanan_id' => $d['layanan_id'], 'layanan' => $d['layanan'],
                    'jadwal' => $d['jadwal'], 'durasi_menit' => $d['durasi_menit'], 'pegawai' => 'Belum Ditentukan',
                    'catatan_khusus' => $d['catatan_khusus'],
                    'output' => $d['output'], 'output_pilihan' => $d['output_pilihan'], 'pilihan_harga' => null,
                    'harga_layanan' => $d['harga_layanan'], 'jumlah_foto' => $d['jumlah_foto'],
                    'addons' => $d['addons'], 'total' => $total];
            $row['history'] = [['status' => $row['status'], 'waktu' => $now, 'aktor' => 'Pelanggan/Sistem',
                                'teks' => 'Pemesanan Dibuat Pelanggan', 'catatan' => '']];
            $db['pemesanan'][] = $row;

            $db['pelanggan'][$pi]['pemesanan'] = ($db['pelanggan'][$pi]['pemesanan'] ?? 0) + 1;
            $db['pelanggan'][$pi]['berjalan'] = ($db['pelanggan'][$pi]['berjalan'] ?? 0) + 1;
            $li = findIdx($db['layanan'], $d['layanan_id']);
            $db['layanan'][$li]['sesi'] = ($db['layanan'][$li]['sesi'] ?? 0) + 1;

            Auth::hit($db, $key, self::MAKS_PESAN);
            return [201, ['ok' => true, 'data' => ['kode' => $row['kode'], 'total' => $total]]];
        }, ['layanan', 'addon', 'pelanggan', 'pemesanan', 'auth_limit']);
        out($c, $body);
    }

    /** Validasi + susun data pemesanan. Mengembalikan [errors, data]. Kunci error = id field di form. */
    private static function susun(array $b, array $db): array
    {
        $e = [];

        $nama = ValidatePelanggan::cleanNama($b['nama'] ?? null);
        if ($nama === '') $e['nama'] = 'Nama wajib diisi.';
        elseif (!preg_match('/^[\p{L}\s]+$/u', $nama)) $e['nama'] = 'Nama hanya boleh berisi huruf dan spasi.';
        elseif (V::len($nama) < 3 || V::len($nama) > 100) $e['nama'] = 'Nama harus 3-100 karakter.';

        $hp = preg_replace('/[\s-]/', '', V::str($b['hp'] ?? null)) ?? '';
        $hp = preg_replace('/^(\+62|62)/', '0', $hp) ?? $hp;
        if ($hp === '') $e['hp'] = 'Nomor HP/WhatsApp wajib diisi.';
        elseif (!preg_match('/^08\d{8,13}$/', $hp)) $e['hp'] = 'Format nomor belum benar, contoh: 08123456789 (10-15 digit).';

        $li = is_string($b['layanan_id'] ?? null) ? findIdx($db['layanan'], $b['layanan_id']) : null;
        $l = $li === null ? null : $db['layanan'][$li];
        if (!$l || empty($l['aktif']) || empty($l['tampil_publik'])) {
            $e['layanan_id'] = 'Layanan tidak tersedia.';
            return [$e, []];
        }

        /* harga layanan */
        $tunggal = $l['jenis_harga'] === 'tunggal';
        $jf = null;
        if ($tunggal && ($l['keterangan_harga'] ?? '') === 'foto') {
            $jf = $b['jumlah_foto'] ?? null;
            if (!V::isInt($jf) || $jf < 1 || $jf > 999) { $e['item'] = 'Jumlah foto harus 1-999.'; $jf = 1; }
        }
        $harga = $tunggal ? (int) $l['harga_tunggal'] * ($jf ?? 1) : 0;
        $menit = ValidatePemesanan::toMenit($l['durasi']);

        /* item: sumber 'harga' (pilihan harga layanan) atau 'addon' */
        $items = $b['item'] ?? [];
        if (!is_array($items) || ($items && !V::isList($items)) || count($items) > self::MAKS_ITEM) {
            $e['item'] = 'Daftar item tidak valid.'; $items = [];
        }
        $baris = []; $seen = []; $durSeen = []; $nHarga = 0;

        foreach ($items as $i => $it) {
            $k = "item[$i]";
            $qty = V::get($it, 'qty') ?? 1;
            if (!V::isInt($qty) || $qty < 1 || $qty > 99) { $e[$k] = 'Jumlah harus 1-99.'; continue; }
            $nm = V::lower(V::str(V::get($it, 'nama')));
            $sumber = V::get($it, 'sumber');

            if ($sumber === 'harga') {
                if ($tunggal) { $e[$k] = 'Layanan ini tidak punya pilihan harga.'; continue; }
                $gr = V::lower(V::str(V::get($it, 'grup'))); $f = null; $gn = '';
                foreach ($l['harga_pilihan'] as $g) foreach ($g['pilihan'] as $x)
                    if (V::lower($g['nama']) === $gr && V::lower($x['nama']) === $nm) { $f = $x; $gn = $g['nama']; }
                if (!$f) { $e[$k] = 'Pilihan harga tidak valid.'; continue; }
                $dk = 'h|' . V::lower($gn) . '|' . V::lower($f['nama']);
                if (isset($seen[$dk])) { $e[$k] = 'Item duplikat.'; continue; }
                $seen[$dk] = true; $nHarga++;
                // sumber 'harga'
                $baris[] = ['addon_id' => null, 'grup' => $gn, 'nama' => $f['nama'],   // grup sudah disimpan terpisah di 'grup'
                'harga' => (int) $f['harga'], 'keterangan' => $l['keterangan_harga'], 'qty' => $qty];
            } elseif ($sumber === 'addon') {
                $aid = V::get($it, 'addon_id');
                $ai = is_string($aid) ? findIdx($db['addon'], $aid) : null;
                $ad = $ai === null ? null : $db['addon'][$ai];
                if (!$ad || $ad['layanan_id'] !== $l['id'] || empty($ad['aktif'])) { $e[$k] = 'Add on tidak valid untuk layanan ini.'; continue; }
                if ($ad['jenis_harga'] === 'tunggal') {
                    $an = $ad['nama']; $hg = (int) $ad['harga_tunggal']; $kt = $ad['keterangan_harga'];
                } else {
                    $f = null;
                    foreach ($ad['pilihan_harga'] as $x) if ($nm !== '' && V::lower($x['nama']) === $nm) $f = $x;
                    if (!$f) { $e[$k] = 'Pilihan add on tidak valid.'; continue; }
                    $an = $f['nama']; $hg = (int) $f['harga']; $kt = $f['keterangan'];
                }
                if ($kt === 'non') $qty = 1;
                $dk = 'a|' . $ad['id'] . '|' . V::lower($an);
                if (isset($seen[$dk])) { $e[$k] = 'Item duplikat.'; continue; }
                $seen[$dk] = true;
                $baris[] = ['addon_id' => $ad['id'], 'grup' => $ad['nama'], 'nama' => $an, 'harga' => $hg, 'keterangan' => $kt, 'qty' => $qty];
                if (!isset($durSeen[$ad['id']])) { $durSeen[$ad['id']] = true; $menit += ValidatePemesanan::toMenit($ad['durasi']); }
            } else {
                $e[$k] = 'Sumber item tidak valid.';
            }
        }
        if (!$tunggal && $nHarga === 0 && !isset($e['item'])) $e['item'] = 'Pilih minimal satu item (jumlah lebih dari 0).';

        /* output bertipe pilihan (mis. warna background) */
        $map = [];
        $lat = $b['latar'] ?? [];
        if (is_array($lat))
            foreach ($lat as $x)
                if (is_string(V::get($x, 'output')) && is_string(V::get($x, 'pilihan'))) $map[V::get($x, 'output')] = V::get($x, 'pilihan');
        $outPil = [];
        foreach ($l['output'] as $o) {
            if ($o['tipe'] !== 'pilihan') continue;
            $v = $map[$o['nama']] ?? null;
            if (!is_string($v) || !in_array($v, $o['sub_pilihan'], true)) $e['latar'] = 'Pilih ' . mb_strtolower($o['nama']) . ' terlebih dahulu.';
            else $outPil[] = ['output' => $o['nama'], 'pilihan' => $v];
        }

        /* jadwal: dalam jam operasional, tidak di masa lalu, tidak bentrok (satu studio) */
        $perlu = !empty($l['kebutuhan_jadwal']);
        $tgl = V::str($b['tanggal'] ?? null); $jam = V::str($b['jam_mulai'] ?? null);
        $jd = null;
        if ($tgl === '' && $jam === '' && !$perlu) $jd = nowIso();
        elseif ($tgl === '') $e['tanggal'] = 'Tanggal wajib diisi.';
        elseif ($jam === '') $e['jam'] = 'Jam mulai wajib diisi.';
        elseif (!preg_match('/^\d{2}:\d{2}$/', $jam) || ($jd = ValidatePemesanan::parseJadwal($tgl . 'T' . $jam)) === null)
            $e['jam'] = 'Format tanggal/jam tidak valid.';

        if ($jd !== null && $perlu) {
            $d = new DateTimeImmutable($jd);
            $mulai = (int) $d->format('G') * 60 + (int) $d->format('i');
            $akhir = $mulai + $menit;
            if (strtotime($jd) < time()) $e['jam'] = 'Jam sudah lewat.';
            elseif ($mulai < Jadwal::BUKA * 60 || $akhir > Jadwal::TUTUP * 60)
                $e['jam'] = 'Jam harus dalam jam operasional (' . sprintf('%02d:00', Jadwal::BUKA) . ' - ' . sprintf('%02d:00', Jadwal::TUTUP) . ') dan sesi selesai sebelum tutup.';
            else {
                $hari = $d->format('Y-m-d');
                foreach (Jadwal::rows($db, $hari, $hari) as $r) {
                    if ($r['status'] === 'Selesai') continue;
                    if ($mulai < $r['selesai'] && $r['mulai'] < $akhir) { $e['jam'] = 'Jam bertabrakan dengan jadwal lain, pilih slot kosong.'; break; }
                }
            }
        }

        /* catatan (opsional) */
        $ck = null; $cr = $b['catatan'] ?? null;
        if ($cr !== null) {
            if (!is_string($cr) || V::len(V::str($cr)) > 500 || preg_match('/[<>]/', $cr))
                $e['catatan'] = 'Catatan maksimal 500 karakter dan tidak boleh mengandung < atau >.';
            elseif (V::str($cr) !== '') $ck = V::str($cr);
        }

        if ($e) return [$e, []];
        return [[], [
            'nama' => $nama, 'nomor' => $hp, 'layanan_id' => $l['id'], 'layanan' => $l['nama'],
            'jadwal' => $jd, 'durasi_menit' => $menit, 'catatan_khusus' => $ck,
            'output' => array_map(fn($o) => $o['nama'], $l['output']), 'output_pilihan' => $outPil,
            'harga_layanan' => $harga, 'jumlah_foto' => $jf, 'addons' => $baris,
        ]];
    }
     /* ---------- cek kode unik (publik) ---------- */
        private static function ringkas(array $o): array
    {
            return [
        'kode' => $o['kode'],
        'nama' => self::namaDepan($o['nama']),      // privasi: hanya nama depan
        'layanan' => $o['layanan'],
        'jadwal' => $o['jadwal'],
        'status' => $o['status'],
        'bayar' => $o['bayar'],
        'total' => (int) $o['total'],
    ];
}

private static function cekKode(string $kode): never
{
    $kode = strtoupper($kode);
    $key = 'pk:' . hash('sha256', Auth::ip());
    header('Cache-Control: no-store');

    $wait = Auth::lockedByKey($key);
    if ($wait > 0)
        out(429, ['error' => 'Terlalu banyak percobaan. Coba lagi dalam ' . (int) ceil($wait / 60) . ' menit.']);

    $order = Db::findPemesananByKode($kode);
    if ($order !== null) {
        $db = [
            'layanan' => Db::fetchRows(
                'SELECT id, CASE WHEN kebutuhan_jadwal THEN 1 ELSE 0 END AS kebutuhan_jadwal,
                        jenis_harga, keterangan_harga FROM layanan WHERE id = :id LIMIT 1',
                [':id' => (string) ($order['layanan_id'] ?? '')]
            ),
            'pemesanan' => [$order],
            'file_foto' => Db::fileFotoForOrder($order['id']),
        ];
        out(200, ['data' => PublikStatusApi::detail($db, $order)]);
    }

    // tidak ketemu: catat percobaan gagal (harus return <400 agar Db::write menyimpan)
    Db::write(function (array &$db) use ($key) {
        Auth::prune($db);
        Auth::hit($db, $key, self::MAKS_GAGAL);
        return [200, []];
    }, ['auth_limit']);
    out(404, ['error' => 'Kode pemesanan tidak ditemukan.']);
}
}