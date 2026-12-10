
import { useEffect, useRef, useState } from 'react';
import AccountSummary from '../components/AccountSummary';
import './Dashboard.css';
const API_URL = import.meta.env.VITE_API_URL;
function Dashboard({ user, token, onLogout }) {

    // ==========================================
    // 1. STATE VARIABLES
    // ==========================================

    // Accounts and selected account
    const [accounts, setAccounts] = useState([]);
    const [selectedAccount, setSelectedAccount] = useState(null);
    const [accountSummary, setAccountSummary] = useState(null);

    // Loading states
    const [loading, setLoading] = useState(true);
    const [summaryLoading, setSummaryLoading] = useState(false);
    const [transactionsLoading, setTransactionsLoading] = useState(false);

    // Transaction history
    const [transactions, setTransactions] = useState([]);

    // Deposit states
    const [depositAmount, setDepositAmount] = useState('');
    const [depositLoading, setDepositLoading] = useState(false);
    const [depositMessage, setDepositMessage] = useState('');

    // Withdrawal states
    const [withdrawAmount, setWithdrawAmount] = useState('');
    const [withdrawLoading, setWithdrawLoading] = useState(false);
    const [withdrawMessage, setWithdrawMessage] = useState('');

    // Transfer states
    const [destinationAccountNumber, setDestinationAccountNumber] = useState('');
    const [transferAmount, setTransferAmount] = useState('');
    const [transferLoading, setTransferLoading] = useState(false);
    const [transferMessage, setTransferMessage] = useState('');

    // Error states
    const [error, setError] = useState('');
    const [summaryError, setSummaryError] = useState('');
    const [transactionsError, setTransactionsError] = useState('');

    // ID of the currently selected account
    const accountId = selectedAccount?.account_id;
   const selectedAccountIdRef = useRef(accountId);

    // ==========================================
    // 2. FETCH CUSTOMER ACCOUNTS
    // ==========================================

    useEffect(() => {
        const controller = new AbortController();

        async function fetchAccounts() {
            try {
                const response = await fetch(
                    `${API_URL}/api/customers/${user.customer_id}/accounts`,
                    {
                        method: 'GET',
                        headers: {
                            Authorization: `Bearer ${token}`
                        },
                        signal: controller.signal
                    }
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(
                        result.message || 'Failed to retrieve accounts.'
                    );
                }

                setAccounts(result.data);

            } catch (error) {
                if (error.name !== 'AbortError') {
                    setError(error.message);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        fetchAccounts();

        return () => {
            controller.abort();
        };

    }, [token, user.customer_id]);


    // ==========================================
    // 3. FETCH SELECTED ACCOUNT SUMMARY
    // ==========================================

    useEffect(() => {
        if (!accountId) {
            setAccountSummary(null);
            setSummaryError('');
            setSummaryLoading(false);
            return;
        }

        const controller = new AbortController();

        async function fetchAccountSummary() {
            setSummaryLoading(true);
            setSummaryError('');
            setAccountSummary(null);

            try {
                const response = await fetch(
                    `${API_URL}/api/accounts/${accountId}/summary`,
                    {
                        method: 'GET',
                        headers: {
                            Authorization: `Bearer ${token}`
                        },
                        signal: controller.signal
                    }
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(
                        result.message || 'Failed to retrieve account summary.'
                    );
                }

                setAccountSummary(result.data);

            } catch (error) {
                if (error.name !== 'AbortError') {
                    setSummaryError(error.message);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setSummaryLoading(false);
                }
            }
        }

        fetchAccountSummary();

        return () => {
            controller.abort();
        };

    }, [accountId, token]);


    // ==========================================
    // 4. FETCH SELECTED ACCOUNT TRANSACTIONS
    // ==========================================

    useEffect(() => {
        if (!accountId) {
            setTransactions([]);
            setTransactionsError('');
            setTransactionsLoading(false);
            return;
        }

        const controller = new AbortController();

        async function fetchTransactions() {
            setTransactionsLoading(true);
            setTransactionsError('');
            setTransactions([]);

            try {
                const response = await fetch(
                    `${API_URL}/api/accounts/${accountId}/transactions`,
                    {
                        method: 'GET',
                        headers: {
                            Authorization: `Bearer ${token}`
                        },
                        signal: controller.signal
                    }
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(
                        result.message || 'Failed to retrieve transactions.'
                    );
                }

                setTransactions(result.data);

            } catch (error) {
                if (error.name !== 'AbortError') {
                    setTransactionsError(error.message);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setTransactionsLoading(false);
                }
            }
        }

        fetchTransactions();

        return () => {
            controller.abort();
        };

    }, [accountId, token]);


    // ==========================================
    // 5. REFRESH ACCOUNT SUMMARY AND TRANSACTIONS
    // ==========================================

    async function refreshAccountData(accountIdToRefresh) {

        // Send both GET requests at the same time.
        const [summaryResponse, transactionsResponse] = await Promise.all([
            fetch(
                `${API_URL}/api/accounts/${accountIdToRefresh}/summary`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            ),

            fetch(
                `${API_URL}/api/accounts/${accountIdToRefresh}/transactions`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            )
        ]);

        // Convert both responses into JavaScript objects.
        const [summaryResult, transactionsResult] = await Promise.all([
            summaryResponse.json(),
            transactionsResponse.json()
        ]);

        // Check whether the requests were successful.
        if (!summaryResponse.ok) {
            throw new Error(
                summaryResult.message || 'Failed to refresh account summary.'
            );
        }

        if (!transactionsResponse.ok) {
            throw new Error(
                transactionsResult.message || 'Failed to refresh transactions.'
            );
        }

        // Only update the UI if this account is still selected.
        if (selectedAccountIdRef.current === accountIdToRefresh) {
            setAccountSummary(summaryResult.data);
            setTransactions(transactionsResult.data);
        }
    }


    // ==========================================
    // 6. HANDLE DEPOSIT
    // ==========================================

    async function handleDeposit() {
        const amount = depositAmount.trim();

        if (!accountId) {
            setDepositMessage('Please select an account first.');
            return;
        }

        if ( !/^\d+(\.\d{1,2})?$/.test(amount) ||
            !Number.isFinite(Number(amount)) ||
            Number(amount) <= 0)
             {
            setDepositMessage('Enter a valid deposit amount.');
            return;
        }

        const accountIdToUpdate = accountId;

        setDepositLoading(true);
        setDepositMessage('');

        try {
            const response = await fetch(
                `${API_URL}/api/accounts/${accountIdToUpdate}/deposit`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        amount: amount
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Deposit failed.'
                );
            }

            setDepositMessage(result.message);
            setDepositAmount('');

            try {
                await refreshAccountData(accountIdToUpdate);
            } catch (refreshError) {
                setDepositMessage(
                    `${result.message} However, refreshing the displayed account data failed: ${refreshError.message}`
                );
            }

        } catch (error) {
            setDepositMessage(error.message);

        } finally {
            setDepositLoading(false);
        }
    }


    // ==========================================
    // 7. HANDLE WITHDRAWAL
    // ==========================================

    async function handleWithdraw() {
        const amount =withdrawAmount.trim();

        if (!accountId) {
            setWithdrawMessage('Please select an account first.');
            return;
        }

        if ( !/^\d+(\.\d{1,2})?$/.test(amount) ||
            !Number.isFinite(Number(amount)) ||
              Number(amount) <= 0) {
            setWithdrawMessage('Enter a valid positive amount with at most two decimal places.');
            return;
        }

        const accountIdToUpdate = accountId;

        setWithdrawLoading(true);
        setWithdrawMessage('');

        try {
            const response = await fetch(
                `${API_URL}/api/accounts/${accountIdToUpdate}/withdraw`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        amount: amount
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Withdrawal failed.'
                );
            }

            setWithdrawMessage(result.message);
            setWithdrawAmount('');

            try {
                await refreshAccountData(accountIdToUpdate);
            } catch (refreshError) {
                setWithdrawMessage(
                    `${result.message} However, refreshing the displayed account data failed: ${refreshError.message}`
                );
            }

        } catch (error) {
            setWithdrawMessage(error.message);

        } finally {
            setWithdrawLoading(false);
        }
    }


    // ==========================================
    // 8. HANDLE TRANSFER
    // ==========================================

    async function handleTransfer() {

        // Keep the amount as text for precise decimal validation.
        const amountText = transferAmount.trim();
        const destinationNumber = destinationAccountNumber.trim();

        // 1. Verify that a source account is selected.
        if (!accountId) {
            setTransferMessage('Please select a source account first.');
            return;
        }

        // 2. Validate destination account number.
        if (!destinationNumber) {
            setTransferMessage('Enter the recipient account number.');
            return;
        }

        // 3. Prevent transferring to the same account.
        if (destinationNumber === selectedAccount.account_number) {
            setTransferMessage(
                'Source and destination accounts must be different.'
            );
            return;
        }

        // 4. Validate transfer amount.
        if (
            !/^\d+(\.\d{1,2})?$/.test(amountText) ||
            !Number.isFinite(Number(amountText)) ||
            Number(amountText) <= 0
        ) {
            setTransferMessage(
                'Enter a valid positive amount with at most two decimal places.'
            );
            return;
        }

        // Preserve the source account selected when transfer begins.
        const sourceAccountId = accountId;

        // Check whether the destination belongs to this customer.
        const destinationAccount = accounts.find(
            account =>
                account.account_number === destinationNumber
        );

        setTransferLoading(true);
        setTransferMessage('');

        try {

            // 5. Send transfer request to the backend.
            const response = await fetch(
                `${API_URL}/api/transfers`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        source_account_id: sourceAccountId,
                        destination_account_number: destinationNumber,
                        amount: amountText
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Transfer failed.'
                );
            }

            // 6. Backend has confirmed the transfer.
            setTransferMessage(result.message);

            setDestinationAccountNumber('');
            setTransferAmount('');

            // 7. Prepare the accounts that need refreshing.
            const accountIdsToRefresh = [sourceAccountId];

            // If the destination belongs to this customer,
            // refresh its information too.
            if (
                destinationAccount &&
                String(destinationAccount.account_id) !==
                String(sourceAccountId)
            ) {
                accountIdsToRefresh.push(
                    destinationAccount.account_id
                );
            }

            // 8. Refresh both accounts concurrently.
            const refreshResults = await Promise.allSettled(
                accountIdsToRefresh.map(
                    id => refreshAccountData(id)
                )
            );

            // 9. Check whether any refresh request failed.
            const failedRefresh = refreshResults.find(
                refreshResult =>
                    refreshResult.status === 'rejected'
            );

            if (failedRefresh) {
                setTransferMessage(
                    `${result.message} However, refreshing some account information failed: ${failedRefresh.reason.message}`
                );
            }

        } catch (error) {
            setTransferMessage(error.message);

        } finally {
            setTransferLoading(false);
        }
    }


    // ==========================================
    // 9. CONDITIONAL RENDERING
    // ==========================================

    // These checks come AFTER all hooks.
    if (loading) {
        return <p>Loading accounts...</p>;
    }

    if (error) {
        return <p>{error}</p>;
    }


    // ==========================================
    // 10. DASHBOARD UI
    // ==========================================



    return (
        <main className="dashboard-page">

            {/* Dashboard header */}
            <header className="dashboard-header">
                <div className="dashboard-brand">
                    <div className="dashboard-logo">B</div>
                    <h1>Bank Management System</h1>
                </div>

                <div className="welcome-section">
                    <h2>Welcome back</h2>
                    <p>{user.email}</p>
                     <button
            className="logout-button"
            onClick={onLogout}
        >
            Logout
        </button>
                </div>
            </header>


            <div className="dashboard-content">

                {/* Customer accounts */}
                <section className="dashboard-panel accounts-panel">
                    <div className="section-heading">
                        <h2>Your Accounts</h2>
                        <p>Select an account to view its details.</p>
                    </div>

                    {accounts.length === 0 ? (
                        <p className="empty-message">
                            You don't have any accounts yet.
                        </p>
                    ) : (
                        <div className="account-list">
                            {accounts.map((account) => (
                                <button
                                    className={`account-button ${
                                        accountId === account.account_id
                                            ? 'account-button-active'
                                            : ''
                                    }`}
                                    key={account.account_id}
                                    
                                    onClick={() => {
                                              selectedAccountIdRef.current = account.account_id;
                                              setSelectedAccount(account);
                                        }}
                                    disabled={accountId === account.account_id}
                                >
                                    <span className="account-button-label">
                                        Account
                                    </span>
                                    <strong>{account.account_number}</strong>
                                    <span className="account-button-type">
                                        {account.account_type}
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}
                </section>


                {/* Selected account summary */}
                {selectedAccount && (
                    <section className="dashboard-panel">
                        <div className="section-heading">
                            <h2>Account Overview</h2>
                            <p>Your selected account information.</p>
                        </div>

                        {summaryLoading && (
                            <p className="loading-message">
                                Loading account summary...
                            </p>
                        )}

                        {summaryError && (
                            <p className="error-message">
                                {summaryError}
                            </p>
                        )}

                        {accountSummary && (
                            <div className="account-summary-wrapper">
                                <AccountSummary summary={accountSummary} />
                            </div>
                        )}
                    </section>
                )}


                {/* Transaction history */}
                {selectedAccount && (
                    <section className="dashboard-panel">
                        <div className="section-heading">
                            <h2>Transaction History</h2>
                            <p>Recent activity for your selected account.</p>
                        </div>

                        {transactionsLoading && (
                            <p className="loading-message">
                                Loading transactions...
                            </p>
                        )}

                        {transactionsError && (
                            <p className="error-message">
                                {transactionsError}
                            </p>
                        )}

                        {!transactionsLoading &&
                            !transactionsError &&
                            transactions.length === 0 && (
                                <p className="empty-message">
                                    No transactions found.
                                </p>
                            )}

                        {!transactionsLoading &&
                           !transactionsError &&
                            transactions.length > 0 && (
                                <div className="transaction-list">
                                    {transactions.map((transaction) => (
                                        <article
                                            className="transaction-item"
                                            key={transaction.transaction_id}
                                        >
                                            <div className="transaction-main">
                                                <strong>
                                                    {transaction.transaction_type}
                                                </strong>
                                                <span>
                                                    {new Date(
                                                        transaction.created_at
                                                    ).toLocaleString()}
                                                </span>
                                            </div>

                                            <div className="transaction-details">
                                                <strong>
                                                    {transaction.amount}
                                                </strong>
                                                <span
                                                    className={`transaction-status ${
                                                        transaction.status?.toLowerCase()
                                                    }`}
                                                >
                                                    {transaction.status}
                                                </span>
                                            </div>
                                        </article>
                                    ))}
                                </div>
                            )}
                    </section>
                )}


                {/* Banking operations */}
                {selectedAccount && (
                    <section className="operations-section">
                        <div className="section-heading">
                            <h2>Banking Operations</h2>
                            <p>Manage your selected account.</p>
                        </div>

                        <div className="operations-grid">

                            {/* Deposit */}
                            <article className="operation-card">
                                <h3>Make a Deposit</h3>
                                <p>Add funds to your account.</p>

                                <div className="operation-form">
                                    <input
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        value={depositAmount}
                                        onChange={(event) =>
                                            setDepositAmount(event.target.value)
                                        }
                                        placeholder="Enter deposit amount"
                                    />

                                    <button
                                        className="operation-button"
                                        onClick={handleDeposit}
                                        disabled={depositLoading || !accountId}
                                    >
                                        {depositLoading
                                            ? 'Processing...'
                                            : 'Deposit'}
                                    </button>
                                </div>

                                {depositMessage && (
                                    <p className="operation-message">
                                        {depositMessage}
                                    </p>
                                )}
                            </article>


                            {/* Withdrawal */}
                            <article className="operation-card">
                                <h3>Withdraw Funds</h3>
                                <p>Withdraw money from your account.</p>

                                <div className="operation-form">
                                    <input
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        value={withdrawAmount}
                                        onChange={(event) =>
                                            setWithdrawAmount(event.target.value)
                                        }
                                        placeholder="Enter withdrawal amount"
                                    />

                                    <button
                                        className="operation-button"
                                        onClick={handleWithdraw}
                                        disabled={withdrawLoading || !accountId}
                                    >
                                        {withdrawLoading
                                            ? 'Processing...'
                                            : 'Withdraw'}
                                    </button>
                                </div>

                                {withdrawMessage && (
                                    <p className="operation-message">
                                        {withdrawMessage}
                                    </p>
                                )}
                            </article>


                            {/* Transfer */}
                            <article className="operation-card transfer-card">
                                <h3>Transfer Money</h3>
                                <p>
                                    Send money to another bank account.
                                </p>

                                <div className="transfer-source">
                                    <span>Source account</span>
                                    <strong>
                                        {selectedAccount.account_number}
                                    </strong>
                                </div>

                                <div className="operation-form">
                                    <input
                                        type="text"
                                        value={destinationAccountNumber}
                                        onChange={(event) =>
                                            setDestinationAccountNumber(
                                                event.target.value
                                            )
                                        }
                                        placeholder="Recipient account number"
                                    />

                                    <input
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        value={transferAmount}
                                        onChange={(event) =>
                                            setTransferAmount(event.target.value)
                                        }
                                        placeholder="Enter transfer amount"
                                    />

                                    <button
                                        className="operation-button"
                                        onClick={handleTransfer}
                                        disabled={transferLoading || !accountId}
                                    >
                                        {transferLoading
                                            ? 'Processing...'
                                            : 'Transfer'}
                                    </button>
                                </div>

                                {transferMessage && (
                                    <p className="operation-message">
                                        {transferMessage}
                                    </p>
                                )}
                            </article>

                        </div>
                    </section>
                )}

            </div>
        </main>
    );
}


export default Dashboard;
