<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once dirname(__DIR__) . '/src/PemesananKedaluwarsa.php';

try {
    $n = PemesananKedaluwarsa::hapus();
    fwrite(STDOUT, date('c') . " - $n pemesanan kedaluwarsa dihapus\n");
} catch (Throwable $e) {
    fwrite(STDERR, 'Gagal: ' . $e->getMessage() . "\n");
    exit(1);
}