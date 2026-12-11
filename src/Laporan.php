<?php
declare(strict_types=1);
require_once __DIR__ . '/ValidatePemesanan.php';

/** Data Laporan Pemesanan (GET /api/laporan/pemesanan). Pemesanan difilter berdasarkan tanggal JADWAL (WIB). */
final class Laporan
{
    public const MAKS_HARI = 366;

    /** Mengembalikan array error (kosong = valid). */
    public static function validate(string $dari, string $sampai, string $status): array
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
        if ($status !== '' && $status !== 'semua' && !in_array($status, ValidatePemesanan::FLOW, true))
            return ['status' => 'Status tidak valid.'];
        return [];
    }

    public static function pemesanan(array $db, string $dari, string $sampai, string $status, ?int $totalSemua = null): array
    {
        $tz = new DateTimeZone('Asia/Jakarta');
        $tgl = fn(string $iso): string => (new DateTimeImmutable($iso))->setTimezone($tz)->format('Y-m-d');
        $semuaStatus = ($status === '' || $status === 'semua');

        $rows = [];
        foreach ($db['pemesanan'] as $o) {
            if (empty($o['jadwal'])) continue;
            $t = $tgl($o['jadwal']);
            if ($t < $dari || $t > $sampai) continue;
            if (!$semuaStatus && $o['status'] !== $status) continue;
            $rows[] = [
                'id' => $o['id'], 'dibuat' => $o['dibuat'], 'kode' => $o['kode'], 'pelanggan' => $o['nama'],
                'layanan' => $o['layanan'], 'jadwal' => $o['jadwal'], 'status' => $o['status'],
                'bayar' => $o['bayar'], 'total' => (int) $o['total'],
            ];
        }
        usort($rows, fn($a, $b) => strtotime($a['jadwal']) <=> strtotime($b['jadwal']));

        $n = fn(callable $f): int => count(array_filter($rows, $f));

        /* per status (urutan alur) */
        $perStatus = [];
        foreach (ValidatePemesanan::FLOW as $s)
            $perStatus[] = ['status' => $s, 'jumlah' => $n(fn($r) => $r['status'] === $s)];

        /* per layanan: semua layanan yang ada + nama lama yang masih muncul di pemesanan */
        $nama = array_map(fn($l) => $l['nama'], $db['layanan']);
        foreach ($rows as $r) if (!in_array($r['layanan'], $nama, true)) $nama[] = $r['layanan'];
        $perLayanan = array_map(fn($nm) => ['nama' => $nm, 'jumlah' => $n(fn($r) => $r['layanan'] === $nm)], $nama);

        return [
            'periode' => ['dari' => $dari, 'sampai' => $sampai, 'status' => $semuaStatus ? 'semua' : $status],
            'stats' => [
                'periode_ini' => count($rows),
                'total_semua' => $totalSemua ?? count($db['pemesanan']),
                'total_tagihan' => array_sum(array_column($rows, 'total')),
                'lunas' => $n(fn($r) => $r['bayar'] === 'Lunas'),
                'selesai' => $n(fn($r) => $r['status'] === 'Selesai'),
                'terjadwal' => $n(fn($r) => $r['status'] === 'Terjadwal'),
            ],
            'per_status' => $perStatus,
            'per_layanan' => $perLayanan,
            'data' => $rows,
        ];
    }

    public static function fromDatabase(string $dari, string $sampai, string $status): array
    {
        $tz = new DateTimeZone('Asia/Jakarta');
        $awal = new DateTimeImmutable($dari . ' 00:00:00', $tz);
        $akhir = (new DateTimeImmutable($sampai . ' 00:00:00', $tz))->modify('+1 day');
        $where = [
            'jadwal IS NOT NULL',
            'jadwal::timestamptz >= CAST(:awal AS timestamptz)',
            'jadwal::timestamptz < CAST(:akhir AS timestamptz)',
        ];
        $params = [':awal' => $awal->format('c'), ':akhir' => $akhir->format('c')];
        if ($status !== '' && $status !== 'semua') {
            $where[] = 'status = :status';
            $params[':status'] = $status;
        }
        $rows = Db::fetchRows(
            'SELECT id, dibuat, kode, nama, layanan, jadwal, status, bayar, total FROM pemesanan WHERE '
                . implode(' AND ', $where),
            $params
        );
        $total = (int) (Db::fetchRows('SELECT COUNT(*) AS jumlah FROM pemesanan')[0]['jumlah'] ?? 0);
        $db = ['pemesanan' => $rows, 'layanan' => Db::read(['layanan'])['layanan']];
        return self::pemesanan($db, $dari, $sampai, $status, $total);
    }
}