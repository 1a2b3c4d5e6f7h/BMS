const pool = require('../../config/db');
async function getAllCustomers(req, res, next) {
    try {
        const result = await pool.query('SELECT * FROM customers ORDER BY customer_id');
        res.status(200).json({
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
// ...........Get a specific customer by ID.......!!!!
async function getCustomerById(req, res, next) {
    try {
        
        const { id } = req.params;

        const result = await pool.query(
            'SELECT * FROM customers WHERE customer_id = $1',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Customer not found.'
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
        // ....CREATE A NEW CUSTOMER.....!!!

async function createCustomer(req, res, next) {
    try {
        
        const { full_name, phone, email } = req.body;

        //.... Validate required information..........
        if (!full_name || !full_name.trim()) {
            return res.status(400).json({
                status: 'error',
                message: 'Full name is required.'
            });
        }

        //....... Insert the customer into PostgreSQL.......
        const result = await pool.query(
            `INSERT INTO customers (full_name, phone, email)
             VALUES ($1, $2, $3)
             RETURNING *`,
            [full_name.trim(), phone || null, email || null]
        );

        res.status(201).json({
            status: 'success',
            message: 'Customer created successfully.',
            data: result.rows[0]
        });

    } catch (error) {

        // ......Handle duplicate email........
        if (error.code === '23505' &&
        error.constraint === 'customers_email_key'
        ) {
            return res.status(409).json({
                status: 'error',
                message: 'Email already exists.'
            });
        }
        // Handle duplicate phone.
    if (
        error.code === '23505' &&
        error.constraint === 'customers_phone_key'
    ) {
        return res.status(409).json({
            status: 'error',
            message: 'Phone number already exists.'
        });
    }
 // Forward unexpected errors.
       next(error);
 }
}
// ......update a customer by ID........!!!


async function updateCustomer(req, res, next) {
    let client;
    let transactionStarted = false;

    try {
        
        client = await pool.connect();
        const { id } = req.params;
        const { full_name, phone, email } = req.body;

        // Validate full name.
        if (
            typeof full_name !== 'string' ||
            !full_name.trim()
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Full name is required.'
            });
        }

        // Validate phone if supplied.
        if (
            phone !== undefined &&
            phone !== null &&
            typeof phone !== 'string'
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid phone number.'
            });
        }

        // Validate email if supplied.
        if (
            email !== undefined &&
            (typeof email !== 'string' || !email.trim())
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid email address.'
            });
        }

        const normalizedEmail = email === undefined
            ? null
            : email.trim().toLowerCase();

        await client.query('BEGIN');
        transactionStarted = true;

        // Check whether the customer exists.
        const customer = await client.query(
            `SELECT customer_id
             FROM customers
             WHERE customer_id = $1
             FOR UPDATE`,
            [id]
        );

        if (customer.rows.length === 0) {
            await client.query('ROLLBACK');

            return res.status(404).json({
                status: 'error',
                message: 'Customer not found.'
            });
        }

        // Update customer information.
        const result = await client.query(
            `UPDATE customers
             SET full_name = $1,
                 phone = COALESCE($2, phone),
                 email = COALESCE($3, email)
             WHERE customer_id = $4
             RETURNING *`,
            [
                full_name.trim(),
                phone || null,
                normalizedEmail,
                id
            ]
        );

        // Synchronize the login email when a new email is supplied.
        if (normalizedEmail !== null) {
            await client.query(
                `UPDATE users
                 SET email = $1
                 WHERE customer_id = $2`,
                [normalizedEmail, id]
            );
        }

        await client.query('COMMIT');
     transactionStarted = false;

        return res.status(200).json({
            status: 'success',
            message: 'Customer updated successfully.',
            data: result.rows[0]
        });

    } catch (error) {
        // Roll back only if a transaction is active.
        if (client && transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Transaction rollback failed:', rollbackError);
            }
        }
       // Handle duplicate email.
        if (error.code === '23505' && (
             error.constraint === 'customers_email_key' ||
             error.constraint === 'users_email_key')
         ) {
            return res.status(409).json({
                status: 'error',
                message: 'Email already exists.'
            });
        }
        // Handle duplicate phone.
        if (
            error.code === '23505' &&
            error.constraint === 'customers_phone_key'
        ) {
            return res.status(409).json({
                status: 'error',
                message: 'Phone number already exists.'
            });
        }

       // Forward unexpected errors.
        next(error);

    } finally {
        if(client) {
        client.release();
        }
    }
}

//....Delete a customer by ID........!!!

async function deleteCustomer(req, res, next) {
    try {
        const { id } = req.params;
       

        const result = await pool.query(
            `DELETE FROM customers
             WHERE customer_id = $1
             RETURNING *`,
            [id]
        );
   

        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Customer not found.'
            });
        }

        res.status(200).json({
            status: 'success',
            message: 'Customer deleted successfully.',
            data: result.rows[0]
        });

    } catch (error) {
        

        // PostgreSQL foreign-key violation.
        if (error.code === '23503') {
            return res.status(409).json({
                status: 'error',
                message: 'Cannot delete customer because associated records exist.'
            });
        }

       // Forward unexpected errors.
        next(error);
    }
}
//......customer-account relationship endpoint api.....
async function getCustomerAccounts(req, res, next) {
    const { id } = req.params;

    try {
        
        // Check whether the customer exists.
        const customerResult = await pool.query(
            'SELECT customer_id FROM customers WHERE customer_id = $1',
            [id]
        );

        if (customerResult.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Customer not found.'
            });
        }

        // Retrieve all accounts belonging to the customer.
        const result = await pool.query(
            `SELECT *
             FROM bank_accounts
             WHERE customer_id = $1
             ORDER BY account_id`,
            [id]
        );

        return res.status(200).json({
            status: 'success',
            count: result.rows.length,
            data: result.rows
        });

    } catch (error) {
        next(error);
    }
}

//......... Exported Controller Functions.........!!!
module.exports = {
    getAllCustomers,
    getCustomerById,
    createCustomer,
    updateCustomer,
    deleteCustomer,
    getCustomerAccounts

};