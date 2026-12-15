<?php
declare(strict_types=1);
ini_set('display_errors', '0');   // error tetap masuk log, tidak mengotori respons JSON
/**
 * SIMASIF API - PHP native (tanpa framework). Front controller untuk semua /api/*.
 * Endpoint: /api/layanan[/{id}[/gallery[/{gid}|/order|/{gid}/image]]], /api/add-on[/{id}|/order]
 */
require_once dirname(__DIR__, 2) . '/src/Db.php';
require_once dirname(__DIR__, 2) . '/src/ValidateService.php';
require_once dirname(__DIR__, 2) . '/src/ValidateAddOn.php';
require_once dirname(__DIR__, 2) . '/src/ValidatePelanggan.php';
require_once dirname(__DIR__, 2) . '/src/ValidatePemesanan.php';
require_once dirname(__DIR__, 2) . '/src/Jadwal.php';
require_once dirname(__DIR__, 2) . '/src/Workflow.php';
require_once dirname(__DIR__, 2) . '/src/AuthApi.php';
require_once dirname(__DIR__, 2) . '/src/TransaksiApi.php';
require_once dirname(__DIR__, 2) . '/src/Dashboard.php';
require_once dirname(__DIR__, 2) . '/src/FileFotoApi.php';
require_once dirname(__DIR__, 2) . '/src/PublikApi.php';
require_once dirname(__DIR__, 2) . '/src/PublikPemesananApi.php';
require_once dirname(__DIR__, 2) . '/src/PublikPembayaranApi.php';
require_once dirname(__DIR__, 2) . '/src/PublikStatusApi.php';
require_once dirname(__DIR__, 2) . '/src/DashboardOwner.php';
require_once dirname(__DIR__, 2) . '/src/Laporan.php';
require_once dirname(__DIR__, 2) . '/src/LaporanPendapatan.php';
require_once dirname(__DIR__, 2) . '/src/AuditLog.php';
require_once dirname(__DIR__, 2) . '/src/PegawaiApi.php';
require_once dirname(__DIR__, 2) . '/src/ProfilApi.php';
require_once dirname(__DIR__, 2) . '/src/PasswordResetApi.php';
require_once dirname(__DIR__, 2) . '/src/PemesananKedaluwarsa.php';

const MAX_GALLERY = 8;
const MAX_BYTES = 5 * 1048576;
const IMG = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
define('UPLOADS', dirname(__DIR__) . '/uploads');

/* ---------- helper ---------- */
function out(int $code, array $body): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function readBody(int $limit): string
{
    $raw = (string) file_get_contents('php://input', false, null, 0, $limit + 1);
    if (strlen($raw) > $limit) throw new RuntimeException('Ukuran request melebihi batas.', 413);
    return $raw;
}
function readJson(): mixed
{
    $raw = readBody(1048576);
    if ($raw === '') return [];
    $d = json_decode($raw, true);
    if (json_last_error() !== JSON_ERROR_NONE) throw new RuntimeException('JSON tidak valid', 400);
    return $d;
}
function same(string $a, string $b): bool { return V::lower(V::str($a)) === V::lower(V::str($b)); }
function newId(string $p): string { return $p . bin2hex(random_bytes(5)); }
function removeFile(string $url): void { @unlink(UPLOADS . '/' . basename($url)); }
function ctype(): string { return strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])); }

/** Validasi isi gambar sebenarnya (bukan hanya header Content-Type). */
function imageOk(string $type, string $buf): bool
{
    $info = @getimagesizefromstring($buf);
    return $info !== false && ($info['mime'] ?? '') === $type;
}
function galleryImageUrl(string $id): string
{
    return '/api/publik/media/' . rawurlencode($id);
}

/* galeri: indeks item per layanan, terurut */
function gIdx(array $db, string $lid): array
{
    $idx = array_keys(array_filter($db['gallery'], fn($g) => $g['layanan_id'] === $lid));
    usort($idx, fn($a, $b) => $db['gallery'][$a]['urutan'] <=> $db['gallery'][$b]['urutan']);
    return $idx;
}
function gNorm(array &$db, string $lid): void
{
    $idx = gIdx($db, $lid);
    $has = false;
    foreach ($idx as $i) if ($db['gallery'][$i]['cover']) $has = true;
    if (!$has && $idx) $db['gallery'][$idx[0]]['cover'] = true;
    foreach ($idx as $n => $i) $db['gallery'][$i]['urutan'] = $n;
}
function coverOf(array $db, string $lid): ?string
{
    foreach (gIdx($db, $lid) as $i) if ($db['gallery'][$i]['cover']) return $db['gallery'][$i]['url'];
    return null;
}
function withCover(array $db, array $l): array { return $l + ['cover' => coverOf($db, $l['id'])]; }
function mapLayananRow(array $l): array
{
    foreach (['aktif', 'kebutuhan_jadwal', 'tampil_publik'] as $field) $l[$field] = (bool) $l[$field];
    $l['sesi'] = (int) $l['sesi'];
    $l['harga_tunggal'] = $l['harga_tunggal'] !== null ? (int) $l['harga_tunggal'] : null;
    $l['maks_orang'] = $l['maks_orang'] !== null ? (int) $l['maks_orang'] : null;
    foreach (['harga_pilihan', 'durasi', 'estimasi_hasil', 'output'] as $field) {
        if (is_string($l[$field] ?? null)) $l[$field] = json_decode($l[$field], true);
    }
    return $l;
}
function findIdx(array $rows, string $id): ?int
{
    foreach ($rows as $i => $r) if ($r['id'] === $id) return $i;
    return null;
}

/* ---------- pemesanan ---------- */
function nowIso(): string { return (new DateTimeImmutable('now', new DateTimeZone('Asia/Jakarta')))->format('c'); }
function qs(string $k): string { return is_string($_GET[$k] ?? null) ? $_GET[$k] : ''; }

function fmtDurasi(int $m): string
{
    if ($m >= 1440 && $m % 1440 === 0) return intdiv($m, 1440) . ' Hari';
    $h = intdiv($m, 60); $r = $m % 60; $p = [];
    if ($h) $p[] = "$h Jam";
    if ($r || !$h) $p[] = "$r Menit";
    return implode(' ', $p);
}
function newKode(array $db, string $layanan): string
{
    $w = preg_split('/\s+/u', preg_replace('/[^\p{L}\s]/u', '', $layanan) ?? '', -1, PREG_SPLIT_NO_EMPTY);
    $pre = count($w) >= 2 ? mb_substr($w[0], 0, 1) . mb_substr($w[1], 0, 1) : mb_substr($w[0] ?? 'XX', 0, 2);
    $pre = mb_strtoupper($pre, 'UTF-8');
    $abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    do {
        $s = '';
        for ($i = 0; $i < 6; $i++) $s .= $abc[random_int(0, 31)];
        $kode = "$pre-$s";
    } while (array_filter($db['pemesanan'], fn($o) => $o['kode'] === $kode));
    return $kode;
}
function pemRow(array $o): array
{
    return array_intersect_key($o, array_flip(['id', 'kode', 'pelanggan_id', 'nama', 'nomor', 'layanan', 'jadwal', 'status', 'bayar', 'total']));
}
function pemDetail(array $o): array
{
    $o['durasi'] = fmtDurasi((int) $o['durasi_menit']);
    $o['status_berikutnya'] = ValidatePemesanan::next($o['status']);
    unset($o['bukti_file']);
    return $o;
}
function pemStats(array $rows): array
{
    $tz = new DateTimeZone('Asia/Jakarta');
    $h0 = (new DateTimeImmutable('today', $tz))->getTimestamp();
    $w0 = (new DateTimeImmutable('monday this week', $tz))->getTimestamp();
    $s = ['total' => count($rows), 'selesai' => 0, 'lunas' => 0, 'menunggu_pembayaran' => 0, 'hari_ini' => 0, 'minggu_ini' => 0];
    foreach ($rows as $o) {
        $t = strtotime($o['jadwal']);
        if ($o['status'] === 'Selesai') $s['selesai']++;
        if ($o['bayar'] === 'Lunas') $s['lunas']++;
        if ($o['status'] === 'Menunggu Pembayaran') $s['menunggu_pembayaran']++;
        if ($t >= $h0 && $t < $h0 + 86400) $s['hari_ini']++;
        if ($t >= $w0 && $t < $w0 + 7 * 86400) $s['minggu_ini']++;
    }
    return $s;
}
function savePemesanan(): never
{
    $b = readJson();
    [$code, $body] = Db::write(function (array &$db) use ($b) {
        [$errors, $d] = ValidatePemesanan::check($b, $db);
        if ($errors) return [422, ['errors' => $errors]];

        $now = nowIso();
        $row = ['id' => newId('o'), 'kode' => newKode($db, $d['layanan']), 'status' => ValidatePemesanan::FLOW[0],
                'bayar' => 'Belum Dibayar', 'dibuat' => $now] + $d;
        $row['history'] = [['status' => $row['status'], 'waktu' => $now, 'aktor' => 'Pelanggan/Sistem',
                            'teks' => 'Pemesanan Dibuat Pelanggan', 'catatan' => '']];
        $db['pemesanan'][] = $row;

        // counter yang dipakai halaman Pelanggan & Layanan
        $pi = findIdx($db['pelanggan'], $d['pelanggan_id']);
        $db['pelanggan'][$pi]['pemesanan'] = ($db['pelanggan'][$pi]['pemesanan'] ?? 0) + 1;
        $db['pelanggan'][$pi]['berjalan'] = ($db['pelanggan'][$pi]['berjalan'] ?? 0) + 1;
        $li = findIdx($db['layanan'], $d['layanan_id']);
        $db['layanan'][$li]['sesi'] = ($db['layanan'][$li]['sesi'] ?? 0) + 1;

        return [201, ['ok' => true, 'data' => pemDetail($row)]];
    }, ['layanan', 'addon', 'pelanggan', 'pemesanan']);
    out($code, $body);
}
/* ---------- simpan layanan (POST / PUT) ---------- */
function saveLayanan(?string $id): never
{
    $b = readJson();
    $old = null;
    [$code, $body] = Db::write(function (array &$db) use ($b, $id, &$old) {
        $errors = ValidateService::validate($b, function (string $n) use ($db, $id) {
            foreach ($db['layanan'] as $l) if ($l['id'] !== $id && same($l['nama'], $n)) return true;
            return false;
        });
        if ($errors) return [422, ['errors' => $errors]];

        $tg = $b['jenis_harga'] === 'tunggal';
        $data = [
            'nama' => V::str($b['nama']),
            'jenis_harga' => $b['jenis_harga'],
            'harga_tunggal' => $tg ? $b['harga_tunggal'] : null,
            'harga_pilihan' => $tg ? [] : array_map(fn($g) => [
                'nama' => V::str($g['nama']),
                'pilihan' => array_map(fn($p) => ['nama' => V::str($p['nama']), 'harga' => $p['harga']], $g['pilihan']),
            ], $b['harga_pilihan']),
            'keterangan_harga' => $b['keterangan_harga'],
            'durasi' => ['nilai' => $b['durasi']['nilai'], 'satuan' => $b['durasi']['satuan']],
            'estimasi_hasil' => ($b['estimasi_hasil'] ?? null) === null ? null
                : ['nilai' => $b['estimasi_hasil']['nilai'], 'satuan' => $b['estimasi_hasil']['satuan']],
            'maks_orang' => $b['maks_orang'] ?? null,
            'deskripsi' => ($b['deskripsi'] ?? null) === null ? null : V::str($b['deskripsi']),
            'output' => array_map(fn($o) => [
                'nama' => V::str($o['nama']),
                'tipe' => $o['tipe'],
                'sub_pilihan' => $o['tipe'] === 'pilihan' ? array_map([V::class, 'str'], $o['sub_pilihan']) : [],
            ], $b['output']),
            'kebutuhan_jadwal' => $b['kebutuhan_jadwal'],
            'tampil_publik' => $b['tampil_publik'],
        ];
        if ($id !== null) {
            $i = findIdx($db['layanan'], $id);
            if ($i === null) return [404, ['error' => 'Layanan tidak ditemukan.']];
            $old = $db['layanan'][$i];
            $db['layanan'][$i] = array_merge($db['layanan'][$i], $data, ['aktif' => $data['tampil_publik']]);
            return [200, ['ok' => true, 'data' => $db['layanan'][$i]]];
        }
        $row = ['id' => newId('s'), 'aktif' => $data['tampil_publik'], 'sesi' => 0, 'dibuat' => date('c')] + $data;
        $db['layanan'][] = $row;
        return [201, ['ok' => true, 'data' => $row]];
    }, ['layanan']);
        $nama = $body['data']['nama'] ?? null;
        AuditLog::ok($code, 'Layanan', $id === null ? 'Tambah layanan' : 'Ubah layanan',
        ['id' => $body['data']['id'] ?? $id, 'nama' => $nama] + ($id === null ? [] : ['perubahan' => AuditLog::diff($old, $body['data'] ?? null,
            ['nama', 'harga_tunggal', 'harga_pilihan', 'keterangan_harga', 'durasi', 'estimasi_hasil',
            'maks_orang', 'deskripsi', 'output', 'kebutuhan_jadwal', 'tampil_publik'])]));
    out($code, $body);
}

/* ---------- simpan add-on (POST / PUT) ---------- */
function saveAddOn(?string $id): never
{
    $b = readJson();
    $old = null;
        [$code, $body] = Db::write(function (array &$db) use ($b, $id, &$old) {
        $ei = $id !== null ? findIdx($db['addon'], $id) : null;
        $lid = $ei !== null ? $db['addon'][$ei]['layanan_id'] : (is_array($b) ? ($b['layanan_id'] ?? null) : null);
        if (!is_string($lid) || findIdx($db['layanan'], $lid) === null)
            return [422, ['errors' => ['layanan_id' => 'Layanan tidak valid.']]];

        // nama add on unik per layanan (case-insensitive)
        $errors = ValidateAddOn::validate($b, function (string $n) use ($db, $id, $lid) {
            foreach ($db['addon'] as $a) if ($a['id'] !== $id && $a['layanan_id'] === $lid && same($a['nama'], $n)) return true;
            return false;
        });
        if ($errors) return [422, ['errors' => $errors]];

        $tg = $b['jenis_harga'] === 'tunggal';
        $data = [
            'nama' => V::str($b['nama']),
            'jenis_harga' => $b['jenis_harga'],
            'harga_tunggal' => $tg ? $b['harga_tunggal'] : null,
            'keterangan_harga' => $tg ? $b['keterangan_harga'] : null,
            'pilihan_harga' => $tg ? [] : array_map(fn($p) => [
                'nama' => V::str($p['nama']), 'harga' => $p['harga'], 'keterangan' => $p['keterangan'],
            ], $b['pilihan_harga']),
            'deskripsi' => ($b['deskripsi'] ?? null) === null ? null : V::str($b['deskripsi']),
            'durasi' => ($b['durasi'] ?? null) === null ? null : ['nilai' => $b['durasi']['nilai'], 'satuan' => $b['durasi']['satuan']],
        ];
        if ($ei !== null) {
            $old = $db['addon'][$ei];
            $db['addon'][$ei] = array_merge($db['addon'][$ei], $data);
            return [200, ['ok' => true, 'data' => $db['addon'][$ei]]];
        }
        $n = count(array_filter($db['addon'], fn($a) => $a['layanan_id'] === $lid));
        $row = ['id' => newId('a'), 'layanan_id' => $lid, 'aktif' => true, 'urutan' => $n] + $data;
        $db['addon'][] = $row;
        return [201, ['ok' => true, 'data' => $row]];
    }, ['layanan', 'addon']);
        AuditLog::ok($code, 'Layanan', $id === null ? 'Tambah add on' : 'Ubah add on', [
        'id' => $body['data']['id'] ?? $id,
        'nama' => $body['data']['nama'] ?? null,
        'layanan_id' => $body['data']['layanan_id'] ?? null,
        ] + ($id === null ? [] : [
        'perubahan' => AuditLog::diff($old, $body['data'] ?? null, [
        'nama', 'jenis_harga', 'harga_tunggal', 'keterangan_harga',
        'pilihan_harga', 'deskripsi', 'durasi'
        ])
    ]));
    out($code, $body);
}

/* ---------- simpan pelanggan (POST / PUT) ---------- */
function savePelanggan(?string $id): never
{
    $b = readJson();
    $old = null;
    [$code, $body] = Db::write(function (array &$db) use ($b, $id, &$old) {
        $ei = null;
        if ($id !== null) {
            $ei = findIdx($db['pelanggan'], $id);
            if ($ei === null) return [404, ['error' => 'Pelanggan tidak ditemukan.']];
            if (($db['pelanggan'][$ei]['berjalan'] ?? 0) > 0)
                return [409, ['error' => 'Pelanggan masih punya pemesanan yang sedang berjalan.']];
            $old = $db['pelanggan'][$ei];
        }
        $errors = ValidatePelanggan::validate($b, function (string $n) use ($db, $id) {
            $c0 = ValidatePelanggan::canon($n);
            foreach ($db['pelanggan'] as $c)
                if ($c['id'] !== $id && ValidatePelanggan::canon($c['nomor']) === $c0) return true;
            return false;
        });
        if ($errors) return [422, ['errors' => $errors]];

        $data = ['nama' => ValidatePelanggan::cleanNama($b['nama']), 'nomor' => V::str($b['nomor'])];
        if ($ei !== null) {
            $db['pelanggan'][$ei] = array_merge($db['pelanggan'][$ei], $data);
            return [200, ['ok' => true, 'data' => $db['pelanggan'][$ei]]];
        }
        $row = ['id' => newId('c'), 'pemesanan' => 0, 'berjalan' => 0, 'terdaftar' => date('c')] + $data;
        $db['pelanggan'][] = $row;
        return [201, ['ok' => true, 'data' => $row]];
    }, ['pelanggan']);

    AuditLog::ok($code, 'Pelanggan', $id === null ? 'Tambah pelanggan' : 'Ubah pelanggan', [
        'id' => $body['data']['id'] ?? $id, 'nama' => $body['data']['nama'] ?? null, 'nomor' => $body['data']['nomor'] ?? null,
    ] + ($id === null ? [] : ['perubahan' => AuditLog::diff($old, $body['data'] ?? null, ['nama', 'nomor'])]));

    out($code, $body);
}

/* ---------- router ---------- */
set_exception_handler(function (Throwable $t) {
    $code = in_array($t->getCode(), [400, 413, 415, 500], true) ? $t->getCode() : 500;
    if ($code === 500 && !($t instanceof RuntimeException)) error_log((string) $t);
    out($code, ['error' => $code === 500 && !($t instanceof RuntimeException) ? 'Kesalahan server.' : $t->getMessage()]);
});
$m = $_SERVER['REQUEST_METHOD'];
$p = rtrim((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/');
$p = preg_replace('#^.*?/api(?=/)#', '/api', $p);   // toleran bila aplikasi ada di subfolder
$r = [];

if ($m === 'GET' && preg_match('#^/api/publik/media/([\w-]+)$#', $p, $media)) {
    $rows = Db::fetchRows(
        'SELECT mime_type, image_data FROM gallery WHERE id = :id AND image_data IS NOT NULL LIMIT 1',
        [':id' => $media[1]]
    );
    if (!$rows) out(404, ['error' => 'Gambar tidak ditemukan.']);
    $image = $rows[0]['image_data'];
    if (is_resource($image)) $image = stream_get_contents($image);
    header('Content-Type: ' . $rows[0]['mime_type']);
    header('Content-Length: ' . strlen((string) $image));
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: public, max-age=300');
    echo $image;
    exit;
}

/* --- scheduler: hapus pemesanan kedaluwarsa --- */
if ($p === '/api/cron/hapus-kedaluwarsa') {
    if ($m !== 'POST') {
        header('Allow: POST');
        out(405, ['error' => 'Method tidak diizinkan.']);
    }

    $secret = getenv('SIMASIF_CRON_SECRET') ?: '';
    $authorization = $_SERVER['HTTP_AUTHORIZATION'] ?? '';

    error_log(
    '[AUTO-DELETE AUTH] secret=' . ($secret !== '' ? 'TERISI' : 'KOSONG') .
    '; authorization=' . ($authorization !== '' ? 'DITERIMA' : 'TIDAK DITERIMA')
    );

    if (
        $secret === '' ||
        !hash_equals('Bearer ' . $secret, $authorization)
    ) {
        out(401, ['error' => 'Unauthorized.']);
    }

    try {
        $jumlah = PemesananKedaluwarsa::hapus();

        out(200, [
            'ok' => true,
            'message' => 'Pembersihan pemesanan selesai.',
            'deleted' => $jumlah,
            'executed_at' => date('c')
        ]);
    } catch (Throwable $e) {
        error_log('[AUTO-DELETE] ' . $e->getMessage());

        out(500, [
            'ok' => false,
            'error' => 'Gagal menjalankan auto-delete.'
        ]);
    }
}

$terbuka = ['/api/auth/login', '/api/auth/logout', '/api/auth/me',
            '/api/auth/lupa-password', '/api/auth/cek-token', '/api/auth/buat-password'];
if (!str_starts_with($p, '/api/publik/') && !in_array($p, $terbuka, true) && Auth::user() === null) {
    header('Cache-Control: no-store');
    out(401, ['error' => 'Belum masuk. Silakan login.']);
}

/* --- layanan --- */
if ($p === '/api/layanan') {
    if ($m === 'GET') {
        $rows = Db::fetchRows(
            'SELECT l.id, CASE WHEN l.aktif THEN 1 ELSE 0 END AS aktif, l.sesi, l.dibuat, l.nama,
                    l.jenis_harga, l.harga_tunggal, l.harga_pilihan, l.keterangan_harga, l.durasi,
                    l.estimasi_hasil, l.maks_orang, l.deskripsi, l.output,
                    CASE WHEN l.kebutuhan_jadwal THEN 1 ELSE 0 END AS kebutuhan_jadwal,
                    CASE WHEN l.tampil_publik THEN 1 ELSE 0 END AS tampil_publik,
                    (SELECT g.url FROM gallery g WHERE g.layanan_id = l.id AND g.cover = TRUE
                     ORDER BY g.urutan ASC, g.id ASC LIMIT 1) AS cover
             FROM layanan l ORDER BY l.dibuat ASC, l.id ASC'
        );
        out(200, ['data' => array_map('mapLayananRow', $rows)]);
    }
    if ($m === 'POST') saveLayanan(null);
}
if (preg_match('#^/api/layanan/([\w-]+)$#', $p, $r)) {
    $id = $r[1];
    if ($m === 'GET') {
        $rows = Db::fetchRows(
            'SELECT l.id, CASE WHEN l.aktif THEN 1 ELSE 0 END AS aktif, l.sesi, l.dibuat, l.nama,
                    l.jenis_harga, l.harga_tunggal, l.harga_pilihan, l.keterangan_harga, l.durasi,
                    l.estimasi_hasil, l.maks_orang, l.deskripsi, l.output,
                    CASE WHEN l.kebutuhan_jadwal THEN 1 ELSE 0 END AS kebutuhan_jadwal,
                    CASE WHEN l.tampil_publik THEN 1 ELSE 0 END AS tampil_publik,
                    (SELECT g.url FROM gallery g WHERE g.layanan_id = l.id AND g.cover = TRUE
                     ORDER BY g.urutan ASC, g.id ASC LIMIT 1) AS cover
             FROM layanan l WHERE l.id = :id LIMIT 1',
            [':id' => $id]
        );
        if (!$rows) out(404, ['error' => 'Layanan tidak ditemukan.']);
        out(200, ['data' => mapLayananRow($rows[0])]);
    }
    $db = Db::read(['layanan', 'gallery']);
    $i = findIdx($db['layanan'], $id);
    if ($i === null) out(404, ['error' => 'Layanan tidak ditemukan.']);
    if ($m === 'PUT') saveLayanan($id);
    if ($m === 'PATCH') {
        $b = readJson();
        $b = is_array($b) ? $b : [];
        foreach (['tampil_publik', 'aktif'] as $k)
            if (array_key_exists($k, $b) && !is_bool($b[$k])) out(422, ['errors' => ['status' => 'tampil_publik/aktif harus boolean.']]);
        [$c, $body] = Db::write(function (array &$db) use ($id, $b) {
            $i = findIdx($db['layanan'], $id);
            if ($i === null) return [404, ['error' => 'Layanan tidak ditemukan.']];
            foreach (['tampil_publik', 'aktif'] as $k) if (array_key_exists($k, $b)) $db['layanan'][$i][$k] = $b[$k];
            return [200, ['ok' => true, 'data' => $db['layanan'][$i]]];
        }, ['layanan']);

        AuditLog::ok($c, 'Layanan', 'Ubah status tampil layanan', [
        'id' => $id,
        'nama' => $body['data']['nama'] ?? null,
        'tampil_publik' => $body['data']['tampil_publik'] ?? null,
        'aktif' => $body['data']['aktif'] ?? null
    ]);

        out($c, $body);
    }
    if ($m === 'DELETE') {
        [$c, $body] = Db::write(function (array &$db) use ($id) {
            foreach ($db['pemesanan'] as $o)
                if ($o['layanan_id'] === $id && $o['status'] !== 'Selesai')
                return [409, ['error' => 'Layanan masih punya pemesanan yang sedang berjalan.']];
            foreach ($db['gallery'] as $g) if ($g['layanan_id'] === $id) removeFile($g['url']);
            $db['layanan'] = array_values(array_filter($db['layanan'], fn($l) => $l['id'] !== $id));
            $db['addon'] = array_values(array_filter($db['addon'], fn($a) => $a['layanan_id'] !== $id));
            $db['gallery'] = array_values(array_filter($db['gallery'], fn($g) => $g['layanan_id'] !== $id));
            return [200, ['ok' => true]];
        }, ['layanan', 'addon', 'gallery', 'pemesanan']);

        AuditLog::ok($c, 'Layanan', 'Hapus layanan', [
        'id' => $id,
        'nama' => $db['layanan'][$i]['nama']
        ]);

        out($c, $body);
    }
}

/* --- add-on --- */
if ($p === '/api/add-on') {
    if ($m === 'GET') {
        $lid = is_string($_GET['layanan_id'] ?? null) ? $_GET['layanan_id'] : '';
        $where = $lid !== '' ? ' WHERE layanan_id = :layanan_id' : '';
        $rows = Db::fetchRows(
            'SELECT id, layanan_id, CASE WHEN aktif THEN 1 ELSE 0 END AS aktif, urutan, nama,
                    jenis_harga, harga_tunggal, keterangan_harga, pilihan_harga, deskripsi, durasi
             FROM addon' . $where . ' ORDER BY urutan ASC, id ASC',
            $lid !== '' ? [':layanan_id' => $lid] : []
        );
        foreach ($rows as &$row) {
            $row['aktif'] = (bool) $row['aktif'];
            $row['urutan'] = (int) $row['urutan'];
            $row['harga_tunggal'] = $row['harga_tunggal'] !== null ? (int) $row['harga_tunggal'] : null;
            if (is_string($row['pilihan_harga'])) $row['pilihan_harga'] = json_decode($row['pilihan_harga'], true);
            if (is_string($row['durasi'])) $row['durasi'] = json_decode($row['durasi'], true);
        }
        unset($row);
        out(200, ['data' => $rows]);
    }
    if ($m === 'POST') saveAddOn(null);
}
if ($p === '/api/add-on/order' && $m === 'PUT') {
    $b = readJson();
    if (!is_array($b) || !V::isList($b['ids'] ?? null)) out(422, ['errors' => ['ids' => 'ids harus array.']]);
    [$c, $body] = Db::write(function (array &$db) use ($b) {
        foreach ($b['ids'] as $n => $id) {
            $i = is_string($id) ? findIdx($db['addon'], $id) : null;
            if ($i !== null) $db['addon'][$i]['urutan'] = $n;
        }
        return [200, ['ok' => true]];
    }, ['addon']);
    out($c, $body);
}
if (preg_match('#^/api/add-on/([\w-]+)$#', $p, $r)) {
    $id = $r[1];
    if ($m === 'GET') {
        $rows = Db::fetchRows(
            'SELECT id, layanan_id, CASE WHEN aktif THEN 1 ELSE 0 END AS aktif, urutan, nama,
                    jenis_harga, harga_tunggal, keterangan_harga, pilihan_harga, deskripsi, durasi
             FROM addon WHERE id = :id LIMIT 1',
            [':id' => $id]
        );
        if (!$rows) out(404, ['error' => 'Add on tidak ditemukan.']);
        $row = $rows[0];
        $row['aktif'] = (bool) $row['aktif'];
        $row['urutan'] = (int) $row['urutan'];
        $row['harga_tunggal'] = $row['harga_tunggal'] !== null ? (int) $row['harga_tunggal'] : null;
        if (is_string($row['pilihan_harga'])) $row['pilihan_harga'] = json_decode($row['pilihan_harga'], true);
        if (is_string($row['durasi'])) $row['durasi'] = json_decode($row['durasi'], true);
        out(200, ['data' => $row]);
    }
    $db = Db::read(['addon']);
    $i = findIdx($db['addon'], $id);
    if ($i === null) out(404, ['error' => 'Add on tidak ditemukan.']);
    if ($m === 'PUT') saveAddOn($id);
    if ($m === 'PATCH') {
        $b = readJson();
        if (!is_array($b) || !is_bool($b['aktif'] ?? null)) out(422, ['errors' => ['aktif' => 'aktif harus boolean.']]);
        [$c, $body] = Db::write(function (array &$db) use ($id, $b) {
            $i = findIdx($db['addon'], $id);
            if ($i === null) return [404, ['error' => 'Add on tidak ditemukan.']];
            $db['addon'][$i]['aktif'] = $b['aktif'];
            return [200, ['ok' => true, 'data' => $db['addon'][$i]]];
        }, ['addon']);

        AuditLog::ok($c, 'Layanan', 'Ubah status add on', [
        'id' => $id,
        'nama' => $db['addon'][$i]['nama'],
        'aktif' => $b['aktif']
        ]);

        out($c, $body);
    }
    if ($m === 'DELETE') {
        [$c, $body] = Db::write(function (array &$db) use ($id) {
            $db['addon'] = array_values(array_filter($db['addon'], fn($a) => $a['id'] !== $id));
            return [200, ['ok' => true]];
        }, ['addon']);

        AuditLog::ok($c, 'Layanan', 'Hapus add on', [
        'id' => $id,
        'nama' => $db['addon'][$i]['nama']
        ]);

        out($c, $body);
    }
}

/* --- galeri --- */
if (preg_match('#^/api/layanan/([\w-]+)/gallery(?:/([\w-]+))?(/image)?$#', $p, $r)) {
    $lid = $r[1];
    $gid = $r[2] ?? null;
    $isImg = !empty($r[3]);
    if ($m === 'GET' && $gid === null) {
        $layanan = Db::fetchRows('SELECT id FROM layanan WHERE id = :id LIMIT 1', [':id' => $lid]);
        if (!$layanan) out(404, ['error' => 'Layanan tidak ditemukan.']);
        $gallery = Db::fetchRows(
            'SELECT id, layanan_id, url, caption, CASE WHEN cover THEN 1 ELSE 0 END AS cover, urutan FROM gallery
             WHERE layanan_id = :id ORDER BY urutan ASC, id ASC',
            [':id' => $lid]
        );
        foreach ($gallery as &$item) {
            $item['cover'] = (bool) $item['cover'];
            $item['urutan'] = (int) $item['urutan'];
        }
        unset($item);
        out(200, ['data' => $gallery]);
    }
    $db = Db::read(['layanan', 'gallery']);
    if (findIdx($db['layanan'], $lid) === null) out(404, ['error' => 'Layanan tidak ditemukan.']);

    if ($gid === null && $m === 'GET')
        out(200, ['data' => array_map(fn($i) => $db['gallery'][$i], gIdx($db, $lid))]);

    if ($gid === null && $m === 'POST') {                 // body = biner gambar
        $type = ctype();
        if (!isset(IMG[$type])) out(415, ['error' => 'Hanya JPG/PNG/WebP.']);
        try { $buf = readBody(MAX_BYTES); } catch (RuntimeException $e) { out(413, ['error' => 'Ukuran melebihi 5 MB.']); }
        if (!imageOk($type, $buf)) out(415, ['error' => 'Isi file bukan gambar valid.']);
        [$c, $body] = Db::write(function (array &$db) use ($lid, $type, $buf) {
            $idx = gIdx($db, $lid);
            $n = count($idx);
            if ($n >= MAX_GALLERY) return [422, ['error' => 'Maksimal ' . MAX_GALLERY . ' gambar.']];
            $hasCover = false;
            foreach ($idx as $i) if ($db['gallery'][$i]['cover']) { $hasCover = true; break; }
            $id = newId('g');
            $g = ['id' => $id, 'layanan_id' => $lid, 'url' => galleryImageUrl($id), 'caption' => '', 'cover' => !$hasCover, 'urutan' => $n, 'mime_type' => $type, 'image_data' => $buf];
            $db['gallery'][] = $g;
            gNorm($db, $lid);
            unset($g['mime_type'], $g['image_data']);
            return [201, ['ok' => true, 'data' => $g]];
        }, ['gallery']);
        AuditLog::ok($c, 'Layanan', 'Unggah gambar galeri', [
        'layanan_id' => $lid,
        'gambar_id' => $body['data']['id'] ?? null
        ]);
        out($c, $body);
    }

    if ($gid === 'order' && $m === 'PUT') {
        $b = readJson();
        if (!is_array($b) || !V::isList($b['ids'] ?? null)) out(422, ['errors' => ['ids' => 'ids harus array.']]);
        [$c, $body] = Db::write(function (array &$db) use ($lid, $b) {
            foreach ($b['ids'] as $n => $id) {
                foreach ($db['gallery'] as $i => $g)
                    if ($g['id'] === $id && $g['layanan_id'] === $lid) $db['gallery'][$i]['urutan'] = $n;
            }
            gNorm($db, $lid);
            return [200, ['ok' => true]];
        }, ['gallery']);
        out($c, $body);
    }

    if ($gid !== null) {
        $gi = findIdx($db['gallery'], $gid);
        if ($gi === null || $db['gallery'][$gi]['layanan_id'] !== $lid) out(404, ['error' => 'Gambar tidak ditemukan.']);

        if ($isImg && $m === 'PUT') {                     // ganti isi gambar (hasil crop)
            $type = ctype();
            if (!isset(IMG[$type])) out(415, ['error' => 'Hanya JPG/PNG/WebP.']);
            try { $buf = readBody(MAX_BYTES); } catch (RuntimeException $e) { out(413, ['error' => 'Ukuran melebihi 5 MB.']); }
            if (!imageOk($type, $buf)) out(415, ['error' => 'Isi file bukan gambar valid.']);
            [$c, $body] = Db::write(function (array &$db) use ($gid, $type, $buf) {
                $i = findIdx($db['gallery'], $gid);
                $old = $db['gallery'][$i]['url'];
                $db['gallery'][$i]['url'] = galleryImageUrl($gid);
                $db['gallery'][$i]['mime_type'] = $type;
                $db['gallery'][$i]['image_data'] = $buf;
                removeFile($old);
                $updated = $db['gallery'][$i];
                unset($updated['mime_type'], $updated['image_data']);
                return [200, ['ok' => true, 'data' => $updated]];
            }, ['gallery']);
            out($c, $body);
        }
        if ($m === 'PUT') {
            $b = readJson();
            $b = is_array($b) ? $b : [];
            if (($b['caption'] ?? null) !== null && (!is_string($b['caption']) || V::len($b['caption']) > 120))
                out(422, ['errors' => ['caption' => 'Keterangan maksimal 120 karakter.']]);
            [$c, $body] = Db::write(function (array &$db) use ($gid, $lid, $b) {
                $i = findIdx($db['gallery'], $gid);
                if (($b['caption'] ?? null) !== null) $db['gallery'][$i]['caption'] = V::str($b['caption']);
                if (($b['cover'] ?? null) === true)
                    foreach ($db['gallery'] as $k => $g) if ($g['layanan_id'] === $lid) $db['gallery'][$k]['cover'] = ($k === $i);
                gNorm($db, $lid);
                return [200, ['ok' => true, 'data' => $db['gallery'][$i]]];
            }, ['gallery']);
            out($c, $body);
        }
        if ($m === 'DELETE') {
            [$c, $body] = Db::write(function (array &$db) use ($gid, $lid) {
                $i = findIdx($db['gallery'], $gid);
                removeFile($db['gallery'][$i]['url']);
                array_splice($db['gallery'], $i, 1);
                gNorm($db, $lid);
                return [200, ['ok' => true]];
            }, ['gallery']);

            AuditLog::ok($c, 'Layanan', 'Hapus gambar galeri', [
            'layanan_id' => $lid,
            'gambar_id' => $gid
            ]);

            out($c, $body);
        }
    }
}
/* --- pelanggan --- */
if ($p === '/api/pelanggan') {
    if ($m === 'GET') {
        if (!array_key_exists('page', $_GET)) {
            $db = Db::read(['pelanggan']);
            out(200, ['data' => $db['pelanggan']]);
        }

        $term = V::lower(V::str(qs('q')));
        $digits = preg_replace('/\D/', '', $term);
        $category = qs('kategori');
        $sort = qs('sort');
        $per = min(100, max(1, ctype_digit(qs('per')) ? (int) qs('per') : 10));
        $page = max(1, ctype_digit(qs('page')) ? (int) qs('page') : 1);
        $page = min($page, intdiv(PHP_INT_MAX, $per));
        $where = [];
        $params = [];
        if ($term !== '') {
            $where[] = '(position(:nama in lower(nama)) > 0 OR (:digits <> \'\' AND position(:digits in regexp_replace(nomor, \'[^0-9]\', \'\', \'g\')) > 0))';
            $params[':nama'] = $term;
            $params[':digits'] = $digits;
        }
        if ($category === 'pemesanan-aktif') $where[] = 'berjalan > 0';
        elseif ($category === 'pemesanan-nonaktif') $where[] = 'berjalan = 0';
        elseif ($category === 'Baru') $where[] = 'pemesanan < 5';
        elseif ($category === 'Aktif') $where[] = 'pemesanan >= 5 AND pemesanan < 7';
        elseif ($category === 'Tetap') $where[] = 'pemesanan >= 7';
        elseif ($category !== '' && $category !== 'semua') $where[] = 'FALSE';

        $whereSql = $where ? ' WHERE ' . implode(' AND ', $where) : '';
        $order = $sort === 'az' ? 'lower(nama) ASC, id ASC'
            : ($sort === 'za' ? 'lower(nama) DESC, id ASC' : 'terdaftar::timestamptz DESC, id DESC');
        $offset = ($page - 1) * $per;
        $cutoff = (new DateTimeImmutable('today', new DateTimeZone('Asia/Jakarta')))->modify('-7 days')->format('c');
        $rows = Db::fetchRows(
            'WITH filtered AS (
                SELECT id, nama, nomor, pemesanan, berjalan, terdaftar FROM pelanggan' . $whereSql . '
             ), stats AS (
                SELECT COUNT(*) AS total,
                       COUNT(*) FILTER (WHERE berjalan > 0) AS aktif,
                       COUNT(*) FILTER (WHERE pemesanan < 5) AS baru_total,
                       COUNT(*) FILTER (WHERE pemesanan < 5 AND terdaftar::timestamptz > CAST(:cutoff AS timestamptz)) AS baru_minggu
                FROM pelanggan
             ), top AS (
                SELECT nama, pemesanan FROM pelanggan ORDER BY pemesanan DESC, terdaftar ASC, id ASC LIMIT 1
                 ), filtered_count AS (
                     SELECT COUNT(*) AS total FROM filtered
             ), page_rows AS (
                     SELECT id, nama, nomor, pemesanan, berjalan, terdaftar FROM filtered ORDER BY ' . $order . ' LIMIT ' . $per . '
                     OFFSET LEAST(' . $offset . ', GREATEST(0, (((SELECT total FROM filtered_count) + ' . $per . ' - 1) / ' . $per . ' - 1) * ' . $per . '))
             )
             SELECT s.total, s.aktif, s.baru_total, s.baru_minggu,
                          fc.total AS filtered_total,
                    (SELECT jsonb_build_object(\'nama\', nama, \'pemesanan\', pemesanan) FROM top) AS teratas,
                    COALESCE((SELECT jsonb_agg(to_jsonb(p)) FROM page_rows p), \'[]\'::jsonb) AS data
                 FROM stats s CROSS JOIN filtered_count fc',
            $params + [':cutoff' => $cutoff]
        )[0];
        $data = is_string($rows['data']) ? json_decode($rows['data'], true) : $rows['data'];
        $top = is_string($rows['teratas']) ? json_decode($rows['teratas'], true) : $rows['teratas'];
        $total = (int) $rows['filtered_total'];
        $pages = max(1, (int) ceil($total / $per));
        $page = min($page, $pages);
        out(200, [
            'data' => $data ?: [],
            'pagination' => ['page' => $page, 'per' => $per, 'total' => $total, 'pages' => $pages],
            'stats' => [
                'total' => (int) $rows['total'], 'aktif' => (int) $rows['aktif'],
                'baru_total' => (int) $rows['baru_total'], 'baru_minggu' => (int) $rows['baru_minggu'],
                'teratas' => $top,
            ],
        ]);
    }
    if ($m === 'POST') savePelanggan(null);
}
if (preg_match('#^/api/pelanggan/([\w-]+)$#', $p, $r)) {
    $id = $r[1];
    if ($m === 'PUT') savePelanggan($id);
    if ($m === 'GET') {
        $rows = Db::fetchRows(
            'SELECT id, pemesanan, berjalan, terdaftar, nama, nomor FROM pelanggan WHERE id = :id LIMIT 1',
            [':id' => $id]
        );
        if (!$rows) out(404, ['error' => 'Pelanggan tidak ditemukan.']);
        $rows[0]['pemesanan'] = (int) $rows[0]['pemesanan'];
        $rows[0]['berjalan'] = (int) $rows[0]['berjalan'];
        out(200, ['data' => $rows[0]]);
    }
    if ($m === 'DELETE') {
        $namaDihapus = null;
        [$c, $body] = Db::write(function (array &$db) use ($id, &$namaDihapus) {
            $i = findIdx($db['pelanggan'], $id);
            if ($i === null) return [404, ['error' => 'Pelanggan tidak ditemukan.']];
            if (($db['pelanggan'][$i]['berjalan'] ?? 0) > 0)
                return [409, ['error' => 'Pelanggan masih punya pemesanan yang sedang berjalan.']];
            $namaDihapus = $db['pelanggan'][$i]['nama'];
            array_splice($db['pelanggan'], $i, 1);
            return [200, ['ok' => true]];
        }, ['pelanggan']);

        AuditLog::ok($c, 'Pelanggan', 'Hapus pelanggan', ['id' => $id, 'nama' => $namaDihapus]);

        out($c, $body);
    }
}

/* --- pemesanan --- */
if ($p === '/api/pemesanan') {
    if ($m === 'GET') {
        $tz = new DateTimeZone('Asia/Jakarta');
        $termRaw = V::str(qs('q'));
        $term = V::lower($termRaw); $digits = preg_replace('/\D/', '', $term);
        $phone = $digits !== '' && preg_match('/^[\d\s+\-()]+$/', $term);
        $st = qs('status'); $by = qs('bayar'); $tgl = qs('tanggal');
        $page = max(1, ctype_digit(qs('page')) ? (int) qs('page') : 1);
        $per = min(100, max(1, ctype_digit(qs('per')) ? (int) qs('per') : 10));
        $where = [];
        $params = [];
        if ($term !== '') {
            $exact = Db::fetchRows(
                'SELECT id FROM pemesanan WHERE kode = :kode LIMIT 1',
                [':kode' => strtoupper($termRaw)]
            );
            if ($exact) {
                $where[] = 'kode = :exact_kode';
                $params[':exact_kode'] = strtoupper($termRaw);
            } else {
                $where[] = '(position(:term in lower(nama)) > 0 OR position(:term_kode in lower(kode)) > 0'
                    . ($phone ? " OR position(:digits in regexp_replace(nomor, '[^0-9]', '', 'g')) > 0" : '') . ')';
                $params[':term'] = $term;
                $params[':term_kode'] = $term;
                if ($phone) $params[':digits'] = $digits;
            }
        }
        if ($st !== '' && $st !== 'semua') { $where[] = 'status = :status'; $params[':status'] = $st; }
        if ($by !== '' && $by !== 'semua') { $where[] = 'bayar = :bayar'; $params[':bayar'] = $by; }
        if ($tgl !== '') {
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $tgl, $tm) || !checkdate((int) $tm[2], (int) $tm[3], (int) $tm[1]))
                out(422, ['errors' => ['tanggal' => 'Tanggal tidak valid.']]);
            $where[] = "((jadwal::timestamptz AT TIME ZONE 'Asia/Jakarta')::date = CAST(:tanggal AS date))";
            $params[':tanggal'] = $tgl;
        }
        $whereSql = $where ? ' WHERE ' . implode(' AND ', $where) : '';
        $count = (int) (Db::fetchRows('SELECT COUNT(*) AS jumlah FROM pemesanan' . $whereSql, $params)[0]['jumlah'] ?? 0);
        $sort = qs('sort');
        $order = $sort === 'az' ? 'lower(nama) ASC' : ($sort === 'za' ? 'lower(nama) DESC' : 'dibuat::timestamptz DESC');
        $offset = ($page - 1) * $per;
        $rows = Db::fetchRows(
            'SELECT id, kode, pelanggan_id, nama, nomor, layanan, jadwal, status, bayar, total '
                . 'FROM pemesanan' . $whereSql . " ORDER BY $order LIMIT $per OFFSET $offset",
            $params
        );
        $today = new DateTimeImmutable('today', $tz);
        $week = new DateTimeImmutable('monday this week', $tz);
        $statsRow = Db::fetchRows(
            "SELECT COUNT(*) AS total,
                COUNT(*) FILTER (WHERE status = 'Selesai') AS selesai,
                COUNT(*) FILTER (WHERE bayar = 'Lunas') AS lunas,
                COUNT(*) FILTER (WHERE status = 'Menunggu Pembayaran') AS menunggu_pembayaran,
                COUNT(*) FILTER (WHERE jadwal::timestamptz >= CAST(:hari_mulai AS timestamptz)
                    AND jadwal::timestamptz < CAST(:hari_akhir AS timestamptz)) AS hari_ini,
                COUNT(*) FILTER (WHERE jadwal::timestamptz >= CAST(:minggu_mulai AS timestamptz)
                    AND jadwal::timestamptz < CAST(:minggu_akhir AS timestamptz)) AS minggu_ini
             FROM pemesanan",
            [
                ':hari_mulai' => $today->format('c'),
                ':hari_akhir' => $today->modify('+1 day')->format('c'),
                ':minggu_mulai' => $week->format('c'),
                ':minggu_akhir' => $week->modify('+7 days')->format('c'),
            ]
        )[0];
        $stats = array_map('intval', $statsRow);
        $pages = max(1, (int) ceil($count / $per));
        out(200, [
            'data' => array_map('pemRow', $rows),
            'stats' => $stats,
            'pagination' => ['page' => min($page, $pages), 'per' => $per, 'total' => $count, 'pages' => $pages],
        ]);
    }
    if ($m === 'POST') savePemesanan();
}
if (preg_match('#^/api/pemesanan/([\w-]+)(/status|/pembayaran)?$#', $p, $r)) {
    $id = $r[1];
    $sub = $r[2] ?? '';
    $o = Db::findPemesananById($id);
    if ($o === null) out(404, ['error' => 'Pemesanan tidak ditemukan.']);

    if ($sub === '' && $m === 'GET') out(200, ['data' => pemDetail($o)]);

    /* ubah status: harus tepat satu langkah ke status berikutnya */
    if ($sub === '/status' && $m === 'PATCH') {
        $b = readJson();
        $b = is_array($b) ? $b : [];
        $err = ValidatePemesanan::catatan($b['catatan'] ?? null);
        $aktor = Auth::user()['nama'] ?? 'Anonimus';
        if ($err !== '') out(422, ['errors' => ['catatan' => $err]]);
        [$c, $body] = Db::write(function (array &$db) use ($id, $b, $aktor) {
            $i = findIdx($db['pemesanan'], $id);
            if ($i === null) return [404, ['error' => 'Pemesanan tidak ditemukan.']];
            $o = $db['pemesanan'][$i];
            $next = ValidatePemesanan::next($o['status']);
            if ($next === 'Pembayaran Diverifikasi' && $o['bayar'] !== 'Lunas')
    return [409, ['error' => 'Verifikasi pembayaran dilakukan lewat halaman Transaksi.']];
            if ($next === null) return [409, ['error' => 'Pemesanan sudah selesai.']];
            if (isset($b['dari']) && $b['dari'] !== $o['status'])
                return [409, ['error' => 'Status sudah berubah, muat ulang halaman.']];
            if (isset($b['status']) && $b['status'] !== $next)
                return [422, ['errors' => ['status' => "Status berikutnya harus \"$next\"."]]];

            $o['status'] = $next;
            
            $o['history'][] = ['status' => $next, 'waktu' => nowIso(), 'aktor' => $aktor,
                   'teks' => 'Pemesanan Diperbarui Pegawai', 'catatan' => V::str($b['catatan'] ?? null)];
            $db['pemesanan'][$i] = $o;

            if ($next === 'Selesai') {   // pelanggan tidak lagi "berjalan" -> boleh diedit/dihapus
                $pi = findIdx($db['pelanggan'], $o['pelanggan_id']);
                if ($pi !== null) $db['pelanggan'][$pi]['berjalan'] = max(0, ($db['pelanggan'][$pi]['berjalan'] ?? 0) - 1);
            }
            return [200, ['ok' => true, 'data' => pemDetail($o)]];
        }, ['pemesanan', 'pelanggan']);

                AuditLog::ok($c, 'Workflow', 'Ubah Status Pemesanan', [
                    'dari' => $o['status'], 'ke' => $body['data']['status'] ?? null,
            'catatan' => V::str($b['catatan'] ?? null) ?: null,
            'kode_unik' => $body['data']['kode'] ?? null, 'pemesanan_id' => $id]);

        out($c, $body);
    }
}

/* --- jadwal --- */
if ($p === '/api/jadwal' && $m === 'GET') {
    $dari = qs('dari'); $sampai = qs('sampai');
    $err = Jadwal::validate($dari, $sampai);
    if ($err) out(422, ['errors' => $err]);
    $layanan = Db::fetchRows(
        'SELECT CASE WHEN aktif THEN 1 ELSE 0 END AS aktif,
                CASE WHEN kebutuhan_jadwal THEN 1 ELSE 0 END AS kebutuhan_jadwal, durasi
         FROM layanan WHERE aktif = TRUE AND kebutuhan_jadwal = TRUE'
    );
    foreach ($layanan as &$row) {
        $row['aktif'] = (bool) $row['aktif'];
        $row['kebutuhan_jadwal'] = (bool) $row['kebutuhan_jadwal'];
        if (is_string($row['durasi'])) $row['durasi'] = json_decode($row['durasi'], true);
    }
    unset($row);
    out(200, [
        'data' => Jadwal::rowsFromDatabase($dari, $sampai),
        'config' => Jadwal::config(['layanan' => $layanan]),
    ]);
}

/* --- workflow --- */
if ($p === '/api/workflow' && $m === 'GET') {
    $term = V::lower(V::str(qs('q')));
    $sql = 'SELECT id, kode, nama, layanan, jadwal, status, bayar FROM pemesanan';
    $params = [];
    if ($term !== '') {
        $sql .= ' WHERE position(:nama in lower(nama)) > 0 OR position(:kode in lower(kode)) > 0';
        $params = [':nama' => $term, ':kode' => $term];
    }
    $sql .= " ORDER BY COALESCE(NULLIF(jadwal, '')::timestamptz, to_timestamp(0)) ASC, id ASC";
    $db = ['pemesanan' => Db::fetchRows($sql, $params)];
    out(200, Workflow::board($db));
}

/* --- dashboard --- */
if ($p === '/api/dashboard' && $m === 'GET') {
    $u = Auth::user();
    if ($u === null) out(401, ['error' => 'Belum masuk. Silakan login.']);
    header('Cache-Control: no-store');
    out(200, ['data' => Dashboard::fromDatabase($u)]);
}

/* --- dashboard owner (hanya role owner) --- */
if ($p === '/api/dashboard/owner' && $m === 'GET') {
    $u = Auth::user();
    if ($u === null) out(401, ['error' => 'Belum masuk. Silakan login.']);
    if ($u['role'] !== 'owner') out(403, ['error' => 'Hanya owner yang dapat mengakses dashboard ini.']);
    $hari = ctype_digit(qs('hari')) ? (int) qs('hari') : DashboardOwner::HARI_DEFAULT;
    header('Cache-Control: no-store');
    out(200, ['data' => DashboardOwner::fromDatabase($u, $hari)]);
}

/* --- laporan pemesanan (hanya role owner) --- */
if ($p === '/api/laporan/pemesanan' && $m === 'GET') {
    $u = Auth::user();
    if ($u === null) out(401, ['error' => 'Belum masuk. Silakan login.']);
    if ($u['role'] !== 'owner') out(403, ['error' => 'Hanya owner yang dapat mengakses laporan.']);
    $dari = qs('dari'); $sampai = qs('sampai'); $status = qs('status');
    if ($err = Laporan::validate($dari, $sampai, $status)) out(422, ['errors' => $err]);
    header('Cache-Control: no-store');
    $d = Laporan::fromDatabase($dari, $sampai, $status);
    $d['dicetak_oleh'] = $u['nama'];
    $d['dicetak_pada'] = nowIso();
    out(200, ['data' => $d]);
}

/* --- laporan pendapatan (hanya role owner) --- */
if ($p === '/api/laporan/pendapatan' && $m === 'GET') {
    $u = Auth::user();
    if ($u === null) out(401, ['error' => 'Belum masuk. Silakan login.']);
    if ($u['role'] !== 'owner') out(403, ['error' => 'Hanya owner yang dapat mengakses laporan.']);
    $dari = qs('dari'); $sampai = qs('sampai'); $status = qs('status');
    if ($err = LaporanPendapatan::validate($dari, $sampai, $status)) out(422, ['errors' => $err]);
    header('Cache-Control: no-store');
    $d = LaporanPendapatan::fromDatabase($dari, $sampai, $status);
    $d['dicetak_oleh'] = $u['nama'];
    $d['dicetak_pada'] = nowIso();
    out(200, ['data' => $d]);
}

/* --- audit log (hanya role owner) --- */
if ($p === '/api/audit-log' && $m === 'GET') {
    $db = ['users' => Db::fetchRows('SELECT nama, role FROM users ORDER BY dibuat ASC, id ASC')];
    $u = Auth::user();
    if ($u === null) out(401, ['error' => 'Belum masuk. Silakan login.']);
    if ($u['role'] !== 'owner') out(403, ['error' => 'Hanya owner yang dapat mengakses audit log.']);
    $dari = qs('dari'); $sampai = qs('sampai'); $modul = qs('modul'); $pengguna = qs('pengguna');
    if ($err = AuditLog::validate($dari, $sampai, $modul)) out(422, ['errors' => $err]);
    header('Cache-Control: no-store');
    $d = AuditLog::query($dari, $sampai, $modul, $pengguna, ctype_digit(qs('halaman')) ? (int) qs('halaman') : 1);
    $d['filter'] = [
        'modul' => AuditLog::MODUL,
        'pengguna' => array_map(fn($x) => ['nama' => $x['nama'], 'role' => ucfirst($x['role'])], $db['users']),
    ];
    out(200, ['data' => $d]);
}

PublikApi::handle($m, $p);
PublikPemesananApi::handle($m, $p);
PublikPembayaranApi::handle($m, $p);
PublikStatusApi::handle($m, $p);
FileFotoApi::handle($m, $p);
TransaksiApi::handle($m, $p);
PasswordResetApi::handle($m, $p);
AuthApi::handle($m, $p);
PegawaiApi::handle($m, $p);
ProfilApi::handle($m, $p);   // <- baru

out(404, ['error' => 'Endpoint tidak ditemukan.']);
