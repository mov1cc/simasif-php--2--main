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