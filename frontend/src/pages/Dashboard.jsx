
import { useEffect, useState } from 'react';
import AccountSummary from '../components/AccountSummary';

function Dashboard({ user, token }) {
    const [accounts, setAccounts] = useState([]);
    const [selectedAccount, setSelectedAccount] = useState(null);
    const [accountSummary, setAccountSummary] = useState(null);

    const [loading, setLoading] = useState(true);
    const [summaryLoading, setSummaryLoading] = useState(false);

    const [error, setError] = useState('');
    const [summaryError, setSummaryError] = useState('');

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
        </main>
    );
}

export default Dashboard;
