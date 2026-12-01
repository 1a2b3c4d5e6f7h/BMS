
import { useEffect, useState } from 'react';
import AccountSummary from '../components/AccountSummary';

function Dashboard({ user, token }) {
    const [accounts, setAccounts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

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

    if (loading) {
        return <p>Loading your accounts...</p>;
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
                    <AccountSummary
                        key={account.account_id}
                        balance={account.balance}
                        accountNumber={account.account_number}
                    />
                ))
            )}
        </main>
    );
}

export default Dashboard;
