import { useEffect, useState } from 'react';
import AccountSummary from '../components/AccountSummary';

function Dashboard({ user, token }) {
    const [account, setAccount] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        async function fetchAccount() {
            try {
                const response = await fetch(
                    'http://localhost:3001/api/accounts/12/balance',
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
                        result.message || 'Failed to retrieve account.'
                    );
                }

                setAccount(result.data);

            } catch (error) {
                setError(error.message);
            } finally {
                setLoading(false);
            }
        }

        fetchAccount();

    }, [token]);

    if (loading) {
        return <p>Loading account information...</p>;
    }

    if (error) {
        return <p>{error}</p>;
    }

    return (
        <main>
            <h1>Bank Management System</h1>

            <h2>Welcome, {user.email}</h2>

            <AccountSummary
                balance={account.balance}
                accountNumber={account.account_number}
            />
        </main>
    );
}

export default Dashboard;