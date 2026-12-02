
import { useEffect, useState } from 'react';
import AccountSummary from '../components/AccountSummary';

function Dashboard({ user, token }) {

    // 1. State for the customer's accounts
    const [accounts, setAccounts] = useState([]);

    // 2. State for the currently selected account
    const [selectedAccount, setSelectedAccount] = useState(null);

    // 3. States for loading and errors when fetching the account list
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // 4. States for the selected account's detailed summary
    const [accountSummary, setAccountSummary] = useState(null);
    const [summaryLoading, setSummaryLoading] = useState(false);
    const [summaryError, setSummaryError] = useState('');

    // 5. Retrieve all accounts when the Dashboard loads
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

    // 6. Retrieve the summary of a selected account
    async function fetchAccountSummary(accountId) {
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

    // 7. Handle the initial account-list loading and errors
    if (loading) {
        return <p>Loading accounts...</p>;
    }

    if (error) {
        return <p>{error}</p>;
    }

    // 8. Render the Dashboard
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
                        onClick={() => {
                            setSelectedAccount(account);
                            fetchAccountSummary(account.account_id);
                        }}
                    >
                        {account.account_number}
                    </button>
                ))
            )}

            {/* 9. Display the selected account's summary */}
            {summaryLoading && <p>Loading account summary...</p>}

            {summaryError && <p>{summaryError}</p>}

            {accountSummary && (
                <section>
                    <h2>Account Details</h2>

                    <p>Account Number: {accountSummary.account_number}</p>
                    <p>Account Type: {accountSummary.account_type}</p>
                    <p>Status: {accountSummary.status}</p>
                    <p>Balance: {accountSummary.balance}</p>

                    <h3>Transaction Information</h3>

                    <p>Transaction Count: {accountSummary.transaction_count}</p>
                    <p>Last Transaction: {accountSummary.last_transaction_type}</p>
                    <p>Last Transaction Amount: {accountSummary.last_transaction_amount}</p>
                    <p>Last Transaction Date: {accountSummary.last_transaction_date}</p>
                </section>
            )}
        </main>
    );
}

export default Dashboard;
