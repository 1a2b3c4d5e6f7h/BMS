
const pool = require('../../config/db');
const { createAuditLog } = require('../audit/audit.service');

async function createTransfer(req, res) {
    let client;
    let transactionStarted = false;

    try {
        const {
            source_account_id,
            destination_account_number,
            amount
        } = req.body ?? {};
        const idempotencyKey = req.get('Idempotency-Key');

        if (
            typeof idempotencyKey !== 'string' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)
            ) {
                return res.status(400).json({
                status: 'error',
                message: 'A valid Idempotency-Key UUID header is required.'
                });
            }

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
                    : '';
         const amountPattern = /^(0|[1-9]\d{0,15})(\.\d{1,2})?$/;

        if (!amountPattern.test(amountText) )       
             return res.status(400).json({
                status: 'error',
                message: 'Transfer amount must be a positive decimal amount with at most 16 integer digits and 2 decimal places.'
            });
        
    
        //
        const [integerPart, fractionalPart = ''] = amountText.split('.');

            const isPositive =
                integerPart !== '0' ||
                /[1-9]/.test(fractionalPart);

            if (!isPositive) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Transfer amount must be greater than zero.'
                });
            }
        // Normalize the amount to exactly two decimal places.
      const normalizedAmount =
    `${integerPart}.${fractionalPart.padEnd(2, '0')}`;
        // 4. Get a database connection.
        client = await pool.connect();

        // 5. Start database transaction.
        await client.query('BEGIN');
        transactionStarted = true;
        // 6. Find and lock both accounts.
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
        // 13. Create transfer record.
         const transferResult = await client.query(
        `INSERT INTO transfers
            (source_account_id, destination_account_id, amount, status, idempotency_key)
        VALUES ($1, $2, $3, 'PENDING', $4)
        ON CONFLICT (idempotency_key) DO NOTHING
        RETURNING *`,
        [
            source_account_id,
            destinationAccount.account_id,
            normalizedAmount,
            idempotencyKey
           ]
       );
                if (transferResult.rows.length === 0) {
            const existingResult = await client.query(
                `SELECT
                    transfer_id,
                    source_account_id,
                    destination_account_id,
                    amount,
                    response_payload
                FROM transfers
                WHERE idempotency_key = $1`,
                [idempotencyKey]
            );

            const existingTransfer = existingResult.rows[0];

            await client.query('ROLLBACK');
            transactionStarted = false;

            if (!existingTransfer) {
                return res.status(500).json({
                    status: 'error',
                    message: 'Unable to retrieve the original transfer.'
                });
            }

            const sameRequest =
                String(existingTransfer.source_account_id) === String(source_account_id) &&
                String(existingTransfer.destination_account_id) === String(destinationAccount.account_id) &&
                 String(existingTransfer.amount) === normalizedAmount

            if (!sameRequest) {
                return res.status(409).json({
                    status: 'error',
                    message: 'This idempotency key was already used for a different transfer.'
                });
            }

            if (!existingTransfer.response_payload) {
                return res.status(409).json({
                    status: 'error',
                    message: 'The original transfer response is not available.'
                });
            }


            return res.status(200).json(existingTransfer.response_payload);
        }
        // 14. Deduct money from the source account.
        const balanceResult = await client.query(
            `UPDATE bank_accounts
             SET balance = balance - $1
             WHERE account_id = $2
               AND balance >= $1
             RETURNING *`,
            [normalizedAmount, source_account_id]
        );

        if (balanceResult.rows.length === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(409).json({
                status: 'error',
                message: 'Insufficient balance. Transfer amount cannot exceed available balance.'
            });
        }
        const transferId = transferResult.rows[0].transfer_id;

        // 15. Add money to the destination account.
        const destinationBalanceResult = await client.query(
            `UPDATE bank_accounts
             SET balance = balance + $1
             WHERE account_id = $2
             RETURNING *`,
            [normalizedAmount, destinationAccount.account_id]
        );

        // 16. Record outgoing transaction.
        const outgoingResult = await client.query(
            `INSERT INTO transactions
                (account_id, transfer_id, transaction_type, amount, status)
             VALUES ($1, $2, 'TRANSFER_OUT', $3, 'COMPLETED')
             RETURNING *`,
            [source_account_id, transferId, normalizedAmount]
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
                normalizedAmount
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
        const {
            response_payload,
            ...transfer
        } = completedTransferResult.rows[0];
        const responsePayload = {
            status: 'success',
            message: 'Transfer completed successfully.',
            data: {
                transfer,
                source_account: balanceResult.rows[0],
                destination_account: destinationBalanceResult.rows[0],
                transactions: [
                    outgoingResult.rows[0],
                    incomingResult.rows[0]
                ]
            }
        };
         await client.query(
            `UPDATE transfers
            SET response_payload = $1::jsonb
            WHERE transfer_id = $2`,
            [JSON.stringify(responsePayload), transferId]
        );
        // Record the successful transfer in the audit log.
    await createAuditLog(client, {
        user_id: req.user.userId,
        actor_role: req.user.role,
        action: 'TRANSFER_COMPLETED',
        entity_type: 'TRANSFER',
        entity_id: transferId,
        result: 'SUCCESS',
        details: {
            source_account_id: sourceAccount.account_id,
            destination_account_id: destinationAccount.account_id,
            amount: normalizedAmount
        },
        ip_address: req.ip,
        user_agent: req.get('user-agent') || null
    });
        // 19. Commit all database changes.
        await client.query('COMMIT');
        transactionStarted = false;

        // 20. Return successful response.
        return res.status(201).json(responsePayload);

}
catch (error) {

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
