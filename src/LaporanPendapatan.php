<?php
declare(strict_types=1);
require_once __DIR__ . '/V.php';
require_once __DIR__ . '/TransaksiApi.php';

/**
 * Data Laporan Pendapatan (GET /api/laporan/pendapatan).
 * Transaksi difilter berdasarkan tanggal VERIFIKASI pembayaran (WIB), bukan tanggal pemesanan.
 * Yang masuk laporan: pembayaran berstatus Lunas atau Ditolak (sudah diproses pegawai).
 * Pendapatan hanya dihitung dari yang Lunas.
 */
final class LaporanPendapatan
{
    public const MAKS_HARI = 366;
    private const STATUS = ['Lunas', 'Ditolak'];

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
        if ($status !== '' && $status !== 'semua' && !in_array($status, self::STATUS, true))
            return ['status' => 'Status tidak valid.'];
        return [];
    }

    /** [waktu ISO, nama pegawai] saat pembayaran diverifikasi/ditolak; null bila tidak diketahui. */
    private static function aksi(array $o): ?array
    {
        if (!empty($o['bayar_waktu'])) return [$o['bayar_waktu'], $o['bayar_pegawai'] ?: '-'];
        if (($o['bayar'] ?? '') === 'Lunas') {            // data lama: ambil dari riwayat
            if (is_string($o['history'] ?? null)) $o['history'] = json_decode($o['history'], true) ?: [];
            foreach ($o['history'] ?? [] as $h)
                if (($h['status'] ?? '') === 'Pembayaran Diverifikasi') return [$h['waktu'], $h['aktor'] ?? '-'];
            return [$o['dibuat'], '-'];
        }
        return null;
    }

    public static function data(array $db, string $dari, string $sampai, string $status, ?int $menunggu = null): array
    {
        $tz = new DateTimeZone('Asia/Jakarta');
        $tgl = fn(string $iso): string => (new DateTimeImmutable($iso))->setTimezone($tz)->format('Y-m-d');
        $semua = ($status === '' || $status === 'semua');

        $rows = [];
        foreach ($db['pemesanan'] as $o) {
            if (!in_array($o['bayar'] ?? '', self::STATUS, true)) continue;
            $a = self::aksi($o);
            if ($a === null) continue;
            $t = $tgl($a[0]);
            if ($t < $dari || $t > $sampai) continue;
            if (!$semua && $o['bayar'] !== $status) continue;
            $rows[] = [
                'id' => $o['id'], 'diverifikasi' => $a[0], 'kode' => $o['kode'], 'pelanggan' => $o['nama'],
                'layanan' => $o['layanan'], 'metode' => TransaksiApi::metodeOf($o),
                'verifikator' => $a[1], 'status' => $o['bayar'], 'jumlah' => (int) $o['total'],
            ];
        }
        usort($rows, fn($a, $b) => strtotime($a['diverifikasi']) <=> strtotime($b['diverifikasi']));

        $lunas = array_values(array_filter($rows, fn($r) => $r['status'] === 'Lunas'));
        $jumlah = array_column($lunas, 'jumlah');
        $total = array_sum($jumlah);
        $n = count($lunas);

        /* per metode (hanya Lunas) */
        $perMetode = [];
        foreach (['Langsung', 'Transfer'] as $m)
            $perMetode[] = ['metode' => $m, 'jumlah' => count(array_filter($lunas, fn($r) => $r['metode'] === $m))];

        /* per layanan (hanya Lunas): semua layanan + nama lama yang masih muncul */
        $nama = array_map(fn($l) => $l['nama'], $db['layanan']);
        foreach ($lunas as $r) if (!in_array($r['layanan'], $nama, true)) $nama[] = $r['layanan'];
        $perLayanan = array_map(fn($nm) => [
            'nama' => $nm, 'jumlah' => count(array_filter($lunas, fn($r) => $r['layanan'] === $nm)),
        ], $nama);

        /* per hari (hanya Lunas): total pendapatan */
        $hari = [];
        foreach ($lunas as $r) {
            $k = $tgl($r['diverifikasi']);
            $hari[$k] = ($hari[$k] ?? 0) + $r['jumlah'];
        }
        ksort($hari);
        $perHari = [];
        foreach ($hari as $k => $v) $perHari[] = ['tgl' => $k, 'total' => $v];

        return [
            'periode' => ['dari' => $dari, 'sampai' => $sampai, 'status' => $semua ? 'semua' : $status],
            'stats' => [
                'lunas' => $n,
                'menunggu_verifikasi' => $menunggu ?? count(array_filter($db['pemesanan'], fn($o) => ($o['bayar'] ?? '') === 'Menunggu Verifikasi')),
                'total_pendapatan' => $total,
                'rata_rata' => $n ? (int) round($total / $n) : 0,
                'terendah' => $n ? min($jumlah) : 0,
                'tertinggi' => $n ? max($jumlah) : 0,
            ],
            'per_metode' => $perMetode,
            'per_layanan' => $perLayanan,
            'per_hari' => $perHari,
            'data' => $rows,
        ];
    }

    public static function fromDatabase(string $dari, string $sampai, string $status): array
    {
        $tz = new DateTimeZone('Asia/Jakarta');
        $awal = new DateTimeImmutable($dari . ' 00:00:00', $tz);
        $akhir = (new DateTimeImmutable($sampai . ' 00:00:00', $tz))->modify('+1 day');
        $waktu = "COALESCE(NULLIF(bayar_waktu, '')::timestamptz, CASE WHEN bayar = 'Lunas' THEN fn_waktu_bayar(bayar_waktu, history, dibuat) END)";
        $where = [
            "bayar IN ('Lunas', 'Ditolak')",
            "$waktu >= CAST(:awal AS timestamptz)",
            "$waktu < CAST(:akhir AS timestamptz)",
        ];
        $params = [':awal' => $awal->format('c'), ':akhir' => $akhir->format('c')];
        if ($status !== '' && $status !== 'semua') {
            $where[] = 'bayar = :status';
            $params[':status'] = $status;
        }
        $records = Db::fetchRows(
            'SELECT id, bayar, bayar_waktu, bayar_pegawai, bukti_file, dibuat, kode, nama, layanan, metode, total,
                    CASE WHEN COALESCE(bayar_waktu, \'\') = \'\' AND bayar = \'Lunas\' THEN history ELSE \'[]\'::jsonb END AS history
             FROM pemesanan WHERE ' . implode(' AND ', $where),
            $params
        );
        $menunggu = (int) (Db::fetchRows("SELECT COUNT(*) AS jumlah FROM pemesanan WHERE bayar = 'Menunggu Verifikasi'")[0]['jumlah'] ?? 0);
        $db = ['pemesanan' => $records, 'layanan' => Db::read(['layanan'])['layanan']];
        return self::data($db, $dari, $sampai, $status, $menunggu);
    }
}