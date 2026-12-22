
const jwt = require('jsonwebtoken');
const pool = require('../../config/db');
// Middleware to authenticate JWT token and attach user info to request

async function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;

    const token = authHeader?.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : null;

    if (!token) {
        return res.status(401).json({
            status: 'error',
            message: 'Authentication required.'
        });
    }

    let decoded;

    // Step 1: Verify JWT signature and expiration.
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
        return res.status(401).json({
            status: 'error',
            message: 'Invalid or expired token.'
        });
    }
      // Step 2: Require a session ID in the access token.
    if (
        typeof decoded.sessionId !== 'string' ||
        !decoded.sessionId
    ) {
        return res.status(401).json({
            status: 'error',
            message: 'Invalid session. Please log in again.'
        });
    }

    try {
        // Step 3: Retrieve the user's current database information.
        const result = await pool.query(
            `SELECT user_id, customer_id, role, status, token_version
             FROM users
             WHERE user_id = $1`,
            [decoded.userId]
        );

        // Step 4: Ensure the user still exists.
        if (result.rows.length === 0) {
            return res.status(401).json({
                status: 'error',
                message: 'User account not found.'
            });
        }
         const user = result.rows[0];
         // Step 5: Check global token revocation.
                if (
            !Number.isSafeInteger(decoded.tokenVersion) ||
            !/^\d+$/.test(String(user.token_version)) ||
            decoded.tokenVersion !== Number(user.token_version)
        ) 
        {
            return res.status(401).json({
                status: 'error',
                message: 'Token has been revoked. Please log in again.'
            });
        }


        // Step 6: Reject disabled accounts.
        if (user.status !== 'ACTIVE') {
            return res.status(403).json({
                status: 'error',
                message: 'Your account is disabled.'
            });
        }


        // Step 7: Verify that this device session is still active.
        const sessionResult = await pool.query(
            `SELECT session_id
             FROM auth_sessions
             WHERE session_id = $1
               AND user_id = $2
               AND token_version = $3
               AND revoked_at IS NULL
               AND expires_at > NOW()`,
            [decoded.sessionId, user.user_id, user.token_version]
        );

        if (sessionResult.rows.length === 0) {
            return res.status(401).json({
                status: 'error',
                message: 'Your session is invalid or has expired. Please log in again.'
            });
        }

        // Step 8: Attach trusted database information to the request.
        req.user = {
            userId: user.user_id,
            customerId: user.customer_id,
            role: user.role,
             sessionId: decoded.sessionId
        };

        // Step 8: Continue to the next middleware.
        next();

    } catch (error) {
        console.error('Authentication database check failed:', error.message);

        return res.status(500).json({
            status: 'error',
            message: 'Internal server error.'
        });
    }
}

// middleware to ensure the authenticated user is the owner of the account being accessed
async function authorizeAccountOwner(req, res, next) {
    const { id } = req.params;
    const customerId = req.user.customerId;
    const role = req.user.role;

    // Validate account ID
    if (!/^[1-9]\d*$/.test(id)) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid account ID.'
        });
    }

     // 2. Administrators can access any account.
    if (role === 'ADMIN' ) {
        return next();
    }

    // 3. Employees cannot access customer-owned account routes
    
    if (role !== 'CUSTOMER' || !customerId) {
        return res.status(403).json({
            status: 'error',
            message: 'Customer access required.'
        });
    }


    try {
        const result = await pool.query(
            `SELECT account_id
             FROM bank_accounts
             WHERE account_id = $1
               AND customer_id = $2`,
            [id, customerId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Account not found.'
            });
        }

        next();

    } catch (error) {
        console.error('Account ownership verification failed:', error);

        return res.status(500).json({
            status: 'error',
            message: 'Internal server error.'
        });
    }
}
// Middleware to authorize based on user roles

function authorizeRoles(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                status: 'error',
                message: 'You do not have permission to perform this operation.'
            });
        }

        next();
    };
}

function authorizeCustomerAccess(req, res, next) {
    const { id } = req.params;

    // Validate the customer ID in the URL.
    if (!/^[1-9]\d*$/.test(id)) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid customer ID.'
        });
    }

    // Employees and administrators can access customer records.
    if (['EMPLOYEE', 'ADMIN'].includes(req.user.role)) {
        return next();
    }

    // Customers can access only their own records.
    if (
        req.user.role === 'CUSTOMER' &&
        String(req.user.customerId) === id
    ) {
        return next();
    }

    // Do not reveal whether another customer's record exists.
    return res.status(404).json({
        status: 'error',
        message: 'Customer not found.'
    });
}
// Middleware to authorize read access to individual accounts
async function authorizeAccountReadAccess(req, res, next) {
    const { id } = req.params;
    const { customerId, role } = req.user;

    // 1. Validate account ID.
    if (!/^[1-9]\d*$/.test(id)) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid account ID.'
        });
    }

    // 2. Employees and administrators have read access to all individual accounts.
   
    if (role === 'ADMIN' || role === 'EMPLOYEE') {
        return next();
    }

    // 3. Customers must have a valid customer ID.
    if (role !== 'CUSTOMER' || !customerId) {
        return res.status(403).json({
            status: 'error',
            message: 'Customer access required.'
        });
    }

    try {
        // 4. Verify customer ownership.
        const result = await pool.query(
            `SELECT account_id
             FROM bank_accounts
             WHERE account_id = $1
               AND customer_id = $2`,
            [id, customerId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Account not found.'
            });
        }

        return next();

    } catch (error) {
        console.error('Account read-access verification failed:', error);

        return res.status(500).json({
            status: 'error',
            message: 'Internal server error.'
        });
    }
}



module.exports = {
    authenticateToken,
    authorizeAccountOwner,
    authorizeRoles,
    authorizeCustomerAccess,
    authorizeAccountReadAccess
};



