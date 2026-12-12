<?php
declare(strict_types=1);
require_once __DIR__ . '/Db.php';
require_once __DIR__ . '/AuditLog.php';
require_once __DIR__ . '/FileFotoApi.php';
require_once __DIR__ . '/TransaksiApi.php';

/** Hapus otomatis pemesanan yang tidak dibayar dalam 24 jam sejak dibuat. */
final class PemesananKedaluwarsa
{
    public const BATAS_DETIK = 86400;   // 1 x 24 jam
    private const STATUS_AWAL = ['Pemesanan Dibuat', 'Menunggu Pembayaran'];

    public static function kedaluwarsa(array $o, int $now): bool
    {
        return ($o['bayar'] ?? '') === 'Belum Dibayar'
            && in_array($o['status'] ?? '', self::STATUS_AWAL, true)
            && empty($o['bukti_file'])
            && $now - strtotime((string) $o['dibuat']) >= self::BATAS_DETIK;
    }

    private static function idx(array $rows, string $id): ?int
    {
        foreach ($rows as $i => $r) if ($r['id'] === $id) return $i;
        return null;
    }

    /** @return int jumlah pemesanan yang dihapus */
    public static function hapus(): int
    {
        // cek murah dulu (tanpa transaksi tulis) supaya request biasa tidak ikut menulis ulang DB
        $now = time();
                $batas = (new DateTimeImmutable('@' . ($now - self::BATAS_DETIK)))->format('c');
        $ada = false;
        $candidates = Db::fetchRows(
            "SELECT id, bayar, status, bukti_file, dibuat FROM pemesanan
                         WHERE bayar = 'Belum Dibayar' AND status IN ('Pemesanan Dibuat', 'Menunggu Pembayaran')
                             AND dibuat::timestamptz <= CAST(:batas AS timestamptz)",
                        [':batas' => $batas]
        );
        foreach ($candidates as $o) if (self::kedaluwarsa($o, $now)) { $ada = true; break; }
        if (!$ada) return 0;

        $log = []; $berkas = []; $bukti = [];
        [$c] = Db::write(function (array &$db) use (&$log, &$berkas, &$bukti, $now) {
            $log = []; $berkas = []; $bukti = [];
            $ids = [];
            foreach ($db['pemesanan'] as $o) {              // dievaluasi ulang di dalam transaksi
                if (!self::kedaluwarsa($o, $now)) continue;
                $ids[$o['id']] = true;
                $log[] = ['kode_unik' => $o['kode'], 'pelanggan' => $o['nama'], 'layanan' => $o['layanan'],
                          'total' => (int) $o['total'], 'dibuat' => $o['dibuat']];
                if (($pi = self::idx($db['pelanggan'], $o['pelanggan_id'])) !== null) {
                    $db['pelanggan'][$pi]['pemesanan'] = max(0, (int) $db['pelanggan'][$pi]['pemesanan'] - 1);
                    $db['pelanggan'][$pi]['berjalan'] = max(0, (int) $db['pelanggan'][$pi]['berjalan'] - 1);
                }
                if (($li = self::idx($db['layanan'], $o['layanan_id'])) !== null)
                    $db['layanan'][$li]['sesi'] = max(0, (int) ($db['layanan'][$li]['sesi'] ?? 0) - 1);
                if (!empty($o['bukti_file'])) $bukti[] = $o['bukti_file'];
            }
            if (!$ids) return [200, []];

            foreach ($db['file_foto'] as $f) if (isset($ids[$f['pemesanan_id']])) $berkas[] = $f['file'];
            $db['file_foto'] = array_values(array_filter($db['file_foto'], fn($f) => !isset($ids[$f['pemesanan_id']])));
            $db['pemesanan'] = array_values(array_filter($db['pemesanan'], fn($o) => !isset($ids[$o['id']])));
            return [200, []];
        }, ['pemesanan', 'pelanggan', 'layanan', 'file_foto']);

        if ($c >= 400 || !$log) return 0;

        foreach ($berkas as $f) FileFotoApi::hapusFile($f);   // file referensi pelanggan
        foreach ($bukti as $f) TransaksiApi::hapus($f);

        foreach ($log as $d)
            AuditLog::record('Pembayaran', 'Hapus otomatis pemesanan (tidak dibayar 24 jam)', $d,
                ['id' => null, 'nama' => 'Sistem', 'role' => 'sistem']);
        return count($log);
    }
}