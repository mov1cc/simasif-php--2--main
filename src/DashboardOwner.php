<?php
declare(strict_types=1);
require_once __DIR__ . '/Auth.php';

/** Data ringkasan Dashboard Owner (GET /api/dashboard/owner?hari=12). */
final class DashboardOwner
{
    public const HARI_DEFAULT = 12;
    public const HARI_MAKS = 90;
    public const MAKS_RANK = 3;
    public const MAKS_AKTIVITAS = 3;

    public static function fromDatabase(array $user, int $hari): array
    {
        $hari = max(1, min(self::HARI_MAKS, $hari));
        $tz = new DateTimeZone('Asia/Jakarta');
        $now = new DateTimeImmutable('now', $tz);
        $dari = $now->modify('-' . ($hari - 1) . ' days')->format('Y-m-d');
        $sampai = $now->format('Y-m-d');
        $kemarin = $now->modify('-1 day')->format('Y-m-d');
        $awal = new DateTimeImmutable($dari . ' 00:00:00', $tz);
        $akhir = (new DateTimeImmutable($sampai . ' 00:00:00', $tz))->modify('+1 day');

        $row = Db::fetchRows(
            <<<'SQL'
            WITH params AS (
                SELECT CAST(:awal AS timestamptz) AS awal, CAST(:akhir AS timestamptz) AS akhir,
                       CAST(:dari AS date) AS dari, CAST(:sampai AS date) AS sampai
            ), periode AS (
                SELECT o.id, o.kode, o.layanan, o.pelanggan_id, o.status, o.bayar, o.total, o.dibuat, o.history
                FROM pemesanan o CROSS JOIN params p
                WHERE o.dibuat::timestamptz >= p.awal AND o.dibuat::timestamptz < p.akhir
            ), statistik AS (
                SELECT COUNT(*) AS total_pemesanan,
                       COUNT(*) FILTER (WHERE status = 'Terjadwal') AS terjadwal,
                       COUNT(DISTINCT pelanggan_id) AS pelanggan,
                       COUNT(DISTINCT pelanggan_id) FILTER (WHERE status <> 'Selesai') AS pelanggan_aktif
                FROM periode
            ), layanan AS (
                SELECT COALESCE(jsonb_agg(jsonb_build_object('nama', nama, 'n', n, 'total', total)
                           ORDER BY n DESC, total DESC), '[]'::jsonb) AS items
                FROM (
                    SELECT layanan AS nama, COUNT(*) AS n,
                           COALESCE(SUM(total) FILTER (WHERE bayar = 'Lunas'), 0) AS total
                    FROM periode GROUP BY layanan
                ) q
            ), riwayat_periode AS (
                SELECT o.id, o.dibuat, h.event, h.ord
                FROM periode o
                CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o.history, '[]'::jsonb)) WITH ORDINALITY AS h(event, ord)
            ), pegawai AS (
                SELECT event->>'aktor' AS nama, id, dibuat, ord
                FROM riwayat_periode
                WHERE COALESCE(event->>'aktor', '') <> '' AND event->>'aktor' <> 'Pelanggan/Sistem'
            ), jumlah_pegawai AS (
                SELECT nama, COUNT(DISTINCT id) AS jumlah FROM pegawai GROUP BY nama
            ), pegawai_pertama AS (
                SELECT DISTINCT ON (nama) nama, dibuat, id, ord
                FROM pegawai ORDER BY nama, dibuat::timestamptz ASC, id ASC, ord ASC
            ), teratas AS (
                SELECT j.nama, j.jumlah
                FROM jumlah_pegawai j JOIN pegawai_pertama p USING (nama)
                ORDER BY j.jumlah DESC, p.dibuat::timestamptz ASC, p.id ASC, p.ord ASC
                LIMIT 1
            ), events AS (
                SELECT o.id, o.kode, o.dibuat, h.event, h.ord,
                       (h.event->>'waktu')::timestamptz AS waktu
                FROM pemesanan o
                CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o.history, '[]'::jsonb)) WITH ORDINALITY AS h(event, ord)
            ), aktivitas AS (
                SELECT COALESCE(jsonb_agg(jsonb_build_object(
                           'kode', kode, 'status', event->>'status', 'waktu', event->>'waktu',
                           'oleh', CASE WHEN event->>'aktor' = 'Pelanggan/Sistem' THEN 'Pelanggan / sistem'
                                        ELSE COALESCE(event->>'aktor', '-') || ' / Pegawai' END
                       ) ORDER BY waktu DESC, dibuat::timestamptz DESC, id DESC, ord DESC), '[]'::jsonb) AS items
                FROM (
                    SELECT id, kode, dibuat, event, ord, waktu FROM events
                    ORDER BY waktu DESC, dibuat::timestamptz DESC, id DESC, ord DESC LIMIT 3
                ) q
            ), pendapatan AS (
                SELECT COALESCE(SUM(v.total), 0) AS total,
                       COALESCE(jsonb_agg(jsonb_build_object('tgl', v.tgl::text, 'total', v.total)
                           ORDER BY v.tgl), '[]'::jsonb) AS harian
                FROM v_pendapatan_harian v CROSS JOIN params p
                WHERE v.tgl BETWEEN p.dari AND p.sampai
            )
            SELECT s.total_pemesanan, s.terjadwal, s.pelanggan, s.pelanggan_aktif,
                   (SELECT COUNT(*) FROM users WHERE role = 'pegawai' AND aktif = TRUE) AS jumlah_pegawai,
                   l.items AS layanan, (SELECT nama FROM teratas) AS pegawai_teratas,
                   (SELECT jumlah FROM teratas) AS jumlah_teratas,
                   a.items AS aktivitas, p.total AS pendapatan, p.harian AS pendapatan_harian
            FROM statistik s CROSS JOIN layanan l CROSS JOIN aktivitas a CROSS JOIN pendapatan p
            SQL,
            [':awal' => $awal->format('c'), ':akhir' => $akhir->format('c'), ':dari' => $dari, ':sampai' => $sampai]
        )[0];

        $decode = static function (mixed $value): array {
            if (is_array($value)) return $value;
            if (!is_string($value)) return [];
            $decoded = json_decode($value, true);
            return is_array($decoded) ? $decoded : [];
        };

        $perHari = [];
        for ($d = $hari - 1; $d >= 0; $d--) $perHari[$now->modify("-$d days")->format('Y-m-d')] = 0;
        foreach ($decode($row['pendapatan_harian']) as $item) {
            if (array_key_exists($item['tgl'], $perHari)) $perHari[$item['tgl']] = (int) $item['total'];
        }
        $grafik = [];
        foreach ($perHari as $tanggal => $total) $grafik[] = ['tgl' => $tanggal, 'total' => $total];

        $hi = $perHari[$sampai] ?? 0;
        $km = $perHari[$kemarin] ?? 0;
        $layanan = $decode($row['layanan']);
        foreach ($layanan as &$item) {
            $item['n'] = (int) $item['n'];
            $item['total'] = (int) $item['total'];
        }
        unset($item);

        return [
            'user' => Auth::publicUser($user),
            'periode' => ['dari' => $dari, 'sampai' => $sampai, 'hari' => $hari],
            'stats' => [
                'total_pemesanan' => (int) $row['total_pemesanan'],
                'terjadwal' => (int) $row['terjadwal'],
                'pelanggan' => (int) $row['pelanggan'],
                'pelanggan_aktif' => (int) $row['pelanggan_aktif'],
                'pendapatan' => (int) $row['pendapatan'],
                'pendapatan_hari_ini' => $hi,
                'pendapatan_kemarin' => $km,
                'banding_kemarin_persen' => $hari >= 2 && $km > 0 ? (int) round(($hi - $km) / $km * 100) : null,
                'pegawai_teratas' => $row['pegawai_teratas'] !== null
                    ? ['nama' => $row['pegawai_teratas'], 'jumlah' => (int) $row['jumlah_teratas']] : null,
                'jumlah_pegawai' => (int) $row['jumlah_pegawai'],
            ],
            'grafik' => $grafik,
            'layanan' => $layanan,
            'peringkat' => array_slice($layanan, 0, self::MAKS_RANK),
            'aktivitas' => $decode($row['aktivitas']),
        ];
    }

    public static function data(array $db, array $user, int $hari): array
    {
        $hari = max(1, min(self::HARI_MAKS, $hari));
        $tz = new DateTimeZone('Asia/Jakarta');
        $now = new DateTimeImmutable('now', $tz);
        $tgl = fn(string $iso): string => (new DateTimeImmutable($iso))->setTimezone($tz)->format('Y-m-d');

        $dari = $now->modify('-' . ($hari - 1) . ' days')->format('Y-m-d');
        $sampai = $now->format('Y-m-d');
        $hariIni = $sampai;
        $kemarin = $now->modify('-1 day')->format('Y-m-d');

        /* kerangka pendapatan per hari (hari tanpa transaksi = 0) */
        $perHari = [];
        for ($d = $hari - 1; $d >= 0; $d--) $perHari[$now->modify("-$d days")->format('Y-m-d')] = 0;

        $dalam = [];          // pemesanan DIBUAT dalam rentang
        $pendapatan = 0;      // pembayaran LUNAS yang diverifikasi dalam rentang
        foreach ($db['pemesanan'] as $o) {
        $td = $tgl($o['dibuat']);
        if ($td >= $dari && $td <= $sampai) $dalam[] = $o;
        }

        try {
    $st = Db::pdo()->prepare('SELECT tgl::text AS tgl, total FROM v_pendapatan_harian
                              WHERE tgl BETWEEN CAST(:a AS date) AND CAST(:b AS date)');
    $st->execute([':a' => $dari, ':b' => $sampai]);
    foreach ($st as $r) {
        if (isset($perHari[$r['tgl']])) { $perHari[$r['tgl']] += (int) $r['total']; $pendapatan += (int) $r['total']; }
    }
} catch (\Throwable $e) {            // view belum ada: hitung langsung dari data pemesanan
    error_log('v_pendapatan_harian gagal: ' . $e->getMessage());
    foreach ($db['pemesanan'] as $o) {
        if (($o['bayar'] ?? '') !== 'Lunas') continue;
        $k = $tgl((string) ($o['bayar_waktu'] ?: $o['dibuat']));
        if (isset($perHari[$k])) { $perHari[$k] += (int) $o['total']; $pendapatan += (int) $o['total']; }
    }
}

        /* ---- statistik ---- */
        $pelanggan = []; $aktif = [];
        foreach ($dalam as $o) {
            $pelanggan[$o['pelanggan_id']] = true;
            if ($o['status'] !== 'Selesai') $aktif[$o['pelanggan_id']] = true;
        }

        // pegawai penangan terbanyak = jumlah pemesanan berbeda yang pernah diubah pegawai tsb
        $tangani = [];
        foreach ($dalam as $o)
            foreach ($o['history'] ?? [] as $h) {
                $a = (string) ($h['aktor'] ?? '');
                if ($a !== '' && $a !== 'Pelanggan/Sistem') $tangani[$a][$o['id']] = true;
            }
        $top = null; $topN = 0;
        foreach ($tangani as $nama => $ids) if (count($ids) > $topN) { $top = $nama; $topN = count($ids); }

        $jmlPegawai = count(array_filter($db['users'], fn($u) => $u['role'] === 'pegawai' && !empty($u['aktif'])));

        $hi = $perHari[$hariIni] ?? 0;
        $km = $perHari[$kemarin] ?? 0;
        $banding = $hari >= 2 && $km > 0 ? (int) round(($hi - $km) / $km * 100) : null;   // null = tidak ada pembanding

        $stats = [
            'total_pemesanan' => count($dalam),
            'terjadwal' => count(array_filter($dalam, fn($o) => $o['status'] === 'Terjadwal')),
            'pelanggan' => count($pelanggan),
            'pelanggan_aktif' => count($aktif),
            'pendapatan' => $pendapatan,
            'pendapatan_hari_ini' => $hi,
            'pendapatan_kemarin' => $km,
            'banding_kemarin_persen' => $banding,
            'pegawai_teratas' => $top ? ['nama' => $top, 'jumlah' => $topN] : null,
            'jumlah_pegawai' => $jmlPegawai,
        ];

        /* ---- grafik pendapatan per hari ---- */
        $grafik = [];
        foreach ($perHari as $k => $v) $grafik[] = ['tgl' => $k, 'total' => $v];

        /* ---- komposisi & peringkat layanan ---- */
        $lay = [];
        foreach ($dalam as $o) {
            $n = $o['layanan'];
            $lay[$n] ??= ['nama' => $n, 'n' => 0, 'total' => 0];
            $lay[$n]['n']++;
            if (($o['bayar'] ?? '') === 'Lunas') $lay[$n]['total'] += (int) $o['total'];
        }
        $lay = array_values($lay);
        usort($lay, fn($a, $b) => [$b['n'], $b['total']] <=> [$a['n'], $a['total']]);

        /* ---- aktivitas operasional terbaru ---- */
        $akt = []; $seq = 0;
        foreach ($db['pemesanan'] as $o)
            foreach ($o['history'] ?? [] as $h)
                $akt[] = ['kode' => $o['kode'], 'status' => $h['status'], 'waktu' => $h['waktu'], 'seq' => $seq++,
                    'oleh' => ($h['aktor'] ?? '') === 'Pelanggan/Sistem' ? 'Pelanggan / sistem' : (($h['aktor'] ?? '-') . ' / Pegawai')];
        usort($akt, fn($a, $b) => [strtotime($b['waktu']), $b['seq']] <=> [strtotime($a['waktu']), $a['seq']]);
        $akt = array_map(fn($a) => array_diff_key($a, ['seq' => 1]), array_slice($akt, 0, self::MAKS_AKTIVITAS));

        return [
            'user' => Auth::publicUser($user),
            'periode' => ['dari' => $dari, 'sampai' => $sampai, 'hari' => $hari],
            'stats' => $stats,
            'grafik' => $grafik,
            'layanan' => $lay,
            'peringkat' => array_slice($lay, 0, self::MAKS_RANK),
            'aktivitas' => $akt,
        ];
    }
}