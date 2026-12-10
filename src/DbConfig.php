<?php
declare(strict_types=1);

/**
 * Konfigurasi koneksi PostgreSQL.
 *
 * Semua nilai dibaca dari environment variable. Default di bawah hanya
 * untuk development lokal; di produksi wajib mengatur variabel yang aman.
 *
 *   DB_HOST    - host PostgreSQL        (default: 127.0.0.1)
 *   DB_PORT    - port                   (default: 5432)
 *   DB_NAME    - nama basis data        (default: simasif_flamboyan_studio)
 *   DB_USER    - nama pengguna          (default: postgres)
 *   DB_PASS    - kata sandi             (default: kosong)
 *   DB_SCHEMA  - schema opsional        (default: public)
 *   DB_PERSISTENT - koneksi PDO persisten (default: false; aktifkan bila memakai pooler)
 */
final class DbConfig
{
    /** @var array<string,mixed>|null */
    private static $fileEnv = null;

    /** @return array{host:string,port:string,dbname:string,user:string,pass:string,schema:string} */
    public static function load(): array
    {
        return [
            'host'   => self::env('DB_HOST', '127.0.0.1'),
            'port'   => self::env('DB_PORT', '5432'),
            'dbname' => self::env('DB_NAME', 'simasif_flamboyan_studio'),
            'user'   => self::env('DB_USER', 'postgres'),
            'pass'   => self::env('DB_PASS', ''),
            'schema' => self::env('DB_SCHEMA', 'public'),
        ];
    }

    private static function env(string $k, string $default): string
    {
        $v = getenv($k);
        if ($v !== false && $v !== '') return $v;

        $fileValue = self::fileEnv()[$k] ?? null;
        return is_string($fileValue) && $fileValue !== '' ? $fileValue : $default;
    }

    /** @return array<string,mixed> */
    private static function fileEnv(): array
    {
        if (self::$fileEnv !== null) return self::$fileEnv;

        $path = dirname(__DIR__) . '/.env';
        if (!is_file($path)) return self::$fileEnv = [];

        $values = @parse_ini_file($path, false, INI_SCANNER_RAW);
        if (!is_array($values)) {
            throw new \RuntimeException('Berkas .env tidak valid: ' . $path);
        }
        return self::$fileEnv = $values;
    }

        /** Akses publik ke env-var / .env untuk konfigurasi lain (mis. SMTP). */
    public static function get(string $k, string $default = ''): string
    {
        return self::env($k, $default);
    }
}
