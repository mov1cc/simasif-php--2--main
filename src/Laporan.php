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
        /* per layanan: semua layanan yang ada + nama lama yang masih muncul di pemesanan */
        $nama = [];
        $namaTerlihat = [];
        $perLayanan = [];
        foreach ($db['layanan'] as $l) {
            $nama[] = $l['nama'];
            $namaTerlihat[$l['nama']] = true;
            $perLayanan[$l['nama']] ??= 0;
        }
        $perStatus = array_fill_keys(ValidatePemesanan::FLOW, 0);
        $stats = ['periode_ini' => 0, 'total_tagihan' => 0, 'lunas' => 0, 'selesai' => 0, 'terjadwal' => 0];
        foreach ($rows as $r) {
            $stats['periode_ini']++;
            $stats['total_tagihan'] += $r['total'];
            if ($r['bayar'] === 'Lunas') $stats['lunas']++;
            if ($r['status'] === 'Selesai') $stats['selesai']++;
            if ($r['status'] === 'Terjadwal') $stats['terjadwal']++;
            if (isset($perStatus[$r['status']])) $perStatus[$r['status']]++;
            if (!isset($namaTerlihat[$r['layanan']])) {
                $nama[] = $r['layanan'];
                $namaTerlihat[$r['layanan']] = true;
            }
            $perLayanan[$r['layanan']] = ($perLayanan[$r['layanan']] ?? 0) + 1;
        }

        $statusRows = [];
        foreach (ValidatePemesanan::FLOW as $s) $statusRows[] = ['status' => $s, 'jumlah' => $perStatus[$s]];
        $layananRows = [];
        foreach ($nama as $nm) $layananRows[] = ['nama' => $nm, 'jumlah' => $perLayanan[$nm] ?? 0];

        return [
            'periode' => ['dari' => $dari, 'sampai' => $sampai, 'status' => $semuaStatus ? 'semua' : $status],
            'stats' => [
                'periode_ini' => $stats['periode_ini'],
                'total_semua' => $totalSemua ?? count($db['pemesanan']),
                'total_tagihan' => $stats['total_tagihan'],
                'lunas' => $stats['lunas'],
                'selesai' => $stats['selesai'],
                'terjadwal' => $stats['terjadwal'],
            ],
            'per_status' => $statusRows,
            'per_layanan' => $layananRows,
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
                . implode(' AND ', $where) . ' ORDER BY jadwal::timestamptz ASC, id ASC',
            $params
        );
        $total = (int) (Db::fetchRows('SELECT COUNT(*) AS jumlah FROM pemesanan')[0]['jumlah'] ?? 0);
        $db = ['pemesanan' => $rows, 'layanan' => Db::fetchRows('SELECT nama FROM layanan ORDER BY dibuat ASC, id ASC')];
        return self::pemesanan($db, $dari, $sampai, $status, $total);
    }
}