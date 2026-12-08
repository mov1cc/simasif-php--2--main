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
        $email = ValidateAuth::email(is_array($b) ? ($b['email'] ?? null) : null);
        if ($m = ValidateAuth::emailError($email)) out(422, ['errors' => ['email' => $m]]);

        $ip = Auth::ip();
        $kI = 'rp:' . hash('sha256', $ip);
        $kE = 're:' . hash('sha256', $email);

        $db = Db::read();
        if (Auth::locked($db, $kI) > 0) out(429, ['error' => 'Terlalu banyak permintaan. Coba lagi beberapa menit lagi.']);
        $emailTerkunci = Auth::locked($db, $kE) > 0;     // diam-diam: respons tetap sama

        Db::write(function (array &$db) use ($kI, $kE) {
            Auth::prune($db);
            Auth::hit($db, $kI, self::MAKS_IP);
            Auth::hit($db, $kE, self::MAKS_EMAIL);
            return [200, []];
        });

        $i = Auth::userIdx($db['users'], $email);
        $u = $i === null ? null : $db['users'][$i];
        $kirim = $u !== null && !empty($u['aktif']) && !$emailTerkunci;

        $token = bin2hex(random_bytes(32));
        $pdo = Db::pdo();
        $pdo->beginTransaction();
        try {
        $pdo->prepare('UPDATE password_reset SET used_at = now() WHERE user_id = :u AND used_at IS NULL')
        ->execute([':u' => $u['id']]);            // token lama hangus
        $pdo->prepare('INSERT INTO password_reset (user_id, token_hash, expires_at, ip)
                   VALUES (:u, :h, now() + (:ttl || \' seconds\')::interval, :ip)')
        ->execute([':u' => $u['id'], ':h' => hash('sha256', $token), ':ttl' => (string) self::TTL, ':ip' => $ip]);
        $pdo->commit();
        } catch (\Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        $token = null;                                // gagal: jangan kirim email
        error_log('Reset password: ' . $e->getMessage());
    }

        $base = self::baseUrl();
        self::balasLalu(function () use ($u, $token, $email, $base) {
            if ($token !== null) {
                $link = $base . '/BuatPassword.html?token=' . $token;
                $ok = Mailer::kirim($email, 'Reset Password SIMASIF', self::htmlEmail($u['nama'], $link), self::teksEmail($u['nama'], $link));
                AuditLog::record('Auth', 'Permintaan reset password', ['email' => $email, 'email_terkirim' => $ok],
                    ['id' => $u['id'], 'nama' => $u['nama'], 'role' => $u['role']]);
            } else {
                AuditLog::record('Auth', 'Permintaan reset password (email tidak terdaftar/nonaktif)', ['email' => $email],
                    ['id' => null, 'nama' => '-', 'role' => '-']);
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
                $db = Db::read();
                $i = findIdx($db['users'], (string) $uid);
                if ($i !== null && !empty($db['users'][$i]['aktif'])) out(200, ['ok' => true]);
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
        if ($h === null) out(410, ['error' => 'Tautan tidak valid atau sudah kedaluwarsa.']);

        $pw = $b['password'] ?? null;
        if (!is_string($pw)) out(422, ['errors' => ['password' => 'Password baru wajib diisi.']]);
        if ($m = ValidateAuth::passwordError($pw)) out(422, ['errors' => ['password' => $m]]);

        // klaim token secara atomik (sekali pakai)
        $pdo = Db::pdo();
        $st = $pdo->prepare('UPDATE password_reset SET used_at = now()
                             WHERE token_hash = :h AND used_at IS NULL AND expires_at > now() RETURNING user_id');
        $st->execute([':h' => $h]);
        $uid = $st->fetchColumn();
        if ($uid === false) out(410, ['error' => 'Tautan tidak valid atau sudah kedaluwarsa.']);

        $hash = password_hash($pw, PASSWORD_DEFAULT);
        $now = time();
        $info = null;
        [$c, $body] = Db::write(function (array &$db) use ($uid, $hash, $now, &$info) {
            $i = findIdx($db['users'], (string) $uid);
            if ($i === null || empty($db['users'][$i]['aktif'])) return [410, ['error' => 'Tautan tidak valid atau sudah kedaluwarsa.']];
            $db['users'][$i]['password_hash'] = $hash;
            $db['users'][$i]['pw_changed'] = $now;           // semua sesi lama batal
            $info = ['id' => $db['users'][$i]['id'], 'nama' => $db['users'][$i]['nama'], 'role' => $db['users'][$i]['role'], 'email' => $db['users'][$i]['email']];
            return [200, ['ok' => true]];
        });

        if ($c < 400) {
            $pdo->prepare('UPDATE password_reset SET used_at = now() WHERE user_id = :u AND used_at IS NULL')->execute([':u' => $uid]);
            AuditLog::record('Auth', 'Reset password berhasil', ['email' => $info['email']],
                ['id' => $info['id'], 'nama' => $info['nama'], 'role' => $info['role']]);
        }
        out($c, $body);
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