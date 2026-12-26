-- Improve customer account lookup performance.
CREATE INDEX idx_bank_accounts_customer_id
ON bank_accounts (customer_id);

-- Improve account transaction history retrieval.
CREATE INDEX idx_transactions_account_created
ON transactions (account_id, created_at DESC);