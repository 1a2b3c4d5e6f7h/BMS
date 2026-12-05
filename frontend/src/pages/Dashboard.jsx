
import { useEffect, useRef, useState } from 'react';
import AccountSummary from '../components/AccountSummary';

function Dashboard({ user, token }) {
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

    // Error states
    const [error, setError] = useState('');
    const [summaryError, setSummaryError] = useState('');
    const [transactionsError, setTransactionsError] = useState('');

    // ID of the currently selected account
    const accountId = selectedAccount?.account_id;

    // Keeps track of the latest selected account ID.
    // This helps prevent outdated requests from updating the wrong account's UI.
    const selectedAccountIdRef = useRef(accountId);
    selectedAccountIdRef.current = accountId;


    // ==========================================
    // 2. FETCH CUSTOMER ACCOUNTS
    // ==========================================

    useEffect(() => {
        const controller = new AbortController();

        async function fetchAccounts() {
            try {
                const response = await fetch(
                    `http://localhost:3001/api/customers/${user.customer_id}/accounts`,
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
                    `http://localhost:3001/api/accounts/${accountId}/summary`,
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
                    `http://localhost:3001/api/accounts/${accountId}/transactions`,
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
                `http://localhost:3001/api/accounts/${accountIdToRefresh}/summary`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            ),

            fetch(
                `http://localhost:3001/api/accounts/${accountIdToRefresh}/transactions`,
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
        const amount = Number(depositAmount);

        // Frontend validation for user experience.
        if (!accountId) {
            setDepositMessage('Please select an account first.');
            return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
            setDepositMessage('Enter a valid deposit amount.');
            return;
        }

        const accountIdToUpdate = accountId;

        setDepositLoading(true);
        setDepositMessage('');

        try {
            // Send deposit request to the backend.
            const response = await fetch(
                `http://localhost:3001/api/accounts/${accountIdToUpdate}/deposit`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        amount: depositAmount
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Deposit failed.'
                );
            }

            // The backend has confirmed the deposit.
            setDepositMessage(result.message);
            setDepositAmount('');

            // Refresh the displayed account information.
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
        const amount = Number(withdrawAmount);

        // Frontend validation for user experience.
        if (!accountId) {
            setWithdrawMessage('Please select an account first.');
            return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
            setWithdrawMessage('Enter a valid withdrawal amount.');
            return;
        }

        const accountIdToUpdate = accountId;

        setWithdrawLoading(true);
        setWithdrawMessage('');

        try {
            // Send withdrawal request to the backend.
            const response = await fetch(
                `http://localhost:3001/api/accounts/${accountIdToUpdate}/withdraw`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        amount: withdrawAmount
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Withdrawal failed.'
                );
            }

            // The backend has confirmed the withdrawal.
            setWithdrawMessage(result.message);
            setWithdrawAmount('');

            // Refresh the displayed account information.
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
    // 8. CONDITIONAL RENDERING
    // ==========================================

    // These checks come AFTER all hooks.
    if (loading) {
        return <p>Loading accounts...</p>;
    }

    if (error) {
        return <p>{error}</p>;
    }


    // ==========================================
    // 9. DASHBOARD UI
    // ==========================================

    return (
        <main>
            <h1>Bank Management System</h1>

            <h2>Welcome, {user.email}</h2>

            {/* Customer accounts */}
            <h2>Your Accounts</h2>

            {accounts.length === 0 ? (
                <p>You don't have any accounts yet.</p>
            ) : (
                accounts.map((account) => (
                    <button
                        key={account.account_id}
                        onClick={() => setSelectedAccount(account)}
                        disabled={accountId === account.account_id}
                    >
                        {account.account_number}
                    </button>
                ))
            )}


            {/* Selected account summary */}
            {selectedAccount && (
                <section>
                    <h2>Selected Account</h2>

                    {summaryLoading && (
                        <p>Loading account summary...</p>
                    )}

                    {summaryError && (
                        <p>{summaryError}</p>
                    )}

                    {accountSummary && (
                        <AccountSummary summary={accountSummary} />
                    )}
                </section>
            )}


            {/* Transaction history */}
            {selectedAccount && (
                <section>
                    <h2>Transaction History</h2>

                    {transactionsLoading && (
                        <p>Loading transactions...</p>
                    )}

                    {transactionsError && (
                        <p>{transactionsError}</p>
                    )}

                    {!transactionsLoading &&
                        !transactionsError &&
                        transactions.length === 0 && (
                            <p>No transactions found.</p>
                        )}

                    {transactions.map((transaction) => (
                        <article key={transaction.transaction_id}>
                            <p>
                                Type: {transaction.transaction_type}
                            </p>

                            <p>
                                Amount: {transaction.amount}
                            </p>

                            <p>
                                Status: {transaction.status}
                            </p>

                            <p>
                                Date: {new Date(
                                    transaction.created_at
                                ).toLocaleString()}
                            </p>
                        </article>
                    ))}
                </section>
            )}


            {/* Deposit form */}
            {selectedAccount && (
                <section>
                    <h2>Make a Deposit</h2>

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
                        onClick={handleDeposit}
                        disabled={depositLoading || !accountId}
                    >
                        {depositLoading ? 'Processing...' : 'Deposit'}
                    </button>

                    {depositMessage && (
                        <p>{depositMessage}</p>
                    )}
                </section>
            )}


            {/* Withdrawal form */}
            {selectedAccount && (
                <section>
                    <h2>Withdraw Funds</h2>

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
                        onClick={handleWithdraw}
                        disabled={withdrawLoading || !accountId}
                    >
                        {withdrawLoading ? 'Processing...' : 'Withdraw'}
                    </button>

                    {withdrawMessage && (
                        <p>{withdrawMessage}</p>
                    )}
                </section>
            )}
        </main>
    );
}

export default Dashboard;
