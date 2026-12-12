<?php
declare(strict_types=1);
require_once __DIR__ . '/V.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/ValidateAuth.php';
require_once __DIR__ . '/Mailer.php';
require_once __DIR__ . '/AuditLog.php';

/**
 * Lupa password (owner & pegawai):
 *   POST /api/auth/lupa-password   {email}              -> selalu pesan yang sama
 *   GET  /api/auth/cek-token?token=                     -> 200 sah / 410 tidak sah
 *   POST /api/auth/buat-password   {token, password}
 * Memakai fungsi global index.php: out(), readJson(), ctype(), qs(), findIdx().
 */
final class PasswordResetApi
{
    private const TTL = 3600;          // 60 menit
    private const MAKS_IP = 10;        // permintaan per IP per 15 menit
    private const MAKS_EMAIL = 3;      // permintaan per email per 15 menit
    private const PESAN = 'Jika email terdaftar, tautan reset password sudah dikirim.';

    public static function handle(string $m, string $p): void
    {
        if (!str_starts_with($p, '/api/auth/')) return;
        if ($m === 'POST' && $p === '/api/auth/lupa-password') self::minta();
        if ($m === 'GET' && $p === '/api/auth/cek-token') self::cek();
        if ($m === 'POST' && $p === '/api/auth/buat-password') self::buat();
    }

    private static function needJson(): void
    {
        header('Cache-Control: no-store');
        if (ctype() !== 'application/json') out(415, ['error' => 'Content-Type harus application/json.']);
    }

    private static function tokenOk(mixed $t): ?string
    {
        return is_string($t) && preg_match('/^[a-f0-9]{64}$/', $t) ? hash('sha256', $t) : null;
    }

    private static function baseUrl(): string
    {
        $u = rtrim(DbConfig::get('APP_URL'), '/');
        if ($u !== '') return $u;
        $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
        return ($https ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? 'localhost');   // produksi: wajib set APP_URL
    }

    /** Kirim respons ke browser dulu, lalu jalankan $kerja (kirim email) agar waktu respons seragam. */
    private static function balasLalu(callable $kerja): never
    {
        $body = json_encode(['ok' => true, 'message' => self::PESAN], JSON_UNESCAPED_UNICODE);
        ignore_user_abort(true);
        http_response_code(200);
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        header('Content-Length: ' . strlen($body));
        header('Connection: close');
        echo $body;
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        else { while (ob_get_level() > 0) ob_end_flush(); flush(); }
        try { $kerja(); } catch (\Throwable $e) { error_log('Reset password: ' . $e->getMessage()); }
        exit;
    }

    /* ---------- POST /api/auth/lupa-password ---------- */
    private static function minta(): never
{
    self::needJson();

    $b = readJson();
    $email = ValidateAuth::email(
        is_array($b) ? ($b['email'] ?? null) : null
    );

    if ($m = ValidateAuth::emailError($email)) {
        out(422, ['errors' => ['email' => $m]]);
    }

    $ip = Auth::ip();
    $kI = 'rp:' . hash('sha256', $ip);
    $kE = 're:' . hash('sha256', $email);

    [$kode, $hasil] = Db::write(function (array &$db) use ($kI, $kE) {
    Auth::prune($db);

    // Periksa IP menggunakan snapshot terbaru di dalam transaksi.
    $sisaIp = Auth::locked($db, $kI);

    if ($sisaIp > 0) {
        return [429, [
            'error' => 'Terlalu banyak permintaan. Coba lagi beberapa menit lagi.'
        ]];
    }

    $emailTerkunci = Auth::locked($db, $kE) > 0;

    Auth::hit($db, $kI, self::MAKS_IP);
    Auth::hit($db, $kE, self::MAKS_EMAIL);

    return [200, [
        'email_terkunci' => $emailTerkunci
    ]];
}, ['auth_limit']);

if ($kode === 429) {
    out($kode, $hasil);
}

$emailTerkunci = (bool) $hasil['email_terkunci'];

// Ambil snapshot terbaru untuk mencari pengguna.
    $users = Db::fetchRows(
        'SELECT id, email, nama, role, CASE WHEN aktif THEN 1 ELSE 0 END AS aktif
         FROM users WHERE email = :email LIMIT 1',
        [':email' => $email]
    );
    $u = $users[0] ?? null;

    $token = null;
    $userKirim = null;

    $bolehKirim = $u !== null
        && !empty($u['aktif'])
        && !$emailTerkunci;

    if ($bolehKirim) {
        try {
            $hasil = Db::transaction(
                function (\PDO $pdo) use ($u, $ip): ?array {
                    // Kunci pengguna agar permintaan reset untuk akun
                    // yang sama diproses secara berurutan.
                    $st = $pdo->prepare(
                        'SELECT id, email, nama, role
                         FROM users
                         WHERE id = :u AND aktif = TRUE
                         FOR UPDATE'
                    );

                    $st->execute([':u' => $u['id']]);
                    $user = $st->fetch();

                    if (!$user) {
                        return null;
                    }

                    $token = bin2hex(random_bytes(32));

                    // Nonaktifkan token lama sebelum membuat token baru.
                    $pdo->prepare(
                        'UPDATE password_reset
                         SET used_at = now()
                         WHERE user_id = :u AND used_at IS NULL'
                    )->execute([':u' => $user['id']]);

                    $pdo->prepare(
                        "INSERT INTO password_reset
                            (user_id, token_hash, expires_at, ip)
                         VALUES
                            (:u, :h, now() + (:ttl || ' seconds')::interval, :ip)"
                    )->execute([
                        ':u' => $user['id'],
                        ':h' => hash('sha256', $token),
                        ':ttl' => (string) self::TTL,
                        ':ip' => $ip,
                    ]);

                    return [
                        'token' => $token,
                        'user' => $user,
                    ];
                }
            );

            if ($hasil !== null) {
                $token = $hasil['token'];
                $userKirim = $hasil['user'];
            }
        } catch (\Throwable $e) {
            error_log('Reset password: ' . $e->getMessage());
        }
    }

    $base = self::baseUrl();

    self::balasLalu(function () use (
        $userKirim,
        $token,
        $email,
        $base
    ) {
        if ($token !== null && $userKirim !== null) {
            $link = $base . '/BuatPassword.html?token=' . $token;

            $ok = Mailer::kirim(
                $email,
                'Reset Password SIMASIF',
                self::htmlEmail($userKirim['nama'], $link),
                self::teksEmail($userKirim['nama'], $link)
            );

            AuditLog::record(
                'Auth',
                'Permintaan reset password',
                [
                    'email' => $email,
                    'email_terkirim' => $ok,
                ],
                [
                    'id' => $userKirim['id'],
                    'nama' => $userKirim['nama'],
                    'role' => $userKirim['role'],
                ]
            );
        } else {
            AuditLog::record(
                'Auth',
                'Permintaan reset password tidak dikirim',
                ['email' => $email]
            );
        }
    });
}

    /* ---------- GET /api/auth/cek-token ---------- */
    private static function cek(): never
    {
        header('Cache-Control: no-store');
        $h = self::tokenOk(qs('token'));
        if ($h !== null) {
            $st = Db::pdo()->prepare('SELECT user_id FROM password_reset WHERE token_hash = :h AND used_at IS NULL AND expires_at > now()');
            $st->execute([':h' => $h]);
            $uid = $st->fetchColumn();
            if ($uid !== false) {
                $users = Db::fetchRows(
                    'SELECT id FROM users WHERE id = :id AND aktif = TRUE LIMIT 1',
                    [':id' => (string) $uid]
                );
                if ($users) out(200, ['ok' => true]);
            }
        }
        out(410, ['error' => 'Tautan tidak valid atau sudah kedaluwarsa.']);
    }

    /* ---------- POST /api/auth/buat-password ---------- */
    private static function buat(): never
{
    self::needJson();

    $b = readJson();
    $b = is_array($b) ? $b : [];

    $h = self::tokenOk($b['token'] ?? null);

    if ($h === null) {
        out(410, [
            'error' => 'Tautan tidak valid atau sudah kedaluwarsa.'
        ]);
    }

    $pw = $b['password'] ?? null;

    if (!is_string($pw)) {
        out(422, [
            'errors' => ['password' => 'Password baru wajib diisi.']
        ]);
    }

    if ($m = ValidateAuth::passwordError($pw)) {
        out(422, ['errors' => ['password' => $m]]);
    }

    $hash = password_hash($pw, PASSWORD_DEFAULT);
    $now = time();

    try {
        $info = Db::transaction(
            function (\PDO $pdo) use ($h, $hash, $now): ?array {

                // Cari pemilik token terlebih dahulu.
                // Belum mengunci token agar urutan lock konsisten:
                // users terlebih dahulu, kemudian password_reset.
                $st = $pdo->prepare(
                    'SELECT user_id
                     FROM password_reset
                     WHERE token_hash = :h
                       AND used_at IS NULL
                       AND expires_at > now()'
                );

                $st->execute([':h' => $h]);

                $uid = $st->fetchColumn();

                if ($uid === false) {
                    return null;
                }

                // Kunci akun pengguna.
                $st = $pdo->prepare(
                    'SELECT id, email, nama, role
                    FROM users
                    WHERE id = :u
                    AND aktif = TRUE
                    FOR UPDATE'
                );

                $st->execute([':u' => $uid]);

                $user = $st->fetch();

                if (!$user) {
                    return null;
                }

                // Klaim token. Kondisi ini memastikan token hanya
                // dapat digunakan satu kali.
                $st = $pdo->prepare(
                    'UPDATE password_reset
                     SET used_at = now()
                     WHERE token_hash = :h
                       AND user_id = :u
                       AND used_at IS NULL
                       AND expires_at > now()
                     RETURNING id'
                );

                $st->execute([
                    ':h' => $h,
                    ':u' => $uid,
                ]);

                if ($st->fetchColumn() === false) {
                    return null;
                }

                // Ubah password dalam transaksi yang sama.
                $st = $pdo->prepare(
                    'UPDATE users
                     SET password_hash = :hash,
                         pw_changed = :now
                     WHERE id = :u AND aktif = TRUE'
                );

                $st->execute([
                    ':hash' => $hash,
                    ':now' => $now,
                    ':u' => $uid,
                ]);

                if ($st->rowCount() !== 1) {
                    throw new \RuntimeException(
                        'Gagal memperbarui password pengguna.'
                    );
                }

                // Batalkan semua token reset lainnya.
                $pdo->prepare(
                    'UPDATE password_reset
                     SET used_at = now()
                     WHERE user_id = :u
                       AND used_at IS NULL'
                )->execute([':u' => $uid]);

                return [
                    'id' => $user['id'],
                    'email' => $user['email'],
                    'nama' => $user['nama'],
                    'role' => $user['role'],
                ];
            }
        );
    } catch (\Throwable $e) {
        error_log('Reset password: ' . $e->getMessage());

        out(500, [
            'error' => 'Terjadi kesalahan saat memperbarui password.'
        ]);
    }

    if ($info === null) {
        out(410, [
            'error' => 'Tautan tidak valid atau sudah kedaluwarsa.'
        ]);
    }

    AuditLog::record(
        'Auth',
        'Reset password berhasil',
        ['email' => $info['email']],
        [
            'id' => $info['id'],
            'nama' => $info['nama'],
            'role' => $info['role'],
        ]
    );

    out(200, ['ok' => true]);
}

    /* ---------- isi email ---------- */
    private static function teksEmail(string $nama, string $link): string
    {
        return "Halo $nama,\n\nKami menerima permintaan reset password untuk akun SIMASIF Anda.\n"
             . "Buka tautan berikut untuk membuat password baru (berlaku 60 menit, sekali pakai):\n\n$link\n\n"
             . "Jika Anda tidak merasa memintanya, abaikan email ini. Password lama Anda tetap aman.\n\nSIMASIF - Flamboyan Photo Studio";
    }

    private static function htmlEmail(string $nama, string $link): string
    {
        $n = htmlspecialchars($nama, ENT_QUOTES, 'UTF-8');
        $l = htmlspecialchars($link, ENT_QUOTES, 'UTF-8');
        return '<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#111">'
            . "<h2 style=\"margin:0 0 12px\">Reset Password</h2><p>Halo $n,</p>"
            . '<p>Kami menerima permintaan reset password untuk akun SIMASIF Anda. Tautan berikut berlaku <b>60 menit</b> dan hanya bisa dipakai sekali.</p>'
            . "<p style=\"margin:24px 0\"><a href=\"$l\" style=\"background:#ffe100;color:#000;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:bold\">Buat Password Baru</a></p>"
            . "<p style=\"font-size:12px;color:#555\">Atau salin tautan ini ke browser:<br>$l</p>"
            . '<p style="font-size:12px;color:#555">Jika Anda tidak merasa memintanya, abaikan email ini. Password lama Anda tetap aman.</p></div>';
    }
}