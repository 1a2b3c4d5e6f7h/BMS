-- Add an idempotency key to each transfer.
ALTER TABLE transfers
ADD COLUMN idempotency_key UUID;

-- Assign unique keys to existing transfers.
UPDATE transfers
SET idempotency_key = gen_random_uuid()
WHERE idempotency_key IS NULL;

-- Require every new transfer to have a key.
ALTER TABLE transfers
ALTER COLUMN idempotency_key SET NOT NULL;

-- Prevent duplicate transfer requests.
ALTER TABLE transfers
ADD CONSTRAINT uq_transfers_idempotency_key
UNIQUE (idempotency_key);