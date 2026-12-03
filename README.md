# SIMASIF - Layanan (frontend HTML/Tailwind + backend PHP native)

Backend: PHP 8.1+ murni, tanpa framework dan tanpa Composer.
Penyimpanan: **PostgreSQL** (melalui PDO). Antarmuka `Db::read()` /
`Db::write()` masih berbentuk array (kompatibel dengan kode lama),
sehingga frontend tidak berubah.

## Menjalankan

Server bawaan PHP (paling mudah):

```
php -S localhost:8000 -t public router.php
```

Buka http://localhost:8000

Apache / XAMPP / Laragon: arahkan document root ke folder `public/`
(mod_rewrite aktif, AllowOverride All).
Pastikan folder `data/bukti/`, `data/foto/`, dan `public/uploads/`
bisa ditulis oleh PHP.

## Konfigurasi Database

Koneksi dikontrol oleh variabel environment:

| Variabel   | Default      | Keterangan                                |
| ---------- | ------------ | ----------------------------------------- |
| `DB_HOST`  | `127.0.0.1`  | Host PostgreSQL                           |
| `DB_PORT`  | `5432`       | Port                                      |
| `DB_NAME`  | `simasif_flamboyan_studio` | Nama basis data                |
| `DB_USER`  | `postgres`   | Pengguna                                  |
| `DB_PASS`  | *(kosong)*   | Kata sandi                                |
| `DB_SCHEMA`| `public`     | Schema opsional                           |

Contoh (Linux/macOS):

```
export DB_HOST=127.0.0.1
export DB_PORT=5432
export DB_NAME=simasif_flamboyan_studio
export DB_USER=simasif
export DB_PASS='rahasia'
php -S localhost:8000 -t public router.php
```

## Migrasi awal dari JSON (opsional, sekali saja)

PostgreSQL adalah satu-satunya sumber data aktif. Aplikasi tidak membaca
`data/db.json`. Jangan jalankan migrasi ulang pada database aktif: skrip
mengganti seluruh isi tabel PostgreSQL. File JSON lama disimpan terpisah
sebagai cadangan.

```
# 1) Buat database
createdb simasif_flamboyan_studio

# 2) Pasang skema
psql -U simasif -d simasif_flamboyan_studio -f db/schema.sql

# 3) Impor data lama
php bin/migrate.php
```

`bin/migrate.php` hanya digunakan saat impor awal, bila `data/db.json`
tersedia. Skrip tidak membuat cadangan otomatis.

Untuk memeriksa koneksi dan jumlah baris PostgreSQL saat ini:

```
php bin/db-check.php
```

Panduan lengkap langkah demi langkah (termasuk backup, rollback,
izin, dan troubleshooting) tersedia di **[MIGRASI.md](MIGRASI.md)**.

## Struktur

- `public/*.html` halaman (Layanan, FormTambahLayanan, FormAddon, Galeri)
- `public/api/index.php` front controller semua endpoint `/api/*`
- `src/Db.php` adapter PostgreSQL (antarmuka array, lihat di bawah)
- `src/DbConfig.php` pembacaan env-var dan `.env` untuk koneksi DB
- `db/schema.sql` skema tabel PostgreSQL
- `bin/migrate.php` migrasi dari `data/db.json`
- `bin/db-check.php` verifikasi jumlah baris
- `bin/buat-user.php` buat akun / reset password (CLI)
- `router.php` router untuk `php -S`

## Endpoint

GET/POST `/api/layanan`; GET/PUT/PATCH/DELETE `/api/layanan/{id}`
GET/POST `/api/add-on?layanan_id=`; PUT `/api/add-on/order`; GET/PUT/PATCH/DELETE `/api/add-on/{id}`
GET/POST `/api/layanan/{id}/gallery`; PUT `.../gallery/order`; PUT/DELETE `.../gallery/{gid}`; PUT `.../gallery/{gid}/image`
GET/POST/PUT/DELETE `/api/pelanggan[/{id}]`
GET/POST `/api/pemesanan`; GET/PATCH `/api/pemesanan/{id}[/status]`
GET `/api/jadwal`, GET `/api/workflow`, GET `/api/dashboard`
GET/POST `/api/transaksi[/{id}[/bukti|/metode|/verifikasi|/tolak]]`
GET `/api/publik/layanan[/{id}]`; GET `/api/publik/jadwal`
POST `/api/publik/pemesanan`, `/api/publik/pemesanan/pratinjau`
GET `/api/publik/pemesanan/{kode}`; GET/POST `/api/publik/pemesanan/{kode}/pembayaran`
POST/DELETE `/api/publik/pemesanan/{kode}/file[/{fid}[/berkas]]`
POST `/api/auth/login`, POST `/api/auth/logout`, GET `/api/auth/me`

Validasi gagal = HTTP `422 { "errors": { "kolom": "pesan" } }`.

## Catatan Backend

- `Db::read()` mengembalikan struktur array yang sama persis dengan
  db.json lama; cache per-request di-skip secara otomatis setelah
  penulisan.
- `Db::write($fn)` membuka transaksi, memuat snapshot ke array,
  menjalankan callback, lalu menyinkronkan isi tabel (replaceAll)
  bila callback mengembalikan status `< 400`. Pada status `>= 400`
  transaksi di-rollback sehingga DB tidak berubah.
- Skema menggunakan `JSONB` untuk field majemuk
  (`harga_pilihan`, `output`, `history`, `addons`, ...) dan
  menyimpan waktu sebagai `TEXT` ISO 8601 agar identik dengan format
  JSON lama (tidak ada konversi tz di sisi aplikasi).
- Berkas gambar tetap disimpan di filesystem:
  - `public/uploads/` untuk galeri layanan (diakses publik lewat URL)
  - `data/foto/` untuk foto hasil & referensi pemesanan
  - `data/bukti/` untuk bukti pembayaran
- Untuk produksi: jalankan PostgreSQL di belakang TLS, setel
  `DB_PASS` dari secret manager, dan pastikan hanya peran aplikasi
  yang memiliki hak最小 (`CONNECT`, `USAGE`, `SELECT/INSERT/UPDATE/DELETE`
  pada tabel, `USAGE` pada sequence).
