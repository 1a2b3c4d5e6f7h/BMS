
import { useEffect, useState } from 'react';
import AccountSummary from '../components/AccountSummary';

function Dashboard({ user, token }) {

//  State variables for managing accounts, selected account, and account summary.
    const [accounts, setAccounts] = useState([]);
    const [selectedAccount, setSelectedAccount] = useState(null);
    const [accountSummary, setAccountSummary] = useState(null);
//  State variables for managing loading state
    const [loading, setLoading] = useState(true);
    const [summaryLoading, setSummaryLoading] = useState(false);
//  State variables for managing transactions and deposit operations.
    const [transactions, setTransactions] = useState([]);
    const [transactionsLoading, setTransactionsLoading] = useState(false);
 //  State variables for managing deposit operations.   
    const [depositAmount, setDepositAmount] = useState('');
    const [depositLoading, setDepositLoading] = useState(false);
    const [depositMessage, setDepositMessage] = useState('');
//  State variables for managing withdraw operations.
    const [withdrawAmount, setWithdrawAmount] = useState('');
    const [withdrawLoading, setWithdrawLoading] = useState(false);
    const [withdrawMessage, setWithdrawMessage] = useState('');
// state variables for managing Errors
    const [error, setError] = useState('');
    const [summaryError, setSummaryError] = useState('');
    const [transactionsError, setTransactionsError] = useState('');
// ..function for applying deposit to the selected account.  
    async function handleDeposit() {
    const amount = Number(depositAmount);

// Validate the deposit amount.
    if (!Number.isFinite(amount) || amount <= 0) {
        setDepositMessage('Enter a valid deposit amount.');
        return;
    }

    setDepositLoading(true);
    setDepositMessage('');

    try {
        const response = await fetch(
            `http://localhost:3001/api/accounts/${accountId}/deposit`,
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

        setDepositMessage(result.message);
        setDepositAmount('');

        // Refresh the account summary.
        const summaryResponse = await fetch(
            `http://localhost:3001/api/accounts/${accountId}/summary`,
            {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        const summaryResult = await summaryResponse.json();

        if (!summaryResponse.ok) {
            throw new Error(
                summaryResult.message || 'Failed to refresh account summary.'
            );
        }

        setAccountSummary(summaryResult.data);

        // Refresh transaction history.
        const transactionResponse = await fetch(
            `http://localhost:3001/api/accounts/${accountId}/transactions`,
            {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        const transactionResult = await transactionResponse.json();

        if (!transactionResponse.ok) {
            throw new Error(
                transactionResult.message || 'Failed to refresh transactions.'
            );
        }

        setTransactions(transactionResult.data);

    } catch (error) {
        setDepositMessage(error.message);
    } finally {
        setDepositLoading(false);
    }
}
// Function for handling withdrawal from the selected account.
async function handleWithdraw() {
    const amount = Number(withdrawAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
        setWithdrawMessage('Enter a valid withdrawal amount.');
        return;
    }

    setWithdrawLoading(true);
    setWithdrawMessage('');

    try {
        const response = await fetch(
            `http://localhost:3001/api/accounts/${accountId}/withdraw`,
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

        setWithdrawMessage(result.message);
        setWithdrawAmount('');

        // Refresh account summary.
        const summaryResponse = await fetch(
            `http://localhost:3001/api/accounts/${accountId}/summary`,
            {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        const summaryResult = await summaryResponse.json();

        if (!summaryResponse.ok) {
            throw new Error(
                summaryResult.message || 'Failed to refresh account summary.'
            );
        }

        setAccountSummary(summaryResult.data);

        // Refresh transaction history.
        const transactionResponse = await fetch(
            `http://localhost:3001/api/accounts/${accountId}/transactions`,
            {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        const transactionResult = await transactionResponse.json();

        if (!transactionResponse.ok) {
            throw new Error(
                transactionResult.message || 'Failed to refresh transactions.'
            );
        }

        setTransactions(transactionResult.data);

    } catch (error) {
        setWithdrawMessage(error.message);
    } finally {
        setWithdrawLoading(false);
    }
}
// Retrieve all accounts belonging to the logged-in customer.
    useEffect(() => {
        async function fetchAccounts() {
            try {
                const response = await fetch(
                    `http://localhost:3001/api/customers/${user.customer_id}/accounts`,
                    {
                        method: 'GET',
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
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
                setError(error.message);
            } finally {
                setLoading(false);
            }
        }

        fetchAccounts();

    }, [token, user.customer_id]);

    // Get the ID of the currently selected account.
    const accountId = selectedAccount?.account_id;

    // Retrieve the selected account's summary from the backend.
    useEffect(() => {
        if (!accountId) {
            setAccountSummary(null);
            setSummaryError('');
            setSummaryLoading(false);
            return;
        }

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
                        }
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
                setSummaryError(error.message);
            } finally {
                setSummaryLoading(false);
            }
        }

        fetchAccountSummary();

    }, [accountId, token]);
    // Retrieve the selected account's transactions from the backend.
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

    if (loading) {
        return <p>Loading accounts...</p>;
    }

    if (error) {
        return <p>{error}</p>;
    }

    return (
        <main>
            <h1>Bank Management System</h1>

            <h2>Welcome, {user.email}</h2>

            <h2>Your Accounts</h2>

            {accounts.length === 0 ? (
                <p>You don't have any accounts yet.</p>
            ) : (
                accounts.map((account) => (
                    <button
                        key={account.account_id}
                        onClick={() => setSelectedAccount(account)}
                    >
                        {account.account_number}
                    </button>
                ))
            )}

            {selectedAccount && (
    // ....conditional rendering for account summary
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
            {selectedAccount && (
    // ....conditional rendering for transaction history and deposit form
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
                <p>Type: {transaction.transaction_type}</p>
                <p>Amount: {transaction.amount}</p>
                <p>Status: {transaction.status}</p>
                <p>
                    Date: {new Date(
                        transaction.created_at
                    ).toLocaleString()}
                </p>
            </article>
        ))}
 {/* ...conditional rendering for deposit form */}
        <section>
    <h2>Make a Deposit</h2>

    <input
        type="number"
        min="0.01"
        step="0.01"
        value={depositAmount}
        onChange={(event) => setDepositAmount(event.target.value)}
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

{/* ...conditional rendering for withdraw form */}
    <section>
    <h2>Withdraw Funds</h2>

    <input
        type="number"
        min="0.01"
        step="0.01"
        value={withdrawAmount}
        onChange={(event) => setWithdrawAmount(event.target.value)}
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

      
 </section>
)}
        </main>
    );
}

export default Dashboard;
