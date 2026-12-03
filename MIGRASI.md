# Panduan Migrasi `data/db.json` → PostgreSQL

Panduan ini menjelaskan langkah-langkah migrasi basis data dari
penyimpanan berkas JSON (`data/db.json` dengan `flock`) ke PostgreSQL
sebagai basis data utama. **Frontend tidak berubah** — yang dimigrasi
hanya backend (`src/Db.php` dan kawan-kawan).

---

## 1. Prasyarat

Pastikan komponen berikut tersedia di server:

| Komponen | Versi minimum | Cara cek |
| --- | --- | --- |
| PHP | 8.1 | `php -v` |
| Ekstensi PDO | - | `php -m \| grep PDO` |
| Ekstensi `pdo_pgsql` | - | `php -m \| grep -i pgsql` |
| PostgreSQL | 12 (disarankan 14+) | `psql --version` |
| `psql` CLI | - | `which psql` |
| Akses tulis ke folder `data/bukti/`, `data/foto/`, `public/uploads/` | - | `ls -ld …` |

Jika `pdo_pgsql` belum ada:

```
# Debian/Ubuntu
sudo apt install php-pgsql

# Restart server PHP/Apache setelah instalasi
sudo systemctl restart apache2   # atau: kill -USR2 $(pidof php-fpm)
```

---

## 2. Buat database dan pengguna

Disarankan membuat **pengguna khusus** (bukan `postgres`) untuk aplikasi.

```bash
# Masuk ke PostgreSQL sebagai superuser
sudo -u postgres psql

# Di dalam psql:
CREATE USER simasif WITH PASSWORD 'kata-sandi-yang-kuat';
CREATE DATABASE simasif_flamboyan_studio OWNER simasif;
GRANT ALL PRIVILEGES ON DATABASE simasif_flamboyan_studio TO simasif;
\q
```

> Nama database di atas (`simasif_flamboyan_studio`) adalah default
> bawaan. Boleh diganti, tinggal set env `DB_NAME` saat menjalankan
> aplikasi (lihat §4).

Opsional — batasi hak最小 (least privilege):

```sql
-- di psql setelah database dibuat
\c simasif_flamboyan_studio
GRANT CONNECT ON DATABASE simasif_flamboyan_studio TO simasif;
GRANT USAGE ON SCHEMA public TO simasif;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO simasif;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO simasif;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO simasif;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO simasif;
```

---

## 3. Pasang skema tabel

```
psql -U simasif -d simasif_flamboyan_studio -f db/schema.sql
```

Output yang diharapkan (akhir):

```
CREATE TABLE
CREATE TABLE
...
CREATE INDEX
```

Berkas `db/schema.sql` berisi:

- 8 tabel: `layanan`, `addon`, `gallery`, `pelanggan`, `users`,
  `pemesanan`, `file_foto`, `auth_limit`
- 13 indeks untuk pola akses endpoint
- Foreign key + `ON DELETE CASCADE` untuk relasi
- CHECK constraint untuk nilai enum (mis. `jenis_harga`,
  `keterangan_harga`, `role`, `jenis`)

Idempotent — boleh dijalankan ulang tanpa efek (semua `CREATE TABLE
IF NOT EXISTS` dan `CREATE INDEX IF NOT EXISTS`).

---

## 4. Konfigurasi koneksi

Aplikasi membaca konfigurasi dari **environment variable**.
Letakkan di `.env`, systemd unit, atau export manual.

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `DB_HOST` | `127.0.0.1` | Host PostgreSQL |
| `DB_PORT` | `5432` | Port |
| `DB_NAME` | `simasif_flamboyan_studio` | Nama basis data |
| `DB_USER` | `postgres` | Pengguna |
| `DB_PASS` | *(kosong)* | Kata sandi |
| `DB_SCHEMA` | `public` | Schema (opsional) |

Contoh shell:

```bash
export DB_HOST=127.0.0.1
export DB_PORT=5432
export DB_NAME=simasif_flamboyan_studio
export DB_USER=simasif
export DB_PASS='kata-sandi-yang-kuat'
```

Untuk Apache, tambahkan di `.htaccess` / vhost atau
`/etc/apache2/envvars`:

```
SetEnv DB_NAME simasif_flamboyan_studio
SetEnv DB_USER simasif
SetEnv DB_PASS 'kata-sandi-yang-kuat'
```

Untuk PHP-FPM, set di pool config (`www.conf`):

```
env[DB_NAME] = simasif_flamboyan_studio
env[DB_USER] = simasif
env[DB_PASS] = kata-sandi-yang-kuat
```

---

## 5. Jalankan migrasi data

```
php bin/migrate.php
```

Skrip akan:

1. Membaca `data/db.json`.
2. Meminta konfirmasi interaktif (ketik `y`).
3. Membuka satu transaksi PostgreSQL.
4. `TRUNCATE … CASCADE` semua tabel.
5. `INSERT` ulang semua data dari JSON.
6. `COMMIT` jika berhasil, `ROLLBACK` jika gagal.

Contoh output:

```
Akan mengganti isi database dengan:
  layanan=7  addon=3  gallery=6  pelanggan=10  pemesanan=1
  file_foto=1  users=2  auth_limit=0
Lanjutkan? [y/N] y
Migrasi selesai. Aplikasi memakai PostgreSQL; skrip ini tidak menghapus
atau membuat cadangan `data/db.json` secara otomatis. Simpan JSON lama
secara terpisah setelah verifikasi berhasil.
```

### Argumen non-interaktif (untuk CI/CD)

Set `MIGRATE_YES=1` sebelum menjalankan untuk melewati prompt:

```
MIGRATE_YES=1 php bin/migrate.php
```

(Pengeditan kecil: tambahkan satu baris di awal `bin/migrate.php` jika
diperlukan — saat ini hanya versi interaktif yang tersedia; minta
dev bila butuh mode otomatis.)

---

## 6. Verifikasi hasil migrasi

```
php bin/db-check.php
```

Output (jumlah baris saat ini di PostgreSQL):

```
OK   layanan    pg=7
OK   addon      pg=3
OK   gallery    pg=6
OK   pelanggan  pg=10
OK   pemesanan  pg=1
OK   file_foto  pg=1
OK   users      pg=2
OK   auth_limit pg=0
```

Skrip keluar dengan kode 0 jika semua tabel berhasil dibaca, 1 jika
koneksi atau pembacaan PostgreSQL gagal.

Verifikasi manual via SQL:

```sql
SELECT COUNT(*) FROM layanan;       -- expect 7
SELECT COUNT(*) FROM addon;         -- expect 3
SELECT COUNT(*) FROM gallery;       -- expect 6
SELECT COUNT(*) FROM pelanggan;     -- expect 10
SELECT COUNT(*) FROM pemesanan;     -- expect 1
SELECT COUNT(*) FROM file_foto;     -- expect 1
SELECT COUNT(*) FROM users;         -- expect 2

-- Cek 1 baris sampel (struktur harus lengkap)
SELECT id, kode, status, bayar, total
FROM pemesanan LIMIT 1;

-- Cek relasi masih utuh
SELECT p.kode, p.layanan, c.nama
FROM pemesanan p
JOIN pelanggan c ON c.id = p.pelanggan_id;
```

---

## 7. Jalankan aplikasi

Server bawaan PHP (development):

```
php -S localhost:8000 -t public router.php
```

Apache / Nginx / Laragon: arahkan document root ke `public/`
(mod_rewrite aktif, `AllowOverride All`).

---

## 8. Rollback (jika perlu membatalkan)

Migrasi di §5 bersifat **replace-all** — saat ini dijalankan,
isi tabel lama (jika sudah ada produksi) ditimpa. Untuk mengembalikan:

1. Simpan dulu data sebelum migrasi:

   ```
   pg_dump -U simasif -d simasif_flamboyan_studio > before.sql
   ```

2. Jika migrasi gagal di tengah, transaksi otomatis `ROLLBACK`;
   tabel tetap dalam keadaan sebelum §5.

3. Untuk impor ulang dari JSON, pulihkan file cadangan ke
  `data/db.json`, lalu jalankan `bin/migrate.php`. Perhatian: tindakan
  ini mengganti seluruh isi database PostgreSQL.

---

## 9. Pertimbangan produksi

### TLS / koneksi aman

```
psql "host=db.internal port=5432 dbname=simasif_flamboyan_studio \
      user=simasif sslmode=require sslcert=client.crt \
      sslkey=client.key" -f db/schema.sql
```

Modifikasi DSN di `src/DbConfig.php` bila butuh `sslmode=require`,
`channel_binding=require`, dsb. (Aplikasi memakai driver `pgsql:`
bawaan PHP.)

### Backup berkala

```
pg_dump -U simasif -d simasif_flamboyan_studio -Fc -f backup.dump
pg_restore -U simasif -d simasif_flamboyan_studio --clean backup.dump
```

### Pooling / banyak koneksi

Aplikasi PHP membuka satu koneksi PDO per request. Untuk traffic
tinggi, gunakan **pgbouncer** di depan PostgreSQL dengan mode
`transaction`. Sesuaikan `DB_HOST`/`DB_PORT` ke endpoint pgbouncer.

### File gambar

Berkas gambar tetap di filesystem:

| Folder | Isi | Diakses dari |
| --- | --- | --- |
| `public/uploads/` | Gambar galeri layanan (URL `/uploads/...`) | Publik (lewat HTTP) |
| `data/foto/` | Foto hasil & referensi pemesanan | Endpoint terotentikasi |
| `data/bukti/` | Bukti pembayaran | Endpoint terotentikasi |

Pastikan ketiga folder di-backup bersama DB. Saat backup DB saja,
hanya path/nama file yang tersimpan — bukan isi gambarnya.

---

## 10. Troubleshooting

### `Koneksi PostgreSQL gagal: …`

- Cek `DB_HOST/DB_PORT` bisa dijangkau dari server aplikasi:

  ```
  psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c '\conninfo'
  ```

- Pastikan `pg_hba.conf` mengizinkan koneksi dari host aplikasi.
- Pastikan firewall membuka port 5432 (atau port kustom).

### `permission denied for table …`

Pengguna aplikasi tidak punya hak yang cukup. Ulangi langkah §2
(GRANT).

### `duplicate key value violates unique constraint`

Data JSON punya nilai yang seharusnya unik tapi disimpan dua kali
(mis. `users.email`, `pemesanan.kode`). Perbaiki JSON lalu jalankan
ulang `bin/migrate.php`.

### `null value in column "…" violates not-null constraint`

Kolom NOT NULL di skema terisi `null` di JSON. Biasanya muncul bila
data JSON lebih lawas dari yang schema harapkan — periksa isi
entri yang gagal:

```
psql -U simasif -d simasif_flamboyan_studio -c '\d layanan'
```

### `invalid input syntax for type boolean: ""` saat migrasi

PHP 8.x + PDO_PGSQL dengan `EMULATE_PREPARES=false` mengirim PHP
`false` sebagai string kosong, yang ditolak kolom `BOOLEAN`.
`Db.php` sudah mengatasinya dengan mengubah bool ke literal PG
`'true'`/`'false'` lewat helper `Db::b()`. Pastikan `src/Db.php`
yang dipakai versi terbaru (lihat `git log src/Db.php` atau
`php -r 'require "src/Db.php"; var_dump(method_exists("Db","b"));'`).

### Aplikasi tiba-tiba 500 setelah migrasi

- Cek log PHP (`error_log` / `php-fpm` log).
- Pesan yang jelas muncul bila DB tak terjangkau; pesan umum
  "Kesalahan server." muncul untuk исключений lain.
- Verifikasi env var di-load: `php -r 'echo getenv("DB_NAME");'`.

---

## 11. Daftar perubahan kode (ringkas)

| File | Status | Keterangan |
| --- | --- | --- |
| `db/schema.sql` | baru | Skema PostgreSQL |
| `src/DbConfig.php` | baru | Pembacaan env-var koneksi |
| `src/Db.php` | **diubah** | Adapter PostgreSQL, antarmuka tetap array |
| `bin/migrate.php` | baru | Impor `data/db.json` ke PG |
| `bin/db-check.php` | baru | Verifikasi jumlah baris |
| `bin/buat-user.php` | tidak berubah | Sudah pakai `Db::write()` |
| `README.md` | diperbarui | Petunjuk singkat |
| `src/Auth.php` | komentar saja | Tidak ada perubahan kode |
| `public/*.html`, `public/js/*.js`, `pages/**/*.html` | **tidak berubah** | Frontend utuh |
