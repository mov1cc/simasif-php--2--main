<?php
declare(strict_types=1);
require_once __DIR__ . '/V.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/FileFotoApi.php';

/**
 * Endpoint publik halaman Cek Pemesanan (tanpa login, dikenali lewat kode unik):
 *   GET    /api/publik/pemesanan/{kode}                    -> lewat PublikPemesananApi::cekKode() memanggil detail()
 *   POST   /api/publik/pemesanan/{kode}/file               multipart: file (gambar JPG/PNG/WebP, maks. 5 MB)
 *   DELETE /api/publik/pemesanan/{kode}/file/{fid}         hapus file pendukung milik pesanan ini
 *   GET    /api/publik/pemesanan/{kode}/file/{fid}/berkas[?unduh=1]   isi gambar
 * Memakai fungsi/konstanta global index.php: out(), findIdx(), newId(), nowIso(), imageOk(), qs(), IMG, MAX_BYTES.
 * File hasil hanya terlihat saat status Hasil Siap / Selesai; unggah & hapus ditutup pada tahap yang sama.
 */
final class PublikStatusApi
{
    private const TUTUP = ['Hasil Siap', 'Selesai'];
    private const MAKS_REF = 10;        // sama dengan batas file referensi di FileFotoApi
    private const MAKS_UNGGAH = 30;     // maks. unggah/hapus per IP per 15 menit

    public static function handle(string $m, string $p): void
    {
        if (!preg_match('#^/api/publik/pemesanan/([A-Za-z]{1,2}-[A-Za-z0-9]{6})/file(?:/([\w-]+)(/berkas)?)?$#', $p, $r)) return;
        $kode = strtoupper($r[1]);
        $fid = $r[2] ?? null;
        $berkas = !empty($r[3] ?? '');

        if ($fid === null) { if ($m === 'POST') self::unggah($kode); return; }
        if ($berkas) { if ($m === 'GET') self::berkas($kode, $fid); return; }
        if ($m === 'DELETE') self::hapus($kode, $fid);
    }

    /* ---------- helper ---------- */
    private static function key(string $s): string { return strtolower(str_replace(' ', '_', $s)); }

    private static function cari(array $db, string $kode): ?int
    {
        foreach ($db['pemesanan'] as $i => $o) if (strtoupper($o['kode']) === $kode) return $i;
        return null;
    }

    private static function tertutup(array $o): bool { return in_array($o['status'], self::TUTUP, true); }

    private static function daftar(array $db, array $o, string $jenis): array
    {
        $rows = array_values(array_filter($db['file_foto'] ?? [],
            fn($g) => $g['pemesanan_id'] === $o['id'] && $g['jenis'] === $jenis));
        usort($rows, fn($a, $b) => $a['urutan'] <=> $b['urutan']);
        return array_map(function ($g) use ($o, $jenis) {
            $path = FileFotoApi::dir() . '/' . basename($g['file']);
            $ext = pathinfo($g['file'], PATHINFO_EXTENSION);
            $nama = $g['nama_asli'] ?? (($jenis === 'hasil' ? 'Hasil Foto ' : 'File Pendukung ') . ($g['urutan'] + 1) . '.' . $ext);
            return ['id' => $g['id'], 'nama' => $nama, 'ukuran' => is_file($path) ? (int) filesize($path) : 0,
                    'url' => "/api/publik/pemesanan/{$o['kode']}/file/{$g['id']}/berkas"];
        }, $rows);
    }

    /** Bentuk data yang dibaca CekPemesanan.html. */
    public static function detail(array $db, array $o): array
    {
        $li = findIdx($db['layanan'], (string) ($o['layanan_id'] ?? ''));
        $l = $li === null ? null : $db['layanan'][$li];

        $tgl = $jam = null;
        $perlu = $l ? !empty($l['kebutuhan_jadwal']) : true;
        if ($perlu && !empty($o['jadwal'])) {
            $d = (new DateTimeImmutable($o['jadwal']))->setTimezone(new DateTimeZone('Asia/Jakarta'));
            $tgl = $d->format('Y-m-d');
            $jam = $d->format('H:i');
        }

        $fq = !empty($o['jumlah_foto']) ? (int) $o['jumlah_foto'] : null;
        $hl = (int) ($o['harga_layanan'] ?? 0);

        $riwayat = [];
        foreach (array_reverse($o['history'] ?? []) as $h)            // terbaru di atas
            $riwayat[] = ['status' => self::key($h['status']), 'judul' => $h['status'], 'waktu' => $h['waktu'],
                          'oleh' => $h['aktor'] ?? '', 'keterangan' => $h['teks'] ?? ''];

        return [
            'kode' => $o['kode'],
            'status' => self::key($o['status']),
            'pembayaran' => ['status' => self::key($o['bayar']), 'catatan' => $o['bayar_alasan'] ?? ''],
            'nama' => $o['nama'],
            'tanggal' => $tgl,
            'jam_mulai' => $jam,
            'total' => (int) $o['total'],
            'jumlah_foto' => $fq,
            'latar' => $o['output_pilihan'] ?? [],
            'layanan' => [
                'nama' => $o['layanan'],
                'jenis_harga' => $l['jenis_harga'] ?? ($hl > 0 ? 'tunggal' : 'pilihan'),
                'harga_tunggal' => $fq ? intdiv($hl, $fq) : $hl,
                'keterangan_harga' => $fq ? 'foto' : ($l['keterangan_harga'] ?? 'layanan'),
                'output_detail' => array_map(fn($n) => ['nama' => $n], $o['output'] ?? []),
            ],
            'item' => array_map(fn($a) => [
                'grup' => $a['grup'] ?? $a['nama'], 'nama' => $a['nama'], 'harga' => (int) $a['harga'],
                'ket' => $a['keterangan'] ?? '', 'qty' => (int) $a['qty'],
            ], $o['addons'] ?? []),
            'file' => self::daftar($db, $o, 'ref'),
            'hasil' => self::tertutup($o) ? self::daftar($db, $o, 'hasil') : [],   // hasil disembunyikan sebelum Hasil Siap
            'riwayat' => $riwayat,
        ];
    }

    /* ---------- gambar ---------- */
    private static function berkas(string $kode, string $fid): never
    {
        $db = Db::read(['pemesanan', 'file_foto']);
        $i = self::cari($db, $kode);
        $g = null;
        if ($i !== null) {
            $o = $db['pemesanan'][$i];
            foreach ($db['file_foto'] ?? [] as $x)
                if ($x['id'] === $fid && $x['pemesanan_id'] === $o['id']) { $g = $x; break; }
            if ($g && $g['jenis'] === 'hasil' && !self::tertutup($o)) $g = null;
        }
        $path = $g ? FileFotoApi::dir() . '/' . basename($g['file']) : '';
        $info = ($path !== '' && is_file($path)) ? @getimagesize($path) : false;
        if (!$info) out(404, ['error' => 'File tidak ditemukan.']);

        header('Content-Type: ' . $info['mime']);
        header('Content-Length: ' . filesize($path));
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: private, no-store');
        if (qs('unduh') === '1')
            header('Content-Disposition: attachment; filename="' . preg_replace('/[^A-Za-z0-9_-]/', '', $kode) . '-' . $g['jenis'] . '-' . ($g['urutan'] + 1) . '.' . (IMG[$info['mime']] ?? 'jpg') . '"');
        readfile($path);
        exit;
    }

    /* ---------- unggah ---------- */
    private static function unggah(string $kode): never
    {
        header('Cache-Control: no-store');
        $f = $_FILES['file'] ?? null;
        if (!is_array($f) || ($f['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE)
            out(422, ['errors' => ['file' => 'Pilih file terlebih dahulu.']]);
        if (in_array($f['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || ($f['size'] ?? 0) > MAX_BYTES)
            out(413, ['error' => 'Ukuran file melebihi 5 MB.']);
        if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name']))
            out(422, ['errors' => ['file' => 'File gagal diunggah. Coba lagi.']]);

        $buf = (string) file_get_contents($f['tmp_name']);
        $type = (@getimagesizefromstring($buf))['mime'] ?? '';          // tipe dari ISI file, bukan dari klien
        if (!isset(IMG[$type]) || !imageOk($type, $buf))
            out(415, ['error' => 'File harus berupa gambar JPG/PNG/WebP yang valid.']);

        $nama = preg_replace('/[^\p{L}\p{N} .()_\-]/u', '', basename((string) ($f['name'] ?? ''))) ?? '';
        $nama = V::str(mb_substr($nama, 0, 100, 'UTF-8'));
        if ($nama === '') $nama = 'file.' . IMG[$type];
        $ukuran = strlen($buf);
        $key = 'pf:' . hash('sha256', Auth::ip());

        [$c, $body] = Db::write(function (array &$db) use ($kode, $type, $buf, $nama, $ukuran, $key) {
            Auth::prune($db);
            $wait = Auth::locked($db, $key);
            if ($wait > 0) return [429, ['error' => 'Terlalu banyak unggahan. Coba lagi dalam ' . (int) ceil($wait / 60) . ' menit.']];

            $i = self::cari($db, $kode);
            if ($i === null) return [404, ['error' => 'Kode pemesanan tidak ditemukan.']];
            $o = $db['pemesanan'][$i];
            if (self::tertutup($o)) return [409, ['error' => 'Pengunggahan file sudah ditutup karena hasil foto sudah siap.']];

            $n = count(array_filter($db['file_foto'] ?? [], fn($g) => $g['pemesanan_id'] === $o['id'] && $g['jenis'] === 'ref'));
            if ($n >= self::MAKS_REF) return [422, ['error' => 'Maksimal ' . self::MAKS_REF . ' file pendukung.']];

            $g = ['id' => newId('f'), 'pemesanan_id' => $o['id'], 'jenis' => 'ref', 'file' => FileFotoApi::simpan($type, $buf),
                  'caption' => '', 'ket' => $nama, 'urutan' => $n, 'dibuat' => nowIso(), 'pegawai' => 'Pelanggan',
                  'nama_asli' => $nama, 'ukuran' => $ukuran];
            $db['file_foto'][] = $g;
            Auth::hit($db, $key, self::MAKS_UNGGAH);
            return [201, ['ok' => true, 'data' => ['id' => $g['id'], 'nama' => $nama, 'ukuran' => $ukuran,
                'url' => "/api/publik/pemesanan/{$o['kode']}/file/{$g['id']}/berkas"]]];
        });
        out($c, $body);
    }

    /* ---------- hapus ---------- */
    private static function hapus(string $kode, string $fid): never
    {
        header('Cache-Control: no-store');
        $file = null;
        $key = 'pf:' . hash('sha256', Auth::ip());

        [$c, $body] = Db::write(function (array &$db) use ($kode, $fid, $key, &$file) {
            Auth::prune($db);
            $wait = Auth::locked($db, $key);
            if ($wait > 0) return [429, ['error' => 'Terlalu banyak permintaan. Coba lagi dalam ' . (int) ceil($wait / 60) . ' menit.']];

            $i = self::cari($db, $kode);
            if ($i === null) return [404, ['error' => 'Kode pemesanan tidak ditemukan.']];
            $o = $db['pemesanan'][$i];
            $gi = findIdx($db['file_foto'] ?? [], $fid);
            if ($gi === null || $db['file_foto'][$gi]['pemesanan_id'] !== $o['id'] || $db['file_foto'][$gi]['jenis'] !== 'ref')
                return [404, ['error' => 'File tidak ditemukan.']];
            if (self::tertutup($o)) return [409, ['error' => 'File tidak bisa dihapus karena hasil foto sudah siap.']];

            $file = $db['file_foto'][$gi]['file'];
            array_splice($db['file_foto'], $gi, 1);

            $n = 0;                                                    // rapikan urutan file referensi pesanan ini
            $ref = array_filter($db['file_foto'], fn($g) => $g['pemesanan_id'] === $o['id'] && $g['jenis'] === 'ref');
            uasort($ref, fn($a, $b) => $a['urutan'] <=> $b['urutan']);
            foreach (array_keys($ref) as $k) $db['file_foto'][$k]['urutan'] = $n++;

            Auth::hit($db, $key, self::MAKS_UNGGAH);
            return [200, ['ok' => true]];
        });
        if ($c < 400) FileFotoApi::hapusFile($file);
        out($c, $body);
    }
}