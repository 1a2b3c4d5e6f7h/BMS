
const pool = require('../../config/db');

async function createTransfer(req, res) {
    let client;
    let transactionStarted = false;

    try {
        const {
            source_account_id,
            destination_account_number,
            amount
        } = req.body ?? {};

        // 1. Validate source account ID.
        if (!/^[1-9]\d*$/.test(String(source_account_id ?? ''))) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid source account ID.'
            });
        }

        // 2. Validate destination account number.
        const destinationAccountNumber =
            typeof destination_account_number === 'string'
                ? destination_account_number.trim()
                : '';

        if (!destinationAccountNumber) {
            return res.status(400).json({
                status: 'error',
                message: 'A valid destination account number is required.'
            });
        }

        // 3. Validate transfer amount.
        const amountText =
            typeof amount === 'string'
                ? amount.trim()
                : typeof amount === 'number' && Number.isFinite(amount)
                    ? String(amount)
                    : '';

        if (
            !/^\d+(\.\d{1,2})?$/.test(amountText) ||
            !Number.isFinite(Number(amountText)) ||
            Number(amountText) <= 0
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Transfer amount must be a valid positive number with at most two decimal places.'
            });
        }

        // 4. Get a database connection.
        client = await pool.connect();

        // 5. Start database transaction.
        await client.query('BEGIN');
        transactionStarted = true;

        // 6. Find and lock both accounts.
        // Source is identified by account ID.
        // Destination is identified by account number.
        // ORDER BY ensures a consistent locking order.
        const accountsResult = await client.query(
            `SELECT account_id, account_number, customer_id, status, balance
             FROM bank_accounts
             WHERE account_id = $1
                OR account_number = $2
             ORDER BY account_id
             FOR UPDATE`,
            [source_account_id, destinationAccountNumber]
        );

        // 7. Identify the source and destination accounts.
        const sourceAccount = accountsResult.rows.find(
            account =>
                String(account.account_id) === String(source_account_id)
        );

        const destinationAccount = accountsResult.rows.find(
            account =>
                account.account_number === destinationAccountNumber
        );

        // 8. Check whether both accounts exist.
        if (!sourceAccount || !destinationAccount) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(404).json({
                status: 'error',
                message: 'Source or destination account not found.'
            });
        }

        // 9. Prevent transfers to the same account.
        if (
            String(sourceAccount.account_id) ===
            String(destinationAccount.account_id)
        ) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(400).json({
                status: 'error',
                message: 'Source and destination accounts must be different.'
            });
        }

        // 10. Verify source account ownership.
        if (
            String(sourceAccount.customer_id) !==
            String(req.user.customerId)
        ) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(404).json({
                status: 'error',
                message: 'Source account not found.'
            });
        }

        // 11. Check source account status.
        if (sourceAccount.status !== 'ACTIVE') {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(400).json({
                status: 'error',
                message: 'The source account must be active.'
            });
        }

        // 12. Check destination account status.
        if (destinationAccount.status !== 'ACTIVE') {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(400).json({
                status: 'error',
                message: 'The destination account must be active.'
            });
        }

        // 13. Deduct money from the source account.
        // The balance condition prevents overdrawing.
        const balanceResult = await client.query(
            `UPDATE bank_accounts
             SET balance = balance - $1
             WHERE account_id = $2
               AND balance >= $1
             RETURNING *`,
            [amountText, source_account_id]
        );

        if (balanceResult.rows.length === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(409).json({
                status: 'error',
                message: 'Insufficient balance. Transfer amount cannot exceed available balance.'
            });
        }

        // 14. Create transfer record.
        const transferResult = await client.query(
            `INSERT INTO transfers
                (source_account_id, destination_account_id, amount, status)
             VALUES ($1, $2, $3, 'PENDING')
             RETURNING *`,
            [
                source_account_id,
                destinationAccount.account_id,
                amountText
            ]
        );

        const transferId = transferResult.rows[0].transfer_id;

        // 15. Add money to the destination account.
        const destinationBalanceResult = await client.query(
            `UPDATE bank_accounts
             SET balance = balance + $1
             WHERE account_id = $2
             RETURNING *`,
            [amountText, destinationAccount.account_id]
        );

        // 16. Record outgoing transaction.
        const outgoingResult = await client.query(
            `INSERT INTO transactions
                (account_id, transfer_id, transaction_type, amount, status)
             VALUES ($1, $2, 'TRANSFER_OUT', $3, 'COMPLETED')
             RETURNING *`,
            [source_account_id, transferId, amountText]
        );

        // 17. Record incoming transaction.
        const incomingResult = await client.query(
            `INSERT INTO transactions
                (account_id, transfer_id, transaction_type, amount, status)
             VALUES ($1, $2, 'TRANSFER_IN', $3, 'COMPLETED')
             RETURNING *`,
            [
                destinationAccount.account_id,
                transferId,
                amountText
            ]
        );

        // 18. Mark transfer as completed.
        const completedTransferResult = await client.query(
            `UPDATE transfers
             SET status = 'COMPLETED'
             WHERE transfer_id = $1
             RETURNING *`,
            [transferId]
        );

        // 19. Commit all database changes.
        await client.query('COMMIT');
        transactionStarted = false;

        // 20. Return successful response.
        return res.status(201).json({
            status: 'success',
            message: 'Transfer completed successfully.',
            data: {
                transfer: completedTransferResult.rows[0],
                source_account: balanceResult.rows[0],
                destination_account: destinationBalanceResult.rows[0],
                transactions: [
                    outgoingResult.rows[0],
                    incomingResult.rows[0]
                ]
            }
        });

    } catch (error) {

        // Roll back if an error occurs before COMMIT.
        if (client && transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error(
                    'Rollback failed:',
                    rollbackError.message
                );
            }
        }

        console.error(
            'Failed to process transfer:',
            error.message
        );

        if (error.code === '22003') {
            return res.status(400).json({
                status: 'error',
                message: 'Transfer amount exceeds the permitted range.'
            });
        }

        return res.status(500).json({
            status: 'error',
            message: 'Internal server error.'
        });

    } finally {

        // Always release the database connection.
        if (client) {
            client.release();
        }
    }
}

module.exports = {
    createTransfer
};
