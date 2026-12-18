ALTER TABLE pending_registrations
    ADD COLUMN delivery_nonce TEXT,
    ADD COLUMN delivery_locale TEXT,
    ADD COLUMN delivery_at TIMESTAMPTZ,
    ADD COLUMN delivery_attempts INTEGER NOT NULL DEFAULT 0,
    ADD CONSTRAINT pending_registrations_delivery_valid CHECK (
        delivery_attempts >= 0 AND
        ((delivery_at IS NULL AND delivery_nonce IS NULL AND delivery_locale IS NULL)
        OR (delivery_at IS NOT NULL AND delivery_nonce IS NOT NULL AND delivery_locale IS NOT NULL))
    );

CREATE INDEX pending_registrations_delivery_at_idx ON pending_registrations(delivery_at);

ALTER TABLE password_resets
    ADD COLUMN delivery_nonce TEXT,
    ADD COLUMN delivery_locale TEXT,
    ADD COLUMN delivery_at TIMESTAMPTZ,
    ADD COLUMN delivery_attempts INTEGER NOT NULL DEFAULT 0,
    ADD CONSTRAINT password_resets_delivery_valid CHECK (
        delivery_attempts >= 0 AND
        ((delivery_at IS NULL AND delivery_nonce IS NULL AND delivery_locale IS NULL)
        OR (delivery_at IS NOT NULL AND delivery_nonce IS NOT NULL AND delivery_locale IS NOT NULL))
    );

CREATE INDEX password_resets_delivery_at_idx ON password_resets(delivery_at);
