<?php
declare(strict_types=1);
require_once __DIR__ . '/V.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/ValidatePegawai.php';
require_once __DIR__ . '/ValidatePelanggan.php';
require_once __DIR__ . '/AuditLog.php';

/**
 * Endpoint Kelola Pegawai (khusus role owner):
 *   GET    /api/pegawai            daftar akun pegawai
 *   POST   /api/pegawai            {nama, email, nomor?, password, aktif?}
 *   PUT    /api/pegawai/{id}       {nama, email, nomor?, password?}   password kosong = tidak diubah
 *   PATCH  /api/pegawai/{id}       {aktif: bool}
 *   DELETE /api/pegawai/{id}       ditolak (409) bila pegawai punya riwayat aktivitas
 * Memakai fungsi global index.php: out(), readJson(), ctype(), findIdx(), newId().
 *
 * Sesi pegawai otomatis batal (Auth::user) bila akun dinonaktifkan, dihapus,
 * atau password diganti (pw_changed > login_at).
 */
final class PegawaiApi
{
    public static function handle(string $m, string $p): void
    {
        if (!preg_match('#^/api/pegawai(?:/([\w-]+))?$#', $p, $r)) return;
        $id = $r[1] ?? null;

        $u = Auth::user();
        if ($u === null) out(401, ['error' => 'Belum masuk. Silakan login.']);
        if ($u['role'] !== 'owner') out(403, ['error' => 'Hanya owner yang dapat mengelola pegawai.']);
        header('Cache-Control: no-store');

        if ($id === null) {
            if ($m === 'GET') self::index();
            if ($m === 'POST') self::simpan(null);
        } else {
            if ($m === 'PUT') self::simpan($id);
            if ($m === 'PATCH') self::aktif($id);
            if ($m === 'DELETE') self::hapus($id);
        }
        out(405, ['error' => 'Metode tidak diizinkan.']);
    }

    private static function view(array $u): array
    {
        return ['id' => $u['id'], 'nama' => $u['nama'], 'email' => $u['email'], 'nomor' => $u['nomor'] ?? '',
                'aktif' => (bool) $u['aktif'], 'login' => $u['terakhir_masuk'] ?? null];
    }

    private static function index(): never
    {
        $rows = Db::fetchRows(
            "SELECT id, nama, email, nomor, CASE WHEN aktif THEN 1 ELSE 0 END AS aktif, terakhir_masuk, dibuat
             FROM users WHERE role = 'pegawai' ORDER BY dibuat ASC, id ASC"
        );
        out(200, ['data' => array_map([self::class, 'view'], $rows)]);
    }

    private static function simpan(?string $id): never
    {
        if (ctype() !== 'application/json') out(415, ['error' => 'Content-Type harus application/json.']);
        $b = readJson();
        $b = is_array($b) ? $b : [];
        $old = null;

        [$c, $body] = Db::write(function (array &$db) use ($b, $id, &$old) {
            $ei = null;
            if ($id !== null) {
                $ei = findIdx($db['users'], $id);
                if ($ei === null || $db['users'][$ei]['role'] !== 'pegawai') return [404, ['error' => 'Pegawai tidak ditemukan.']];
                $old = $db['users'][$ei];
            }

            $errors = ValidatePegawai::validate($b, $id === null,
                function (string $email) use ($db, $id) {
                    foreach ($db['users'] as $u) if ($u['id'] !== $id && $u['email'] === $email) return true;
                    return false;
                },
                function (string $nomor) use ($db, $id) {
                    $c0 = ValidatePelanggan::canon($nomor);
                    foreach ($db['users'] as $u)
                        if ($u['id'] !== $id && !empty($u['nomor']) && ValidatePelanggan::canon($u['nomor']) === $c0) return true;
                    return false;
                });
            if ($errors) return [422, ['errors' => $errors]];

            $data = [
                'nama' => ValidatePelanggan::cleanNama($b['nama']),
                'email' => ValidateAuth::email($b['email']),
                'nomor' => V::str($b['nomor'] ?? null) ?: null,
            ];
            $pw = is_string($b['password'] ?? null) ? $b['password'] : '';

            if ($ei !== null) {
                $row = array_merge($db['users'][$ei], $data);
                if ($pw !== '') { $row['password_hash'] = password_hash($pw, PASSWORD_DEFAULT); $row['pw_changed'] = time(); }
                $db['users'][$ei] = $row;
                return [200, ['ok' => true, 'data' => self::view($row)]];
            }

            $row = ['id' => 'u' . bin2hex(random_bytes(5)), 'role' => 'pegawai', 'password_hash' => password_hash($pw, PASSWORD_DEFAULT),
                    'aktif' => ($b['aktif'] ?? true) === true, 'pw_changed' => 0, 'dibuat' => date('c'), 'terakhir_masuk' => null] + $data;
            $db['users'][] = $row;
            return [201, ['ok' => true, 'data' => self::view($row)]];
        }, ['users']);

        $d = $body['data'] ?? null;
        AuditLog::ok($c, 'User', $id === null ? 'Tambah pegawai' : 'Ubah pegawai', [
            'id' => $d['id'] ?? $id, 'nama' => $d['nama'] ?? null, 'email' => $d['email'] ?? null,
        ] + ($id === null ? [] : [
            'perubahan' => AuditLog::diff($old, $d, ['nama', 'email', 'nomor']),
            'password_diganti' => is_string($b['password'] ?? null) && $b['password'] !== '' ? true : null,
        ]));
        out($c, $body);
    }

    private static function aktif(string $id): never
    {
        if (ctype() !== 'application/json') out(415, ['error' => 'Content-Type harus application/json.']);
        $b = readJson();
        if (!is_array($b) || !is_bool($b['aktif'] ?? null)) out(422, ['errors' => ['aktif' => 'aktif harus boolean.']]);

        [$c, $body] = Db::write(function (array &$db) use ($id, $b) {
            $i = findIdx($db['users'], $id);
            if ($i === null || $db['users'][$i]['role'] !== 'pegawai') return [404, ['error' => 'Pegawai tidak ditemukan.']];
            $db['users'][$i]['aktif'] = $b['aktif'];            // sesi login langsung batal lewat Auth::user()
            return [200, ['ok' => true, 'data' => self::view($db['users'][$i])]];
        }, ['users']);
        $d = $body['data'] ?? null;
        AuditLog::ok($c, 'User', $b['aktif'] ? 'Aktifkan akun pegawai' : 'Nonaktifkan akun pegawai',
            ['id' => $id, 'nama' => $d['nama'] ?? null, 'email' => $d['email'] ?? null]);
        out($c, $body);
    }

    private static function hapus(string $id): never
    {
        $info = null;
        [$c, $body] = Db::write(function (array &$db) use ($id, &$info) {
            $i = findIdx($db['users'], $id);
            if ($i === null || $db['users'][$i]['role'] !== 'pegawai') return [404, ['error' => 'Pegawai tidak ditemukan.']];
            $u = $db['users'][$i];

            // riwayat aktivitas tercatat dengan nama pegawai (history aktor, verifikasi bayar, file foto)
            $punya = false;
            foreach ($db['pemesanan'] as $o) {
                if (($o['bayar_pegawai'] ?? null) === $u['nama']) { $punya = true; break; }
                foreach ($o['history'] ?? [] as $h) if (($h['aktor'] ?? '') === $u['nama']) { $punya = true; break 2; }
            }
            if (!$punya) foreach ($db['file_foto'] as $f) if (($f['pegawai'] ?? '') === $u['nama']) { $punya = true; break; }
            if ($punya) return [409, ['error' => 'Pegawai punya riwayat pemesanan/pembayaran. Nonaktifkan saja akunnya.']];

            $info = ['id' => $u['id'], 'nama' => $u['nama'], 'email' => $u['email']];
            array_splice($db['users'], $i, 1);
            return [200, ['ok' => true]];
        }, ['users', 'pemesanan', 'file_foto']);
        AuditLog::ok($c, 'User', 'Hapus akun pegawai', $info);
        out($c, $body);
    }
}