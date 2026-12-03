<?php
declare(strict_types=1);
/**
 * Pemeriksaan cepat: pastikan tabel PostgreSQL dapat dibaca dan
 * tampilkan jumlah barisnya. PostgreSQL adalah sumber data utama.
 *
 *   php bin/db-check.php
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

require_once dirname(__DIR__) . '/src/Db.php';

$expected = ['layanan', 'addon', 'gallery', 'pelanggan', 'pemesanan', 'file_foto', 'users', 'auth_limit'];
try {
    $db = Db::read();
} catch (Throwable $e) {
    fwrite(STDERR, "Gagal memeriksa PostgreSQL: " . $e->getMessage() . "\n");
    exit(1);
}

foreach ($expected as $k) {
    fwrite(STDOUT, sprintf("OK   %-10s pg=%d\n", $k, count($db[$k] ?? [])));
}
exit(0);
