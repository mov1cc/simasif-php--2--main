<?php
declare(strict_types=1);
require_once __DIR__ . '/V.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/ValidateProfil.php';
require_once __DIR__ . '/AuditLog.php';

/**
 * Profil akun yang sedang login (dipakai halaman ProfilOwner):
 *   GET /api/profil
 *   PUT /api/profil            {nama, email, nomor?, password_saat_ini?}   password wajib bila email diganti
 *   PUT /api/profil/password   {password_saat_ini, password_baru}
 * Memakai fungsi global index.php: out(), readJson(), ctype(), findIdx().
 */
final class ProfilApi
{
    private const MAKS_GAGAL = 5;   // salah password per akun per 15 menit

    public static function handle(string $m, string $p): void
    {
        if (!preg_match('#^/api/profil(/password)?$#', $p, $r)) return;
        $sub = $r[1] ?? '';
        header('Cache-Control: no-store');

        $u = Auth::user();
        if ($u === null) out(401, ['error' => 'Belum masuk. Silakan login.']);

        if ($sub === '' && $m === 'GET') out(200, ['data' => self::view($u)]);
        if ($m === 'PUT') {
            if (ctype() !== 'application/json') out(415, ['error' => 'Content-Type harus application/json.']);
            if ($sub === '') self::simpan($u);
            self::ganti($u);
        }
        out(405, ['error' => 'Metode tidak diizinkan.']);
    }

    private static function view(array $u): array
    {
        return ['id' => $u['id'], 'nama' => $u['nama'], 'email' => $u['email'], 'nomor' => $u['nomor'] ?? '',
                'role' => ucfirst((string) $u['role']), 'login_terakhir' => $u['terakhir_masuk'] ?? null];
    }

    /** Validasi data profil terhadap snapshot $db (keunikan email & nomor dicek di sini). */
    private static function validasi(array $b, array $db, string $uid): array
    {
        return ValidateProfil::profil($b,
            function (string $email) use ($db, $uid) {
                foreach ($db['users'] as $x) if ($x['id'] !== $uid && $x['email'] === $email) return true;
                return false;
            },
            function (string $nomor) use ($db, $uid) {
                $c0 = ValidatePelanggan::canon($nomor);
                foreach ($db['users'] as $x)
                    if ($x['id'] !== $uid && !empty($x['nomor']) && ValidatePelanggan::canon($x['nomor']) === $c0) return true;
                return false;
            });
    }

    /** Verifikasi password saat ini dengan pembatas percobaan. Keluar dengan 422/429 bila gagal. */
    private static function cekPassword(array $u, string $pw): void
    {
        $key = 'pw:' . hash('sha256', $u['id']);
        $wait = Auth::locked(Db::read(['auth_limit']), $key);
        if ($wait > 0) out(429, ['error' => 'Terlalu banyak percobaan. Coba lagi dalam ' . (int) ceil($wait / 60) . ' menit.']);
        if (password_verify($pw, $u['password_hash'])) return;

        Db::write(function (array &$db) use ($key) {
            Auth::prune($db);
            Auth::hit($db, $key, self::MAKS_GAGAL);
            return [200, []];
        }, ['auth_limit']);
        out(422, ['errors' => ['password_saat_ini' => 'Password saat ini salah.']]);
    }

    /** Sesi ini tetap sah setelah pw_changed diisi; sesi lain (login_at lebih lama) batal. */
    private static function segarkanSesi(int $now): void
    {
        Auth::startSession();
        session_regenerate_id(true);
        $_SESSION['login_at'] = $now;
    }

    /* ---------- PUT /api/profil ---------- */
    private static function simpan(array $u): never
    {
        $b = readJson();
        $b = is_array($b) ? $b : [];

        if ($err = self::validasi($b, Db::read(['users']), $u['id'])) out(422, ['errors' => $err]);

        $data = [
            'nama' => ValidatePelanggan::cleanNama($b['nama']),
            'email' => ValidateAuth::email($b['email']),
            'nomor' => V::str($b['nomor'] ?? null) ?: null,
        ];
        $emailBaru = $data['email'] !== V::lower($u['email']);

        if ($emailBaru) {
            $pw = $b['password_saat_ini'] ?? '';
            if (!is_string($pw) || $pw === '') out(422, ['errors' => ['password_saat_ini' => 'Password saat ini wajib diisi untuk mengganti email.']]);
            self::cekPassword($u, $pw);
        }

        $key = 'pw:' . hash('sha256', $u['id']);
        $now = time();
        $old = null;
        [$c, $body] = Db::write(function (array &$db) use ($b, $u, $data, $emailBaru, $key, $now, &$old) {
            $i = findIdx($db['users'], $u['id']);
            if ($i === null || empty($db['users'][$i]['aktif'])) return [404, ['error' => 'Akun tidak ditemukan.']];
            if ($err = self::validasi($b, $db, $u['id'])) return [422, ['errors' => $err]];   // cek ulang keunikan (race)

            $old = $db['users'][$i];
            $row = array_merge($old, $data);
            if ($emailBaru) {                       // sesi lain batal; percobaan gagal direset
                $row['pw_changed'] = $now;
                unset($db['auth_limit'][$key]);
            }
            $db['users'][$i] = $row;
            return [200, ['ok' => true, 'data' => self::view($row)]];
        }, ['users', 'auth_limit']);

        if ($c < 400 && $emailBaru) self::segarkanSesi($now);

        $d = $body['data'] ?? null;
        AuditLog::ok($c, 'User', 'Ubah profil', [
            'id' => $u['id'],
            'perubahan' => AuditLog::diff($old, $d, ['nama', 'email', 'nomor']),
        ], ['id' => $u['id'], 'nama' => $u['nama'], 'role' => $u['role']]);
        out($c, $body);
    }

    /* ---------- PUT /api/profil/password ---------- */
    private static function ganti(array $u): never
    {
        $b = readJson();
        $b = is_array($b) ? $b : [];
        if ($err = ValidateProfil::password($b)) out(422, ['errors' => $err]);

        self::cekPassword($u, $b['password_saat_ini']);

        $hash = password_hash($b['password_baru'], PASSWORD_DEFAULT);
        $key = 'pw:' . hash('sha256', $u['id']);
        $now = time();
        [$c, $body] = Db::write(function (array &$db) use ($u, $hash, $key, $now) {
            $i = findIdx($db['users'], $u['id']);
            if ($i === null || empty($db['users'][$i]['aktif'])) return [404, ['error' => 'Akun tidak ditemukan.']];
            $db['users'][$i]['password_hash'] = $hash;
            $db['users'][$i]['pw_changed'] = $now;
            unset($db['auth_limit'][$key]);
            return [200, ['ok' => true]];
        }, ['users', 'auth_limit']);

        if ($c < 400) self::segarkanSesi($now);
        AuditLog::ok($c, 'User', 'Ganti password', ['id' => $u['id']],
            ['id' => $u['id'], 'nama' => $u['nama'], 'role' => $u['role']]);
        out($c, $body);
    }
}