<?php
declare(strict_types=1);

/**
 * Endpoint publik (tanpa login) untuk HalamanPelanggan:
 *   GET /api/publik/layanan        daftar layanan yang ditampilkan ke publik
 *   GET /api/publik/layanan/{id}   detail satu layanan (harga pilihan, add on, galeri)
 * Memakai fungsi global index.php: out(), findIdx(), coverOf(), gIdx().
 * Hanya field yang aman dikirim; data internal (sesi, dibuat, aktif, dll.) tidak ikut.
 */
final class PublikApi
{
    public static function handle(string $m, string $p): void
    {
        if ($m !== 'GET') return;
        if ($p === '/api/publik/layanan') self::index();
        if (preg_match('#^/api/publik/layanan/([\w-]+)$#', $p, $r)) self::show($r[1]);
    }

    private static function harga(array $l): array
    {
        if ($l['jenis_harga'] === 'tunggal') {
            return ['harga' => (int) $l['harga_tunggal'], 'mulai_dari' => false];
        }
        $all = [];
        foreach ($l['harga_pilihan'] as $g) foreach ($g['pilihan'] as $x) $all[] = (int) $x['harga'];
        return ['harga' => $all ? min($all) : 0, 'mulai_dari' => true];
    }

    private static function card(array $db, array $l): array
    {
        return [
            'id' => $l['id'],
            'nama' => $l['nama'],
            'cover' => array_key_exists('cover', $l) ? $l['cover'] : coverOf($db, $l['id']),
            'jenis_harga' => $l['jenis_harga'],
            'keterangan_harga' => $l['keterangan_harga'],
            'durasi' => $l['durasi'],
            'estimasi_hasil' => $l['estimasi_hasil'] ?? null,
            'maks_orang' => $l['maks_orang'] ?? null,
            'output' => array_map(fn($o) => $o['nama'], $l['output']),
        ] + self::harga($l);
    }

    private static function index(): never
    {
        $rows = Db::fetchRows(
            'SELECT l.id, l.nama, l.jenis_harga, l.harga_tunggal, l.harga_pilihan,
                    l.keterangan_harga, l.durasi, l.estimasi_hasil, l.maks_orang, l.output,
                    COALESCE(
                        (SELECT g.url FROM gallery g WHERE g.layanan_id = l.id AND g.cover = TRUE
                         ORDER BY g.urutan ASC, g.id ASC LIMIT 1),
                        (SELECT g.url FROM gallery g WHERE g.layanan_id = l.id
                         ORDER BY g.urutan ASC, g.id ASC LIMIT 1)
                    ) AS cover
             FROM layanan l
             WHERE l.tampil_publik = TRUE AND l.aktif = TRUE
             ORDER BY l.dibuat ASC, l.id ASC'
        );
        foreach ($rows as &$row) {
            foreach (['harga_pilihan', 'durasi', 'estimasi_hasil', 'output'] as $field) {
                if (is_string($row[$field] ?? null)) $row[$field] = json_decode($row[$field], true);
            }
        }
        unset($row);
        header('Cache-Control: public, max-age=300, stale-while-revalidate=600');
        out(200, ['data' => array_map(fn($l) => self::card([], $l), $rows)]);
    }

    private static function show(string $id): never
{
        $rows = Db::fetchRows(
            'SELECT l.id, l.nama, l.jenis_harga, l.harga_tunggal, l.harga_pilihan,
                    l.keterangan_harga, l.durasi, l.estimasi_hasil, l.maks_orang, l.output,
                    l.deskripsi, CASE WHEN l.kebutuhan_jadwal THEN 1 ELSE 0 END AS kebutuhan_jadwal,
                    COALESCE(
                        (SELECT g.url FROM gallery g WHERE g.layanan_id = l.id AND g.cover = TRUE
                         ORDER BY g.urutan ASC, g.id ASC LIMIT 1),
                        (SELECT g.url FROM gallery g WHERE g.layanan_id = l.id
                         ORDER BY g.urutan ASC, g.id ASC LIMIT 1)
                    ) AS cover
             FROM layanan l
             WHERE l.id = :id AND l.tampil_publik = TRUE AND l.aktif = TRUE LIMIT 1',
            [':id' => $id]
        );
        if (!$rows) out(404, ['error' => 'Layanan tidak ditemukan.']);
        $l = $rows[0];
        foreach (['harga_pilihan', 'durasi', 'estimasi_hasil', 'output'] as $field) {
            if (is_string($l[$field] ?? null)) $l[$field] = json_decode($l[$field], true);
        }
        $addons = Db::fetchRows(
            'SELECT id, nama, jenis_harga, harga_tunggal, keterangan_harga, pilihan_harga, deskripsi, durasi
             FROM addon WHERE layanan_id = :id AND aktif = TRUE ORDER BY urutan ASC, id ASC',
            [':id' => $id]
        );
        foreach ($addons as &$addon) {
            foreach (['pilihan_harga', 'durasi'] as $field) {
                if (is_string($addon[$field] ?? null)) $addon[$field] = json_decode($addon[$field], true);
            }
        }
        unset($addon);
        $galeri = Db::fetchRows(
            'SELECT url, caption FROM gallery WHERE layanan_id = :id ORDER BY urutan ASC, id ASC',
            [':id' => $id]
        );

    header('Cache-Control: public, max-age=300, stale-while-revalidate=600');
        out(200, ['data' => self::card([], $l) + [
        'deskripsi' => $l['deskripsi'] ?? null,
        'kebutuhan_jadwal' => (bool) ($l['kebutuhan_jadwal'] ?? false),
        'harga_tunggal' => $l['harga_tunggal'],
        'harga_pilihan' => $l['harga_pilihan'],
        'output_detail' => $l['output'],
        'addons' => array_map(fn($a) => [
            'id' => $a['id'],
            'nama' => $a['nama'], 'jenis_harga' => $a['jenis_harga'], 'harga_tunggal' => $a['harga_tunggal'],
            'keterangan_harga' => $a['keterangan_harga'], 'pilihan_harga' => $a['pilihan_harga'],
            'deskripsi' => $a['deskripsi'], 'durasi' => $a['durasi'],
        ], $addons),
        'galeri' => $galeri,
    ]]);
}
}