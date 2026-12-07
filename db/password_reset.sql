CREATE TABLE IF NOT EXISTS password_reset (
    id          BIGSERIAL PRIMARY KEY,
    user_id     TEXT NOT NULL,
    token_hash  TEXT NOT NULL UNIQUE,
    dibuat      TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    ip          TEXT NOT NULL DEFAULT '-'
);
CREATE INDEX IF NOT EXISTS idx_pr_user ON password_reset (user_id);
CREATE INDEX IF NOT EXISTS idx_pr_exp  ON password_reset (expires_at);