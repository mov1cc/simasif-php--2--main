<?php
declare(strict_types=1);
require_once __DIR__ . '/DbConfig.php';

/**
 * Penyimpanan PostgreSQL via PDO. Antarmuka read()/write() tetap
 * array-shaped seperti JSON dulu (kunci: layanan, addon, gallery,
 * pelanggan, pemesanan, file_foto, users, auth_limit) sehingga
 * seluruh endpoint, validator, dan halaman tidak perlu diubah.
 *
 * Strategi konsistensi (pengganti flock):
 *   - Db::write($fn, $tables) membuka transaksi dan membaca tabel yang
 *     disebutkan (default: seluruh snapshot), menjalankan callback,
 *     lalu menyinkronkan diff dan COMMIT bila status < 400.
 *     Kalau status >= 400, transaksi di-ROLLBACK.
 *   - Pembacaan biasa (Db::read()) tidak menahan transaksi.
 *
 * Strategi penulisan (snapshot diff):
 *   Db::write() menggunakan advisory transaction lock sebelum membaca
 *   data agar penulis tidak saling menimpa perubahan.
 *   Setelah callback, hanya baris yang berubah, ditambahkan,
 *   atau dihapus yang disinkronkan ke PostgreSQL.
 *   replaceAll() tetap tersedia untuk penggantian seluruh data.
 */
final class Db
{
    private const EMPTY = [
        'layanan' => [], 'addon' => [], 'gallery' => [], 'pelanggan' => [],
        'pemesanan' => [], 'file_foto' => [], 'users' => [], 'auth_limit' => [],
    ];

    /** @var \PDO|null */
    private static $pdo = null;

    /** @var array|null cache Db::read() per-request */
    private static $cache = null;
    /** @var array<string,array> cache pembacaan subset tabel per-request */
    private static $partialCache = [];

    /* =========================================================
     * Koneksi
     * ========================================================= */

    public static function pdo(): \PDO
    {
        if (self::$pdo !== null) return self::$pdo;
        $cfg = DbConfig::load();
        $sslmode = DbConfig::get('DB_SSLMODE', 'prefer');

        $dsn = sprintf(
        'pgsql:host=%s;port=%s;dbname=%s;sslmode=%s',
        $cfg['host'],
        $cfg['port'],
        $cfg['dbname'],
        $sslmode
        );
        try {
            self::$pdo = new \PDO($dsn, $cfg['user'], $cfg['pass'], [
                \PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION,
                \PDO::ATTR_DEFAULT_FETCH_MODE => \PDO::FETCH_ASSOC,
                \PDO::ATTR_EMULATE_PREPARES => false,
                \PDO::ATTR_PERSISTENT => filter_var(DbConfig::get('DB_PERSISTENT', 'false'), FILTER_VALIDATE_BOOL),
            ]);
            // set search_path supaya schema bisa dikonfigurasi
            if ($cfg['schema'] !== '' && $cfg['schema'] !== 'public') {
                self::$pdo->exec('SET search_path TO "' . str_replace('"', '""', $cfg['schema']) . '", public');
            }
        } catch (\PDOException $e) {
            throw new \RuntimeException('Koneksi PostgreSQL gagal: ' . $e->getMessage(), 500);
        }
        return self::$pdo;
    }

    /** @return array<int,array<string,mixed>> */
    public static function fetchRows(string $sql, array $params = []): array
    {
        $st = self::pdo()->prepare($sql);
        $st->execute($params);
        return $st->fetchAll();
    }

    /** @return array<int,array<string,mixed>> */
    public static function dashboardOrders(): array
    {
        $rows = self::fetchRows(
            'SELECT id, kode, nama, layanan_id, layanan, jadwal, status, bayar, dibuat, pelanggan_id,
                metode, bukti_file, bayar_waktu, total, history FROM pemesanan ORDER BY dibuat ASC, id ASC'
        );
        foreach ($rows as &$row) {
            $row['total'] = (int) $row['total'];
            $row['history'] = is_string($row['history']) ? (json_decode($row['history'], true) ?: []) : ($row['history'] ?? []);
        }
        unset($row);
        return $rows;
    }

    public static function findPemesananById(string $id): ?array
    {
        return self::findPemesanan('id', $id);
    }

    public static function findPemesananByKode(string $kode): ?array
    {
        return self::findPemesanan('kode', $kode);
    }

    /** @return array<int,array<string,mixed>> */
    public static function fileFotoForOrder(string $orderId): array
    {
        $rows = self::fetchRows(
            'SELECT id, pemesanan_id, jenis, file, caption, ket, urutan, dibuat, pegawai, nama_asli, ukuran
             FROM file_foto WHERE pemesanan_id = :id ORDER BY jenis ASC, urutan ASC, id ASC',
            [':id' => $orderId]
        );
        foreach ($rows as &$row) {
            $row['urutan'] = (int) $row['urutan'];
            $row['ukuran'] = $row['ukuran'] !== null ? (int) $row['ukuran'] : null;
        }
        unset($row);
        return $rows;
    }

    private static function findPemesanan(string $column, string $value): ?array
    {
        if (!in_array($column, ['id', 'kode'], true)) throw new \InvalidArgumentException('Kolom pencarian tidak valid.');
        $rows = self::fetchRows("SELECT * FROM pemesanan WHERE $column = :value LIMIT 1", [':value' => $value]);
        return $rows ? self::mapPemesanan($rows[0]) : null;
    }

    private static function mapPemesanan(array $r): array
    {
        return [
            'id' => $r['id'], 'kode' => $r['kode'], 'status' => $r['status'], 'bayar' => $r['bayar'],
            'dibuat' => $r['dibuat'], 'pelanggan_id' => $r['pelanggan_id'], 'nama' => $r['nama'], 'nomor' => $r['nomor'],
            'layanan_id' => $r['layanan_id'], 'layanan' => $r['layanan'], 'jadwal' => $r['jadwal'],
            'durasi_menit' => (int) $r['durasi_menit'], 'pegawai' => $r['pegawai'], 'catatan_khusus' => $r['catatan_khusus'],
            'output' => self::jsonb($r['output']), 'output_pilihan' => self::jsonb($r['output_pilihan']),
            'pilihan_harga' => $r['pilihan_harga'], 'harga_layanan' => (int) $r['harga_layanan'],
            'jumlah_foto' => $r['jumlah_foto'] !== null ? (int) $r['jumlah_foto'] : null,
            'addons' => self::jsonb($r['addons']), 'total' => (int) $r['total'], 'metode' => $r['metode'],
            'bukti_file' => $r['bukti_file'], 'bukti_waktu' => $r['bukti_waktu'],
            'bayar_referensi' => $r['bayar_referensi'], 'bayar_alasan' => $r['bayar_alasan'],
            'bayar_waktu' => $r['bayar_waktu'], 'bayar_pegawai' => $r['bayar_pegawai'],
            'history' => self::jsonb($r['history']),
        ];
    }

public static function transaction(callable $fn): mixed
{
    $pdo = self::pdo();

    if ($pdo->inTransaction()) {
        throw new \LogicException(
            'Transaksi database sudah berjalan.'
        );
    }

    $pdo->beginTransaction();

    try {
        $result = $fn($pdo);
        $pdo->commit();

        self::$cache = null;
        self::$partialCache = [];

        return $result;
    } catch (\Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }

        self::$cache = null;
        self::$partialCache = [];

        throw $e;
    }
}

    /** Reset koneksi (untuk testing atau rotasi credential). */
    public static function resetConnection(): void
    {
        self::$pdo = null;
        self::$cache = null;
        self::$partialCache = [];
    }

    /* =========================================================
     * Baca
     * ========================================================= */

    /**
     * Susun struktur sama persis dengan db.json lama (lihat EMPTY).
     * Hasilnya dicache di level request agar pembacaan berulang
     * (Auth::user, dsb.) tidak membebani DB.
     *
     * @return array<string,mixed>
     */
    public static function read(?array $tables = null): array
    {
        $tables ??= array_keys(self::EMPTY);
        $tables = array_values(array_unique($tables));
        foreach ($tables as $table) {
            if (!array_key_exists($table, self::EMPTY)) {
                throw new \InvalidArgumentException('Tabel tidak dikenal: ' . $table);
            }
        }
        sort($tables);
        $isFull = count($tables) === count(self::EMPTY);
        $cacheKey = implode(',', $tables);
        if (self::$cache !== null) return self::$cache;
        if (!$isFull && isset(self::$partialCache[$cacheKey])) return self::$partialCache[$cacheKey];
        $pdo = self::pdo();
        $db = self::EMPTY;

        if (in_array('layanan', $tables, true)) foreach (self::fetchAll($pdo, 'SELECT * FROM layanan ORDER BY dibuat ASC, id ASC') as $r) {
            $db['layanan'][] = [
                'id' => $r['id'], 'aktif' => (bool) $r['aktif'], 'sesi' => (int) $r['sesi'],
                'dibuat' => $r['dibuat'], 'nama' => $r['nama'],
                'jenis_harga' => $r['jenis_harga'],
                'harga_tunggal' => $r['harga_tunggal'] !== null ? (int) $r['harga_tunggal'] : null,
                'harga_pilihan' => self::jsonb($r['harga_pilihan']),
                'keterangan_harga' => $r['keterangan_harga'],
                'durasi' => self::jsonb($r['durasi']),
                'estimasi_hasil' => $r['estimasi_hasil'] !== null ? self::jsonb($r['estimasi_hasil']) : null,
                'maks_orang' => $r['maks_orang'] !== null ? (int) $r['maks_orang'] : null,
                'deskripsi' => $r['deskripsi'],
                'output' => self::jsonb($r['output']),
                'kebutuhan_jadwal' => (bool) $r['kebutuhan_jadwal'],
                'tampil_publik' => (bool) $r['tampil_publik'],
            ];
        }

        if (in_array('addon', $tables, true)) foreach (self::fetchAll($pdo, 'SELECT * FROM addon ORDER BY layanan_id ASC, urutan ASC, id ASC') as $r) {
            $db['addon'][] = [
                'id' => $r['id'], 'layanan_id' => $r['layanan_id'], 'aktif' => (bool) $r['aktif'],
                'urutan' => (int) $r['urutan'], 'nama' => $r['nama'],
                'jenis_harga' => $r['jenis_harga'],
                'harga_tunggal' => $r['harga_tunggal'] !== null ? (int) $r['harga_tunggal'] : null,
                'keterangan_harga' => $r['keterangan_harga'],
                'pilihan_harga' => self::jsonb($r['pilihan_harga']),
                'deskripsi' => $r['deskripsi'],
                'durasi' => $r['durasi'] !== null ? self::jsonb($r['durasi']) : null,
            ];
        }

        if (in_array('gallery', $tables, true)) foreach (self::fetchAll($pdo, 'SELECT id, layanan_id, url, caption, cover, urutan FROM gallery ORDER BY layanan_id ASC, urutan ASC, id ASC') as $r) {
            $db['gallery'][] = [
                'id' => $r['id'], 'layanan_id' => $r['layanan_id'], 'url' => $r['url'],
                'caption' => $r['caption'], 'cover' => (bool) $r['cover'],
                'urutan' => (int) $r['urutan'],
            ];
        }

        if (in_array('pelanggan', $tables, true)) foreach (self::fetchAll($pdo, 'SELECT * FROM pelanggan ORDER BY terdaftar ASC, id ASC') as $r) {
            $db['pelanggan'][] = [
                'id' => $r['id'], 'pemesanan' => (int) $r['pemesanan'], 'berjalan' => (int) $r['berjalan'],
                'terdaftar' => $r['terdaftar'], 'nama' => $r['nama'], 'nomor' => $r['nomor'],
            ];
        }

        if (in_array('users', $tables, true)) foreach (self::fetchAll($pdo, 'SELECT * FROM users ORDER BY dibuat ASC, id ASC') as $r) {
            $db['users'][] = [
                'id' => $r['id'], 'email' => $r['email'], 'nama' => $r['nama'], 'role' => $r['role'],
                'nomor' => $r['nomor'] ?? null,                       // BARU
                'password_hash' => $r['password_hash'], 'aktif' => (bool) $r['aktif'],
                'pw_changed' => (int) $r['pw_changed'],
                'dibuat' => $r['dibuat'], 'terakhir_masuk' => $r['terakhir_masuk'],
        ];
        }

        if (in_array('pemesanan', $tables, true)) foreach (self::fetchAll($pdo, 'SELECT * FROM pemesanan ORDER BY dibuat ASC, id ASC') as $r) {
            $db['pemesanan'][] = self::mapPemesanan($r);
        }

        if (in_array('file_foto', $tables, true)) foreach (self::fetchAll($pdo, 'SELECT * FROM file_foto ORDER BY pemesanan_id ASC, jenis ASC, urutan ASC, id ASC') as $r) {
            $db['file_foto'][] = [
                'id' => $r['id'], 'pemesanan_id' => $r['pemesanan_id'], 'jenis' => $r['jenis'],
                'file' => $r['file'], 'caption' => $r['caption'], 'ket' => $r['ket'],
                'urutan' => (int) $r['urutan'], 'dibuat' => $r['dibuat'], 'pegawai' => $r['pegawai'],
                'nama_asli' => $r['nama_asli'],
                'ukuran' => $r['ukuran'] !== null ? (int) $r['ukuran'] : null,
            ];
        }

        if (in_array('auth_limit', $tables, true)) foreach (self::fetchAll($pdo, 'SELECT * FROM auth_limit') as $r) {
            $db['auth_limit'][$r['key']] = [
                'n' => (int) $r['n'], 't' => (int) $r['t'], 'lock' => (int) $r['lock'],
            ];
        }

        if ($isFull) self::$cache = $db;
        else self::$partialCache[$cacheKey] = $db;
        return $db;
    }

    /** Urutan induk -> anak (untuk insert); kebalikannya untuk delete. */
private const ORDER = [
    'layanan',
    'addon',
    'gallery',
    'pelanggan',
    'users',
    'pemesanan',
    'file_foto',
    'auth_limit',
];

private const COLS = [
    'layanan' => [
        'aktif', 'sesi', 'dibuat', 'nama', 'jenis_harga',
        'harga_tunggal', 'harga_pilihan', 'keterangan_harga',
        'durasi', 'estimasi_hasil', 'maks_orang', 'deskripsi',
        'output', 'kebutuhan_jadwal', 'tampil_publik',
    ],
    'addon' => [
        'layanan_id', 'aktif', 'urutan', 'nama', 'jenis_harga',
        'harga_tunggal', 'keterangan_harga', 'pilihan_harga',
        'deskripsi', 'durasi',
    ],
    'gallery' => [
        'layanan_id', 'url', 'caption', 'cover', 'urutan',
    ],
    'pelanggan' => [
        'pemesanan', 'berjalan', 'terdaftar', 'nama', 'nomor',
    ],
    'users' => [
        'email', 'nama', 'role', 'nomor', 'password_hash',
        'aktif', 'pw_changed', 'dibuat', 'terakhir_masuk',
    ],
    'pemesanan' => [
        'kode', 'status', 'bayar', 'dibuat', 'pelanggan_id',
        'nama', 'nomor', 'layanan_id', 'layanan', 'jadwal',
        'durasi_menit', 'pegawai', 'catatan_khusus', 'output',
        'output_pilihan', 'pilihan_harga', 'harga_layanan',
        'jumlah_foto', 'addons', 'total', 'metode', 'bukti_file',
        'bukti_waktu', 'bayar_referensi', 'bayar_alasan',
        'bayar_waktu', 'bayar_pegawai', 'history',
    ],
    'file_foto' => [
        'pemesanan_id', 'jenis', 'file', 'caption', 'ket',
        'urutan', 'dibuat', 'pegawai', 'nama_asli', 'ukuran',
    ],
    'auth_limit' => ['n', 't', 'lock'],
];

private static function upsert(string $table): string
{
    $pk = $table === 'auth_limit' ? 'key' : 'id';

    $set = implode(', ', array_map(
        fn($c) => "$c = EXCLUDED.$c",
        self::COLS[$table]
    ));

    return " ON CONFLICT ($pk) DO UPDATE SET $set";
}

/** Mengubah data menjadi indeks berdasarkan primary key. */
private static function index(string $table, array $rows): array
{
    return $table === 'auth_limit'
        ? $rows
        : array_column($rows, null, 'id');
}

    /* =========================================================
     * Tulis
     * ========================================================= */

    /**
    * Jalankan $fn(array &$db): array{0:int,1:array} di bawah transaksi.
     * Mutasi hanya disimpan bila status < 400. Mengembalikan [status, body].
     *
     * @param callable(array<string,mixed>): array{0:int,1:array} $fn
    * @param array<int,string>|null $tables tabel yang dibaca dan disinkronkan; null = semua tabel
     * @return array{0:int,1:array}
     */
    public static function write(callable $fn, ?array $tables = null): array
{
    if ($tables !== null) $tables = array_values(array_unique($tables));
    self::$cache = null;
    self::$partialCache = [];
    $pdo = self::pdo();
    $pdo->beginTransaction();

    try {
        // Serialisasi semua penulis sebelum membaca snapshot.
        $pdo->query('SELECT pg_advisory_xact_lock(7283001)');

        self::$cache = null;
        self::$partialCache = [];

        $before = self::read($tables);
        $db = $before;

        [$code, $body] = $fn($db);

        if ($code < 400) {
            self::syncDiff($pdo, $before, $db, $tables);
            $pdo->commit();
        } else {
            $pdo->rollBack();
        }

        return [$code, $body];
    } catch (\Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }

        throw $e;
    } finally {
        self::$cache = null;
        self::$partialCache = [];
    }
}

    /**
     * Ganti seluruh isi DB dengan array yang diberikan (dipakai migrasi).
     * Bentuknya identik dengan struktur db.json lama.
     *
     * @param array<string,mixed> $db
     */
    public static function replaceAll(array $db): void
{
    self::$cache = null;
    self::$partialCache = [];
    $pdo = self::pdo();
    $pdo->beginTransaction();

    try {
        // Gunakan lock yang sama dengan write().
        $pdo->query('SELECT pg_advisory_xact_lock(7283001)');

        self::truncateAll($pdo);
        self::insertAll($pdo, $db + self::EMPTY);

        $pdo->commit();
    } catch (\Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }

        throw $e;
    } finally {
        self::$cache = null;
        self::$partialCache = [];
    }
}

    /* =========================================================
     * Internal: truncate + insert
     * ========================================================= */

    private static function truncateAll(\PDO $pdo): void
    {
        // CASCADE: urutan不重要; RESTART IDENTITY: tidak dipakai tapi aman
        $pdo->exec('TRUNCATE TABLE file_foto, pemesanan, gallery, addon, pelanggan, layanan, users, auth_limit RESTART IDENTITY CASCADE');
    }

    /** @param array<string,mixed> $db */
    private static function insertAll(\PDO $pdo, array $db): void
    {
        self::insertLayanan($pdo, $db['layanan'] ?? []);
        self::insertAddon($pdo, $db['addon'] ?? []);
        self::insertGallery($pdo, $db['gallery'] ?? []);
        self::insertPelanggan($pdo, $db['pelanggan'] ?? []);
        self::insertUsers($pdo, $db['users'] ?? []);
        self::insertPemesanan($pdo, $db['pemesanan'] ?? []);
        self::insertFileFoto($pdo, $db['file_foto'] ?? []);
        self::insertAuthLimit($pdo, $db['auth_limit'] ?? []);
    }

    /** @param array<int,array<string,mixed>> $rows */
    private static function insertLayanan(\PDO $pdo, array $rows): void
    {
        if (!$rows) return;
        $stmt = $pdo->prepare(
            'INSERT INTO layanan (id, aktif, sesi, dibuat, nama, jenis_harga, harga_tunggal, harga_pilihan,
                keterangan_harga, durasi, estimasi_hasil, maks_orang, deskripsi, output, kebutuhan_jadwal, tampil_publik)
             VALUES (:id, :aktif, :sesi, :dibuat, :nama, :jh, :ht, :hp::jsonb, :kh, :dur::jsonb,
                :eh::jsonb, :mo, :desk, :out::jsonb, :kj, :tp)'
                . self::upsert('layanan')
        );
        foreach ($rows as $r) {
            $params = [
    ':id' => $r['id'],
    ':aktif' => self::b((bool) $r['aktif']),
    ':sesi' => (int) $r['sesi'],
    ':dibuat' => $r['dibuat'],
    ':nama' => $r['nama'],
    ':jh' => $r['jenis_harga'],
    ':ht' => $r['harga_tunggal'],
    ':hp' => self::jsonEncode($r['harga_pilihan']),
    ':kh' => $r['keterangan_harga'],
    ':dur' => self::jsonEncode($r['durasi']),
    ':eh' => $r['estimasi_hasil'] === null
        ? null
        : self::jsonEncode($r['estimasi_hasil']),
    ':mo' => $r['maks_orang'],
    ':desk' => $r['deskripsi'],
    ':out' => self::jsonEncode($r['output']),
    ':kj' => self::b((bool) $r['kebutuhan_jadwal']),
    ':tp' => self::b((bool) $r['tampil_publik']),
];

$stmt->execute($params);
        }
    }

    /** @param array<int,array<string,mixed>> $rows */
    private static function insertAddon(\PDO $pdo, array $rows): void
    {
        if (!$rows) return;
        $stmt = $pdo->prepare(
            'INSERT INTO addon (id, layanan_id, aktif, urutan, nama, jenis_harga, harga_tunggal,
                keterangan_harga, pilihan_harga, deskripsi, durasi)
             VALUES (:id, :lid, :aktif, :urutan, :nama, :jh, :ht, :kh, :ph::jsonb, :desk, :dur::jsonb)'
	. self::upsert('addon')
        );
        foreach ($rows as $r) {
            $stmt->execute([
                ':id' => $r['id'], ':lid' => $r['layanan_id'],
                ':aktif' => self::b((bool) $r['aktif']),
                ':urutan' => (int) $r['urutan'], ':nama' => $r['nama'], ':jh' => $r['jenis_harga'],
                ':ht' => $r['harga_tunggal'], ':kh' => $r['keterangan_harga'],
                ':ph' => self::jsonEncode($r['pilihan_harga'] ?? []),
                ':desk' => $r['deskripsi'],
                ':dur' => $r['durasi'] === null ? null : self::jsonEncode($r['durasi']),
            ]);
        }
    }

    /** @param array<int,array<string,mixed>> $rows */
    private static function insertGallery(\PDO $pdo, array $rows): void
    {
        if (!$rows) return;
        $stmt = $pdo->prepare(
            "INSERT INTO gallery (id, layanan_id, url, caption, cover, urutan, mime_type, image_data)
             VALUES (:id, :lid, :url, :cap, :cover, :urutan, :mime, decode(:data, 'base64'))
             ON CONFLICT (id) DO UPDATE SET
                layanan_id = EXCLUDED.layanan_id,
                url = EXCLUDED.url,
                caption = EXCLUDED.caption,
                cover = EXCLUDED.cover,
                urutan = EXCLUDED.urutan,
                mime_type = COALESCE(EXCLUDED.mime_type, gallery.mime_type),
                image_data = COALESCE(EXCLUDED.image_data, gallery.image_data)"
        );
        foreach ($rows as $r) {
            $stmt->execute([
                ':id' => $r['id'], ':lid' => $r['layanan_id'], ':url' => $r['url'],
                ':cap' => $r['caption'] ?? '', ':cover' => self::b((bool) $r['cover']),
                ':urutan' => (int) $r['urutan'],
                ':mime' => $r['mime_type'] ?? null,
                ':data' => isset($r['image_data']) ? base64_encode($r['image_data']) : null,
            ]);
        }
    }

    /** @param array<int,array<string,mixed>> $rows */
    private static function insertPelanggan(\PDO $pdo, array $rows): void
    {
        if (!$rows) return;
        $stmt = $pdo->prepare(
            'INSERT INTO pelanggan (id, pemesanan, berjalan, terdaftar, nama, nomor)
             VALUES (:id, :p, :b, :t, :nama, :nomor)'
             . self::upsert('pelanggan')
        );
        foreach ($rows as $r) {
            $stmt->execute([
                ':id' => $r['id'], ':p' => (int) $r['pemesanan'], ':b' => (int) $r['berjalan'],
                ':t' => $r['terdaftar'], ':nama' => $r['nama'], ':nomor' => $r['nomor'],
            ]);
        }
    }

    /** @param array<int,array<string,mixed>> $rows */
    private static function insertUsers(\PDO $pdo, array $rows): void
    {
        if (!$rows) return;
        $stmt = $pdo->prepare(
            'INSERT INTO users (id, email, nama, role, nomor, password_hash, aktif, pw_changed, dibuat, terakhir_masuk)
            VALUES (:id, :email, :nama, :role, :nomor, :hash, :aktif, :pwc, :dibuat, :terakhir)'
        . self::upsert('users')
        );
        foreach ($rows as $r) {
            $stmt->execute([
                ':id' => $r['id'], ':email' => $r['email'], ':nama' => $r['nama'], ':role' => $r['role'],
                ':nomor' => $r['nomor'] ?? null,                  // BARU
                ':hash' => $r['password_hash'], ':aktif' => self::b((bool) $r['aktif']),
                ':pwc' => (int) ($r['pw_changed'] ?? 0),
                ':dibuat' => $r['dibuat'], ':terakhir' => $r['terakhir_masuk'] ?? null,
            ]);
        }
    }

    /** @param array<int,array<string,mixed>> $rows */
    private static function insertPemesanan(\PDO $pdo, array $rows): void
    {
        if (!$rows) return;
        $stmt = $pdo->prepare(
            'INSERT INTO pemesanan (id, kode, status, bayar, dibuat, pelanggan_id, nama, nomor,
                layanan_id, layanan, jadwal, durasi_menit, pegawai, catatan_khusus,
                output, output_pilihan, pilihan_harga, harga_layanan, jumlah_foto, addons, total,
                metode, bukti_file, bukti_waktu, bayar_referensi, bayar_alasan, bayar_waktu, bayar_pegawai, history)
             VALUES (:id, :kode, :status, :bayar, :dibuat, :pid, :nama, :nomor,
                :lid, :layanan, :jadwal, :durasi, :pegawai, :catatan,
                :out::jsonb, :out_pil::jsonb, :ph, :hl, :jf, :addons::jsonb, :total,
                :metode, :bukti, :bwaktu, :bref, :balasan, :bwt, :bpeg, :history::jsonb)'
                . self::upsert('pemesanan')
        );
        foreach ($rows as $r) {
            $stmt->execute([
                ':id' => $r['id'], ':kode' => $r['kode'], ':status' => $r['status'], ':bayar' => $r['bayar'],
                ':dibuat' => $r['dibuat'],
                ':pid' => $r['pelanggan_id'], ':nama' => $r['nama'], ':nomor' => $r['nomor'],
                ':lid' => $r['layanan_id'], ':layanan' => $r['layanan'],
                ':jadwal' => $r['jadwal'], ':durasi' => (int) $r['durasi_menit'],
                ':pegawai' => $r['pegawai'], ':catatan' => $r['catatan_khusus'],
                ':out' => self::jsonEncode($r['output'] ?? []),
                ':out_pil' => self::jsonEncode($r['output_pilihan'] ?? []),
                ':ph' => $r['pilihan_harga'] ?? null,
                ':hl' => (int) $r['harga_layanan'],
                ':jf' => $r['jumlah_foto'] ?? null,
                ':addons' => self::jsonEncode($r['addons'] ?? []),
                ':total' => (int) $r['total'],
                ':metode' => $r['metode'] ?? null,
                ':bukti' => $r['bukti_file'] ?? null, ':bwaktu' => $r['bukti_waktu'] ?? null,
                ':bref' => $r['bayar_referensi'] ?? null,
                ':balasan' => $r['bayar_alasan'] ?? '',
                ':bwt' => $r['bayar_waktu'] ?? null, ':bpeg' => $r['bayar_pegawai'] ?? null,
                ':history' => self::jsonEncode($r['history'] ?? []),
            ]);
        }
    }

    /** @param array<int,array<string,mixed>> $rows */
    private static function insertFileFoto(\PDO $pdo, array $rows): void
    {
        if (!$rows) return;
        $stmt = $pdo->prepare(
            'INSERT INTO file_foto (id, pemesanan_id, jenis, file, caption, ket, urutan, dibuat, pegawai, nama_asli, ukuran)
             VALUES (:id, :pid, :jenis, :file, :cap, :ket, :urutan, :dibuat, :pegawai, :nama_asli, :ukuran)'
            . self::upsert('file_foto')
        );
        foreach ($rows as $r) {
            $stmt->execute([
                ':id' => $r['id'], ':pid' => $r['pemesanan_id'], ':jenis' => $r['jenis'],
                ':file' => $r['file'], ':cap' => $r['caption'] ?? '', ':ket' => $r['ket'],
                ':urutan' => (int) $r['urutan'], ':dibuat' => $r['dibuat'], ':pegawai' => $r['pegawai'],
                ':nama_asli' => $r['nama_asli'] ?? null, ':ukuran' => $r['ukuran'] ?? null,
            ]);
        }
    }

    /** @param array<string,array{n:int,t:int,lock:int}> $rows */
    private static function insertAuthLimit(\PDO $pdo, array $rows): void
    {
        if (!$rows) return;
        $stmt = $pdo->prepare('INSERT INTO auth_limit (key, n, t, lock) VALUES (:k, :n, :t, :l)' . self::upsert('auth_limit'));
        foreach ($rows as $k => $r) {
            $stmt->execute([':k' => $k, ':n' => (int) $r['n'], ':t' => (int) $r['t'], ':l' => (int) $r['lock']]);
        }
    }

    /* =========================================================
     * Util
     * ========================================================= */

    /** @return array<int,array<string,mixed>> */
    private static function fetchAll(\PDO $pdo, string $sql): array
    {
        $out = [];
        foreach ($pdo->query($sql, \PDO::FETCH_ASSOC) as $row) $out[] = $row;
        return $out;
    }

    private static function jsonb(?string $raw): mixed
    {
        return $raw === null ? null : json_decode($raw, true);
    }

    private static function jsonEncode(mixed $v): string
    {
        return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    /**
     * PHP bool -> literal PostgreSQL 'true'/'false'.
     * PDO_PGSQL dengan EMULATE_PREPARES=false mengirim PHP false sebagai
     * string kosong, yang ditolak kolom BOOLEAN. String literal aman.
     */
    private static function b(bool $v): string
    {
        return $v ? 'true' : 'false';
    }

    private static function syncDiff(PDO $pdo, array $before, array $after, ?array $tables = null): void
{
    $after += self::EMPTY;
    $tables ??= array_keys(self::EMPTY);

    // Hapus data dari tabel anak terlebih dahulu.
    foreach (array_reverse(array_values(array_intersect(self::ORDER, $tables))) as $t) {
        $gone = array_diff_key(
            self::index($t, $before[$t] ?? []),
            self::index($t, $after[$t] ?? [])
        );

        if (!$gone) {
            continue;
        }

        $pk = $t === 'auth_limit' ? 'key' : 'id';
        $st = $pdo->prepare("DELETE FROM $t WHERE $pk = :k");

        foreach (array_keys($gone) as $k) {
            $st->execute([':k' => (string) $k]);
        }
    }

    $map = [
        'layanan'   => 'insertLayanan',
        'addon'     => 'insertAddon',
        'gallery'   => 'insertGallery',
        'pelanggan' => 'insertPelanggan',
        'users'     => 'insertUsers',
        'pemesanan' => 'insertPemesanan',
        'file_foto' => 'insertFileFoto',
        'auth_limit'=> 'insertAuthLimit',
    ];

    // Tambahkan atau perbarui data yang berubah.
    foreach (array_values(array_intersect(self::ORDER, $tables)) as $t) {
        $old = self::index($t, $before[$t] ?? []);
        $changed = [];

        foreach (self::index($t, $after[$t] ?? []) as $k => $row) {
            if (
                !isset($old[$k]) ||
                $old[$k] != $row
            ) {
                $changed[$k] = $row;
            }
        }

        if ($changed) {
            self::{$map[$t]}(
                $pdo,
                $t === 'auth_limit' ? $changed : array_values($changed)
            );
        }
    }
}
}
