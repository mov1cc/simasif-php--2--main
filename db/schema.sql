-- ============================================================
-- SIMASIF - Skema PostgreSQL
-- Tujuan: migrasi dari data/db.json ke PostgreSQL sebagai DB utama.
--
-- Pemakaian:
--   psql -U postgres -d simasif_flamboyan_studio -f db/schema.sql
--
-- Catatan:
--   * Semua kolom tanggal/waktu disimpan sebagai TEXT ISO 8601
--     (mis. "2026-11-15T17:36:33+07:00") agar identik dengan
--     format yang dipakai pada db.json lama. Tidak ada konversi
--     di sisi aplikasi.
--   * Susunan/array di dalam JSON (harga_pilihan, output,
--     history, addons, dst.) disimpan sebagai JSONB.
--   * ID tetap berupa TEXT dengan prefiks (s..., a..., o... dst.)
--     supaya konsisten dengan format lama.
-- ============================================================

-- Tabel utama: layanan
CREATE TABLE IF NOT EXISTS layanan (
    id                TEXT PRIMARY KEY,
    aktif             BOOLEAN NOT NULL,
    sesi              INTEGER NOT NULL DEFAULT 0,
    dibuat            TEXT NOT NULL,
    nama              TEXT NOT NULL,
    jenis_harga       TEXT NOT NULL CHECK (jenis_harga IN ('tunggal','pilihan')),
    harga_tunggal     INTEGER,
    harga_pilihan     JSONB NOT NULL DEFAULT '[]'::jsonb,
    keterangan_harga  TEXT NOT NULL CHECK (keterangan_harga IN ('layanan','foto')),
    durasi            JSONB NOT NULL,
    estimasi_hasil    JSONB,
    maks_orang        INTEGER,
    deskripsi         TEXT,
    output            JSONB NOT NULL,
    kebutuhan_jadwal  BOOLEAN NOT NULL,
    tampil_publik     BOOLEAN NOT NULL
);

-- Tabel add-on (tergantung layanan)
CREATE TABLE IF NOT EXISTS addon (
    id                TEXT PRIMARY KEY,
    layanan_id        TEXT NOT NULL REFERENCES layanan(id) ON DELETE CASCADE,
    aktif             BOOLEAN NOT NULL,
    urutan            INTEGER NOT NULL,
    nama              TEXT NOT NULL,
    jenis_harga       TEXT NOT NULL CHECK (jenis_harga IN ('tunggal','pilihan')),
    harga_tunggal     INTEGER,
    keterangan_harga  TEXT CHECK (keterangan_harga IN ('non','foto','pcs')),
    pilihan_harga     JSONB NOT NULL DEFAULT '[]'::jsonb,
    deskripsi         TEXT,
    durasi            JSONB
);

-- Tabel galeri layanan
CREATE TABLE IF NOT EXISTS gallery (
    id          TEXT PRIMARY KEY,
    layanan_id  TEXT NOT NULL REFERENCES layanan(id) ON DELETE CASCADE,
    url         TEXT NOT NULL,
    caption     TEXT NOT NULL DEFAULT '',
    cover       BOOLEAN NOT NULL DEFAULT FALSE,
    urutan      INTEGER NOT NULL
);

-- Tabel pelanggan
CREATE TABLE IF NOT EXISTS pelanggan (
    id          TEXT PRIMARY KEY,
    pemesanan   INTEGER NOT NULL DEFAULT 0,
    berjalan    INTEGER NOT NULL DEFAULT 0,
    terdaftar   TEXT NOT NULL,
    nama        TEXT NOT NULL,
    nomor       TEXT NOT NULL
);

-- Tabel akun internal (pegawai/owner)
CREATE TABLE IF NOT EXISTS users (
    id              TEXT PRIMARY KEY,
    email           TEXT NOT NULL UNIQUE,
    nomor           TEXT,
    nama            TEXT NOT NULL,
    role            TEXT NOT NULL CHECK (role IN ('owner','pegawai')),
    password_hash   TEXT NOT NULL,
    aktif           BOOLEAN NOT NULL DEFAULT TRUE,
    pw_changed      BIGINT NOT NULL DEFAULT 0,
    dibuat          TEXT NOT NULL,
    terakhir_masuk  TEXT
);

-- Tabel pemesanan (snapshot saat pemesanan dibuat)
CREATE TABLE IF NOT EXISTS pemesanan (
    id               TEXT PRIMARY KEY,
    kode             TEXT NOT NULL UNIQUE,
    status           TEXT NOT NULL,
    bayar            TEXT NOT NULL,
    dibuat           TEXT NOT NULL,
    pelanggan_id     TEXT NOT NULL REFERENCES pelanggan(id),
    nama             TEXT NOT NULL,
    nomor            TEXT NOT NULL,
    layanan_id       TEXT NOT NULL REFERENCES layanan(id),
    layanan          TEXT NOT NULL,
    jadwal           TEXT,
    durasi_menit     INTEGER NOT NULL,
    pegawai          TEXT NOT NULL,
    catatan_khusus   TEXT,
    output           JSONB NOT NULL,
    output_pilihan   JSONB NOT NULL,
    pilihan_harga    TEXT,
    harga_layanan    INTEGER NOT NULL,
    jumlah_foto      INTEGER,
    addons           JSONB NOT NULL,
    total            INTEGER NOT NULL,
    metode           TEXT,
    bukti_file       TEXT,
    bukti_waktu      TEXT,
    bayar_referensi  TEXT,
    bayar_alasan     TEXT NOT NULL DEFAULT '',
    bayar_waktu      TEXT,
    bayar_pegawai    TEXT,
    history          JSONB NOT NULL DEFAULT '[]'::jsonb
);

-- Tabel file foto (hasil & referensi)
CREATE TABLE IF NOT EXISTS file_foto (
    id            TEXT PRIMARY KEY,
    pemesanan_id  TEXT NOT NULL REFERENCES pemesanan(id) ON DELETE CASCADE,
    jenis         TEXT NOT NULL CHECK (jenis IN ('hasil','ref')),
    file          TEXT NOT NULL,
    caption       TEXT NOT NULL DEFAULT '',
    ket           TEXT,
    urutan        INTEGER NOT NULL,
    dibuat        TEXT NOT NULL,
    pegawai       TEXT NOT NULL,
    nama_asli     TEXT,
    ukuran        INTEGER
);

-- Tabel rate-limit auth (pembatas percobaan login/pemesanan publik)
CREATE TABLE IF NOT EXISTS auth_limit (
    key   TEXT PRIMARY KEY,
    n     INTEGER NOT NULL DEFAULT 0,
    t     BIGINT NOT NULL,
    lock  BIGINT NOT NULL DEFAULT 0
);

-- Audit log: append-only, TIDAK ikut snapshot Db::read()/write()
CREATE TABLE IF NOT EXISTS audit_log (
    id         BIGSERIAL PRIMARY KEY,
    waktu      TIMESTAMPTZ NOT NULL DEFAULT now(),
    user_id    TEXT,
    user_nama  TEXT NOT NULL DEFAULT '-',
    role       TEXT NOT NULL DEFAULT '-',
    modul      TEXT NOT NULL,
    aktivitas  TEXT NOT NULL,
    detail     JSONB,
    ip         TEXT NOT NULL DEFAULT '-'
);

CREATE TABLE IF NOT EXISTS password_reset (
    id          BIGSERIAL PRIMARY KEY,
    user_id     TEXT NOT NULL,
    token_hash  TEXT NOT NULL UNIQUE,
    dibuat      TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    ip          TEXT NOT NULL DEFAULT '-'
);

-- ===== Indeks untuk pola akses yang ada di endpoint =====
CREATE INDEX IF NOT EXISTS idx_addon_layanan       ON addon (layanan_id);
CREATE INDEX IF NOT EXISTS idx_addon_layanan_order ON addon (layanan_id, urutan);
CREATE INDEX IF NOT EXISTS idx_gallery_layanan     ON gallery (layanan_id);
CREATE INDEX IF NOT EXISTS idx_gallery_order       ON gallery (layanan_id, urutan);
CREATE INDEX IF NOT EXISTS idx_pelanggan_nomor     ON pelanggan (nomor);

CREATE INDEX IF NOT EXISTS idx_pemesanan_pelanggan ON pemesanan (pelanggan_id);
CREATE INDEX IF NOT EXISTS idx_pemesanan_layanan   ON pemesanan (layanan_id);
CREATE INDEX IF NOT EXISTS idx_pemesanan_status    ON pemesanan (status);
CREATE INDEX IF NOT EXISTS idx_pemesanan_bayar     ON pemesanan (bayar);
CREATE INDEX IF NOT EXISTS idx_pemesanan_jadwal    ON pemesanan (jadwal);
CREATE INDEX IF NOT EXISTS idx_pemesanan_dibuat    ON pemesanan (dibuat);

CREATE INDEX IF NOT EXISTS idx_file_foto_pemesanan ON file_foto (pemesanan_id);
CREATE INDEX IF NOT EXISTS idx_file_foto_order     ON file_foto (pemesanan_id, jenis, urutan);

CREATE INDEX IF NOT EXISTS idx_audit_waktu ON audit_log (waktu DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_audit_modul ON audit_log (modul, waktu DESC);
CREATE INDEX IF NOT EXISTS idx_audit_user  ON audit_log (user_nama, waktu DESC);

CREATE INDEX IF NOT EXISTS idx_pr_user ON password_reset (user_id);
CREATE INDEX IF NOT EXISTS idx_pr_exp  ON password_reset (expires_at);

-- ===== FUNCTION =====

-- Total pemesanan = harga layanan + sum(harga * qty) semua add on/item
CREATE OR REPLACE FUNCTION fn_hitung_total(p_harga_layanan integer, p_addons jsonb)
RETURNS integer
LANGUAGE sql IMMUTABLE AS $$
    SELECT p_harga_layanan + COALESCE((
        SELECT SUM(COALESCE((a->>'harga')::int, 0) * COALESCE((a->>'qty')::int, 1))
        FROM jsonb_array_elements(COALESCE(p_addons, '[]'::jsonb)) a
    ), 0)::int
$$;

-- Waktu verifikasi pembayaran: bayar_waktu, jika kosong ambil dari riwayat, jika tidak ada pakai waktu dibuat
CREATE OR REPLACE FUNCTION fn_waktu_bayar(p_bayar_waktu text, p_history jsonb, p_dibuat text)
RETURNS timestamptz
LANGUAGE sql STABLE AS $$
    SELECT COALESCE(
        NULLIF(p_bayar_waktu, '')::timestamptz,
        (SELECT (h->>'waktu')::timestamptz
           FROM jsonb_array_elements(COALESCE(p_history, '[]'::jsonb)) h
          WHERE h->>'status' = 'Pembayaran Diverifikasi' LIMIT 1),
        p_dibuat::timestamptz)
$$;

-- ===== TRIGGER 1: total pemesanan selalu konsisten =====
CREATE OR REPLACE FUNCTION trg_fn_pemesanan_total() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.total := fn_hitung_total(NEW.harga_layanan, NEW.addons);
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_pemesanan_total ON pemesanan;
CREATE TRIGGER trg_pemesanan_total
    BEFORE INSERT OR UPDATE ON pemesanan
    FOR EACH ROW EXECUTE FUNCTION trg_fn_pemesanan_total();

-- ===== TRIGGER 2: audit_log append-only =====
CREATE OR REPLACE FUNCTION trg_fn_audit_log_tolak() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'audit_log bersifat append-only (% ditolak)', TG_OP;
END $$;

DROP TRIGGER IF EXISTS trg_audit_log_append_only ON audit_log;
CREATE TRIGGER trg_audit_log_append_only
    BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION trg_fn_audit_log_tolak();

-- ===== VIEW: pendapatan harian (hanya pembayaran Lunas, hari WIB) =====
CREATE OR REPLACE VIEW v_pendapatan_harian AS
SELECT (fn_waktu_bayar(bayar_waktu, history, dibuat) AT TIME ZONE 'Asia/Jakarta')::date AS tgl,
       COUNT(*)::int      AS transaksi,
       SUM(total)::bigint AS total
FROM pemesanan
WHERE bayar = 'Lunas'
GROUP BY 1;