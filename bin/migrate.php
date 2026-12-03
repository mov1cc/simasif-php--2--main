<?php
declare(strict_types=1);
/**
 * Migrasi data dari data/db.json ke PostgreSQL.
 *
 * Pemakaian:
 *   1) Siapkan DB dan schema:
 *        createdb simasif_flamboyan_studio     # atau buat via psql
 *        psql -U postgres -d simasif_flamboyan_studio -f db/schema.sql
 *   2) (opsional) atur env DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASS
 *   3) Jalankan:
 *        php bin/migrate.php
 *
 * Skrip ini membaca data/db.json, melakukan validasi ringan, lalu
 * MENGGANTI seluruh isi tabel PostgreSQL dengan isi JSON dalam satu
 * transaksi (replaceAll). Untuk membatalkan, cukup pulihkan
 * data/db.json dan jalankan ulang.
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

require_once dirname(__DIR__) . '/src/Db.php';

$root = dirname(__DIR__);
$file = $root . '/data/db.json';

if (!is_file($file)) {
    fwrite(STDERR, "Berkas data/db.json tidak ditemukan: $file\n");
    exit(1);
}

$raw = (string) file_get_contents($file);
if ($raw === '') {
    fwrite(STDERR, "Berkas data/db.json kosong.\n");
    exit(1);
}

$db = json_decode($raw, true);
if (!is_array($db)) {
    fwrite(STDERR, "Isi data/db.json tidak valid JSON: " . json_last_error_msg() . "\n");
    exit(1);
}

// Bentuk minimal yang diharapkan Db
$expected = ['layanan', 'addon', 'gallery', 'pelanggan', 'pemesanan', 'file_foto', 'users', 'auth_limit'];
foreach ($expected as $k) {
    if (!isset($db[$k])) $db[$k] = ($k === 'auth_limit' ? [] : []);
    if ($k === 'auth_limit' && !is_array($db[$k])) $db[$k] = [];
    elseif ($k !== 'auth_limit' && !is_array($db[$k])) {
        fwrite(STDERR, "Field '$k' pada data/db.json harus berupa array.\n");
        exit(1);
    }
}

// Konfirmasi sebelum replaceAll
fwrite(STDOUT, sprintf(
    "Akan mengganti isi database dengan:\n  layanan=%d  addon=%d  gallery=%d  pelanggan=%d  pemesanan=%d  file_foto=%d  users=%d  auth_limit=%d\n",
    count($db['layanan']), count($db['addon']), count($db['gallery']),
    count($db['pelanggan']), count($db['pemesanan']), count($db['file_foto']),
    count($db['users']), count($db['auth_limit'])
));
fwrite(STDOUT, "Lanjutkan? [y/N] ");
$ans = strtolower(trim((string) fgets(STDIN)));
if ($ans !== 'y' && $ans !== 'yes') {
    fwrite(STDOUT, "Dibatalkan.\n");
    exit(0);
}

try {
    Db::replaceAll($db);
} catch (\Throwable $e) {
    fwrite(STDERR, "Migrasi gagal: " . $e->getMessage() . "\n");
    exit(1);
}

fwrite(STDOUT, "Migrasi selesai. Berkas data/db.json tidak lagi dipakai oleh aplikasi, tapi disimpan sebagai cadangan.\n");
