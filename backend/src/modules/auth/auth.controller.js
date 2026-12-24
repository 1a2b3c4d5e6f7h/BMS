
    const pool = require('../../config/db');
    const { createAuditLog } = require('../audit/audit.service');
    const bcrypt = require('bcrypt');
    const jwt = require('jsonwebtoken');
    const crypto = require('crypto');
    // Middleware to authenticate JWT token and attach user info to request
 async function register(req, res, next) {
        let client;
        let transactionStarted = false;
        const { full_name, phone, email, password } = req.body;

        // 1. Validate required fields
        if (!full_name || !email ||!phone || !password) {
            return res.status(400).json({
                status: 'error',
                message: 'Full name, email, phone and password are required.'
            });
        }

        const name = full_name.trim();
        const normalizedEmail = email.trim().toLowerCase();
        const normalizedPhone = phone.trim();

        if (!name || name.length > 150) {
            return res.status(400).json({
                status: 'error',
                message: 'Full name must contain 1 to 150 characters.'
            });
        }
        if (typeof phone !== 'string' || !phone.trim()) {
            return res.status(400).json({
                status: 'error',
                message: 'A valid phone number is required.'
            });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
            normalizedEmail.length > 254) {
            return res.status(400).json({
                status: 'error',
                message: 'Please provide a valid email address.'
            });
        }

        if (typeof password !== 'string' || password.length < 8) {
            return res.status(400).json({
                status: 'error',
                message: 'Password must contain at least 8 characters.'
            });
        }
  try {
        // 2. Hash password before database operations
        const passwordHash = await bcrypt.hash(password, 12);
         
         // 3. Get database connection.
        client = await pool.connect();

       // 4. Start transaction.
        await client.query('BEGIN');
        transactionStarted = true;

        // 5. Create customer record
        const customerResult = await client.query(
            `INSERT INTO customers (full_name, phone, email)
            VALUES ($1, $2, $3)
            RETURNING customer_id, full_name, phone, email`,
            [name, normalizedPhone || null, normalizedEmail]
        );

        const customer = customerResult.rows[0];

        // 6. Create login account
        const userResult = await client.query(
            `INSERT INTO users
                (customer_id, email, password_hash, role)
            VALUES ($1, $2, $3, $4)
            RETURNING user_id, customer_id, email, role, status`,
            [
                customer.customer_id,
                normalizedEmail,
                passwordHash,
                'CUSTOMER'
            ]
        );
        // 7. Commit transaction.
            await client.query('COMMIT');
            transactionStarted = false;
        // 8. Return successful registration
        return res.status(201).json({
            status: 'success',
            message: 'Customer registered successfully.',
            data: {
                customer,
                user: userResult.rows[0]
            }
        });

        } catch (error) {
            // Roll back only if a transaction started.
            if (client && transactionStarted) {
                try {
                    await client.query('ROLLBACK');
                }
                catch (rollbackError) {
                    console.error('Rollback failed:', rollbackError.message);
                }
            }
            
            // Handle duplicate email.
            if (error.code === '23505') {
                return res.status(409).json({
                    status: 'error',
                    message: 'An account with this email already exists.'
                });
            }

            next(error); 

        } finally {
            if (client) {
                client.release();
            }
        }
    }
    //.....Login Path.....
 async function recordLoginFailure(req, user, reason) {
        let client;

        try {

            client = await pool.connect();

            await createAuditLog(client, {
                user_id: user?.user_id ?? null,
                actor_role: user?.role ?? null,
                action: 'LOGIN_FAILURE',
                entity_type: 'USER',
                entity_id: user?.user_id ?? null,
                result: 'FAILURE',
                details: {
                    reason
                },
                ip_address: req.ip,
                user_agent: req.get('user-agent') || null
            });

        } catch (error) {
            console.error('Failed to record login failure audit:', error.message);

        } finally {
            if (client) {
                client.release();
            }
        }
    }

async function login(req, res, next) {
        const { email, password } = req.body;

        // 1. Validate input
        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Email and password are required.'
            });
        }
    let client;
    let transactionStarted = false;
        try {
            // 2. Find user by email
            const result = await pool.query(
                `SELECT user_id, customer_id, email,
                        password_hash, role, status, token_version
                FROM users
                WHERE email = $1`,
                [email.trim().toLowerCase()]
            );

            const user = result.rows[0];

            // 3. Verify credentials
                if (!user) {
                await recordLoginFailure(
                    req,
                    null,
                    'INVALID_CREDENTIALS'
                );

                return res.status(401).json({
                    status: 'error',
                    message: 'Invalid email or password.'
                });
            }

            const passwordMatches = await bcrypt.compare(
                password,
                user.password_hash
            );

            if (!passwordMatches) {
                await recordLoginFailure(
                    req,
                    user,
                    'INVALID_CREDENTIALS'
                );

                return res.status(401).json({
                    status: 'error',
                    message: 'Invalid email or password.'
                });
            }

            // 4. Check account status
            if (user.status !== 'ACTIVE') {
            await recordLoginFailure(
                req,
                user,
                'ACCOUNT_DISABLED'
                );
                return res.status(403).json({
                    status: 'error',
                    message: 'Your account is disabled.'
                });
            }
            

            // 5. Generate a unique device session ID
            const sessionId = crypto.randomUUID();

            // 6. Generate a secure refresh token
            const refreshToken = crypto.randomBytes(32).toString('hex');

            // 7. Hash the refresh token before database storage
            const tokenHash = crypto
                .createHash('sha256')
                .update(refreshToken)
                .digest('hex');

            // 8. Create device session and refresh-token record
            client = await pool.connect();

            await client.query('BEGIN');
            transactionStarted = true;

            const sessionResult = await client.query(
                `INSERT INTO auth_sessions
                    (session_id, user_id, token_version, expires_at, device_info)
                VALUES
                    ($1, $2, $3, NOW() + INTERVAL '30 days', $4)
                RETURNING session_id`,
                [
                    sessionId,
                    user.user_id,
                    user.token_version,
                    req.get('user-agent') || null
                ]
            );

            await client.query(
                `INSERT INTO refresh_tokens
                    (session_id, token_hash, expires_at)
                VALUES
                    ($1, $2, NOW() + INTERVAL '7 days')`,
                [sessionResult.rows[0].session_id, tokenHash]
            );
            // Record successful authentication.
            await createAuditLog(client, {
                user_id: user.user_id,
                actor_role: user.role,
                action: 'LOGIN_SUCCESS',
                entity_type: 'USER',
                entity_id: user.user_id,
                result: 'SUCCESS',
                details: {
                    session_id: sessionId
                },
                ip_address: req.ip,
                user_agent: req.get('user-agent') || null
            });
        // 9. Generate short-lived access JWT
            const accessToken = jwt.sign(
                {
                    userId: user.user_id,
                    customerId: user.customer_id,
                    role: user.role,
                    tokenVersion: user.token_version,
                    sessionId
                },
                process.env.JWT_SECRET,
                {
                    expiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || '15m'
                }
            );
            await client.query('COMMIT'); 
            transactionStarted = false;
                // 10. Store refresh token in HTTP-only cookie
            res.cookie('refreshToken', refreshToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                maxAge: 7 * 24 * 60 * 60 * 1000,
                path: '/api/auth'
            });
            // 11. Return access token and safe user information
            return res.status(200).json({
                status: 'success',
                message: 'Login successful.',
                data: {
                    token: accessToken,
                    user: {
                        user_id: user.user_id,
                        customer_id: user.customer_id,
                        email: user.email,
                        role: user.role

                    }
                }
            });

        } catch (error) {
            if (client && transactionStarted) {
                try{
                await client.query('ROLLBACK');
                } catch (rollbackError) {
                    console.error('Rollback failed:', rollbackError.message);
                }
            }
            next(error);
        }
        finally {
            if (client) {
                client.release();
            }
        }
    }
    //.....Refresh Token Path.....
async function recordRefreshFailure(req, user, reason, sessionId = null) {
        let client;

        try {
            client = await pool.connect();

            await createAuditLog(client, {
                user_id: user?.user_id ?? null,
                actor_role: user?.role ?? null,
                action: 'TOKEN_REFRESH_FAILURE',
                entity_type: 'USER',
                entity_id: user?.user_id ?? null,
                result: 'FAILURE',
                details: {
                    reason,
                    ...(sessionId && { session_id: sessionId })
                },
                ip_address: req.ip,
                user_agent: req.get('user-agent') || null
            });

        } catch (error) {
            console.error(
                'Failed to record token refresh failure audit:',
                error.message
            );

        } finally {
            if (client) {
                client.release();
            }
        }
    }
async function refresh(req, res, next) {
   
    const refreshToken = req.cookies?.refreshToken;
    

    // Step 1: Ensure the browser supplied a refresh token.
    if (!refreshToken) {
         await recordRefreshFailure(
        req,
        null,
        'MISSING_REFRESH_TOKEN'
      );
        return res.status(401).json({
            status: 'error',
            message: 'Refresh token is missing. Please log in again.'
        });
    }

    // Step 2: Hash the received token.
    const tokenHash = crypto
        .createHash('sha256')
        .update(refreshToken)
        .digest('hex');

    let client;
    let transactionStarted = false;

    try {
        client = await pool.connect();

        await client.query('BEGIN');
        transactionStarted = true;

        // Step 3: Find and lock the refresh token,
        // its device session, and its user record.
        const result = await client.query(
            `SELECT
                rt.refresh_token_id,
                rt.session_id,
                rt.expires_at AS refresh_expires_at,
                rt.revoked_at AS refresh_revoked_at,
                rt.replaced_by_token_id,

                s.user_id,
                s.expires_at AS session_expires_at,
                s.revoked_at AS session_revoked_at,
                s.token_version AS session_token_version,

                u.customer_id,
                u.email,
                u.role,
                u.status,
                u.token_version

             FROM refresh_tokens rt
             JOIN auth_sessions s
               ON s.session_id = rt.session_id
             JOIN users u
               ON u.user_id = s.user_id

             WHERE rt.token_hash = $1

             FOR UPDATE OF rt, s, u`,
            [tokenHash]
        );

        const record = result.rows[0];

        // Step 4: Reject an unknown refresh token.
        if (!record) {
            await client.query('ROLLBACK');
            transactionStarted = false;
                await recordRefreshFailure(
                req,
                null,
                'INVALID_REFRESH_TOKEN'
          );
            res.clearCookie('refreshToken', {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/api/auth'
            });

            return res.status(401).json({
                status: 'error',
                message: 'Invalid refresh token. Please log in again.'
            });
        }

        const sessionIsActive =
            !record.session_revoked_at &&
            new Date(record.session_expires_at) > new Date();

        const userIsActive = record.status === 'ACTIVE';
        const tokenVersionIsValid =
    Number(record.session_token_version) ===
    Number(record.token_version);

  
        // Step 5: Detect reuse BEFORE validating session status.
        if (record.refresh_revoked_at) {

            if (record.replaced_by_token_id !== null) {

                // Revoke the affected device session.
                await client.query(
                    `UPDATE auth_sessions
                     SET revoked_at = COALESCE(revoked_at, NOW())
                     WHERE session_id = $1`,
                    [record.session_id]
                );

                // Revoke all refresh tokens belonging to this session.
                await client.query(
                    `UPDATE refresh_tokens
                     SET revoked_at = COALESCE(revoked_at, NOW())
                     WHERE session_id = $1`,
                    [record.session_id]
                );
                await createAuditLog(client, {
                    user_id: record.user_id,
                    actor_role: 'CUSTOMER',
                    action: 'TOKEN_REFRESH_FAILURE',
                    entity_type: 'USER',
                    entity_id: record.user_id,
                    result: 'FAILURE',
                    details: {
                        reason: 'REFRESH_TOKEN_REUSE_DETECTED',
                        session_id: record.session_id
                    }
                });

                await client.query('COMMIT');
                transactionStarted = false;

                res.clearCookie('refreshToken', {
                    httpOnly: true,
                    secure: process.env.NODE_ENV === 'production',
                    sameSite: 'lax',
                    path: '/api/auth'
                });

                return res.status(401).json({
                    status: 'error',
                    message: 'Refresh token reuse detected. This device session has been revoked.'
                });
            }

            await client.query('ROLLBACK');
            transactionStarted = false;

            res.clearCookie('refreshToken', {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/api/auth'
            });

            return res.status(401).json({
                status: 'error',
                message: 'Refresh token has been revoked. Please log in again.'
            });
        }

        // Step 6: Check the user and device session.
        if (!sessionIsActive || !userIsActive || !tokenVersionIsValid) {

             // Step 6.1: Roll back the refresh-token transaction.
            await client.query('ROLLBACK');
            transactionStarted = false;
             
             // Step 6.2: Record the failure in a separate transaction.
                await client.query('BEGIN');
                transactionStarted = true;

                 await createAuditLog(client, {
                    user_id: record.user_id,
                    actor_role: record.role,
                    action: 'TOKEN_REFRESH_FAILURE',
                    entity_type: 'USER',
                    entity_id: record.user_id,
                    result: 'FAILURE',
                    details: {
                        reason: !sessionIsActive
                            ? 'INVALID_SESSION'
                            : !userIsActive
                                ? 'USER_DISABLED'
                                : 'INVALID_TOKEN_VERSION',
                        session_id: record.session_id
                    }
                });

                await client.query('COMMIT');
                transactionStarted = false;

                // Step 6.3: Clear the refresh cookie.
            res.clearCookie('refreshToken', {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/api/auth'
            });
             // Step 6.4: Reject the refresh request.
            return res.status(401).json({
                status: 'error',
                message: 'Your session is invalid. Please log in again.'
            });
        }

        // Step 7: Reject an expired refresh token.
        if (new Date(record.refresh_expires_at) <= new Date()) {
            // Step 7.1: Revoke the expired refresh token.
            await client.query(
                `UPDATE refresh_tokens
                 SET revoked_at = NOW()
                 WHERE refresh_token_id = $1`,
                [record.refresh_token_id]
            );
                   
            // Step 7.2: Record the security event.
            await createAuditLog(client, {
                user_id: record.user_id,
                actor_role: record.role,
                action: 'TOKEN_REFRESH_FAILURE',
                entity_type: 'USER',
                entity_id: record.user_id,
                result: 'FAILURE',
                details: {
                    reason: 'EXPIRED_REFRESH_TOKEN',
                    session_id: record.session_id,
                    refresh_token_id: record.refresh_token_id
                }
            });

            // Step 7.3: Commit the database changes.
            await client.query('COMMIT');
            transactionStarted = false;
            
            // Step 7.4: Clear the refresh cookie.
            res.clearCookie('refreshToken', {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/api/auth'
            });
            // Step 7.5: Reject the request.
            return res.status(401).json({
                status: 'error',
                message: 'Refresh token has expired. Please log in again.'
            });
        }

        // Step 8: Generate a replacement refresh token.
        const newRefreshToken = crypto.randomBytes(32).toString('hex');

        const newTokenHash = crypto
            .createHash('sha256')
            .update(newRefreshToken)
            .digest('hex');

        // Step 9: Store the new refresh token.
        const newTokenResult = await client.query(
            `INSERT INTO refresh_tokens
                (session_id, token_hash, expires_at)
             VALUES
                (
                    $1,
                    $2,
                    LEAST(NOW() + INTERVAL '7 days', $3)
                )
             RETURNING refresh_token_id, expires_at`,
            [
                record.session_id,
                newTokenHash,
                record.session_expires_at
            ]
        );

        const newRefreshTokenId =
            newTokenResult.rows[0].refresh_token_id;
            

        // Step 10: Revoke the old token and link it to its replacement.
        await client.query(
            `UPDATE refresh_tokens
             SET revoked_at = NOW(),
                 replaced_by_token_id = $1
             WHERE refresh_token_id = $2`,
            [
                newRefreshTokenId,
                record.refresh_token_id
            ]
        );

        // Step 11: Update session activity.
        await client.query(
            `UPDATE auth_sessions
             SET last_used_at = NOW()
             WHERE session_id = $1`,
            [record.session_id]
        );

        // Step 12: Generate a new short-lived access JWT.
        const accessToken = jwt.sign(
            {
                userId: record.user_id,
                customerId: record.customer_id,
                role: record.role,
                tokenVersion: record.token_version,
                sessionId: record.session_id
            },
            process.env.JWT_SECRET,
            {
                expiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || '15m'
            }
        );
      
        // Step 13: Commit the token rotation.
        await client.query('COMMIT');
        transactionStarted = false;

        // Step 14: Replace the browser's refresh-token cookie.
           const refreshExpiresAt = new Date(
               newTokenResult.rows[0].expires_at
             );

            const remainingTime = refreshExpiresAt.getTime() - Date.now();
        res.cookie('refreshToken', newRefreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: Math.max(0, remainingTime),
            path: '/api/auth'
        });

        // Step 15: Return the new access token and user information.
        return res.status(200).json({
            status: 'success',
            message: 'Session refreshed successfully.',
            data: {
                token: accessToken,
                user: {
                    user_id: record.user_id,
                    customer_id: record.customer_id,
                    email: record.email,
                    role: record.role
                }
            }
        });

    } catch (error) {
        if (client && transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Refresh rollback failed:', rollbackError);
            }
        }

        next(error);

    } finally {
        if (client) {
            client.release();
        }
    }
}

// Logout function to invalidate all existing sessions by incrementing the token version
async function logout(req, res, next) {
     let client;
    let transactionStarted = false;
    try {
        // Step 1: Obtain a database connection.
        client = await pool.connect();

        // Step 2: Start a transaction.
        await client.query('BEGIN');
        transactionStarted = true;
        // Step 3: Revoke only the current device session.
        const sessionResult = await client.query(
            `UPDATE auth_sessions
             SET revoked_at = NOW()
             WHERE session_id = $1
               AND user_id = $2
               AND revoked_at IS NULL
             RETURNING session_id`,
            [req.user.sessionId, req.user.userId]
        );


     if (sessionResult.rows.length === 0) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return res.status(401).json({
                status: 'error',
                message: 'Session is already invalid or revoked.'
            });
        }
           // Step 4: Revoke all refresh tokens belonging to this session.
        await client.query(
            `UPDATE refresh_tokens
             SET revoked_at = NOW()
             WHERE session_id = $1
               AND revoked_at IS NULL`,
            [req.user.sessionId]
        );
        
         // Step 5: Record successful logout.
            await createAuditLog(client, {
                user_id: req.user.userId,
                actor_role: req.user.role,
                action: 'LOGOUT_SUCCESS',
                entity_type: 'USER',
                entity_id: req.user.userId,
                result: 'SUCCESS',
                details: {
                    session_id: req.user.sessionId
                },
                ip_address: req.ip,
                user_agent: req.get('user-agent') || null
            });
            // Step 6: Commit both database changes.
        await client.query('COMMIT');
        transactionStarted = false;

        // Step 7: Clear the refresh-token cookie in the browser.
        res.clearCookie('refreshToken', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/api/auth'
        });

       // Step 8: Return success.
        return res.status(200).json({
            status: 'success',
            message: 'Logged out successfully.'
        });

    } catch (error) {
        if (client && transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Logout rollback failed:', rollbackError);
            }
        }
        next(error);
    }
    finally {
        if (client) {
            client.release();
        }
    }
}
// Global logout function to invalidate all sessions for the user by incrementing the token version
async function logoutAll(req, res) {
    let client;
    let transactionStarted = false;

    try {

         // Step 1: Obtain a database connection.
        client = await pool.connect();

        // Step 2: Start a transaction.
        await client.query('BEGIN');
        transactionStarted = true;

        const userId = req.user.userId;

        // step 3: Invalidates all previously issued access tokens.
        await client.query(
            `UPDATE users
             SET token_version = token_version + 1
             WHERE user_id = $1`,
            [userId]
        );
       
        //  step 4: Revoke all refresh tokens belonging to this user's sessions.
        await client.query(
            `UPDATE refresh_tokens rt
             SET revoked_at = NOW()
             FROM auth_sessions s
             WHERE rt.session_id = s.session_id
               AND s.user_id = $1
               AND rt.revoked_at IS NULL`,
            [userId]
        );

        //  step 5: Revoke all active sessions belonging to this user.
        await client.query(
            `UPDATE auth_sessions
             SET revoked_at = NOW()
             WHERE user_id = $1
               AND revoked_at IS NULL`,
            [userId]
        );
        // Step 6: Commit all database changes.
        await client.query('COMMIT');
        transactionStarted = false;

        // Step 7: Clear the refresh-token cookie.
        res.clearCookie('refreshToken', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/api/auth'
        });
        // Step 8: Return success.
        return res.status(200).json({
            status: 'success',
            message: 'Logged out successfully from all devices.'
        });

    } catch (error) {
        if (client && transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Logout-all rollback failed:', rollbackError);
            }
        }

       next(error);

    } finally {
        if (client) {
            client.release();
        }
    }
}


module.exports = {
                  register,
                  login, 
                  logout,
                  logoutAll, 
                  refresh
              };
