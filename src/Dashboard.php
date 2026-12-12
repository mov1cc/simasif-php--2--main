<?php
declare(strict_types=1);
require_once __DIR__ . '/ValidatePemesanan.php';
require_once __DIR__ . '/TransaksiApi.php';

/** Data ringkasan untuk halaman Dashboard (GET /api/dashboard). */
final class Dashboard
{
    public const HARI_HEATMAP = 85;   // 17 kolom x 5 baris
    public const MAKS_JADWAL = 2;
    public const MAKS_TERBARU = 4;
    public const MAKS_VERIF = 4;
    public const MAKS_AKTIVITAS = 4;

    public static function fromDatabase(array $user): array
    {
        $tz = new DateTimeZone('Asia/Jakarta');
        $now = new DateTimeImmutable('now', $tz);
        $today = $now->format('Y-m-d');
        $from = $now->modify('-' . (self::HARI_HEATMAP - 1) . ' days')->format('Y-m-d');

        $row = Db::fetchRows(
            <<<'SQL'
            WITH params AS (
                SELECT CAST(:today AS date) AS today, CAST(:from_date AS date) AS from_date, :actor AS actor
            ), stats AS (
                SELECT COUNT(*) AS total,
                       COUNT(*) FILTER (WHERE o.status = 'Terjadwal') AS terjadwal_total,
                       COUNT(*) FILTER (WHERE o.status = 'Terjadwal' AND
                           (COALESCE(NULLIF(o.jadwal, ''), o.dibuat)::timestamptz AT TIME ZONE 'Asia/Jakarta')::date = p.today) AS terjadwal_hari_ini,
                       COUNT(*) FILTER (WHERE (o.dibuat::timestamptz AT TIME ZONE 'Asia/Jakarta')::date = p.today) AS baru_hari_ini,
                       COUNT(*) FILTER (WHERE o.status IN ('Sesi Foto', 'Proses Editing')) AS berjalan,
                       COUNT(*) FILTER (WHERE o.status = 'Hasil Siap') AS hasil_siap
                FROM pemesanan o CROSS JOIN params p
            ), jadwal AS (
                SELECT COALESCE(jsonb_agg(jsonb_build_object(
                           'id', id, 'kode', kode, 'nama', nama, 'layanan', layanan, 'jadwal', jadwal, 'status', status
                       ) ORDER BY sort_key ASC, id ASC), '[]'::jsonb) AS items
                FROM (
                    SELECT o.id, o.kode, o.nama, o.layanan, o.jadwal, o.status,
                           COALESCE(NULLIF(o.jadwal, '')::timestamptz, to_timestamp(0)) AS sort_key
                    FROM pemesanan o
                    LEFT JOIN layanan l ON l.id = o.layanan_id
                    CROSS JOIN params p
                    WHERE o.status <> 'Selesai'
                      AND (COALESCE(NULLIF(o.jadwal, ''), o.dibuat)::timestamptz AT TIME ZONE 'Asia/Jakarta')::date = p.today
                      AND COALESCE(l.kebutuhan_jadwal, TRUE)
                    ORDER BY sort_key ASC, o.id ASC
                    LIMIT 2
                ) q
            ), terbaru AS (
                SELECT COALESCE(jsonb_agg(jsonb_build_object(
                           'id', id, 'kode', kode, 'nama', nama, 'layanan', layanan, 'dibuat', dibuat
                       ) ORDER BY dibuat::timestamptz DESC, id DESC), '[]'::jsonb) AS items
                FROM (
                    SELECT id, kode, nama, layanan, dibuat FROM pemesanan
                        ORDER BY dibuat::timestamptz DESC, id ASC LIMIT 4
                ) q
            ), verifikasi AS (
                SELECT (SELECT COUNT(*) FROM pemesanan WHERE bayar = 'Menunggu Verifikasi') AS total,
                       COALESCE((
                           SELECT jsonb_agg(jsonb_build_object(
                               'id', id, 'kode', kode, 'nama', nama, 'metode',
                               CASE WHEN metode IN ('Transfer', 'Langsung') THEN metode
                                    WHEN COALESCE(bukti_file, '') = '' AND bayar = 'Lunas' THEN 'Langsung'
                                    ELSE 'Transfer' END
                           ) ORDER BY dibuat::timestamptz ASC, id ASC)
                           FROM (
                               SELECT id, kode, nama, metode, bukti_file, bayar, dibuat
                               FROM pemesanan WHERE bayar = 'Menunggu Verifikasi'
                               ORDER BY dibuat::timestamptz ASC, id ASC LIMIT 4
                           ) q
                       ), '[]'::jsonb) AS items
            ), events AS (
                SELECT o.id, o.kode, o.pelanggan_id, o.dibuat, h.event, h.ord,
                       (h.event->>'waktu')::timestamptz AS waktu
                FROM pemesanan o
                CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o.history, '[]'::jsonb)) WITH ORDINALITY AS h(event, ord)
            ), heat_counts AS (
                SELECT (e.waktu AT TIME ZONE 'Asia/Jakarta')::date AS hari,
                       COUNT(DISTINCT e.pelanggan_id) AS jumlah
                FROM events e CROSS JOIN params p
                WHERE e.event->>'aktor' = p.actor
                  AND (e.waktu AT TIME ZONE 'Asia/Jakarta')::date BETWEEN p.from_date AND p.today
                GROUP BY 1
            ), heatmap AS (
                SELECT COALESCE(jsonb_agg(jsonb_build_object(
                           'tgl', to_char(days.hari, 'YYYY-MM-DD'), 'jumlah', COALESCE(h.jumlah, 0)
                       ) ORDER BY days.hari), '[]'::jsonb) AS items
                FROM params p
                CROSS JOIN LATERAL generate_series(p.from_date, p.today, INTERVAL '1 day') AS days(hari)
                LEFT JOIN heat_counts h ON h.hari = days.hari
            ), unik AS (
                SELECT COUNT(DISTINCT e.pelanggan_id) AS jumlah
                FROM events e CROSS JOIN params p
                WHERE e.event->>'aktor' = p.actor
                  AND (e.waktu AT TIME ZONE 'Asia/Jakarta')::date BETWEEN p.from_date AND p.today
            ), aktivitas AS (
                SELECT COALESCE(jsonb_agg(jsonb_build_object(
                           'kode', kode, 'status', event->>'status', 'waktu', event->>'waktu',
                           'oleh', CASE WHEN event->>'aktor' = 'Pelanggan/Sistem' THEN 'Pelanggan / sistem'
                                        ELSE COALESCE(event->>'aktor', '-') || ' / Pegawai' END
                       ) ORDER BY waktu DESC, dibuat::timestamptz DESC, id DESC, ord DESC), '[]'::jsonb) AS items
                FROM (
                    SELECT id, kode, dibuat, event, ord, waktu
                    FROM events ORDER BY waktu DESC, dibuat::timestamptz DESC, id DESC, ord DESC LIMIT 4
                ) q
            )
            SELECT s.total, s.terjadwal_total, s.terjadwal_hari_ini, s.baru_hari_ini, s.berjalan, s.hasil_siap,
                   j.items AS jadwal, t.items AS terbaru, v.total AS verifikasi_total, v.items AS verifikasi,
                   h.items AS heatmap, u.jumlah AS pelanggan_unik, a.items AS aktivitas
            FROM stats s CROSS JOIN jadwal j CROSS JOIN terbaru t CROSS JOIN verifikasi v
            CROSS JOIN heatmap h CROSS JOIN unik u CROSS JOIN aktivitas a
            SQL,
            [':today' => $today, ':from_date' => $from, ':actor' => $user['nama']]
        )[0];

        $decode = static function (mixed $value): array {
            if (is_array($value)) return $value;
            if (!is_string($value)) return [];
            $decoded = json_decode($value, true);
            return is_array($decoded) ? $decoded : [];
        };

        return [
            'user' => Auth::publicUser($user),
            'stats' => [
                'total' => (int) $row['total'],
                'terjadwal_total' => (int) $row['terjadwal_total'],
                'terjadwal_hari_ini' => (int) $row['terjadwal_hari_ini'],
                'baru_hari_ini' => (int) $row['baru_hari_ini'],
                'berjalan' => (int) $row['berjalan'],
                'hasil_siap' => (int) $row['hasil_siap'],
            ],
            'jadwal_hari_ini' => $decode($row['jadwal']),
            'heatmap' => ['hari' => $decode($row['heatmap']), 'pelanggan_unik' => (int) $row['pelanggan_unik']],
            'terbaru' => $decode($row['terbaru']),
            'verifikasi' => ['total' => (int) $row['verifikasi_total'], 'items' => $decode($row['verifikasi'])],
            'aktivitas' => $decode($row['aktivitas']),
        ];
    }

    public static function data(array $db, array $user): array
    {
        $tz = new DateTimeZone('Asia/Jakarta');
        $now = new DateTimeImmutable('now', $tz);
        $today = $now->format('Y-m-d');
        $tgl = fn(string $iso): string => (new DateTimeImmutable($iso))->setTimezone($tz)->format('Y-m-d');

        $rows = $db['pemesanan'];
        $lay = [];
        foreach ($db['layanan'] as $l) $lay[$l['id']] = $l;

        /* ---- statistik ---- */
        $n = fn(callable $f): int => count(array_filter($rows, $f));
        $stats = [
            'total' => count($rows),
            'terjadwal_total' => $n(fn($o) => $o['status'] === 'Terjadwal'),
            'terjadwal_hari_ini' => $n(fn($o) => $o['status'] === 'Terjadwal' && $tgl((string) ($o['jadwal'] ?? $o['dibuat'])) === $today),
            'baru_hari_ini' => $n(fn($o) => $tgl($o['dibuat']) === $today),
            'berjalan' => $n(fn($o) => in_array($o['status'], ['Sesi Foto', 'Proses Editing'], true)),
            'hasil_siap' => $n(fn($o) => $o['status'] === 'Hasil Siap'),
        ];

        /* ---- jadwal hari ini (layanan yang butuh jadwal, belum selesai, paling awal dulu) ---- */
        $jadwal = array_values(array_filter($rows, function ($o) use ($tgl, $today, $lay) {
            $l = $lay[$o['layanan_id']] ?? null;
            return $o['status'] !== 'Selesai' && $tgl((string) ($o['jadwal'] ?? $o['dibuat'])) === $today && (!$l || $l['kebutuhan_jadwal']);
        }));
        usort($jadwal, fn($a, $b) => strtotime($a['jadwal']) <=> strtotime($b['jadwal']));
        $jadwal = array_map(fn($o) => array_intersect_key($o, array_flip(['id', 'kode', 'nama', 'layanan', 'jadwal', 'status'])),
            array_slice($jadwal, 0, self::MAKS_JADWAL));

        /* ---- heatmap: pelanggan berbeda yang ditangani pegawai login per hari ---- */
        $perHari = [];
        foreach ($rows as $o)
            foreach ($o['history'] ?? [] as $h)
                if (($h['aktor'] ?? '') === $user['nama']) $perHari[$tgl($h['waktu'])][$o['pelanggan_id']] = true;

        $hari = []; $unik = [];
        for ($d = self::HARI_HEATMAP - 1; $d >= 0; $d--) {
            $k = $now->modify("-$d days")->format('Y-m-d');
            $ids = array_keys($perHari[$k] ?? []);
            foreach ($ids as $id) $unik[$id] = true;
            $hari[] = ['tgl' => $k, 'jumlah' => count($ids)];
        }

        /* ---- pemesanan terbaru ---- */
        $baru = $rows;
        usort($baru, fn($a, $b) => strtotime($b['dibuat']) <=> strtotime($a['dibuat']));
        $baru = array_map(fn($o) => array_intersect_key($o, array_flip(['id', 'kode', 'nama', 'layanan', 'dibuat'])),
            array_slice($baru, 0, self::MAKS_TERBARU));

        /* ---- antrean verifikasi pembayaran (yang paling lama menunggu di atas) ---- */
        $verif = array_values(array_filter($rows, fn($o) => ($o['bayar'] ?? '') === 'Menunggu Verifikasi'));
        usort($verif, fn($a, $b) => strtotime($a['dibuat']) <=> strtotime($b['dibuat']));
        $verifTotal = count($verif);
        $verif = array_map(fn($o) => ['id' => $o['id'], 'kode' => $o['kode'], 'nama' => $o['nama'],
            'metode' => TransaksiApi::metodeOf($o)], array_slice($verif, 0, self::MAKS_VERIF));

        /* ---- aktivitas terbaru (riwayat status semua pemesanan) ---- */
        $akt = []; $seq = 0;
        foreach ($rows as $o)
            foreach ($o['history'] ?? [] as $h)
                $akt[] = ['kode' => $o['kode'], 'status' => $h['status'], 'waktu' => $h['waktu'], 'seq' => $seq++,
                    'oleh' => ($h['aktor'] ?? '') === 'Pelanggan/Sistem' ? 'Pelanggan / sistem' : ($h['aktor'] ?? '-') . ' / Pegawai'];
        usort($akt, fn($a, $b) => [strtotime($b['waktu']), $b['seq']] <=> [strtotime($a['waktu']), $a['seq']]);   // terbaru dulu
        $akt = array_map(fn($a) => array_diff_key($a, ['seq' => 1]), array_slice($akt, 0, self::MAKS_AKTIVITAS));

        return [
            'user' => Auth::publicUser($user),
            'stats' => $stats,
            'jadwal_hari_ini' => $jadwal,
            'heatmap' => ['hari' => $hari, 'pelanggan_unik' => count($unik)],
            'terbaru' => $baru,
            'verifikasi' => ['total' => $verifTotal, 'items' => $verif],
            'aktivitas' => $akt,
        ];
    }
}