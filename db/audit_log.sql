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
CREATE INDEX IF NOT EXISTS idx_audit_waktu ON audit_log (waktu DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_audit_modul ON audit_log (modul, waktu DESC);
CREATE INDEX IF NOT EXISTS idx_audit_user  ON audit_log (user_nama, waktu DESC);