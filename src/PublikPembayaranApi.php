<?php
declare(strict_types=1);
require_once __DIR__ . '/V.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/TransaksiApi.php';

/**
 * Endpoint publik halaman Pembayaran (tanpa login, dikenali lewat kode unik):
 *   GET  /api/publik/pemesanan/{kode}/pembayaran   detail pesanan + rekening + status bayar
 *   POST /api/publik/pemesanan/{kode}/pembayaran   multipart: metode=transfer|tunai, bukti (gambar), referensi?
 * Memakai fungsi/konstanta global index.php: out(), qs(), findIdx(), nowIso(), imageOk(), IMG, MAX_BYTES.
 * Setelah dikirim: bayar = "Menunggu Verifikasi", status maju ke "Menunggu Pembayaran";
 * pegawai memverifikasi/menolak lewat halaman Transaksi (TransaksiApi).
 */
final class PublikPembayaranApi
{
    private const MAKS_KIRIM = 15;   // maks. pengiriman per IP per 15 menit
    private const MAKS_GAGAL = 20;   // maks. kode salah per IP per 15 menit

    public static function handle(string $m, string $p): void
    {
        if (!preg_match('#^/api/publik/pemesanan/([A-Za-z]{1,2}-[A-Za-z0-9]{6})/pembayaran$#', $p, $r)) return;
        $kode = strtoupper($r[1]);
        if ($m === 'GET') self::detail($kode);
        if ($m === 'POST') self::kirim($kode);
    }

    private static function cari(array $db, string $kode): ?int
    {
        foreach ($db['pemesanan'] as $i => $o) if (strtoupper($o['kode']) === $kode) return $i;
        return null;
    }

    private static function rekening(): array
    {
        return [
            'bank' => Auth::env('REK_BANK', 'BCA'),
            'nomor' => Auth::env('REK_NOMOR', '1234567890'),
            'atas_nama' => Auth::env('REK_NAMA', 'Studio Flamboyan'),
            'qr' => Auth::env('REK_QR', ''),
        ];
    }

    /* ---------- GET ---------- */
    private static function detail(string $kode): never
    {
        header('Cache-Control: no-store');
        $key = 'pk:' . hash('sha256', Auth::ip());
        $wait = Auth::lockedByKey($key);
        if ($wait > 0) out(429, ['error' => 'Terlalu banyak percobaan. Coba lagi dalam ' . (int) ceil($wait / 60) . ' menit.']);

        $o = Db::findPemesananByKode($kode);
        if ($o === null) {
            Db::write(function (array &$db) use ($key) {
                Auth::prune($db);
                Auth::hit($db, $key, self::MAKS_GAGAL);
                return [200, []];
                }, ['auth_limit']);
            out(404, ['error' => 'Kode pemesanan tidak ditemukan.']);
        }
        $layanan = Db::fetchRows(
            'SELECT jenis_harga, keterangan_harga FROM layanan WHERE id = :id LIMIT 1',
            [':id' => (string) ($o['layanan_id'] ?? '')]
        );
        $l = $layanan[0] ?? null;
        $fq = !empty($o['jumlah_foto']) ? (int) $o['jumlah_foto'] : null;
        $hl = (int) ($o['harga_layanan'] ?? 0);

        out(200, ['data' => [
            'kode' => $o['kode'],
            'status' => $o['status'],
            'bayar' => $o['bayar'],
            'metode' => TransaksiApi::metodeOf($o),
            'alasan' => $o['bayar_alasan'] ?? '',
            'bisa_bayar' => TransaksiApi::bisaBayar($o),
            'total' => (int) $o['total'],
            'jumlah_foto' => $fq,
            'layanan' => [
                'nama' => $o['layanan'],
                'jenis_harga' => $l['jenis_harga'] ?? ($hl > 0 ? 'tunggal' : 'pilihan'),
                'harga_tunggal' => $fq ? intdiv($hl, $fq) : $hl,          // harga satuan; total dihitung dari snapshot pesanan
                'keterangan_harga' => $fq ? 'foto' : ($l['keterangan_harga'] ?? 'layanan'),
                'output_detail' => array_map(fn($n) => ['nama' => $n], $o['output'] ?? []),
            ],
            'latar' => $o['output_pilihan'] ?? [],
            'item' => array_map(fn($a) => [
                'grup' => $a['grup'] ?? $a['nama'], 'nama' => $a['nama'], 'harga' => (int) $a['harga'],
                'ket' => $a['keterangan'] ?? '', 'qty' => (int) $a['qty'],
            ], $o['addons'] ?? []),
            'rekening' => self::rekening(),
        ]]);
    }

    /* ---------- POST ---------- */
    private static function kirim(string $kode): never
    {
        header('Cache-Control: no-store');
        $metode = match ($_POST['metode'] ?? '') { 'transfer' => 'Transfer', 'tunai' => 'Langsung', default => null };
        if ($metode === null) out(422, ['errors' => ['metode' => 'Metode harus transfer atau tunai.']]);

        $ref = null; $type = ''; $buf = '';
        if ($metode === 'Transfer') {
            $r = V::str($_POST['referensi'] ?? '');
            if ($r !== '' && (V::len($r) > 40 || !preg_match('#^[A-Za-z0-9 .\-_/]+$#', $r)))
                out(422, ['errors' => ['referensi' => 'Referensi maksimal 40 karakter (huruf, angka, spasi, . - _ /).']]);
            $ref = $r !== '' ? $r : null;

            $f = $_FILES['bukti'] ?? null;
            if (!is_array($f) || ($f['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE)
                out(422, ['errors' => ['bukti' => 'Bukti transfer wajib diunggah.']]);
            if (in_array($f['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || ($f['size'] ?? 0) > MAX_BYTES)
                out(413, ['error' => 'Ukuran file melebihi 5 MB.']);
            if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name']))
                out(422, ['errors' => ['bukti' => 'File gagal diunggah. Coba lagi.']]);

            $buf = (string) file_get_contents($f['tmp_name']);
            $info = @getimagesizefromstring($buf);                 // tipe ditentukan dari ISI file, bukan dari klien
            $type = $info['mime'] ?? '';
            if (!isset(IMG[$type]) || !imageOk($type, $buf))
                out(415, ['error' => 'Bukti harus berupa gambar JPG/PNG/WebP yang valid.']);
        }

        $key = 'pb:' . hash('sha256', Auth::ip());
        [$c, $body] = Db::write(function (array &$db) use ($kode, $metode, $ref, $type, $buf, $key) {
            Auth::prune($db);
            $wait = Auth::locked($db, $key);
            if ($wait > 0) return [429, ['error' => 'Terlalu banyak pengiriman. Coba lagi dalam ' . (int) ceil($wait / 60) . ' menit.']];

            $i = self::cari($db, $kode);
            if ($i === null) return [404, ['error' => 'Kode pemesanan tidak ditemukan.']];
            $o = $db['pemesanan'][$i];
            if (!TransaksiApi::bisaBayar($o))
                return [409, ['error' => 'Pembayaran sudah diverifikasi atau pesanan sudah melewati tahap pembayaran.']];

            if ($metode === 'Transfer') {
                $file = TransaksiApi::simpan($type, $buf);
                TransaksiApi::hapus($o['bukti_file'] ?? null);     // bukti lama (mis. yang ditolak) diganti
                $o['bukti_file'] = $file;
                $o['bukti_waktu'] = nowIso();
                $teks = 'Bukti Pembayaran Diunggah';
            } else {
                TransaksiApi::hapus($o['bukti_file'] ?? null);
                $o['bukti_file'] = null;
                $teks = 'Metode Pembayaran Langsung Dipilih';
            }
            $o['metode'] = $metode;
            $o['bayar_referensi'] = $ref;
            $o['bayar'] = 'Menunggu Verifikasi';
            $o['bayar_alasan'] = ''; $o['bayar_waktu'] = null; $o['bayar_pegawai'] = null;

            $sebelum = $o['status'];
            TransaksiApi::advanceTo($o, 'Menunggu Pembayaran', 'Pelanggan/Sistem', $teks, '');
            if ($sebelum === $o['status'])                         // unggah ulang setelah ditolak: status tidak maju, tetap dicatat
                $o['history'][] = ['status' => $o['status'], 'waktu' => nowIso(), 'aktor' => 'Pelanggan/Sistem', 'teks' => $teks, 'catatan' => ''];

            $db['pemesanan'][$i] = $o;
            Auth::hit($db, $key, self::MAKS_KIRIM);
            return [200, ['ok' => true, 'data' => ['kode' => $o['kode'], 'bayar' => $o['bayar'], 'metode' => $metode]]];
        }, ['pemesanan', 'auth_limit']);
        out($c, $body);
    }
}