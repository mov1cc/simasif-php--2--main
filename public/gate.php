<?php
declare(strict_types=1);
/** Penyaji halaman: auth dicek dulu, baru file dicari dan dikirim. */
require_once dirname(__DIR__) . '/src/Guard.php';

const HALAMAN_PUBLIK = ['login.html', 'lupapassword.html', 'halamanpelanggan.html', 'detaillayanan.html', 'pemesananpelanggan.html', 'konfirmasipemesanan.html', 'kodeunik.html', 'pembayaran.html', 'cekpemesanan.html', 'buatpassword.html'];

$name = basename((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
$valid = preg_match('/^[A-Za-z0-9_-]+\.html$/', $name) === 1;

if ($valid && in_array(strtolower($name), HALAMAN_PUBLIK, true)) {
    Guard::noStore();
    $file = __DIR__ . '/' . $name;                       // halaman publik
} else {
    $u = Guard::requireLogin();
    if (in_array(strtolower($name), ['dashboardowner.html', 'laporanpemesanan.html', 'laporanpendapatan.html',
    'auditlog.html', 'kelolapegawai.html', 'tambahpegawai.html', 'profilowner.html'], true) && $u['role'] !== 'owner') {
        header('Location: Dashboard.html'); exit;
    }
    $file = dirname(__DIR__) . '/pages/' . $name;
}

if (!$valid || !is_file($file)) {
    http_response_code(404);
    echo 'Halaman tidak ditemukan.';
    exit;
}

header('Content-Type: text/html; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
readfile($file);