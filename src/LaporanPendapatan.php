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
        $perMetode = ['Langsung' => 0, 'Transfer' => 0];
        $namaLayanan = [];
        $namaTerlihat = [];
        $perLayanan = [];
        foreach ($db['layanan'] as $l) {
            $namaLayanan[] = $l['nama'];
            $namaTerlihat[$l['nama']] = true;
            $perLayanan[$l['nama']] ??= 0;
        }
        $hari = [];
        $nLunas = 0;
        $total = 0;
        $terendah = null;
        $tertinggi = 0;
        foreach ($db['pemesanan'] as $o) {
            if (!in_array($o['bayar'] ?? '', self::STATUS, true)) continue;
            $a = self::aksi($o);
            if ($a === null) continue;
            $t = $tgl($a[0]);
            if ($t < $dari || $t > $sampai) continue;
            if (!$semua && $o['bayar'] !== $status) continue;
            $metode = TransaksiApi::metodeOf($o);
            $row = [
                'id' => $o['id'], 'diverifikasi' => $a[0], 'kode' => $o['kode'], 'pelanggan' => $o['nama'],
                'layanan' => $o['layanan'], 'metode' => $metode,
                'verifikator' => $a[1], 'status' => $o['bayar'], 'jumlah' => (int) $o['total'],
            ];
            $rows[] = $row;
            if ($row['status'] !== 'Lunas') continue;

            $nLunas++;
            $total += $row['jumlah'];
            $terendah = $terendah === null ? $row['jumlah'] : min($terendah, $row['jumlah']);
            $tertinggi = max($tertinggi, $row['jumlah']);
            $perMetode[$metode] = ($perMetode[$metode] ?? 0) + 1;
            if (!isset($namaTerlihat[$row['layanan']])) {
                $namaLayanan[] = $row['layanan'];
                $namaTerlihat[$row['layanan']] = true;
            }
            $perLayanan[$row['layanan']] = ($perLayanan[$row['layanan']] ?? 0) + 1;
            $k = $tgl($row['diverifikasi']);
            $hari[$k] = ($hari[$k] ?? 0) + $row['jumlah'];
        }
        ksort($hari);
        $perHari = [];
        foreach ($hari as $k => $v) $perHari[] = ['tgl' => $k, 'total' => $v];

        $perMetodeRows = [];
        foreach ($perMetode as $m => $jumlah) $perMetodeRows[] = ['metode' => $m, 'jumlah' => $jumlah];
        $perLayananRows = [];
        foreach ($namaLayanan as $nm) $perLayananRows[] = ['nama' => $nm, 'jumlah' => $perLayanan[$nm] ?? 0];
        if ($menunggu === null) {
            $menunggu = 0;
            foreach ($db['pemesanan'] as $o) if (($o['bayar'] ?? '') === 'Menunggu Verifikasi') $menunggu++;
        }

        return [
            'periode' => ['dari' => $dari, 'sampai' => $sampai, 'status' => $semua ? 'semua' : $status],
            'stats' => [
                'lunas' => $nLunas,
                'menunggu_verifikasi' => $menunggu,
                'total_pendapatan' => $total,
                'rata_rata' => $nLunas ? (int) round($total / $nLunas) : 0,
                'terendah' => $terendah ?? 0,
                'tertinggi' => $tertinggi,
            ],
            'per_metode' => $perMetodeRows,
            'per_layanan' => $perLayananRows,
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
             FROM pemesanan WHERE ' . implode(' AND ', $where) . ' ORDER BY ' . $waktu . ' ASC',
            $params
        );
        $menunggu = (int) (Db::fetchRows("SELECT COUNT(*) AS jumlah FROM pemesanan WHERE bayar = 'Menunggu Verifikasi'")[0]['jumlah'] ?? 0);
        $db = ['pemesanan' => $records, 'layanan' => Db::fetchRows('SELECT nama FROM layanan ORDER BY dibuat ASC, id ASC')];
        return self::data($db, $dari, $sampai, $status, $menunggu);
    }
}