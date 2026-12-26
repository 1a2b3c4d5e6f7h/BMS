CREATE TABLE auth_sessions (
    session_id UUID PRIMARY KEY,

    user_id BIGINT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    last_used_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    expires_at TIMESTAMPTZ NOT NULL,

    revoked_at TIMESTAMPTZ,

    device_info TEXT,

    CONSTRAINT fk_auth_sessions_user
        FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE CASCADE,

    CONSTRAINT chk_auth_sessions_expiry
        CHECK (expires_at > created_at),

    CONSTRAINT chk_auth_sessions_revocation
        CHECK (
            revoked_at IS NULL
            OR revoked_at >= created_at
        )
);
CREATE INDEX idx_auth_sessions_user_active
ON auth_sessions(user_id)
WHERE revoked_at IS NULL;