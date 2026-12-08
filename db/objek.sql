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