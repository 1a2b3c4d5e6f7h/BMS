
BEGIN;

CREATE TABLE audit_logs (
    audit_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id BIGINT,

    actor_role VARCHAR(20),

    action VARCHAR(100) NOT NULL,

    entity_type VARCHAR(50),

    entity_id BIGINT,

    result VARCHAR(10) NOT NULL,

    details JSONB NOT NULL DEFAULT '{}'::jsonb,

    ip_address INET,

    user_agent TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_audit_logs_user
        FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_audit_logs_actor_role
        CHECK (
            actor_role IS NULL OR
            actor_role IN ('CUSTOMER', 'EMPLOYEE', 'ADMIN')
        ),

    CONSTRAINT chk_audit_logs_result
        CHECK (result IN ('SUCCESS', 'FAILURE')),

    CONSTRAINT chk_audit_logs_details
        CHECK (jsonb_typeof(details) = 'object'),

    CONSTRAINT chk_audit_logs_action
        CHECK (LENGTH(TRIM(action)) > 0)
);

-- Retrieve audit events belonging to a particular user.
CREATE INDEX idx_audit_logs_user_created
ON audit_logs (user_id, created_at DESC);

-- Retrieve audit history for a particular resource.
CREATE INDEX idx_audit_logs_entity_created
ON audit_logs (entity_type, entity_id, created_at DESC);

-- Retrieve recent audit events across the system.
CREATE INDEX idx_audit_logs_created
ON audit_logs (created_at DESC);

COMMIT;