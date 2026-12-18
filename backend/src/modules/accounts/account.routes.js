
const express = require('express');
const router = express.Router();

// Import account controllers
const {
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
} = require('./account.controller');

// Import authentication and authorization middleware
const {
    authenticateToken,
    authorizeAccountOwner,
    authorizeAccountReadAccess,
    authorizeRoles
} = require('../auth/auth.middleware'); 

// Account creation and listing need separate role-based protection.
// Only administrators can create accounts
router.post(
    '/',
    authenticateToken,
    authorizeRoles('ADMIN'),
    createAccount
);
// Only employees and administrators can view all accounts
router.get(
    '/',
    authenticateToken,
    authorizeRoles('EMPLOYEE', 'ADMIN'),
    getAllAccounts
);

// Protected customer account routes
router.get(
    '/:id/summary',
    authenticateToken,
    authorizeAccountReadAccess,
    getAccountSummary
);

router.get(
    '/:id',
    authenticateToken,
    authorizeAccountReadAccess,
    getAccountById
);

router.get(
    '/:id/balance',
    authenticateToken,
    authorizeAccountReadAccess,
    checkBalance
);

router.get(
    '/:id/transactions',
    authenticateToken,
    authorizeAccountReadAccess,
    getAccountTransactions
);

router.get(
    '/:id/statement',
    authenticateToken,
    authorizeAccountReadAccess,
    getAccountStatement
);

// These operations also require ownership verification.
// Additional business rules remain in their controllers.
router.post(
    '/:id/deposit',
    authenticateToken,
    authorizeAccountOwner,
    deposit
);

router.post(
    '/:id/withdraw',
    authenticateToken,
    authorizeAccountOwner,
    withdraw
);

// Account status changes should eventually require an ADMIN role,
// not ordinary customer ownership.
router.patch(
    '/:id/status',
    authenticateToken,
    authorizeRoles('ADMIN'),
    updateAccountStatus
);

module.exports = router;
