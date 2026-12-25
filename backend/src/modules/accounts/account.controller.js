
const pool = require('../../config/db');
 const { createAuditLog } = require('../audit/audit.service');
//........Create a new bank account........!!!!

async function createAccount(req, res, next) {
        try {
            
        const {
        account_number,
        account_type
    } = req.body;

    let customer_id;

    if (req.user.role === 'CUSTOMER') {
        customer_id = req.user.customerId;
    } else {
        customer_id = req.body.customer_id;
    }

            // Validate required fields.
            if (!account_number || !customer_id || !account_type) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Account number, customer ID, and account type are required.'
                });
            }

            // Validate account type.
            if (!['SAVINGS', 'CURRENT'].includes(account_type)) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Account type must be SAVINGS or CURRENT.'
                });
            }

            // Check whether the customer exists.
            const customer = await pool.query(
                'SELECT customer_id FROM customers WHERE customer_id = $1',
                [customer_id]
            );

            if (customer.rows.length === 0) {
                return res.status(404).json({
                    status: 'error',
                    message: 'Customer not found.'
                });
            }

            // Create the bank account.
            const result = await pool.query(
                `INSERT INTO bank_accounts
                    (account_number, customer_id, account_type)
                VALUES ($1, $2, $3)
                RETURNING *`,
                [account_number, customer_id, account_type]
            );

            res.status(201).json({
                status: 'success',
                message: 'Bank account created successfully.',
                data: result.rows[0]
            });

        } catch (error) {
            
            // Handle duplicate account number.
            if (error.code === '23505') {
                return res.status(409).json({
                    status: 'error',
                    message: 'Account number already exists.'
                });
            }
            // Handle invalid customer reference.
            if (error.code === '23503') {
                return res.status(409).json({
                    status: 'error',
                    message: 'Customer reference is invalid.'
                });
            }

            // Forward unexpected errors.
            next(error);
        }
}
//........getAllAccounts........!!!!
async function getAllAccounts(req, res, next) {
    try {
        const { status, account_type, customer_id, account_number } = req.query;

        const validStatuses = ['ACTIVE', 'FROZEN', 'CLOSED'];
        const order = (req.query.order || 'ASC').toUpperCase();
        const validAccountTypes = ['SAVINGS', 'CURRENT'];
        const page = Number(req.query.page ?? 1);
        const limit = Number(req.query.limit ?? 10);
        const allowedSortColumns = [
            'account_id',
            'account_number',
            'balance',
            'created_at'
        ];

        const sortBy = req.query.sort_by || 'account_id';
        if (!allowedSortColumns.includes(sortBy)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid sorting column.'
            });
        }
        if (!['ASC', 'DESC'].includes(order)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid sorting direction.'
            });
        }

        if (
            !Number.isInteger(page) ||
            !Number.isInteger(limit) ||
            page < 1 ||
            limit < 1 ||
            limit > 100
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Page must be a positive integer and limit must be between 1 and 100.'
            });
        }

        const offset = (page - 1) * limit;

        if (status && !validStatuses.includes(status)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid account status.'
            });
        }

        if (account_type && !validAccountTypes.includes(account_type)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid account type.'
            });
        }

        if (customer_id && !/^[1-9]\d*$/.test(customer_id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid customer ID.'
            });
        }
            
        const result = await pool.query(
            `SELECT *
            FROM bank_accounts
            WHERE ($1::VARCHAR IS NULL OR status = $1)
            AND ($2::VARCHAR IS NULL OR account_type = $2)
            AND ($3::BIGINT IS NULL OR customer_id = $3)
            AND ($4::VARCHAR IS NULL OR account_number LIKE $4)
            ORDER BY ${sortBy} ${order}
            LIMIT $5 OFFSET $6`,
            [
                status || null,
                account_type || null,
                customer_id || null,
                account_number ? `%${account_number}%` : null,
                limit,
                offset
            ]
        );

        //..........
        const countResult = await pool.query(
            `SELECT COUNT(*)
            FROM bank_accounts
            WHERE ($1::VARCHAR IS NULL OR status = $1)
            AND ($2::VARCHAR IS NULL OR account_type = $2)
            AND ($3::BIGINT IS NULL OR customer_id = $3)
            AND ($4::VARCHAR IS NULL OR account_number LIKE $4)`,
            [
                status || null,
                account_type || null,
                customer_id || null,
                account_number ? `%${account_number}%` : null
            ]
        );
        const totalRecords = Number(countResult.rows[0].count);
        const totalPages = Math.ceil(totalRecords / limit);
        //......

            return res.status(200).json({
            status: 'success',
            data: {
                items: result.rows,
                pagination: {
                    currentPage: page,
                    limit,
                    totalRecords,
                    totalPages
                },
                count: result.rows.length
            }
        });

            } catch (error) {
                next(error);
            }
}
//........getAccountById........!!!!
async function getAccountById(req, res, next) {
    
    try {
        const { id } = req.params;

        const result = await pool.query(
            'SELECT * FROM bank_accounts WHERE account_id = $1',
            [id]
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Account not found.'
            });
        }

        res.status(200).json({
            status: 'success',
            data: result.rows[0]
        });

    } catch (error) {
        next(error);
    }
}
//.....updateAccount status........!!!!
async function updateAccountStatus(req, res, next) {
    try {
        const { id } = req.params;
        const { status } = req.body;
          // Validate the requested status.
        if (!['ACTIVE', 'FROZEN', 'CLOSED'].includes(status)) {
            return res.status(400).json({
                status: 'error',
                message: 'Status must be ACTIVE, FROZEN, or CLOSED.'
            });
        }

        const result = await pool.query(
            'UPDATE bank_accounts SET status = $1 WHERE account_id = $2 RETURNING *',
            [status, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Account not found.'
            });
        }

        res.status(200).json({
            status: 'success',
            data: result.rows[0]
        });

    } catch (error) {
        next(error);
    }
}
//........Deposit into an account........!!!!

async function deposit(req, res, next) {
   
        let client;
        let transactionStarted = false;

        try {
            const { id } = req.params;
            const { amount } = req.body ?? {};

            // 1. Validate account ID.
            if (!/^[1-9]\d*$/.test(id)) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Invalid account ID.'
                });
            }

            // 2. Validate deposit amount.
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
                    message: 'Deposit amount must be a valid positive number with at most two decimal places.'
                });
            }

            // 3. Get a database connection.
            client = await pool.connect();

            // 4. Start the database transaction.
            await client.query('BEGIN');
            transactionStarted = true;

            // 5. Find and lock the account.
            const accountResult = await client.query(
                `SELECT account_id, status
                FROM bank_accounts
                WHERE account_id = $1
                FOR UPDATE`,
                [id]
            );

            if (accountResult.rows.length === 0) {
                await client.query('ROLLBACK');
                transactionStarted = false;

                return res.status(404).json({
                    status: 'error',
                    message: 'Account not found.'
                });
            }

            const account = accountResult.rows[0];

            // 6. Allow deposits only into active accounts.
            if (account.status !== 'ACTIVE') {
            await client.query('ROLLBACK');
            transactionStarted = false;
    
            return res.status(409).json({
            status: 'error',
            message: 'Deposits are allowed only into active accounts.'
            });
        }

            // 7. Update the account balance.
            const balanceResult = await client.query(
                `UPDATE bank_accounts
                SET balance = balance + $1
                WHERE account_id = $2
                RETURNING *`,
                [amountText, id]
            );

            // 8. Record the deposit in transaction history.
            const transactionResult = await client.query(
                `INSERT INTO transactions
                    (account_id, transaction_type, amount, status)
                VALUES ($1, 'DEPOSIT', $2, 'COMPLETED')
                RETURNING *`,
                [id, amountText]
            );
        // 9. Record the deposit audit event.
            await createAuditLog(client, {
                user_id: req.user.userId,
                actor_role: req.user.role,
                action: 'DEPOSIT_COMPLETED',
                entity_type: 'BANK_ACCOUNT',
                entity_id: id,
                result: 'SUCCESS',
                details: {
                    account_id: id,
                    amount: amountText,
                    transaction_id: transactionResult.rows[0].transaction_id
                },
                ip_address: req.ip,
                user_agent: req.get('user-agent') || null
            });
            // 10. Commit all withdrawal related changes.
        await client.query('COMMIT');
            transactionStarted = false;

            // 11. Return the result.
            return res.status(201).json({
                status: 'success',
                message: 'Deposit completed successfully.',
                data: {
                    account: balanceResult.rows[0],
                    transaction: transactionResult.rows[0]
                }
            });

            } catch (error) {
                // Roll back if a database operation fails.
                if (client && transactionStarted) {
                    try {
                        await client.query('ROLLBACK');
                    } catch (rollbackError) {
                        console.error('Rollback failed:', rollbackError.message);
                    }
                }

                if (error.code === '22003') {
                    return res.status(400).json({
                        status: 'error',
                        message: 'Deposit amount exceeds the permitted range.'
                    });
                }

                next(error);
            } finally {
                // Return the connection to the pool.
                if (client) {
                    client.release();
             }
        }
}
//........withdraw from an account........!!!!


async function withdraw(req, res, next) {
    let client;
    let transactionStarted = false;

    try {
        
        const { id } = req.params;
        const { amount } = req.body ?? {};

        // 1. Validate account ID.
        if (!/^[1-9]\d*$/.test(id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid account ID.'
            });
        }

        // 2. Validate withdrawal amount.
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
                message: 'Withdrawal amount must be a valid positive number with at most two decimal places.'
            });
        }

        // 3. Get a database connection.
        client = await pool.connect();

        // 4. Start database transaction.
        await client.query('BEGIN');
        transactionStarted = true;

        // 5. Find and lock the account.
        const accountResult = await client.query(
            `SELECT account_id, status, balance
             FROM bank_accounts
             WHERE account_id = $1
             FOR UPDATE`,
            [id]
        );

        if (accountResult.rows.length === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(404).json({
                status: 'error',
                message: 'Account not found.'
            });
        }

        const account = accountResult.rows[0];

        // 6. Only ACTIVE accounts can withdraw.
        if (account.status !== 'ACTIVE') {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(409).json({
                status: 'error',
                message: 'Withdrawals are allowed only from active accounts.'
            });
        }

        // 7. Check available balance.
        if (Number(amountText) > Number(account.balance)) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(409).json({
                status: 'error',
                message: 'Insufficient balance. The withdrawal amount cannot exceed the available balance.'
            });
        }

        // 8. Decrease account balance.
        const balanceResult = await client.query(
            `UPDATE bank_accounts
             SET balance = balance - $1
             WHERE account_id = $2
             RETURNING *`,
            [amountText, id]
        );

        // 9. Record withdrawal history.
        const transactionResult = await client.query(
            `INSERT INTO transactions
                (account_id, transaction_type, amount, status)
             VALUES ($1, 'WITHDRAWAL', $2, 'COMPLETED')
             RETURNING *`,
            [id, amountText]
        );
        // 10. Record the withdrawal audit event.
        await createAuditLog(client, {
            user_id: req.user.userId,
            actor_role: req.user.role,
            action: 'WITHDRAWAL_COMPLETED',
            entity_type: 'BANK_ACCOUNT',
            entity_id: id,
            result: 'SUCCESS',
            details: {
                account_id: id,
                amount: amountText,
                transaction_id: transactionResult.rows[0].transaction_id
            },
            ip_address: req.ip,
            user_agent: req.get('user-agent') || null
        });
        // 11. Commit Transaction changes.
        await client.query('COMMIT');
        transactionStarted = false;

        return res.status(201).json({
            status: 'success',
            message: 'Withdrawal completed successfully.',
            data: {
                account: balanceResult.rows[0],
                transaction: transactionResult.rows[0]
            }
        });

    } catch (error) {
        if (client && transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Rollback failed:', rollbackError.message);
            }
        }

       next(error);

    } finally {
        if (client) {
            client.release();
        }
    }
}

//.....check availabe Balance........

async function checkBalance(req, res, next) {
    try {
    
        const { id } = req.params;

        // 1. Validate account ID.
        if (!/^[1-9]\d*$/.test(id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid account ID.'
            });
        }

        // 2. Retrieve account balance.
        const result = await pool.query(
            `SELECT account_id, account_number, balance
             FROM bank_accounts
             WHERE account_id = $1`,
            [id]
        );

        // 3. Check whether account exists.
        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Account not found.'
            });
        }

        // 4. Return account balance.
        return res.status(200).json({
            status: 'success',
            data: result.rows[0]
        });

    } catch (error) {
        next(error);
    }
}
//....Transaction history can be implemented here ......

async function getAccountTransactions(req, res, next) {
    try {
        const { id } = req.params;

        // 1. Validate account ID.
        if (!/^[1-9]\d*$/.test(id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid account ID.'
            });
        }

        // 2. Check whether the account exists.
        const accountResult = await pool.query(
            `SELECT account_id
             FROM bank_accounts
             WHERE account_id = $1`,
            [id]
        );

        if (accountResult.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Account not found.'
            });
        }

        // 3. Retrieve account transaction history.
        const result = await pool.query(
            `SELECT *
             FROM transactions
             WHERE account_id = $1
             ORDER BY transaction_id DESC`,
            [id]
        );

        // 4. Return transaction history.
        return res.status(200).json({
            status: 'success',
            data: {
                items: result.rows,
                count: result.rows.length
            }
        });

    } catch (error) {
        next(error);
    }
}
//.......A customer bank account summarry.....
async function getAccountSummary(req, res, next) {
    const { id } = req.params;

            // Validate account ID.
        if (!/^[1-9]\d*$/.test(id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid account ID.'
            });
        }

    try {
        const result = await pool.query(
            `SELECT
                ba.account_id,
                ba.account_number,
                ba.account_type,
                ba.status,
                ba.balance,
                c.customer_id,
                c.full_name,

                (
                    SELECT COUNT(*)
                    FROM transactions AS t
                    WHERE t.account_id = ba.account_id
                ) AS transaction_count,

                (
                    SELECT t.transaction_type
                    FROM transactions AS t
                    WHERE t.account_id = ba.account_id
                    ORDER BY t.created_at DESC, t.transaction_id DESC
                    LIMIT 1
                ) AS last_transaction_type,

                (
                    SELECT t.amount
                    FROM transactions AS t
                    WHERE t.account_id = ba.account_id
                    ORDER BY t.created_at DESC, t.transaction_id DESC
                    LIMIT 1
                ) AS last_transaction_amount,

                (
                    SELECT t.created_at
                    FROM transactions AS t
                    WHERE t.account_id = ba.account_id
                    ORDER BY t.created_at DESC, t.transaction_id DESC
                    LIMIT 1
                ) AS last_transaction_date

            FROM bank_accounts AS ba
            INNER JOIN customers AS c
                ON ba.customer_id = c.customer_id
            WHERE ba.account_id = $1`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Account not found.'
            });
        }

        return res.status(200).json({
            status: 'success',
            data: result.rows[0]
        });

    } catch (error) {
        next(error);
    }
}
//.......A customer bank account statement.....


async function getAccountStatement(req, res, next) {
    const { id } = req.params;
    const { from, to } = req.query;

    // Validate account ID
    if (!/^[1-9]\d*$/.test(id)) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid account ID.'
        });
    }

    // Validate required dates
    if (!from || !to) {
        return res.status(400).json({
            status: 'error',
            message: 'Both from and to dates are required.'
        });
    }

    // Validate date format and actual calendar dates
    const isValidDate = (date) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return false;
        }

        const parsed = new Date(`${date}T00:00:00.000Z`);

        return !Number.isNaN(parsed.getTime()) &&
            parsed.toISOString().slice(0, 10) === date;
    };

    if (!isValidDate(from) || !isValidDate(to)) {
        return res.status(400).json({
            status: 'error',
            message: 'Dates must be valid YYYY-MM-DD dates.'
        });
    }

    if (from > to) {
        return res.status(400).json({
            status: 'error',
            message: 'The from date cannot be later than the to date.'
        });
    }

    let client;

    try {
        client = await pool.connect();
        // Retrieve account information
        const accountResult = await client.query(
            `SELECT account_id, account_number, account_type,
                    status, balance
             FROM bank_accounts
             WHERE account_id = $1`,
            [id]
        );

        if (accountResult.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Account not found.'
            });
        }

        // Calculate opening balance
        const openingResult = await client.query(
            `SELECT COALESCE(
                SUM(
                    CASE
                        WHEN transaction_type IN
                            ('DEPOSIT', 'TRANSFER_IN')
                            THEN amount
                        WHEN transaction_type IN
                            ('WITHDRAWAL', 'TRANSFER_OUT')
                            THEN -amount
                    END
                ), 0
            ) AS opening_balance
            FROM transactions
            WHERE account_id = $1
              AND created_at < $2::DATE`,
            [id, from]
        );
        const movementResult = await client.query(
    `SELECT COALESCE(
        SUM(
            CASE
                WHEN transaction_type IN ('DEPOSIT', 'TRANSFER_IN')
                    THEN amount
                WHEN transaction_type IN ('WITHDRAWAL', 'TRANSFER_OUT')
                    THEN -amount
            END
        ), 0
    ) AS net_movement
    FROM transactions
    WHERE account_id = $1
      AND created_at >= $2::DATE
      AND created_at < ($3::DATE + INTERVAL '1 day')`,
    [id, from, to]
);

        // Retrieve transactions within statement period
        const transactionsResult = await client.query(
            `SELECT transaction_id, transfer_id,
                    transaction_type, amount, status, created_at
             FROM transactions
             WHERE account_id = $1
               AND created_at >= $2::DATE
               AND created_at < ($3::DATE + INTERVAL '1 day')
             ORDER BY created_at ASC, transaction_id ASC`,
            [id, from, to]
        );

      const openingBalance = openingResult.rows[0].opening_balance;

const netMovement = movementResult.rows[0].net_movement;

const closingResult = await client.query(
    `SELECT $1::NUMERIC + $2::NUMERIC AS closing_balance`,
    [openingBalance, netMovement]
);

const closingBalance = closingResult.rows[0].closing_balance;

        return res.status(200).json({
            status: 'success',
            data: {
                account: accountResult.rows[0],
                statement_period: {
                    from,
                    to
                },
                opening_balance: openingBalance,
                transactions: transactionsResult.rows,
                closing_balance: closingBalance
            }
        });

    } catch (error) {
        next(error);

    } finally {
        if (client) {
            client.release();
        }
    }
}

// //........Export the controller functions........!!!!
module.exports = {
    createAccount,
    getAllAccounts,
    getAccountById,
    updateAccountStatus,
    deposit,
    withdraw,
    checkBalance,
    getAccountTransactions,
    getAccountSummary,
    getAccountStatement
};

