<?php
declare(strict_types=1);
require_once __DIR__ . '/Db.php';
require_once __DIR__ . '/V.php';

/**
 * Audit log aktivitas pengguna internal (append-only).
 *   AuditLog::record(...)  catat aktivitas (tidak pernah melempar error)
 *   AuditLog::ok(...)      catat hanya bila status HTTP < 400
 *   AuditLog::query(...)   baca untuk GET /api/audit-log
 */
final class AuditLog
{
    public const MODUL = ['Auth', 'Workflow', 'Pembayaran', 'User', 'Layanan', 'Pelanggan'];
    public const PER_HALAMAN = 10;
    public const MAKS_HARI = 366;
    private const RAHASIA = ['password', 'password_hash', 'pw', 'token'];
    private const MAKS_DETAIL = 8000;   // byte JSON

    /* ---------- tulis ---------- */

    /** Catat hanya jika operasi berhasil. */
    public static function ok(int $code, string $modul, string $aktivitas, ?array $detail = null, ?array $user = null): void
    {
        if ($code < 400) self::record($modul, $aktivitas, $detail, $user);
    }

    /**
     * @param array|null $user  ['id','nama','role']; null = ambil dari sesi login saat ini
     */
    public static function record(string $modul, string $aktivitas, ?array $detail = null, ?array $user = null): void
    {
        try {
            if ($user === null && PHP_SAPI !== 'cli' && class_exists('Auth', false))
                $user = Auth::user(Db::read());

            $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
            $ip = filter_var($ip, FILTER_VALIDATE_IP) ? $ip : '-';

            $json = null;
            if ($detail !== null) {
                $json = json_encode(self::bersihkan($detail), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                if ($json === false || strlen($json) > self::MAKS_DETAIL) $json = '{"dipotong":true}';
            }

            $st = Db::pdo()->prepare(
                'INSERT INTO audit_log (user_id, user_nama, role, modul, aktivitas, detail, ip)
                 VALUES (:uid, :nama, :role, :modul, :akt, :detail::jsonb, :ip)'
            );
            $st->execute([
                ':uid' => $user['id'] ?? null,
                ':nama' => (string) ($user['nama'] ?? '-'),
                ':role' => (string) ($user['role'] ?? '-'),
                ':modul' => $modul,
                ':akt' => mb_substr($aktivitas, 0, 200, 'UTF-8'),
                ':detail' => $json,
                ':ip' => $ip,
            ]);
        } catch (\Throwable $e) {
            error_log('AuditLog gagal: ' . $e->getMessage());   // jangan ganggu request utama
        }
    }

    /** Selisih field penting: ['field' => ['dari' => .., 'ke' => ..]]; null bila tidak ada perubahan. */
    public static function diff(?array $lama, ?array $baru, array $fields): ?array
    {
        if (!$lama || !$baru) return null;
        $out = [];
        foreach ($fields as $f)
            if (($lama[$f] ?? null) != ($baru[$f] ?? null)) $out[$f] = ['dari' => $lama[$f] ?? null, 'ke' => $baru[$f] ?? null];
        return $out ?: null;
    }

    private static function bersihkan(array $a): array
    {
        foreach ($a as $k => $v) {
            if (is_string($k) && in_array(strtolower($k), self::RAHASIA, true)) { unset($a[$k]); continue; }
            if (is_array($v)) $a[$k] = self::bersihkan($v);
        }
        return $a;
    }

    /* ---------- baca ---------- */

    /** Mengembalikan array error (kosong = valid). */
    public static function validate(string $dari, string $sampai, string $modul): array
    {
        $e = [];
        foreach (['dari' => $dari, 'sampai' => $sampai] as $k => $v) {
            if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1]))
                $e[$k] = "Parameter $k wajib berformat YYYY-MM-DD yang valid.";
        }
        if ($e) return $e;
        if ($dari > $sampai) return ['sampai' => 'Tanggal akhir tidak boleh sebelum tanggal awal.'];
        if ((new DateTimeImmutable($dari))->diff(new DateTimeImmutable($sampai))->days > self::MAKS_HARI)
            return ['sampai' => 'Rentang maksimal ' . self::MAKS_HARI . ' hari.'];
        if ($modul !== '' && $modul !== 'semua' && !in_array($modul, self::MODUL, true))
            return ['modul' => 'Modul tidak valid.'];
        return [];
    }

    public static function query(string $dari, string $sampai, string $modul, string $pengguna, int $halaman): array
    {
        $pdo = Db::pdo();
        $awal = $dari . ' 00:00:00+07';                                                        // WIB
        $akhir = (new DateTimeImmutable($sampai))->modify('+1 day')->format('Y-m-d') . ' 00:00:00+07';

        $where = ['waktu >= :a::timestamptz', 'waktu < :b::timestamptz'];
        $p = [':a' => $awal, ':b' => $akhir];
        if ($modul !== '' && $modul !== 'semua') { $where[] = 'modul = :m'; $p[':m'] = $modul; }
        if ($pengguna !== '' && $pengguna !== 'semua') { $where[] = 'user_nama = :u'; $p[':u'] = $pengguna; }
        $w = implode(' AND ', $where);

        $st = $pdo->prepare("SELECT COUNT(*) FROM audit_log WHERE $w");
        $st->execute($p);
        $total = (int) $st->fetchColumn();

        $per = self::PER_HALAMAN;
        $pages = max(1, (int) ceil($total / $per));
        $halaman = min(max($halaman, 1), $pages);
        $off = ($halaman - 1) * $per;

        $st = $pdo->prepare(
            "SELECT id, to_char(waktu AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD\"T\"HH24:MI:SS\"+07:00\"') AS waktu,
                    user_nama, role, modul, aktivitas, detail, ip
             FROM audit_log WHERE $w ORDER BY waktu DESC, id DESC LIMIT $per OFFSET $off"
        );
        $st->execute($p);

        $rows = [];
        foreach ($st->fetchAll() as $r) {
            $rows[] = [
                'id' => (string) $r['id'], 'waktu' => $r['waktu'], 'user' => $r['user_nama'],
                'role' => ucfirst((string) $r['role']), 'modul' => $r['modul'], 'aktivitas' => $r['aktivitas'],
                'detail' => $r['detail'] !== null ? json_decode($r['detail'], true) : null, 'ip' => $r['ip'],
            ];
        }
        return ['data' => $rows, 'total' => $total, 'halaman' => $halaman, 'halaman_total' => $pages, 'per' => $per];
    }
}